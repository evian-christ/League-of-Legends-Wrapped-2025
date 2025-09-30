import { NextRequest, NextResponse } from 'next/server';
import { RiotApi } from '@/lib/riot-api';
import { UserService } from '@/lib/user-service';
import { DataSyncService } from '@/lib/data-sync-service';
import { MatchService } from '@/lib/match-service';

export async function POST(request: NextRequest) {
  try {
    const { gameName, tagLine, region = 'EUW' } = await request.json();

    if (!gameName || !tagLine) {
      return NextResponse.json(
        { error: 'gameName and tagLine are required' },
        { status: 400 }
      );
    }

    console.log(`Starting user data collection for ${gameName}#${tagLine}`);

    // Step 1: Get account and summoner info from Riot API
    const account = await RiotApi.getAccountByRiotId(gameName, tagLine);
    const summoner = await RiotApi.getSummonerByPuuid(account.puuid);

    // Step 2: Initialize user tracking and start data sync
    const { user, syncJob, isNewUser } = await DataSyncService.initializeUserTracking(
      account,
      summoner,
      region
    );

    console.log(`User ${isNewUser ? 'created' : 'updated'}, sync job started: ${syncJob.jobId}`);

    // Step 3: Return immediate response with user info and sync status
    return NextResponse.json({
      success: true,
      user: {
        puuid: user.puuid,
        gameName: user.gameName,
        tagLine: user.tagLine,
        region: user.region,
        summonerLevel: user.summonerLevel,
        profileIconId: user.profileIconId,
        totalMatches: user.totalMatches,
        lastUpdated: user.lastUpdated,
        lastSyncedAt: user.lastSyncedAt,
        isNewUser,
      },
      syncJob: {
        jobId: syncJob.jobId,
        status: syncJob.status,
        jobType: syncJob.jobType,
        processed: syncJob.processed,
        startedAt: syncJob.startedAt,
      },
      message: isNewUser
        ? 'New user created. Data collection started in background.'
        : 'User found. Updating with latest data.',
    });

  } catch (error) {
    console.error('Error in user data collection:', error);

    if (error instanceof Error && 'status' in error) {
      const riotError = error as { status: number; message: string; response?: any };

      console.error('Riot API Error Details:', {
        status: riotError.status,
        message: riotError.message,
        response: riotError.response
      });

      if (riotError.status === 404) {
        return NextResponse.json(
          {
            error: 'Summoner not found',
            details: 'Check if the gameName#tagLine is correct and exists on the specified server',
            debug: riotError.response
          },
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
          { error: 'Rate limit exceeded. Please try again later.' },
          { status: 429 }
        );
      }

      return NextResponse.json(
        {
          error: `Riot API Error: ${riotError.status}`,
          details: riotError.message,
          debug: riotError.response
        },
        { status: riotError.status }
      );
    }

    // Check for AWS/DynamoDB errors
    if (error instanceof Error && error.name === 'ResourceNotFoundException') {
      return NextResponse.json(
        {
          error: 'Database configuration error',
          details: 'DynamoDB tables not found. Please check AWS setup.',
        },
        { status: 503 }
      );
    }

    if (error instanceof Error && error.name === 'UnrecognizedClientException') {
      return NextResponse.json(
        {
          error: 'AWS credentials error',
          details: 'Invalid AWS credentials. Please check configuration.',
        },
        { status: 503 }
      );
    }

    return NextResponse.json(
      {
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error',
        name: error instanceof Error ? error.name : 'Unknown'
      },
      { status: 500 }
    );
  }
}

// Get user data and analytics
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const puuid = searchParams.get('puuid');

  if (!puuid) {
    return NextResponse.json(
      { error: 'puuid is required' },
      { status: 400 }
    );
  }

  try {
    // Get user info
    const user = await UserService.getUser(puuid);
    if (!user) {
      return NextResponse.json(
        { error: 'User not found in database' },
        { status: 404 }
      );
    }

    // Get analytics for different periods
    const analytics = await UserService.getUserAnalyticsByPeriods(puuid, [
      'all-time',
      `monthly-${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`,
      `yearly-${new Date().getFullYear()}`
    ]);

    // Get recent sync jobs
    const syncJobs = await DataSyncService.getUserSyncJobs(puuid, 3);

    return NextResponse.json({
      user,
      analytics,
      syncJobs,
      lastSyncJob: syncJobs[0] || null,
    });

  } catch (error) {
    console.error('Error getting user data:', error);

    return NextResponse.json(
      {
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}

// Delete user matches (dev only)
export async function DELETE(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const puuid = searchParams.get('puuid');

  if (!puuid) {
    return NextResponse.json(
      { error: 'puuid is required' },
      { status: 400 }
    );
  }

  try {
    console.log(`🗑️ DELETE request for user: ${puuid}`);

    // Delete all matches and analytics
    const deletedCount = await MatchService.deleteAllUserMatches(puuid);

    // Reset user stats and set lastSyncedAt to 2025-01-01
    const jan1_2025 = new Date('2025-01-01T00:00:00Z').getTime();
    await UserService.updateUserProgress(puuid, '', 0);

    // Update lastSyncedAt separately
    const { DynamoDBService } = await import('@/lib/dynamodb');
    const { TABLE_NAMES } = await import('@/types/dynamodb');
    await DynamoDBService.update(
      TABLE_NAMES.USERS,
      { puuid },
      'SET lastSyncedAt = :lastSyncedAt',
      { ':lastSyncedAt': jan1_2025 }
    );

    return NextResponse.json({
      success: true,
      deletedMatches: deletedCount,
      message: `Deleted ${deletedCount} matches and reset user statistics`
    });

  } catch (error) {
    console.error('Error deleting user matches:', error);

    return NextResponse.json(
      {
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}