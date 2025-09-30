'use client';

import { KeyboardEvent, useEffect, useState } from 'react';

type ChampionStats = {
  games: number;
  wins: number;
  kills: number;
  assists: number;
  [key: string]: number | undefined;
};

type AnalyticsSnapshot = {
  totalMatches: number;
  winRate: number;
  averageKDA: {
    kills: number;
    deaths: number;
    assists: number;
    ratio: number;
  };
  firstGameDate: string;
  lastGameDate: string;
  updatedAt: string;
  championStats: Record<string, ChampionStats>;
  [key: string]: unknown;
};

type SyncProgress = {
  processed?: number;
  totalExpected?: number;
  percentage?: number;
};

type SyncStatus = {
  status: 'queued' | 'running' | 'completed' | 'failed' | string;
  jobType?: 'initial-sync' | 'update' | string;
  progress?: SyncProgress;
  timing?: {
    duration: number;
  };
  hasErrors?: boolean;
  errors?: Array<{ message?: string } | string>;
};

type SyncJob = SyncStatus & {
  jobId?: string;
};

type UserProfile = {
  puuid: string;
  gameName: string;
  tagLine: string;
  region: string;
  summonerLevel: number;
  totalMatches: number;
  lastUpdated?: string;
  isNewUser?: boolean;
};

type UserResponse = {
  user: UserProfile;
  analytics?: Record<string, AnalyticsSnapshot>;
  syncJob?: SyncJob;
  syncJobs?: unknown;
};

type StatusConfig = {
  label: string;
  badgeClass: string;
  glowClass: string;
};

const STATUS_CONFIG: Record<string, StatusConfig> = {
  completed: {
    label: '완료',
    badgeClass:
      'bg-emerald-400/10 text-emerald-200 ring-1 ring-emerald-400/40',
    glowClass: 'from-emerald-400/20 to-transparent',
  },
  running: {
    label: '진행 중',
    badgeClass:
      'bg-amber-400/10 text-amber-200 ring-1 ring-amber-400/40',
    glowClass: 'from-amber-400/20 to-transparent',
  },
  failed: {
    label: '실패',
    badgeClass: 'bg-rose-400/10 text-rose-200 ring-1 ring-rose-400/40',
    glowClass: 'from-rose-400/20 to-transparent',
  },
  queued: {
    label: '대기 중',
    badgeClass: 'bg-sky-400/10 text-sky-200 ring-1 ring-sky-400/30',
    glowClass: 'from-sky-400/15 to-transparent',
  },
};

const getStatusConfig = (status?: string): StatusConfig =>
  STATUS_CONFIG[status ?? ''] ?? STATUS_CONFIG.queued;

export default function Home() {
  const [gameName, setGameName] = useState('');
  const [tagLine, setTagLine] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<UserResponse | null>(null);
  const [error, setError] = useState('');
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);
  const [pollingJobId, setPollingJobId] = useState<string | null>(null);

  const allTimeAnalytics = result?.analytics?.['all-time'];
  const featuredChampions = allTimeAnalytics
    ? Object.entries(allTimeAnalytics.championStats)
        .sort(([, a], [, b]) => (b as ChampionStats).games - (a as ChampionStats).games)
        .slice(0, 6)
    : [];

  useEffect(() => {
    if (!pollingJobId || !result?.user?.puuid) return;

    const pollInterval = setInterval(async () => {
      try {
        const response = await fetch(
          `/api/sync-status?puuid=${result.user.puuid}&jobId=${pollingJobId}`
        );
        const status: SyncStatus = await response.json();

        if (response.ok) {
          setSyncStatus(status);

          if (status.status === 'completed' || status.status === 'failed') {
            setPollingJobId(null);

            if (status.status === 'completed') {
              fetchUserData(result.user.puuid);
            }
          }
        }
      } catch (err) {
        console.error('Error polling sync status:', err);
      }
    }, 2000);

    return () => clearInterval(pollInterval);
  }, [pollingJobId, result?.user?.puuid]);

  const fetchUserData = async (puuid: string) => {
    try {
      const response = await fetch(`/api/user-data?puuid=${puuid}`);
      const userData: Partial<UserResponse> = await response.json();

      if (response.ok) {
        setResult((prev) =>
          prev
            ? {
                ...prev,
                analytics: userData.analytics ?? prev.analytics,
                syncJobs: userData.syncJobs ?? prev.syncJobs,
              }
            : prev
        );
      }
    } catch (err) {
      console.error('Error fetching user data:', err);
    }
  };

  const handleSearch = async () => {
    if (!gameName || !tagLine) {
      setError('게임 이름과 태그를 모두 입력해주세요.');
      return;
    }

    setLoading(true);
    setError('');
    setResult(null);
    setSyncStatus(null);
    setPollingJobId(null);

    try {
      const response = await fetch('/api/user-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gameName,
          tagLine,
          region: 'EUW',
        }),
      });

      const data: UserResponse = await response.json();

      if (!response.ok) {
        throw new Error((data as { error?: string })?.error || 'Unknown error');
      }

      setResult(data);

      if (data.syncJob?.jobId) {
        setPollingJobId(data.syncJob.jobId);
        setSyncStatus(data.syncJob);
      }

      if (!data.user.isNewUser) {
        fetchUserData(data.user.puuid);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '데이터 요청 중 문제가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      handleSearch();
    }
  };

  return (
    <main className="min-h-screen bg-gray-950 text-gray-100">
      <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
        <header className="mb-12">
          <h1 className="text-3xl font-bold text-white sm:text-4xl">
            Rift Rewind
          </h1>
          <p className="mt-2 text-gray-400">
            최근 1년간의 리그 오브 레전드 전적을 분석합니다
          </p>
        </header>

        <section className="mb-8 rounded-lg border border-gray-800 bg-gray-900 p-6">
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-gray-300">게임 이름</label>
                <input
                  type="text"
                  placeholder="Hide on bush"
                  value={gameName}
                  onChange={(event) => setGameName(event.target.value)}
                  onKeyDown={handleKeyDown}
                  className="mt-1 w-full rounded-md border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white placeholder:text-gray-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300">태그</label>
                <input
                  type="text"
                  placeholder="KR1"
                  value={tagLine}
                  onChange={(event) => setTagLine(event.target.value)}
                  onKeyDown={handleKeyDown}
                  className="mt-1 w-full rounded-md border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white placeholder:text-gray-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>

            <button
              onClick={handleSearch}
              disabled={loading}
              className="w-full rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {loading ? '로딩 중...' : '검색'}
            </button>
          </div>

          {error && (
            <div className="mt-4 rounded-md border border-red-900 bg-red-950 p-3 text-sm text-red-400">
              {error}
            </div>
          )}
        </section>

        {result && (
          <section className="space-y-6">
            <div className="rounded-lg border border-gray-800 bg-gray-900 p-6">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-xl font-bold text-white">
                    {result.user.gameName}
                    <span className="ml-1 text-gray-500">#{result.user.tagLine}</span>
                  </h2>
                  <p className="mt-1 text-sm text-gray-400">
                    {result.user.region} · Level {result.user.summonerLevel}
                  </p>
                </div>
                <div className="flex gap-4 text-sm">
                  <div>
                    <div className="text-gray-400">저장된 경기</div>
                    <div className="mt-1 text-lg font-semibold text-white">
                      {result.user.totalMatches.toLocaleString('ko-KR')}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {syncStatus && (
              <div className="rounded-lg border border-gray-800 bg-gray-900 p-6">
                <div className="flex items-center gap-3">
                  <span className={`inline-flex rounded px-2 py-1 text-xs font-medium ${
                    syncStatus.status === 'completed' ? 'bg-green-950 text-green-400 border border-green-900' :
                    syncStatus.status === 'running' ? 'bg-blue-950 text-blue-400 border border-blue-900' :
                    syncStatus.status === 'failed' ? 'bg-red-950 text-red-400 border border-red-900' :
                    'bg-gray-800 text-gray-400 border border-gray-700'
                  }`}>
                    {getStatusConfig(syncStatus.status).label}
                  </span>
                  <span className="text-sm text-gray-400">
                    {syncStatus.jobType === 'initial-sync' ? '초기 동기화' : '업데이트'}
                  </span>
                </div>

                {syncStatus.progress?.totalExpected && syncStatus.progress.totalExpected > 0 && (
                  <div className="mt-4 space-y-2">
                    <div className="flex justify-between text-sm text-gray-400">
                      <span>
                        {syncStatus.progress.processed ?? 0} / {syncStatus.progress.totalExpected ?? 0}
                      </span>
                      <span>{Math.round(syncStatus.progress.percentage ?? 0)}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-gray-800">
                      <div
                        className="h-full rounded-full bg-blue-600 transition-all"
                        style={{ width: `${Math.min(100, Math.round(syncStatus.progress.percentage ?? 0))}%` }}
                      />
                    </div>
                  </div>
                )}

                {syncStatus.timing?.duration !== undefined && (
                  <p className="mt-2 text-sm text-gray-400">
                    소요 시간: {Math.floor(syncStatus.timing.duration / 60)}분 {syncStatus.timing.duration % 60}초
                  </p>
                )}

                {syncStatus.hasErrors && syncStatus.errors && (
                  <div className="mt-4 rounded-md border border-red-900 bg-red-950 p-3 text-sm text-red-400">
                    오류 {syncStatus.errors.length}개 발생
                  </div>
                )}
              </div>
            )}

            {allTimeAnalytics && (
              <div className="rounded-lg border border-gray-800 bg-gray-900 p-6">
                <h3 className="text-lg font-bold text-white">통계</h3>
                <p className="mt-1 text-sm text-gray-400">
                  총 {allTimeAnalytics.totalMatches.toLocaleString('ko-KR')}경기
                </p>

                <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <div>
                    <div className="text-sm text-gray-400">승률</div>
                    <div className="mt-1 text-2xl font-bold text-white">
                      {Math.round(allTimeAnalytics.winRate)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-sm text-gray-400">평균 KDA</div>
                    <div className="mt-1 text-lg font-semibold text-white">
                      {allTimeAnalytics.averageKDA.kills}/
                      {allTimeAnalytics.averageKDA.deaths}/
                      {allTimeAnalytics.averageKDA.assists}
                    </div>
                  </div>
                  <div>
                    <div className="text-sm text-gray-400">KDA 비율</div>
                    <div className="mt-1 text-2xl font-bold text-white">
                      {allTimeAnalytics.averageKDA.ratio}
                    </div>
                  </div>
                  <div>
                    <div className="text-sm text-gray-400">기간</div>
                    <div className="mt-1 text-xs text-gray-300">
                      {new Date(allTimeAnalytics.firstGameDate).toLocaleDateString('ko-KR')} –{' '}
                      {new Date(allTimeAnalytics.lastGameDate).toLocaleDateString('ko-KR')}
                    </div>
                  </div>
                </div>

                {!!featuredChampions.length && (
                  <div className="mt-6">
                    <h4 className="font-semibold text-white">가장 많이 플레이한 챔피언</h4>
                    <div className="mt-4 space-y-2">
                      {featuredChampions.map(([champion, stats]) => {
                        const championStats = stats as ChampionStats;
                        const winRate = championStats.games
                          ? Math.round((championStats.wins / championStats.games) * 100)
                          : 0;

                        return (
                          <div
                            key={champion}
                            className="flex items-center justify-between rounded-md border border-gray-800 bg-gray-800/50 p-3"
                          >
                            <div className="font-medium text-white">{champion}</div>
                            <div className="flex gap-6 text-sm">
                              <div>
                                <span className="text-gray-400">경기: </span>
                                <span className="font-semibold text-white">
                                  {championStats.games}
                                </span>
                              </div>
                              <div>
                                <span className="text-gray-400">승률: </span>
                                <span className={`font-semibold ${
                                  winRate >= 55 ? 'text-green-400' :
                                  winRate >= 50 ? 'text-blue-400' : 'text-red-400'
                                }`}>
                                  {winRate}%
                                </span>
                              </div>
                              <div>
                                <span className="text-gray-400">평균 K+A: </span>
                                <span className="font-semibold text-white">
                                  {championStats.games
                                    ? Math.round(
                                        ((championStats.kills ?? 0) + (championStats.assists ?? 0)) /
                                          championStats.games *
                                          10
                                      ) / 10
                                    : 0}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
