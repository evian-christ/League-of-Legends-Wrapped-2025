import { NextRequest, NextResponse } from 'next/server';
import { generateYearInReviewStory } from '@/lib/bedrock-service';
import { UserService } from '@/lib/user-service';
import { calculateInsights } from '@/lib/insights-calculator';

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
    console.log(`🎨 Generating Year in Review for: ${puuid}`);

    // Get user data
    const user = await UserService.getUser(puuid);
    if (!user) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      );
    }

    // Get analytics
    const analytics = await UserService.getUserAnalytics(puuid, 'all-time');
    if (!analytics) {
      return NextResponse.json(
        { error: 'No analytics data found. Please sync matches first.' },
        { status: 404 }
      );
    }

    // Calculate deterministic insights
    console.log('📊 Calculating insights...');
    const insights = calculateInsights(analytics);

    console.log('📊 Insights calculated:', {
      totalGames: insights.totalGames,
      winRate: insights.winRate,
      topChampion: insights.topChampion.name,
      playstyle: insights.playstyle,
    });

    // Prepare data for Bedrock
    const playerData = {
      gameName: user.gameName,
      tagLine: user.tagLine,
      insights,
      firstGameDate: analytics.firstGameDate,
      lastGameDate: analytics.lastGameDate,
    };

    // Generate story with Bedrock (only narrative, stats are fixed)
    console.log('🤖 Generating AI story...');
    const aiStory = await generateYearInReviewStory(playerData);

    console.log('✅ Story generated successfully');

    return NextResponse.json({
      success: true,
      player: {
        gameName: user.gameName,
        tagLine: user.tagLine,
      },
      insights, // Return calculated insights
      story: aiStory, // AI-generated narrative
    });

  } catch (error) {
    console.error('❌ Error generating insights:', error);

    return NextResponse.json(
      {
        error: 'Failed to generate insights',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
