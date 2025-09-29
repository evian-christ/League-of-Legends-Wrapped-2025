import { NextRequest, NextResponse } from 'next/server';
import { RiotApi } from '@/lib/riot-api';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const gameName = searchParams.get('gameName');
  const tagLine = searchParams.get('tagLine');

  if (!gameName || !tagLine) {
    return NextResponse.json(
      { error: 'gameName and tagLine are required' },
      { status: 400 }
    );
  }

  try {
    // Step 1: Get account info (includes puuid)
    const account = await RiotApi.getAccountByRiotId(gameName, tagLine);

    // Step 2: Get summoner info from Korea server
    const summoner = await RiotApi.getSummonerByPuuid(account.puuid);

    // Combine the data
    const result = {
      account: {
        puuid: account.puuid,
        gameName: account.gameName,
        tagLine: account.tagLine,
      },
      summoner: {
        id: summoner.id,
        summonerLevel: summoner.summonerLevel,
        profileIconId: summoner.profileIconId,
        revisionDate: summoner.revisionDate,
      },
    };

    return NextResponse.json(result);
  } catch (error) {
    console.error('Error fetching summoner data:', error);

    if (error instanceof Error && 'status' in error) {
      const riotError = error as { status: number; message: string };

      if (riotError.status === 404) {
        return NextResponse.json(
          { error: 'Summoner not found' },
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