import { AccountDto, SummonerDto, MatchDto } from '@/types/riot';

const RIOT_API_KEY = process.env.RIOT_API_KEY;
const RIOT_API_BASE_URL = 'https://asia.api.riotgames.com';
const RIOT_API_KR_URL = 'https://kr.api.riotgames.com';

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

async function makeRequest<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: {
      'X-Riot-Token': RIOT_API_KEY!,
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    const errorData = await response.text();
    throw new RiotApiError(
      `Riot API request failed: ${response.status} ${response.statusText}`,
      response.status,
      errorData
    );
  }

  return response.json();
}

export class RiotApi {
  // Get account by Riot ID (gameName#tagLine)
  static async getAccountByRiotId(gameName: string, tagLine: string): Promise<AccountDto> {
    const url = `${RIOT_API_BASE_URL}/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`;
    return makeRequest<AccountDto>(url);
  }

  // Get summoner by puuid (for Korea server)
  static async getSummonerByPuuid(puuid: string): Promise<SummonerDto> {
    const url = `${RIOT_API_KR_URL}/lol/summoner/v4/summoners/by-puuid/${puuid}`;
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

    const matches = await Promise.all(
      matchIds.map(matchId => this.getMatchById(matchId))
    );

    return matches;
  }
}