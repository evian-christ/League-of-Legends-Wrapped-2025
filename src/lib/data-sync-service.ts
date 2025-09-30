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

    // Start initial sync job if new user or has no matches (e.g., after deletion)
    const needsInitialSync = isNewUser || user.totalMatches === 0;
    const syncJob = await this.startSyncJob(
      account.puuid,
      needsInitialSync ? 'initial-sync' : 'incremental-sync'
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

      // Update phase to finding
      await this.updateSyncJobPhase(syncJob.puuid, syncJob.jobId, 'finding', 0);

      // Create progress callback that updates the sync job in real-time
      const onProgress = async (current: number, total: number, match: any) => {
        console.log(`📊 Progress callback: ${current}/${total}`);

        // Update phase to fetching on first match
        if (current === 1) {
          await this.updateSyncJobPhase(syncJob.puuid, syncJob.jobId, 'fetching', current);
        }

        // Update match count
        await this.updateSyncJobProgress(
          syncJob.puuid,
          syncJob.jobId,
          {
            matchesFound: current,
            processed: current
          }
        );

        // Also save the match immediately to database
        try {
          await MatchService.saveMatches([match], syncJob.puuid);
          console.log(`💾 Match saved to database: ${match.metadata.matchId}`);
        } catch (error) {
          console.error(`❌ Error saving match immediately:`, error);
        }
      };

      // Determine startTime based on lastSyncedAt
      const startTime = user.lastSyncedAt && syncJob.jobType === 'incremental-sync'
        ? user.lastSyncedAt
        : undefined;

      if (startTime) {
        console.log(`📅 Incremental sync from: ${new Date(startTime).toISOString()}`);
      } else {
        console.log(`📅 Full sync (no lastSyncedAt or initial-sync)`);
      }

      if (syncJob.jobType === 'initial-sync') {
        // Get all season 15 matches with real-time progress
        matches = await RiotApi.getAllSeason15Matches(syncJob.puuid, onProgress);
      } else if (syncJob.jobType === 'incremental-sync') {
        // Get matches since last sync with real-time progress
        matches = await RiotApi.getAllSeason15Matches(syncJob.puuid, onProgress, startTime);

        // Filter out matches we already have (already saved in onProgress, so just for statistics)
        console.log(`🔍 Checking ${matches.length} matches for duplicates...`);
        const newMatches = [];
        for (const match of matches) {
          const exists = await MatchService.matchExists(syncJob.puuid, match.metadata.matchId);
          if (!exists) {
            newMatches.push(match);
          }
        }
        console.log(`📊 Filtered: ${matches.length} → ${newMatches.length} new matches`);
        matches = newMatches;
      } else {
        // Full refresh - get all season 15 matches
        matches = await RiotApi.getAllSeason15Matches(syncJob.puuid, onProgress);
      }

      // Matches are already saved in real-time via onProgress callback
      console.log(`💾 All ${matches.length} matches have been saved in real-time`);

      // Mark phase as completed
      await this.updateSyncJobPhase(
        syncJob.puuid,
        syncJob.jobId,
        'completed',
        matches.length
      );

      // Update user's match count and last sync time
      const totalMatches = await MatchService.getUserMatchCount(syncJob.puuid);

      if (matches.length > 0) {
        const latestMatch = matches.sort((a, b) => b.info.gameCreation - a.info.gameCreation)[0];
        await UserService.updateUserProgress(
          syncJob.puuid,
          latestMatch.metadata.matchId,
          totalMatches
        );
      } else {
        // No new matches, but still update lastSyncedAt
        const user = await UserService.getUser(syncJob.puuid);
        await UserService.updateUserProgress(
          syncJob.puuid,
          user?.lastMatchId || '',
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

  private static async updateSyncJobPhase(
    puuid: string,
    jobId: string,
    phase: 'finding' | 'fetching' | 'completed',
    matchesFound: number
  ): Promise<void> {
    await DynamoDBService.update(
      TABLE_NAMES.SYNC_JOBS,
      { jobId },
      'SET phase = :phase, matchesFound = :matchesFound',
      {
        ':phase': phase,
        ':matchesFound': matchesFound
      }
    );
  }

  private static async updateSyncJobProgress(
    puuid: string,
    jobId: string,
    updates: { totalExpected?: number; processed?: number; matchesFound?: number }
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

    if (updates.matchesFound !== undefined) {
      updateParts.push('matchesFound = :matchesFound');
      attributeValues[':matchesFound'] = updates.matchesFound;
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