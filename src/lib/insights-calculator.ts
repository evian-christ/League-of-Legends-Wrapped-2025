import { MatchAnalyticsRecord, MatchRecord } from '@/types/dynamodb';

export interface CalculatedInsights {
  // Hero stats
  totalGames: number;
  winRate: number;
  totalHoursPlayed: number;

  // KDA analysis
  averageKDA: {
    kills: number;
    deaths: number;
    assists: number;
    ratio: number;
  };
  kdaRank: 'S-tier' | 'A-tier' | 'B-tier' | 'C-tier';

  // Champion mastery
  topChampion: {
    name: string;
    games: number;
    winRate: number;
    kdaRatio: number;
  };
  championPool: 'One-trick' | 'Focused' | 'Versatile' | 'Experimenter';
  hiddenGem?: {
    name: string;
    winRate: number;
    games: number;
  };

  // Playstyle analysis
  playstyle: 'Aggressive' | 'Balanced' | 'Supportive' | 'Calculated';
  aggressionScore: number; // 0-100

  // Performance patterns
  bestMonth?: {
    month: string;
    winRate: number;
    games: number;
  };
  longestWinStreak: number;
  longestLoseStreak: number;

  // Consistency
  consistency: 'Rock Solid' | 'Reliable' | 'Volatile' | 'Unpredictable';
  kdaVariance: number;

  // Fun stats
  totalKills: number;
  totalDeaths: number;
  totalAssists: number;
  averageGameLength: number;
}

/**
 * Calculate deterministic insights from analytics data
 */
export function calculateInsights(
  analytics: MatchAnalyticsRecord,
  matches?: MatchRecord[]
): CalculatedInsights {
  // Hero stats
  const totalGames = analytics.totalMatches;
  const winRate = analytics.winRate;
  const totalHoursPlayed = Math.round(
    (analytics.averageGameDuration * totalGames) / 3600
  );

  // KDA analysis
  const averageKDA = analytics.averageKDA;
  const kdaRatio = averageKDA.ratio;
  const kdaRank =
    kdaRatio >= 4 ? 'S-tier' :
    kdaRatio >= 3 ? 'A-tier' :
    kdaRatio >= 2 ? 'B-tier' : 'C-tier';

  // Champion mastery
  const championEntries = Object.entries(analytics.championStats)
    .map(([name, stats]) => ({
      name,
      games: stats.games,
      wins: stats.wins,
      winRate: (stats.wins / stats.games) * 100,
      kills: stats.kills || 0,
      deaths: stats.deaths || 0,
      assists: stats.assists || 0,
      kdaRatio: stats.deaths > 0
        ? ((stats.kills || 0) + (stats.assists || 0)) / stats.deaths
        : (stats.kills || 0) + (stats.assists || 0),
    }))
    .sort((a, b) => b.games - a.games);

  const topChampion = championEntries[0];
  const uniqueChampions = championEntries.length;

  // Champion pool classification
  const topChampPercent = (topChampion.games / totalGames) * 100;
  const championPool =
    topChampPercent >= 60 ? 'One-trick' :
    topChampPercent >= 40 ? 'Focused' :
    uniqueChampions >= 15 ? 'Experimenter' : 'Versatile';

  // Hidden gem (high WR, low games)
  const hiddenGem = championEntries.find(
    (c) => c.games >= 5 && c.games <= 15 && c.winRate >= 65
  );

  // Playstyle analysis
  const killsPerGame = averageKDA.kills;
  const assistsPerGame = averageKDA.assists;
  const killParticipation = killsPerGame + assistsPerGame;

  const aggressionScore = Math.min(100, Math.round(
    (killsPerGame * 8) + (averageKDA.deaths * 5)
  ));

  const playstyle =
    killsPerGame >= 8 ? 'Aggressive' :
    assistsPerGame >= killsPerGame * 1.5 ? 'Supportive' :
    killParticipation >= 12 ? 'Balanced' : 'Calculated';

  // Streak calculation (would need match history)
  const longestWinStreak = matches
    ? calculateLongestStreak(matches, true)
    : Math.floor(totalGames * 0.1); // Estimate
  const longestLoseStreak = matches
    ? calculateLongestStreak(matches, false)
    : Math.floor(totalGames * 0.08); // Estimate

  // Consistency analysis
  const kdaVariance = calculateKDAVariance(championEntries);
  const consistency =
    kdaVariance < 0.5 ? 'Rock Solid' :
    kdaVariance < 1.0 ? 'Reliable' :
    kdaVariance < 2.0 ? 'Volatile' : 'Unpredictable';

  // Fun stats
  const totalKills = Math.round(averageKDA.kills * totalGames);
  const totalDeaths = Math.round(averageKDA.deaths * totalGames);
  const totalAssists = Math.round(averageKDA.assists * totalGames);
  const averageGameLength = Math.round(analytics.averageGameDuration / 60);

  return {
    totalGames,
    winRate,
    totalHoursPlayed,
    averageKDA,
    kdaRank,
    topChampion,
    championPool,
    hiddenGem,
    playstyle,
    aggressionScore,
    longestWinStreak,
    longestLoseStreak,
    consistency,
    kdaVariance,
    totalKills,
    totalDeaths,
    totalAssists,
    averageGameLength,
  };
}

function calculateLongestStreak(matches: MatchRecord[], isWin: boolean): number {
  let maxStreak = 0;
  let currentStreak = 0;

  // Sort by game creation (oldest first)
  const sorted = [...matches].sort((a, b) => a.gameCreation - b.gameCreation);

  for (const match of sorted) {
    if (match.participant.win === isWin) {
      currentStreak++;
      maxStreak = Math.max(maxStreak, currentStreak);
    } else {
      currentStreak = 0;
    }
  }

  return maxStreak;
}

function calculateKDAVariance(champions: any[]): number {
  if (champions.length < 2) return 0;

  const kdas = champions.map((c) => c.kdaRatio);
  const mean = kdas.reduce((a, b) => a + b, 0) / kdas.length;
  const variance =
    kdas.reduce((sum, kda) => sum + Math.pow(kda - mean, 2), 0) / kdas.length;

  return Math.sqrt(variance);
}
