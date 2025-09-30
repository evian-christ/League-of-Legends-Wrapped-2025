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
  phase?: 'finding' | 'fetching' | 'completed';
  matchesFound?: number;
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
  lastSyncedAt?: number;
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
    label: 'Completed',
    badgeClass:
      'bg-emerald-400/10 text-emerald-200 ring-1 ring-emerald-400/40',
    glowClass: 'from-emerald-400/20 to-transparent',
  },
  running: {
    label: 'Running',
    badgeClass:
      'bg-amber-400/10 text-amber-200 ring-1 ring-amber-400/40',
    glowClass: 'from-amber-400/20 to-transparent',
  },
  failed: {
    label: 'Failed',
    badgeClass: 'bg-rose-400/10 text-rose-200 ring-1 ring-rose-400/40',
    glowClass: 'from-rose-400/20 to-transparent',
  },
  queued: {
    label: 'Queued',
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
  const [deleting, setDeleting] = useState(false);
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [insights, setInsights] = useState<{
    headline: string;
    persona: string;
    story: string;
  } | null>(null);
  const [calculatedInsights, setCalculatedInsights] = useState<any | null>(null);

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
      setError('Please enter both game name and tag.');
      return;
    }

    setLoading(true);
    setError('');
    setResult(null);
    setSyncStatus(null);
    setPollingJobId(null);
    setInsights(null);
    setCalculatedInsights(null);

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
      setError(err instanceof Error ? err.message : 'An error occurred while fetching data.');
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

  const handleGenerateInsights = async () => {
    if (!result?.user?.puuid) return;

    setLoadingInsights(true);

    try {
      const response = await fetch(`/api/insights?puuid=${result.user.puuid}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate insights');
      }

      setInsights(data.story);
      setCalculatedInsights(data.insights);
    } catch (err) {
      alert(`Failed to generate insights: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setLoadingInsights(false);
    }
  };

  const handleDeleteMatches = async () => {
    if (!result?.user?.puuid) return;

    const confirmed = window.confirm(
      `Are you sure you want to delete all match data for ${result.user.gameName}#${result.user.tagLine}?\n\nThis action cannot be undone.`
    );

    if (!confirmed) return;

    setDeleting(true);

    try {
      const response = await fetch(`/api/user-data?puuid=${result.user.puuid}`, {
        method: 'DELETE',
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to delete matches');
      }

      alert(`✅ ${data.deletedMatches} matches deleted successfully.`);

      // Refresh user data
      setResult(null);
      setSyncStatus(null);
      setPollingJobId(null);

    } catch (err) {
      alert(`❌ Delete failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setDeleting(false);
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
            Analyze your League of Legends match history from the past year
          </p>
        </header>

        <section className="mb-8 rounded-lg border border-gray-800 bg-gray-900 p-6">
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-gray-300">Game Name</label>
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
                <label className="block text-sm font-medium text-gray-300">Tag</label>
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
              {loading ? 'Loading...' : 'Search'}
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
                  {result.user.lastSyncedAt && (
                    <p className="mt-1 text-xs text-gray-500">
                      Last synced: {new Date(result.user.lastSyncedAt).toLocaleString('en-US', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </p>
                  )}
                </div>
                <div className="flex items-start gap-4">
                  <div className="text-sm">
                    <div className="text-gray-400">Saved matches</div>
                    <div className="mt-1 text-lg font-semibold text-white">
                      {result.user.totalMatches.toLocaleString('en-US')}
                    </div>
                  </div>
                  <button
                    onClick={handleDeleteMatches}
                    disabled={deleting}
                    className="mt-1 rounded border border-red-800 bg-red-950 px-3 py-1 text-xs text-red-400 hover:bg-red-900 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {deleting ? 'Deleting...' : '[DEV] Delete Data'}
                  </button>
                </div>
              </div>
            </div>

            {syncStatus && (
              <div className="rounded-lg border border-gray-800 bg-gray-900 p-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className={`inline-flex rounded px-2 py-1 text-xs font-medium ${
                      syncStatus.status === 'completed' ? 'bg-green-950 text-green-400 border border-green-900' :
                      syncStatus.status === 'running' ? 'bg-blue-950 text-blue-400 border border-blue-900' :
                      syncStatus.status === 'failed' ? 'bg-red-950 text-red-400 border border-red-900' :
                      'bg-gray-800 text-gray-400 border border-gray-700'
                    }`}>
                      {getStatusConfig(syncStatus.status).label}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-sm">
                    {syncStatus.status === 'running' && (
                      <>
                        <div className="h-4 w-4 animate-spin rounded-full border-2 border-gray-600 border-t-blue-400"></div>
                        <span>
                          <span className="font-semibold text-white">
                            {syncStatus.matchesFound || 0}
                          </span>
                          <span className="text-gray-400"> {syncStatus.matchesFound === 1 ? 'match' : 'matches'} found</span>
                        </span>
                      </>
                    )}
                    {syncStatus.status === 'completed' && (
                      <>
                        <svg className="h-4 w-4 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                        <span className="text-green-400">
                          {(syncStatus.matchesFound || 0) > 0 ? (
                            <>
                              <span className="font-semibold">{syncStatus.matchesFound}</span>
                              <span> {syncStatus.matchesFound === 1 ? 'match' : 'matches'} found</span>
                            </>
                          ) : (
                            <span>Up to date</span>
                          )}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {syncStatus.hasErrors && syncStatus.errors && (
                  <div className="mt-4 rounded-md border border-red-900 bg-red-950 p-3 text-sm text-red-400">
                    {syncStatus.errors.length} {syncStatus.errors.length === 1 ? 'error' : 'errors'} occurred
                  </div>
                )}
              </div>
            )}

            {allTimeAnalytics && !insights && (
              <div className="rounded-lg border border-gray-800 bg-gray-900 p-6">
                <div className="text-center">
                  <h3 className="text-lg font-bold text-white">Your 2025 League Story</h3>
                  <p className="mt-2 text-sm text-gray-400">
                    Generate your personalized Year in Review with AI
                  </p>
                  <button
                    onClick={handleGenerateInsights}
                    disabled={loadingInsights}
                    className="mt-4 rounded-md bg-gradient-to-r from-purple-600 to-blue-600 px-6 py-3 text-sm font-medium text-white hover:from-purple-700 hover:to-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {loadingInsights ? 'Generating Your Story...' : 'Generate My Year in Review'}
                  </button>
                </div>
              </div>
            )}

            {insights && (
              <div className="space-y-6">
                {/* Headline Card */}
                <div className="relative overflow-hidden rounded-lg border border-purple-500/20 bg-gradient-to-br from-purple-900/20 to-blue-900/20 p-8">
                  <div className="absolute right-0 top-0 h-40 w-40 bg-purple-500/10 blur-3xl"></div>
                  <div className="relative">
                    <div className="mb-2 inline-block rounded-full bg-purple-500/20 px-3 py-1 text-xs font-medium text-purple-300">
                      Your 2025 Story
                    </div>
                    <h2 className="text-3xl font-bold text-white">{insights.headline}</h2>
                    <div className="mt-3 inline-block rounded-full bg-gradient-to-r from-purple-500 to-blue-500 px-4 py-1 text-sm font-medium text-white">
                      {insights.persona}
                    </div>
                  </div>
                </div>

                {/* Story Card */}
                <div className="rounded-lg border border-gray-800 bg-gray-900 p-6">
                  <h3 className="mb-4 text-lg font-bold text-white">Your Journey</h3>
                  <p className="whitespace-pre-line text-gray-300 leading-relaxed">
                    {insights.story}
                  </p>
                </div>

                {/* Stats Grid */}
                {calculatedInsights && (
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                    <div className="rounded-lg border border-gray-800 bg-gray-900 p-4 text-center">
                      <div className="text-2xl font-bold text-white">{calculatedInsights.totalGames}</div>
                      <div className="mt-1 text-xs text-gray-400">Total Games</div>
                    </div>
                    <div className="rounded-lg border border-gray-800 bg-gray-900 p-4 text-center">
                      <div className="text-2xl font-bold text-white">{calculatedInsights.winRate.toFixed(1)}%</div>
                      <div className="mt-1 text-xs text-gray-400">Win Rate</div>
                    </div>
                    <div className="rounded-lg border border-gray-800 bg-gray-900 p-4 text-center">
                      <div className="text-2xl font-bold text-white">{calculatedInsights.totalHoursPlayed}h</div>
                      <div className="mt-1 text-xs text-gray-400">Hours Played</div>
                    </div>
                    <div className="rounded-lg border border-gray-800 bg-gray-900 p-4 text-center">
                      <div className="text-2xl font-bold text-purple-400">{calculatedInsights.kdaRank}</div>
                      <div className="mt-1 text-xs text-gray-400">KDA Rank</div>
                    </div>
                  </div>
                )}

                {/* Champion & Playstyle */}
                {calculatedInsights && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="rounded-lg border border-gray-800 bg-gray-900 p-6">
                      <h3 className="mb-4 text-sm font-bold text-gray-400">Your Main</h3>
                      <div className="text-2xl font-bold text-white">{calculatedInsights.topChampion.name}</div>
                      <div className="mt-2 flex gap-4 text-sm">
                        <div>
                          <span className="text-gray-400">{calculatedInsights.topChampion.games}</span>
                          <span className="text-gray-500"> games</span>
                        </div>
                        <div>
                          <span className={`font-semibold ${
                            calculatedInsights.topChampion.winRate >= 55 ? 'text-green-400' :
                            calculatedInsights.topChampion.winRate >= 50 ? 'text-blue-400' : 'text-red-400'
                          }`}>{calculatedInsights.topChampion.winRate.toFixed(0)}%</span>
                          <span className="text-gray-500"> WR</span>
                        </div>
                      </div>
                      <div className="mt-3 inline-block rounded-full bg-purple-500/20 px-3 py-1 text-xs text-purple-300">
                        {calculatedInsights.championPool}
                      </div>
                    </div>

                    <div className="rounded-lg border border-gray-800 bg-gray-900 p-6">
                      <h3 className="mb-4 text-sm font-bold text-gray-400">Your Playstyle</h3>
                      <div className="text-2xl font-bold text-white">{calculatedInsights.playstyle}</div>
                      <div className="mt-3 flex items-center gap-2">
                        <div className="flex-1">
                          <div className="h-2 w-full overflow-hidden rounded-full bg-gray-800">
                            <div
                              className="h-full bg-gradient-to-r from-blue-500 to-red-500"
                              style={{ width: `${calculatedInsights.aggressionScore}%` }}
                            />
                          </div>
                        </div>
                        <span className="text-xs text-gray-400">{calculatedInsights.aggressionScore}/100</span>
                      </div>
                      <div className="mt-1 text-xs text-gray-500">Aggression Score</div>
                      <div className="mt-3 inline-block rounded-full bg-blue-500/20 px-3 py-1 text-xs text-blue-300">
                        {calculatedInsights.consistency}
                      </div>
                    </div>
                  </div>
                )}

                {/* Streaks */}
                {calculatedInsights && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="rounded-lg border border-green-800/50 bg-green-900/20 p-6">
                      <h3 className="mb-2 text-sm font-bold text-green-400">Best Streak</h3>
                      <div className="text-4xl font-bold text-green-300">{calculatedInsights.longestWinStreak}</div>
                      <div className="mt-1 text-sm text-green-400/70">consecutive wins</div>
                    </div>
                    <div className="rounded-lg border border-red-800/50 bg-red-900/20 p-6">
                      <h3 className="mb-2 text-sm font-bold text-red-400">Worst Streak</h3>
                      <div className="text-4xl font-bold text-red-300">{calculatedInsights.longestLoseStreak}</div>
                      <div className="mt-1 text-sm text-red-400/70">consecutive losses</div>
                    </div>
                  </div>
                )}

                {/* Hidden Gem */}
                {calculatedInsights?.hiddenGem && (
                  <div className="rounded-lg border border-yellow-800/50 bg-yellow-900/20 p-6">
                    <h3 className="mb-2 text-sm font-bold text-yellow-400">✨ Hidden Gem</h3>
                    <div className="text-2xl font-bold text-yellow-300">{calculatedInsights.hiddenGem.name}</div>
                    <div className="mt-2 text-sm text-yellow-400/70">
                      {calculatedInsights.hiddenGem.winRate.toFixed(0)}% win rate across {calculatedInsights.hiddenGem.games} games
                    </div>
                    <div className="mt-2 text-xs text-gray-400">Consider playing more!</div>
                  </div>
                )}

                {/* Generate Again Button */}
                <div className="text-center">
                  <button
                    onClick={() => {
                      setInsights(null);
                      handleGenerateInsights();
                    }}
                    disabled={loadingInsights}
                    className="rounded-md bg-gray-800 px-4 py-2 text-sm text-gray-300 hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Generate New Story
                  </button>
                </div>
              </div>
            )}

            {allTimeAnalytics && (
              <div className="rounded-lg border border-gray-800 bg-gray-900 p-6">
                <h3 className="text-lg font-bold text-white">Statistics</h3>
                <p className="mt-1 text-sm text-gray-400">
                  Total {allTimeAnalytics.totalMatches.toLocaleString('en-US')} games
                </p>

                <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <div>
                    <div className="text-sm text-gray-400">Win Rate</div>
                    <div className="mt-1 text-2xl font-bold text-white">
                      {Math.round(allTimeAnalytics.winRate)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-sm text-gray-400">Avg KDA</div>
                    <div className="mt-1 text-lg font-semibold text-white">
                      {allTimeAnalytics.averageKDA.kills}/
                      {allTimeAnalytics.averageKDA.deaths}/
                      {allTimeAnalytics.averageKDA.assists}
                    </div>
                  </div>
                  <div>
                    <div className="text-sm text-gray-400">KDA Ratio</div>
                    <div className="mt-1 text-2xl font-bold text-white">
                      {allTimeAnalytics.averageKDA.ratio}
                    </div>
                  </div>
                  <div>
                    <div className="text-sm text-gray-400">Period</div>
                    <div className="mt-1 text-xs text-gray-300">
                      {new Date(allTimeAnalytics.firstGameDate).toLocaleDateString('en-US')} –{' '}
                      {new Date(allTimeAnalytics.lastGameDate).toLocaleDateString('en-US')}
                    </div>
                  </div>
                </div>

                {!!featuredChampions.length && (
                  <div className="mt-6">
                    <h4 className="font-semibold text-white">Most Played Champions</h4>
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
                                <span className="text-gray-400">Games: </span>
                                <span className="font-semibold text-white">
                                  {championStats.games}
                                </span>
                              </div>
                              <div>
                                <span className="text-gray-400">Win Rate: </span>
                                <span className={`font-semibold ${
                                  winRate >= 55 ? 'text-green-400' :
                                  winRate >= 50 ? 'text-blue-400' : 'text-red-400'
                                }`}>
                                  {winRate}%
                                </span>
                              </div>
                              <div>
                                <span className="text-gray-400">Avg K+A: </span>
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
