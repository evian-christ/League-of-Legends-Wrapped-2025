import { UserService } from './user-service';
import { MatchService } from './match-service';
import { RiotApi } from './riot-api';
import { AccountDto, SummonerDto } from '@/types/riot';
import { UserRecord, SyncJobRecord, TABLE_NAMES } from '@/types/dynamodb';
import { DynamoDBService } from './dynamodb';
import { v4 as uuidv4 } from 'uuid';

export class DataSyncService {
  // Initialize user tracking (when someone first searches)
  static async initializeUserTracking(
    account: AccountDto,
    summoner: SummonerDto,
    region: string = 'EUW'
  ): Promise<{
    user: UserRecord;
    syncJob: SyncJobRecord;
    isNewUser: boolean;
  }> {
    // Create or update user record
    const existingUser = await UserService.getUser(account.puuid);
    const isNewUser = !existingUser;

    const user = await UserService.upsertUser(account, summoner, region);

    // Start initial sync job if new user or needs refresh
    const syncJob = await this.startSyncJob(
      account.puuid,
      isNewUser ? 'initial-sync' : 'incremental-sync'
    );

    return { user, syncJob, isNewUser };
  }

  // Start a sync job
  static async startSyncJob(
    puuid: string,
    jobType: 'initial-sync' | 'incremental-sync' | 'full-refresh'
  ): Promise<SyncJobRecord> {
    const jobId = uuidv4();
    const now = Date.now();

    const syncJob: SyncJobRecord = {
      puuid,
      jobId,
      status: 'pending',
      jobType,
      processed: 0,
      errors: [],
      startedAt: now,
      createdAt: now,
    };

    await DynamoDBService.put(TABLE_NAMES.SYNC_JOBS, syncJob);

    // Start the sync process (non-blocking)
    this.processSyncJob(syncJob).catch(error => {
      console.error(`Sync job ${jobId} failed:`, error);
    });

    return syncJob;
  }

  // Process sync job
  private static async processSyncJob(syncJob: SyncJobRecord): Promise<void> {
    console.log(`🚀 Starting sync job processing: ${syncJob.jobId} (${syncJob.jobType})`);
    try {
      // Update job status to running
      console.log(`📝 Updating job status to running...`);
      await this.updateSyncJobStatus(syncJob.puuid, syncJob.jobId, 'running');

      const user = await UserService.getUser(syncJob.puuid);
      if (!user) {
        throw new Error(`User not found: ${syncJob.puuid}`);
      }

      let matches;
      let totalExpected;

      if (syncJob.jobType === 'initial-sync') {
        // Get up to 5 recent matches for initial sync (very conservative for testing)
        matches = await RiotApi.getRecentMatchesWithData(syncJob.puuid, 5);
        totalExpected = matches.length;
      } else if (syncJob.jobType === 'incremental-sync') {
        // Get matches since last sync (up to 3 new matches)
        matches = await RiotApi.getRecentMatchesWithData(syncJob.puuid, 3);
        totalExpected = matches.length;

        // Filter out matches we already have
        console.log(`🔍 Checking ${matches.length} matches for duplicates...`);
        const newMatches = [];
        for (const match of matches) {
          console.log(`🔎 Checking if match ${match.metadata.matchId} exists...`);
          const exists = await MatchService.matchExists(syncJob.puuid, match.metadata.matchId);
          console.log(`📋 Match ${match.metadata.matchId} exists: ${exists} (type: ${typeof exists})`);
          if (!exists) {
            newMatches.push(match);
            console.log(`✅ Adding new match: ${match.metadata.matchId}`);
          } else {
            console.log(`⏭️ Skipping existing match: ${match.metadata.matchId}`);
          }
        }
        console.log(`📊 Filtered: ${matches.length} → ${newMatches.length} new matches`);
        matches = newMatches;
      } else {
        // Full refresh - get many matches (this would be expensive)
        matches = await RiotApi.getRecentMatchesWithData(syncJob.puuid, 200);
        totalExpected = matches.length;
      }

      // Update job with expected count
      await this.updateSyncJobProgress(
        syncJob.puuid,
        syncJob.jobId,
        { totalExpected }
      );

      // Process matches in batches
      const BATCH_SIZE = 10;
      let processed = 0;

      console.log(`💾 Processing ${matches.length} matches in batches...`);

      for (let i = 0; i < matches.length; i += BATCH_SIZE) {
        const batch = matches.slice(i, i + BATCH_SIZE);

        try {
          console.log(`📦 Processing batch ${i}-${i + BATCH_SIZE} (${batch.length} matches)...`);

          // Save batch to database
          await MatchService.saveMatches(batch, syncJob.puuid);
          processed += batch.length;

          console.log(`✅ Batch saved successfully. Progress: ${processed}/${matches.length}`);

          // Update progress
          await this.updateSyncJobProgress(
            syncJob.puuid,
            syncJob.jobId,
            { processed }
          );

          console.log(`📊 Progress updated in sync job`);

          // Delay to respect rate limits for both Riot API and DynamoDB
          await new Promise(resolve => setTimeout(resolve, 1000));
        } catch (error) {
          console.error(`❌ Error processing batch ${i}-${i + BATCH_SIZE}:`, error);

          // Add error to job record
          await this.addSyncJobError(
            syncJob.puuid,
            syncJob.jobId,
            `Batch ${i}-${i + BATCH_SIZE}: ${error instanceof Error ? error.message : 'Unknown error'}`
          );
        }
      }

      // Update user's match count and last match
      if (matches.length > 0) {
        const totalMatches = await MatchService.getUserMatchCount(syncJob.puuid);
        const latestMatch = matches.sort((a, b) => b.info.gameCreation - a.info.gameCreation)[0];

        await UserService.updateUserProgress(
          syncJob.puuid,
          latestMatch.metadata.matchId,
          totalMatches
        );
      }

      // Generate analytics for different periods
      await this.generateUserAnalytics(syncJob.puuid);

      // Mark job as completed
      await this.updateSyncJobStatus(
        syncJob.puuid,
        syncJob.jobId,
        'completed',
        Date.now()
      );

    } catch (error) {
      console.error(`Sync job failed:`, error);

      await this.updateSyncJobStatus(
        syncJob.puuid,
        syncJob.jobId,
        'failed'
      );

      await this.addSyncJobError(
        syncJob.puuid,
        syncJob.jobId,
        error instanceof Error ? error.message : 'Unknown error'
      );
    }
  }

  // Generate analytics for user
  private static async generateUserAnalytics(puuid: string): Promise<void> {
    try {
      // Get all matches for the user
      const allMatches = await MatchService.getUserMatches(puuid, 1000);

      if (allMatches.length === 0) {
        return;
      }

      // Generate all-time analytics
      await MatchService.generateAnalytics(puuid, 'all-time', allMatches);

      // Generate monthly analytics for current year
      const currentYear = new Date().getFullYear();
      const monthlyMatches: Record<string, any[]> = {};

      allMatches.forEach(match => {
        const date = new Date(match.gameCreation);
        const monthKey = `monthly-${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

        if (!monthlyMatches[monthKey]) {
          monthlyMatches[monthKey] = [];
        }
        monthlyMatches[monthKey].push(match);
      });

      // Generate analytics for each month with data
      for (const [monthKey, monthMatches] of Object.entries(monthlyMatches)) {
        if (monthMatches.length > 0) {
          await MatchService.generateAnalytics(puuid, monthKey, monthMatches);
        }
      }

    } catch (error) {
      console.error('Error generating analytics:', error);
    }
  }

  // Sync job management helpers
  private static async updateSyncJobStatus(
    puuid: string,
    jobId: string,
    status: SyncJobRecord['status'],
    completedAt?: number
  ): Promise<void> {
    const updateExpression = completedAt
      ? 'SET #status = :status, completedAt = :completedAt'
      : 'SET #status = :status';

    const attributeValues: any = { ':status': status };
    if (completedAt) {
      attributeValues[':completedAt'] = completedAt;
    }

    await DynamoDBService.update(
      TABLE_NAMES.SYNC_JOBS,
      { jobId },
      updateExpression,
      attributeValues,
      { '#status': 'status' }
    );
  }

  private static async updateSyncJobProgress(
    puuid: string,
    jobId: string,
    updates: { totalExpected?: number; processed?: number }
  ): Promise<void> {
    const updateParts = [];
    const attributeValues: any = {};

    if (updates.totalExpected !== undefined) {
      updateParts.push('totalExpected = :totalExpected');
      attributeValues[':totalExpected'] = updates.totalExpected;
    }

    if (updates.processed !== undefined) {
      updateParts.push('#processed = :processed');
      attributeValues[':processed'] = updates.processed;
    }

    if (updateParts.length === 0) return;

    const expressionAttributeNames: any = {};
    if (updates.processed !== undefined) {
      expressionAttributeNames['#processed'] = 'processed';
    }

    await DynamoDBService.update(
      TABLE_NAMES.SYNC_JOBS,
      { jobId },
      `SET ${updateParts.join(', ')}`,
      attributeValues,
      Object.keys(expressionAttributeNames).length > 0 ? expressionAttributeNames : undefined
    );
  }

  private static async addSyncJobError(
    puuid: string,
    jobId: string,
    error: string
  ): Promise<void> {
    // This is a simplified version - in reality, you'd want to append to the errors array
    const existingJob = await DynamoDBService.get<SyncJobRecord>(
      TABLE_NAMES.SYNC_JOBS,
      { jobId }
    );

    if (existingJob) {
      const errors = [...existingJob.errors, error];
      await DynamoDBService.update(
        TABLE_NAMES.SYNC_JOBS,
        { jobId },
        'SET errors = :errors',
        { ':errors': errors }
      );
    }
  }

  // Get sync job status
  static async getSyncJobStatus(puuid: string, jobId: string): Promise<SyncJobRecord | null> {
    return await DynamoDBService.get<SyncJobRecord>(
      TABLE_NAMES.SYNC_JOBS,
      { jobId }
    );
  }

  // Get recent sync jobs for a user
  static async getUserSyncJobs(puuid: string, limit: number = 10): Promise<SyncJobRecord[]> {
    return await DynamoDBService.query<SyncJobRecord>(
      TABLE_NAMES.SYNC_JOBS,
      'puuid = :puuid',
      { ':puuid': puuid },
      'puuid-createdAt-index',
      limit,
      false // Most recent first
    );
  }
}