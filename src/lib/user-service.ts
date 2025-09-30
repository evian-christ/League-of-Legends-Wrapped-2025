import { DynamoDBService } from './dynamodb';
import { UserRecord, MatchRecord, MatchAnalyticsRecord, TABLE_NAMES } from '@/types/dynamodb';
import { AccountDto, SummonerDto } from '@/types/riot';

export class UserService {
  // Create or update user record
  static async upsertUser(
    account: AccountDto,
    summoner: SummonerDto,
    region: string = 'EUW'
  ): Promise<UserRecord> {
    const now = new Date().toISOString();

    // Check if user exists
    const existingUser = await this.getUser(account.puuid);

    const userRecord: UserRecord = {
      puuid: account.puuid,
      gameName: account.gameName,
      tagLine: account.tagLine,
      region,
      summonerId: summoner.id,
      summonerLevel: summoner.summonerLevel,
      profileIconId: summoner.profileIconId,
      isActive: true,
      lastUpdated: now,
      lastSyncedAt: existingUser?.lastSyncedAt,
      createdAt: existingUser?.createdAt || now,
      totalMatches: existingUser?.totalMatches || 0,
      lastMatchId: existingUser?.lastMatchId,
    };

    await DynamoDBService.put(TABLE_NAMES.USERS, userRecord);
    return userRecord;
  }

  // Get user by PUUID
  static async getUser(puuid: string): Promise<UserRecord | null> {
    return await DynamoDBService.get<UserRecord>(TABLE_NAMES.USERS, { puuid });
  }

  // Get all active users (for background sync)
  static async getActiveUsers(): Promise<UserRecord[]> {
    return await DynamoDBService.scan<UserRecord>(
      TABLE_NAMES.USERS,
      '#isActive = :active',
      { ':active': true },
      { '#isActive': 'isActive' }
    );
  }

  // Update user's last match and total count
  static async updateUserProgress(
    puuid: string,
    lastMatchId: string,
    totalMatches: number
  ): Promise<void> {
    const now = new Date().toISOString();
    const nowTimestamp = Date.now();

    await DynamoDBService.update(
      TABLE_NAMES.USERS,
      { puuid },
      'SET lastMatchId = :lastMatchId, totalMatches = :totalMatches, lastUpdated = :lastUpdated, lastSyncedAt = :lastSyncedAt',
      {
        ':lastMatchId': lastMatchId,
        ':totalMatches': totalMatches,
        ':lastUpdated': now,
        ':lastSyncedAt': nowTimestamp,
      }
    );
  }

  // Deactivate user (stop tracking)
  static async deactivateUser(puuid: string): Promise<void> {
    const now = new Date().toISOString();

    await DynamoDBService.update(
      TABLE_NAMES.USERS,
      { puuid },
      'SET isActive = :isActive, lastUpdated = :lastUpdated',
      {
        ':isActive': false,
        ':lastUpdated': now,
      }
    );
  }

  // Get user statistics from analytics table
  static async getUserAnalytics(
    puuid: string,
    period: string = 'all-time'
  ): Promise<MatchAnalyticsRecord | null> {
    return await DynamoDBService.get<MatchAnalyticsRecord>(
      TABLE_NAMES.ANALYTICS,
      { puuid, period }
    );
  }

  // Get multiple periods of analytics
  static async getUserAnalyticsByPeriods(
    puuid: string,
    periods: string[] = ['all-time', 'monthly-2024', 'daily-2024-12']
  ): Promise<Record<string, MatchAnalyticsRecord>> {
    const results: Record<string, MatchAnalyticsRecord> = {};

    for (const period of periods) {
      const analytics = await this.getUserAnalytics(puuid, period);
      if (analytics) {
        results[period] = analytics;
      }
    }

    return results;
  }

  // Check if user needs data refresh (no data or old data)
  static async needsDataRefresh(puuid: string): Promise<{
    needsRefresh: boolean;
    reason: string;
    user?: UserRecord;
  }> {
    const user = await this.getUser(puuid);

    if (!user) {
      return {
        needsRefresh: true,
        reason: 'User not found in database',
      };
    }

    const lastUpdated = new Date(user.lastUpdated);
    const now = new Date();
    const hoursSinceUpdate = (now.getTime() - lastUpdated.getTime()) / (1000 * 60 * 60);

    // Refresh if data is older than 6 hours
    if (hoursSinceUpdate > 6) {
      return {
        needsRefresh: true,
        reason: `Data is ${Math.round(hoursSinceUpdate)} hours old`,
        user,
      };
    }

    // Check if user has very few matches (likely incomplete data)
    if (user.totalMatches < 10) {
      return {
        needsRefresh: true,
        reason: `User has only ${user.totalMatches} matches stored`,
        user,
      };
    }

    return {
      needsRefresh: false,
      reason: 'Data is fresh',
      user,
    };
  }
}