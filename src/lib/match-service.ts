import { DynamoDBService } from './dynamodb';
import { MatchRecord, MatchAnalyticsRecord, TABLE_NAMES } from '@/types/dynamodb';
import { MatchDto } from '@/types/riot';

export class MatchService {
  // Convert Riot API match to DynamoDB record
  static convertMatchToRecord(match: MatchDto, puuid: string): MatchRecord {
    const participant = match.info.participants.find(p => p.puuid === puuid);

    if (!participant) {
      throw new Error(`Participant with puuid ${puuid} not found in match ${match.metadata.matchId}`);
    }

    const now = Date.now();

    return {
      puuid,
      matchId: match.metadata.matchId,
      gameCreation: match.info.gameCreation,
      gameDuration: match.info.gameDuration,
      gameEndTimestamp: match.info.gameEndTimestamp,
      gameMode: match.info.gameMode,
      gameType: match.info.gameType,
      gameVersion: match.info.gameVersion,
      mapId: match.info.mapId,
      queueId: match.info.queueId,
      platformId: match.info.platformId,
      participant: {
        assists: participant.assists,
        baronKills: participant.baronKills,
        champLevel: participant.champLevel,
        championId: participant.championId,
        championName: participant.championName,
        deaths: participant.deaths,
        goldEarned: participant.goldEarned,
        goldSpent: participant.goldSpent,
        item0: participant.item0,
        item1: participant.item1,
        item2: participant.item2,
        item3: participant.item3,
        item4: participant.item4,
        item5: participant.item5,
        item6: participant.item6,
        kills: participant.kills,
        lane: participant.lane,
        role: participant.role,
        teamId: participant.teamId,
        totalDamageDealt: participant.totalDamageDealt,
        totalDamageDealtToChampions: participant.totalDamageDealtToChampions,
        totalDamageTaken: participant.totalDamageTaken,
        totalMinionsKilled: participant.totalMinionsKilled,
        win: participant.win,
      },
      createdAt: now,
      updatedAt: now,
    };
  }

  // Save single match
  static async saveMatch(match: MatchDto, puuid: string): Promise<MatchRecord> {
    const matchRecord = this.convertMatchToRecord(match, puuid);
    await DynamoDBService.put(TABLE_NAMES.MATCHES, matchRecord);
    return matchRecord;
  }

  // Save multiple matches in batch
  static async saveMatches(matches: MatchDto[], puuid: string): Promise<MatchRecord[]> {
    const matchRecords = matches.map(match => this.convertMatchToRecord(match, puuid));

    if (matchRecords.length > 0) {
      await DynamoDBService.batchWrite(TABLE_NAMES.MATCHES, matchRecords);
    }

    return matchRecords;
  }

  // Get matches for a user (with pagination)
  static async getUserMatches(
    puuid: string,
    limit: number = 20,
    startFromMatchId?: string
  ): Promise<MatchRecord[]> {
    const keyCondition = 'puuid = :puuid';
    const attributeValues: any = { ':puuid': puuid };

    // Query using the GSI puuid-gameCreation-index
    const matches = await DynamoDBService.query<MatchRecord>(
      TABLE_NAMES.MATCHES,
      keyCondition,
      attributeValues,
      'puuid-gameCreation-index',
      limit,
      false // Sort descending by gameCreation (most recent first)
    );

    return matches;
  }

  // Get match by ID
  static async getMatch(puuid: string, matchId: string): Promise<MatchRecord | null> {
    return await DynamoDBService.get<MatchRecord>(TABLE_NAMES.MATCHES, {
      matchId,
    });
  }

  // Check if match exists (debugging version)
  static async matchExists(puuid: string, matchId: string): Promise<boolean> {
    console.log(`🔎 MatchService.matchExists() called for: ${puuid.substring(0, 10)}... / ${matchId}`);
    try {
      const match = await this.getMatch(puuid, matchId);
      console.log(`🔍 MatchService.getMatch() result:`, match ? 'FOUND' : 'NOT FOUND');
      console.log(`🔍 Raw match value:`, match, `(type: ${typeof match})`);
      const exists = match != null; // Use loose equality to check for both null and undefined
      console.log(`🔍 match !== null evaluation:`, exists);
      console.log(`🔍 matchExists() returning: ${exists} (boolean: ${typeof exists})`);

      if (match) {
        console.log(`📝 Match found in DB: ${match.matchId}`);
      }

      return exists;
    } catch (error) {
      console.error(`❌ Error in matchExists():`, error);
      console.log(`🔍 matchExists() returning false due to error`);
      return false; // Return false on error instead of throwing
    }
  }

  // Get matches in date range
  static async getMatchesInDateRange(
    puuid: string,
    startDate: Date,
    endDate: Date
  ): Promise<MatchRecord[]> {
    // This would typically require a GSI (Global Secondary Index) on gameCreation
    // For now, we'll get all matches and filter in memory (not ideal for large datasets)
    const allMatches = await DynamoDBService.query<MatchRecord>(
      TABLE_NAMES.MATCHES,
      'puuid = :puuid',
      { ':puuid': puuid }
    );

    const startTime = startDate.getTime();
    const endTime = endDate.getTime();

    return allMatches.filter(match => {
      const gameTime = match.gameCreation;
      return gameTime >= startTime && gameTime <= endTime;
    });
  }

  // Generate analytics from matches
  static async generateAnalytics(
    puuid: string,
    period: string,
    matches: MatchRecord[]
  ): Promise<MatchAnalyticsRecord> {
    if (matches.length === 0) {
      throw new Error('No matches provided for analytics generation');
    }

    // Basic stats
    const wins = matches.filter(m => m.participant.win).length;
    const losses = matches.length - wins;
    const winRate = (wins / matches.length) * 100;

    // KDA calculations
    const totalKills = matches.reduce((sum, m) => sum + m.participant.kills, 0);
    const totalDeaths = matches.reduce((sum, m) => sum + m.participant.deaths, 0);
    const totalAssists = matches.reduce((sum, m) => sum + m.participant.assists, 0);

    const avgKills = totalKills / matches.length;
    const avgDeaths = totalDeaths / matches.length;
    const avgAssists = totalAssists / matches.length;
    const kdaRatio = totalDeaths > 0 ? (totalKills + totalAssists) / totalDeaths : totalKills + totalAssists;

    // Champion stats
    const championStats: Record<string, any> = {};
    matches.forEach(match => {
      const champ = match.participant.championName;
      if (!championStats[champ]) {
        championStats[champ] = { games: 0, wins: 0, kills: 0, deaths: 0, assists: 0 };
      }
      championStats[champ].games++;
      if (match.participant.win) championStats[champ].wins++;
      championStats[champ].kills += match.participant.kills;
      championStats[champ].deaths += match.participant.deaths;
      championStats[champ].assists += match.participant.assists;
    });

    // Performance stats
    const totalGoldEarned = matches.reduce((sum, m) => sum + m.participant.goldEarned, 0);
    const avgGameDuration = matches.reduce((sum, m) => sum + m.gameDuration, 0) / matches.length;
    const avgGoldPerMinute = (totalGoldEarned / matches.length) / (avgGameDuration / 60);

    const totalDamageToChampions = matches.reduce((sum, m) => sum + m.participant.totalDamageDealtToChampions, 0);
    const avgDamagePerMinute = (totalDamageToChampions / matches.length) / (avgGameDuration / 60);

    // Queue stats
    const queueStats: Record<string, any> = {};
    matches.forEach(match => {
      const queue = match.queueId.toString();
      if (!queueStats[queue]) {
        queueStats[queue] = { games: 0, wins: 0, winRate: 0 };
      }
      queueStats[queue].games++;
      if (match.participant.win) queueStats[queue].wins++;
      queueStats[queue].winRate = (queueStats[queue].wins / queueStats[queue].games) * 100;
    });

    // Date range
    const sortedMatches = matches.sort((a, b) => a.gameCreation - b.gameCreation);
    const firstGameDate = new Date(sortedMatches[0].gameCreation).toISOString();
    const lastGameDate = new Date(sortedMatches[sortedMatches.length - 1].gameCreation).toISOString();

    const analytics: MatchAnalyticsRecord = {
      puuid,
      period,
      totalMatches: matches.length,
      wins,
      losses,
      winRate: Math.round(winRate * 100) / 100,
      totalKills,
      totalDeaths,
      totalAssists,
      averageKDA: {
        kills: Math.round(avgKills * 100) / 100,
        deaths: Math.round(avgDeaths * 100) / 100,
        assists: Math.round(avgAssists * 100) / 100,
        ratio: Math.round(kdaRatio * 100) / 100,
      },
      championStats,
      averageGameDuration: Math.round(avgGameDuration),
      totalGoldEarned,
      averageGoldPerMinute: Math.round(avgGoldPerMinute),
      totalDamageToChampions,
      averageDamagePerMinute: Math.round(avgDamagePerMinute),
      queueStats,
      firstGameDate,
      lastGameDate,
      updatedAt: new Date().toISOString(),
    };

    // Save analytics to database
    await DynamoDBService.put(TABLE_NAMES.ANALYTICS, analytics);

    return analytics;
  }

  // Get user's match count
  static async getUserMatchCount(puuid: string): Promise<number> {
    // Query using the GSI puuid-gameCreation-index
    const matches = await DynamoDBService.query<MatchRecord>(
      TABLE_NAMES.MATCHES,
      'puuid = :puuid',
      { ':puuid': puuid },
      'puuid-gameCreation-index'
    );
    return matches.length;
  }

  // Delete all matches for a user (dev only)
  static async deleteAllUserMatches(puuid: string): Promise<number> {
    console.log(`🗑️ Deleting all matches for user: ${puuid}`);

    // Get all matches
    const matches = await this.getUserMatches(puuid, 10000);

    console.log(`📦 Found ${matches.length} matches to delete`);

    // Delete each match (matchId is the primary key)
    let deleted = 0;
    for (const match of matches) {
      try {
        await DynamoDBService.delete(TABLE_NAMES.MATCHES, {
          matchId: match.matchId
        });
        deleted++;

        if (deleted % 10 === 0) {
          console.log(`🗑️ Deleted ${deleted}/${matches.length} matches`);
        }
      } catch (error) {
        console.error(`❌ Error deleting match ${match.matchId}:`, error);
        console.error('Error details:', error);
      }
    }

    // Delete analytics
    try {
      const analyticsToDelete = ['all-time'];
      for (const period of analyticsToDelete) {
        await DynamoDBService.delete(TABLE_NAMES.ANALYTICS, {
          puuid,
          period
        });
        console.log(`🗑️ Deleted analytics: ${period}`);
      }
    } catch (error) {
      console.error(`❌ Error deleting analytics:`, error);
    }

    console.log(`✅ Deleted ${deleted} matches and analytics`);
    return deleted;
  }
}