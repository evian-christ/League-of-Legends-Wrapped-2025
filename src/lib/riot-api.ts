import { AccountDto, SummonerDto, MatchDto } from '@/types/riot';

const RIOT_API_KEY = process.env.RIOT_API_KEY;
const RIOT_API_BASE_URL = 'https://europe.api.riotgames.com';
const RIOT_API_EUW_URL = 'https://euw1.api.riotgames.com';

if (!RIOT_API_KEY) {
  throw new Error('RIOT_API_KEY is not defined in environment variables');
}

class RiotApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public response?: any
  ) {
    super(message);
    this.name = 'RiotApiError';
  }
}

async function makeRequest<T>(url: string, retries: number = 3): Promise<T> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    console.log(`🔄 API Request attempt ${attempt + 1}: ${url.split('/').slice(-2).join('/')}`);

    const response = await fetch(url, {
      headers: {
        'X-Riot-Token': RIOT_API_KEY!,
        'Content-Type': 'application/json',
      },
    });

    // Log rate limit headers for debugging
    const rateLimitType = response.headers.get('X-Rate-Limit-Type');
    const rateLimitCount = response.headers.get('X-Rate-Limit-Count');
    const retryAfter = response.headers.get('Retry-After');

    console.log(`📊 Rate Limit Info:`, {
      status: response.status,
      rateLimitType,
      rateLimitCount,
      retryAfter,
    });

    if (response.ok) {
      console.log(`✅ Request successful`);
      return response.json();
    }

    const errorData = await response.text();

    // Handle rate limiting with exponential backoff
    if (response.status === 429) {
      const delaySeconds = retryAfter ? parseInt(retryAfter) : Math.pow(2, attempt) + 2;

      console.log(`⏳ Rate limited. Rate limit info:`, errorData);
      console.log(`⏳ Waiting ${delaySeconds} seconds before retry ${attempt + 1}/${retries + 1}`);

      if (attempt < retries) {
        await new Promise(resolve => setTimeout(resolve, delaySeconds * 1000));
        continue;
      }
    }

    // For other errors or final retry attempt, throw error
    throw new RiotApiError(
      `Riot API request failed: ${response.status} ${response.statusText}`,
      response.status,
      errorData
    );
  }

  throw new RiotApiError('Max retries exceeded', 500, 'Internal error');
}

export class RiotApi {
  // Get account by Riot ID (gameName#tagLine)
  static async getAccountByRiotId(gameName: string, tagLine: string): Promise<AccountDto> {
    const url = `${RIOT_API_BASE_URL}/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`;
    return makeRequest<AccountDto>(url);
  }

  // Get summoner by puuid (for EUW server)
  static async getSummonerByPuuid(puuid: string): Promise<SummonerDto> {
    const url = `${RIOT_API_EUW_URL}/lol/summoner/v4/summoners/by-puuid/${puuid}`;
    return makeRequest<SummonerDto>(url);
  }

  // Get match IDs by puuid
  static async getMatchIdsByPuuid(
    puuid: string,
    options: {
      start?: number;
      count?: number;
      startTime?: number;
      endTime?: number;
      queue?: number;
      type?: string;
    } = {}
  ): Promise<string[]> {
    const params = new URLSearchParams();

    if (options.start !== undefined) params.append('start', options.start.toString());
    if (options.count !== undefined) params.append('count', options.count.toString());
    if (options.startTime !== undefined) params.append('startTime', options.startTime.toString());
    if (options.endTime !== undefined) params.append('endTime', options.endTime.toString());
    if (options.queue !== undefined) params.append('queue', options.queue.toString());
    if (options.type !== undefined) params.append('type', options.type);

    const queryString = params.toString();
    const url = `${RIOT_API_BASE_URL}/lol/match/v5/matches/by-puuid/${puuid}/ids${queryString ? `?${queryString}` : ''}`;

    return makeRequest<string[]>(url);
  }

  // Get match by match ID
  static async getMatchById(matchId: string): Promise<MatchDto> {
    const url = `${RIOT_API_BASE_URL}/lol/match/v5/matches/${matchId}`;
    return makeRequest<MatchDto>(url);
  }

  // Helper: Get all season 15 solo ranked matches
  static async getAllSeason15Matches(
    puuid: string,
    onProgress?: (current: number, total: number, match: MatchDto) => Promise<void>,
    startTime?: number // Timestamp to start from (for incremental sync)
  ): Promise<MatchDto[]> {
    const matches: MatchDto[] = [];
    let start = 0;
    const batchSize = 100; // Riot API max per request
    let foundPreSeason15 = false;
    let estimatedTotal = 0;

    console.log('🔍 Starting to fetch all Season 15 solo ranked matches...');
    if (startTime) {
      console.log(`📅 Filtering matches since: ${new Date(startTime).toISOString()}`);
    }

    while (!foundPreSeason15) {
      // Get match IDs in batches
      const matchIds = await this.getMatchIdsByPuuid(puuid, {
        start,
        count: batchSize,
        queue: 420, // 420 = Solo Ranked
        startTime // Only get matches after this timestamp
      });

      if (matchIds.length === 0) {
        console.log('✅ No more matches to fetch');
        break;
      }

      // Update estimated total (we'll adjust this as we find season 15 matches)
      if (estimatedTotal === 0 && matchIds.length === batchSize) {
        estimatedTotal = 200; // Initial estimate
      }

      console.log(`📦 Processing batch starting at ${start}, got ${matchIds.length} match IDs`);

      // Process each match
      for (const matchId of matchIds) {
        try {
          const match = await this.getMatchById(matchId);

          // Filter for season 15 (gameVersion 15.1 or higher)
          const version = match.info.gameVersion;
          const majorVersion = parseInt(version.split('.')[0]);
          const minorVersion = parseInt(version.split('.')[1]);

          // Check if we've reached pre-season 15
          if (majorVersion < 15 || (majorVersion === 15 && minorVersion < 1)) {
            console.log(`🛑 Found pre-season 15 match (${version}), stopping...`);
            foundPreSeason15 = true;
            break;
          }

          // Only include matches from season 15.1+
          if (majorVersion >= 15 && minorVersion >= 1) {
            matches.push(match);
            console.log(`✅ Added match ${matches.length}: ${matchId} (${version})`);

            // Call progress callback
            if (onProgress) {
              await onProgress(matches.length, estimatedTotal, match);
            }
          }

          // Conservative delay between requests
          await new Promise(resolve => setTimeout(resolve, 1200));
        } catch (error) {
          console.error(`❌ Failed to fetch match ${matchId}:`, error);
          // Continue with other matches instead of failing completely
        }
      }

      // Move to next batch
      start += batchSize;

      // Safety check: don't fetch more than 1000 matches to avoid excessive API calls
      if (start >= 1000) {
        console.log('⚠️ Reached 1000 match limit, stopping...');
        break;
      }
    }

    console.log(`🎯 Total Season 15 matches found: ${matches.length}`);
    return matches;
  }

  // Helper: Get recent matches with full data (kept for backwards compatibility)
  static async getRecentMatchesWithData(
    puuid: string,
    count: number = 20,
    startTime?: number
  ): Promise<MatchDto[]> {
    // For now, just use the new method
    return this.getAllSeason15Matches(puuid, undefined, startTime);
  }
}