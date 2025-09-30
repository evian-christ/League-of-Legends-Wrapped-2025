// DynamoDB Table Types

// Users table - stores tracked summoners
export interface UserRecord {
  puuid: string;                    // Primary Key
  gameName: string;
  tagLine: string;
  region: string;                   // EUW, KR, etc.
  summonerId: string;
  summonerLevel: number;
  profileIconId: number;
  isActive: boolean;                // Whether to continue tracking
  lastUpdated: string;              // ISO date string
  lastSyncedAt?: number;            // Timestamp of last successful sync
  createdAt: string;                // ISO date string
  totalMatches: number;             // Total matches stored
  lastMatchId?: string;             // Latest match ID for sync
}

// Matches table - stores individual match data
export interface MatchRecord {
  puuid: string;                    // Primary Key (partition key)
  matchId: string;                  // Sort Key
  gameCreation: number;             // Game creation timestamp
  gameDuration: number;             // Game duration in seconds
  gameEndTimestamp: number;
  gameMode: string;                 // CLASSIC, ARAM, etc.
  gameType: string;
  gameVersion: string;
  mapId: number;
  queueId: number;                  // Queue type ID
  platformId: string;

  // Participant data for this user
  participant: {
    assists: number;
    baronKills: number;
    champLevel: number;
    championId: number;
    championName: string;
    deaths: number;
    goldEarned: number;
    goldSpent: number;
    item0: number;
    item1: number;
    item2: number;
    item3: number;
    item4: number;
    item5: number;
    item6: number;
    kills: number;
    lane: string;
    role: string;
    teamId: number;
    totalDamageDealt: number;
    totalDamageDealtToChampions: number;
    totalDamageTaken: number;
    totalMinionsKilled: number;
    win: boolean;
  };

  // Metadata
  createdAt: string;                // ISO date string
  updatedAt: string;                // ISO date string
}

// Match Analytics - aggregated data for faster queries
export interface MatchAnalyticsRecord {
  puuid: string;                    // Primary Key
  period: string;                   // Sort Key: "daily-YYYY-MM-DD", "monthly-YYYY-MM", "yearly-YYYY", "all-time"

  // Basic stats
  totalMatches: number;
  wins: number;
  losses: number;
  winRate: number;                  // Percentage

  // KDA stats
  totalKills: number;
  totalDeaths: number;
  totalAssists: number;
  averageKDA: {
    kills: number;
    deaths: number;
    assists: number;
    ratio: number;                  // (K+A)/D
  };

  // Champion stats
  championStats: Record<string, {
    games: number;
    wins: number;
    kills: number;
    deaths: number;
    assists: number;
  }>;

  // Performance stats
  averageGameDuration: number;
  totalGoldEarned: number;
  averageGoldPerMinute: number;
  totalDamageToChampions: number;
  averageDamagePerMinute: number;

  // Queue/Mode breakdown
  queueStats: Record<string, {
    games: number;
    wins: number;
    winRate: number;
  }>;

  // Time tracking
  firstGameDate: string;            // ISO date string
  lastGameDate: string;             // ISO date string
  updatedAt: string;                // ISO date string
}

// Background job tracking
export interface SyncJobRecord {
  puuid: string;                    // Primary Key
  jobId: string;                    // Sort Key: UUID
  status: 'pending' | 'running' | 'completed' | 'failed';
  jobType: 'initial-sync' | 'incremental-sync' | 'full-refresh';

  // Progress tracking
  phase?: 'finding' | 'fetching' | 'completed'; // Current phase
  matchesFound?: number;            // Matches found during finding phase
  totalExpected?: number;           // Total matches to process
  processed: number;                // Matches processed
  errors: string[];                 // Error messages

  // Timing
  startedAt: string;                // ISO date string
  completedAt?: string;             // ISO date string
  createdAt: string;                // ISO date string
}

// Table name constants
export const TABLE_NAMES = {
  USERS: 'users',
  MATCHES: 'matches',
  ANALYTICS: 'analytics',
  SYNC_JOBS: 'sync-jobs',
} as const;

export type TableName = typeof TABLE_NAMES[keyof typeof TABLE_NAMES];