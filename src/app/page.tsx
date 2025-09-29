'use client';

import { useState } from 'react';

export default function Home() {
  const [gameName, setGameName] = useState('');
  const [tagLine, setTagLine] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');

  const handleSearch = async () => {
    if (!gameName || !tagLine) {
      setError('게임 이름과 태그를 모두 입력해주세요.');
      return;
    }

    setLoading(true);
    setError('');
    setResult(null);

    try {
      const response = await fetch(`/api/summoner?gameName=${encodeURIComponent(gameName)}&tagLine=${encodeURIComponent(tagLine)}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Unknown error');
      }

      setResult(data);

      // If successful, also fetch recent matches
      if (data.account?.puuid) {
        const matchesResponse = await fetch(`/api/matches?puuid=${data.account.puuid}&count=10`);
        const matchesData = await matchesResponse.json();

        if (matchesResponse.ok) {
          setResult((prev: any) => ({ ...prev, matches: matchesData }));
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-riot-blue to-riot-light-blue p-8">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-6xl font-bold text-white mb-8">
            Rift <span className="text-riot-gold">Rewind</span>
          </h1>
          <p className="text-xl text-gray-300 max-w-2xl mx-auto">
            Riot League of Legends 1년치 매치 데이터를 분석하여
            개인화된 연말 리포트와 인사이트를 제공합니다.
          </p>
        </div>

        {/* Search Form */}
        <div className="bg-white/10 backdrop-blur-sm rounded-lg p-8 mb-8">
          <div className="flex flex-col sm:flex-row gap-4 mb-6">
            <input
              type="text"
              placeholder="게임 이름 (예: Faker)"
              value={gameName}
              onChange={(e) => setGameName(e.target.value)}
              className="flex-1 px-4 py-3 rounded-lg bg-white/20 text-white placeholder-gray-300 border border-white/20 focus:border-riot-gold focus:outline-none"
            />
            <input
              type="text"
              placeholder="태그 (예: KR1)"
              value={tagLine}
              onChange={(e) => setTagLine(e.target.value)}
              className="flex-1 px-4 py-3 rounded-lg bg-white/20 text-white placeholder-gray-300 border border-white/20 focus:border-riot-gold focus:outline-none"
            />
            <button
              onClick={handleSearch}
              disabled={loading}
              className="bg-riot-gold hover:bg-yellow-500 text-black font-bold py-3 px-6 rounded-lg transition-colors disabled:opacity-50"
            >
              {loading ? '검색 중...' : '검색하기'}
            </button>
          </div>

          {error && (
            <div className="bg-red-500/20 border border-red-500/50 rounded-lg p-4 text-red-200 mb-4">
              {error}
            </div>
          )}
        </div>

        {/* Results */}
        {result && (
          <div className="bg-white/10 backdrop-blur-sm rounded-lg p-8">
            <h2 className="text-2xl font-bold text-white mb-6">검색 결과</h2>

            {/* Summoner Info */}
            <div className="bg-white/10 rounded-lg p-6 mb-6">
              <h3 className="text-xl font-semibold text-riot-gold mb-4">소환사 정보</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-white">
                <p><strong>이름:</strong> {result.account.gameName}#{result.account.tagLine}</p>
                <p><strong>레벨:</strong> {result.summoner.summonerLevel}</p>
                <p><strong>PUUID:</strong> <span className="text-xs break-all">{result.account.puuid}</span></p>
              </div>
            </div>

            {/* Match Summary */}
            {result.matches && (
              <div className="bg-white/10 rounded-lg p-6">
                <h3 className="text-xl font-semibold text-riot-gold mb-4">최근 경기 요약</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-white mb-6">
                  <div className="text-center">
                    <div className="text-2xl font-bold">{result.matches.summary.totalMatches}</div>
                    <div className="text-gray-300">총 경기</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-green-400">
                      {result.matches.summary.winRate}%
                    </div>
                    <div className="text-gray-300">승률</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold">
                      {result.matches.summary.averageKDA.kills}/
                      {result.matches.summary.averageKDA.deaths}/
                      {result.matches.summary.averageKDA.assists}
                    </div>
                    <div className="text-gray-300">평균 KDA</div>
                  </div>
                </div>

                {result.matches.summary.mostPlayedChampion && (
                  <div className="text-white">
                    <strong>최다 플레이 챔피언:</strong> {result.matches.summary.mostPlayedChampion.name}
                    ({result.matches.summary.mostPlayedChampion.games}경기)
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}