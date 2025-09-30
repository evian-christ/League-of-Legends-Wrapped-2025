import { NextRequest, NextResponse } from 'next/server';
import { DataSyncService } from '@/lib/data-sync-service';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const puuid = searchParams.get('puuid');
  const jobId = searchParams.get('jobId');

  if (!puuid || !jobId) {
    return NextResponse.json(
      { error: 'puuid and jobId are required' },
      { status: 400 }
    );
  }

  try {
    const syncJob = await DataSyncService.getSyncJobStatus(puuid, jobId);

    if (!syncJob) {
      return NextResponse.json(
        { error: 'Sync job not found' },
        { status: 404 }
      );
    }

    // Calculate progress percentage
    let progressPercentage = 0;
    if (syncJob.totalExpected && syncJob.totalExpected > 0) {
      progressPercentage = Math.round((syncJob.processed / syncJob.totalExpected) * 100);
    }

    const response = {
      jobId: syncJob.jobId,
      status: syncJob.status,
      jobType: syncJob.jobType,
      phase: syncJob.phase,
      matchesFound: syncJob.matchesFound,
      progress: {
        processed: syncJob.processed,
        totalExpected: syncJob.totalExpected || 0,
        percentage: progressPercentage,
      },
      timing: {
        startedAt: syncJob.startedAt,
        completedAt: syncJob.completedAt || null,
        duration: syncJob.completedAt
          ? Math.round((new Date(syncJob.completedAt).getTime() - new Date(syncJob.startedAt).getTime()) / 1000)
          : Math.round((new Date().getTime() - new Date(syncJob.startedAt).getTime()) / 1000),
      },
      errors: syncJob.errors,
      hasErrors: syncJob.errors.length > 0,
    };

    return NextResponse.json(response);

  } catch (error) {
    console.error('Error getting sync status:', error);

    return NextResponse.json(
      {
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}