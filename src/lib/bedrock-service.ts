import {
  BedrockRuntimeClient,
  InvokeModelCommand,
  InvokeModelCommandInput,
} from '@aws-sdk/client-bedrock-runtime';

// Initialize Bedrock client
const bedrockClient = new BedrockRuntimeClient({
  region: process.env.AWS_REGION || 'us-east-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
});

export interface BedrockResponse {
  text: string;
  usage?: {
    inputTokens: number;
    outputTokens: number;
  };
}

/**
 * Invoke Claude 3 model via AWS Bedrock
 */
export async function invokeClaude(
  prompt: string,
  options: {
    modelId?: string;
    temperature?: number;
    maxTokens?: number;
    systemPrompt?: string;
  } = {}
): Promise<BedrockResponse> {
  const {
    modelId = process.env.BEDROCK_MODEL_ID || 'us.anthropic.claude-sonnet-4-5-v2:0',
    temperature = 0.7,
    maxTokens = 2048,
    systemPrompt,
  } = options;

  try {
    // Prepare the request body for Claude 3
    const requestBody = {
      anthropic_version: 'bedrock-2023-05-31',
      max_tokens: maxTokens,
      temperature,
      messages: [
        {
          role: 'user',
          content: prompt,
        },
      ],
      ...(systemPrompt && { system: systemPrompt }),
    };

    const input: InvokeModelCommandInput = {
      modelId,
      contentType: 'application/json',
      accept: 'application/json',
      body: JSON.stringify(requestBody),
    };

    const command = new InvokeModelCommand(input);
    const response = await bedrockClient.send(command);

    // Parse the response
    const responseBody = JSON.parse(
      new TextDecoder().decode(response.body)
    );

    return {
      text: responseBody.content[0].text,
      usage: {
        inputTokens: responseBody.usage.input_tokens,
        outputTokens: responseBody.usage.output_tokens,
      },
    };
  } catch (error) {
    console.error('Error invoking Bedrock:', error);
    throw new Error(
      `Failed to invoke Bedrock: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

/**
 * Test Bedrock connection with a simple prompt
 */
export async function testBedrockConnection(): Promise<{
  success: boolean;
  message: string;
  details?: any;
}> {
  try {
    const response = await invokeClaude('Hello! Please respond with "Connection successful" if you can read this.', {
      maxTokens: 100,
      temperature: 0.3,
    });

    return {
      success: true,
      message: 'Bedrock connection successful',
      details: {
        response: response.text,
        usage: response.usage,
      },
    };
  } catch (error) {
    return {
      success: false,
      message: `Bedrock connection failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      details: error,
    };
  }
}

/**
 * Generate League of Legends insights using Claude
 */
export async function generatePlayerInsights(
  playerData: {
    gameName: string;
    tagLine: string;
    totalMatches: number;
    winRate: number;
    averageKDA: { kills: number; deaths: number; assists: number; ratio: number };
    championStats: Record<string, any>;
    recentPerformance?: any;
  }
): Promise<string> {
  const prompt = `You are an expert League of Legends analyst. Analyze the following player data and provide personalized insights, strengths, weaknesses, and recommendations for improvement.

Player: ${playerData.gameName}#${playerData.tagLine}
Total Matches: ${playerData.totalMatches}
Win Rate: ${playerData.winRate}%
Average KDA: ${playerData.averageKDA.kills}/${playerData.averageKDA.deaths}/${playerData.averageKDA.assists} (${playerData.averageKDA.ratio} ratio)

Top Champions:
${Object.entries(playerData.championStats)
  .sort(([, a], [, b]) => (b as any).games - (a as any).games)
  .slice(0, 5)
  .map(([champion, stats]: [string, any]) =>
    `- ${champion}: ${stats.games} games, ${Math.round((stats.wins / stats.games) * 100)}% WR, ${Math.round((stats.kills + stats.assists) / stats.games * 10) / 10} avg K+A`
  )
  .join('\n')}

Provide a comprehensive analysis including:
1. Overall performance summary
2. Key strengths
3. Areas for improvement
4. Champion pool recommendations
5. Specific tips to climb

Keep the tone encouraging but honest. Format the response in a clear, readable manner.`;

  const systemPrompt = `You are a professional League of Legends coach and analyst with years of experience helping players improve. You provide actionable, specific advice based on statistics and gameplay patterns.`;

  try {
    const response = await invokeClaude(prompt, {
      systemPrompt,
      temperature: 0.7,
      maxTokens: 2048,
    });

    return response.text;
  } catch (error) {
    console.error('Error generating insights:', error);
    throw new Error('Failed to generate player insights');
  }
}

/**
 * Generate Spotify Wrapped-style Year in Review story
 * Now uses PRE-CALCULATED insights for consistency
 */
export async function generateYearInReviewStory(
  playerData: {
    gameName: string;
    tagLine: string;
    insights: {
      totalGames: number;
      winRate: number;
      totalHoursPlayed: number;
      kdaRank: string;
      topChampion: { name: string; games: number; winRate: number; kdaRatio: number };
      championPool: string;
      hiddenGem?: { name: string; winRate: number; games: number };
      playstyle: string;
      aggressionScore: number;
      longestWinStreak: number;
      longestLoseStreak: number;
      consistency: string;
      totalKills: number;
      totalDeaths: number;
      totalAssists: number;
      averageGameLength: number;
    };
    firstGameDate: string;
    lastGameDate: string;
  }
): Promise<{
  headline: string;
  persona: string;
  story: string;
}> {
  const { insights } = playerData;

  const prompt = `Generate a concise, engaging story summary for this League of Legends player's 2025 season. You MUST use these exact statistics - do NOT make up numbers.

Player: ${playerData.gameName}#${playerData.tagLine}

EXACT STATISTICS (use these numbers):
- Total Games: ${insights.totalGames}
- Win Rate: ${insights.winRate.toFixed(1)}%
- Total Hours: ${insights.totalHoursPlayed}
- KDA Rank: ${insights.kdaRank}
- Top Champion: ${insights.topChampion.name} (${insights.topChampion.games} games, ${insights.topChampion.winRate.toFixed(0)}% WR)
- Champion Pool Style: ${insights.championPool}
- Playstyle: ${insights.playstyle}
- Aggression Score: ${insights.aggressionScore}/100
- Longest Win Streak: ${insights.longestWinStreak} games
- Longest Lose Streak: ${insights.longestLoseStreak} games
- Consistency: ${insights.consistency}
- Total Kills: ${insights.totalKills}
${insights.hiddenGem ? `- Hidden Gem: ${insights.hiddenGem.name} (${insights.hiddenGem.winRate.toFixed(0)}% WR, ${insights.hiddenGem.games} games)` : ''}

Create a 2-3 paragraph narrative (second person, "You...") that:
1. References specific statistics above
2. Tells their seasonal journey
3. Is encouraging but honest
4. Feels personal and shareable

Also create:
- A catchy headline summarizing their year
- A creative persona/playstyle nickname

IMPORTANT: Respond with ONLY valid JSON. No markdown, no code blocks.

{
  "headline": "string",
  "persona": "string",
  "story": "string (2-3 paragraphs, use \\n\\n for paragraph breaks)"
}

BE CONSISTENT: Same statistics should produce similar narratives. RESPOND WITH ONLY THE JSON OBJECT.`;

  const systemPrompt = `You are a creative storyteller who turns gaming statistics into engaging narratives. You write in a fun, slightly dramatic style similar to Spotify Wrapped, making players feel proud of their journey.`;

  let rawResponse = '';
  try {
    const response = await invokeClaude(prompt, {
      systemPrompt,
      temperature: 0.3, // Lower for consistency
      maxTokens: 1500,
    });

    rawResponse = response.text;
    console.log('🤖 Raw Bedrock response:', response.text.substring(0, 200));

    // Clean up response (remove markdown code blocks if present)
    let cleaned = response.text.trim();
    if (cleaned.startsWith('```json')) {
      cleaned = cleaned.replace(/```json\n?/g, '').replace(/```\n?/g, '');
    } else if (cleaned.startsWith('```')) {
      cleaned = cleaned.replace(/```\n?/g, '');
    }

    // Parse JSON response
    const parsed = JSON.parse(cleaned);
    return parsed;
  } catch (error) {
    console.error('❌ Error generating year in review:', error);
    if (error instanceof SyntaxError) {
      console.error('❌ JSON parsing failed. Raw response was:', rawResponse);
    }
    throw new Error('Failed to generate year in review story');
  }
}