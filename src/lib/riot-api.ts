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

  // Helper: Get recent matches with full data
  static async getRecentMatchesWithData(
    puuid: string,
    count: number = 20
  ): Promise<MatchDto[]> {
    const matchIds = await this.getMatchIdsByPuuid(puuid, { count });

    const matches: MatchDto[] = [];

    // Process matches one by one to avoid rate limiting
    for (const matchId of matchIds) {
      try {
        const match = await this.getMatchById(matchId);
        matches.push(match);

        // Conservative delay between requests (well under 20/sec limit)
        if (matches.length < matchIds.length) {
          await new Promise(resolve => setTimeout(resolve, 1200)); // ~1.2 seconds = max 1 request per second
        }
      } catch (error) {
        console.error(`Failed to fetch match ${matchId}:`, error);
        // Continue with other matches instead of failing completely
      }
    }

    return matches;
  }
}