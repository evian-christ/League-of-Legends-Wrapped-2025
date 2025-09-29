import { NextRequest, NextResponse } from 'next/server';
import { RiotApi } from '@/lib/riot-api';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const puuid = searchParams.get('puuid');
  const count = searchParams.get('count');
  const startTime = searchParams.get('startTime');
  const endTime = searchParams.get('endTime');

  if (!puuid) {
    return NextResponse.json(
      { error: 'puuid is required' },
      { status: 400 }
    );
  }

  try {
    const matchCount = count ? parseInt(count, 10) : 20;
    const options: any = { count: matchCount };

    // Add time filters if provided
    if (startTime) {
      options.startTime = parseInt(startTime, 10);
    }
    if (endTime) {
      options.endTime = parseInt(endTime, 10);
    }

    // Step 1: Get match IDs
    const matchIds = await RiotApi.getMatchIdsByPuuid(puuid, options);

    if (matchIds.length === 0) {
      return NextResponse.json({
        matches: [],
        summary: {
          totalMatches: 0,
          message: 'No matches found for the specified criteria',
        },
      });
    }

    // Step 2: Get detailed match data
    const matches = await RiotApi.getRecentMatchesWithData(puuid, matchCount);

    // Step 3: Generate basic summary for the player
    const playerStats = matches.map(match => {
      const participant = match.info.participants.find(p => p.puuid === puuid);
      return {
        matchId: match.metadata.matchId,
        gameCreation: match.info.gameCreation,
        gameDuration: match.info.gameDuration,
        gameMode: match.info.gameMode,
        queueId: match.info.queueId,
        mapId: match.info.mapId,
        participant: participant
          ? {
              championName: participant.championName,
              kills: participant.kills,
              deaths: participant.deaths,
              assists: participant.assists,
              win: participant.win,
              goldEarned: participant.goldEarned,
              totalDamageDealtToChampions: participant.totalDamageDealtToChampions,
              totalMinionsKilled: participant.totalMinionsKilled,
              champLevel: participant.champLevel,
              lane: participant.lane,
              role: participant.role,
            }
          : null,
      };
    });

    // Basic summary statistics
    const wins = playerStats.filter(match => match.participant?.win).length;
    const totalMatches = playerStats.length;
    const winRate = totalMatches > 0 ? (wins / totalMatches) * 100 : 0;

    const championPlayCounts = playerStats.reduce((acc, match) => {
      const champName = match.participant?.championName;
      if (champName) {
        acc[champName] = (acc[champName] || 0) + 1;
      }
      return acc;
    }, {} as Record<string, number>);

    const mostPlayedChampion = Object.entries(championPlayCounts)
      .sort(([, a], [, b]) => b - a)[0];

    const summary = {
      totalMatches,
      wins,
      losses: totalMatches - wins,
      winRate: Math.round(winRate * 100) / 100,
      mostPlayedChampion: mostPlayedChampion
        ? { name: mostPlayedChampion[0], games: mostPlayedChampion[1] }
        : null,
      averageKDA: {
        kills: Math.round(
          playerStats.reduce((sum, match) =>
            sum + (match.participant?.kills || 0), 0
          ) / totalMatches * 10
        ) / 10,
        deaths: Math.round(
          playerStats.reduce((sum, match) =>
            sum + (match.participant?.deaths || 0), 0
          ) / totalMatches * 10
        ) / 10,
        assists: Math.round(
          playerStats.reduce((sum, match) =>
            sum + (match.participant?.assists || 0), 0
          ) / totalMatches * 10
        ) / 10,
      },
    };

    return NextResponse.json({
      matches: playerStats,
      summary,
    });
  } catch (error) {
    console.error('Error fetching matches:', error);

    if (error instanceof Error && 'status' in error) {
      const riotError = error as { status: number; message: string };

      if (riotError.status === 404) {
        return NextResponse.json(
          { error: 'No matches found' },
          { status: 404 }
        );
      }

      if (riotError.status === 403) {
        return NextResponse.json(
          { error: 'API key is invalid or expired' },
          { status: 403 }
        );
      }

      if (riotError.status === 429) {
        return NextResponse.json(
          { error: 'Rate limit exceeded' },
          { status: 429 }
        );
      }
    }

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}