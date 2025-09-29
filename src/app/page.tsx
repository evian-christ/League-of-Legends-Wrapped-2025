export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-24 bg-gradient-to-br from-riot-blue to-riot-light-blue">
      <div className="text-center">
        <h1 className="text-6xl font-bold text-white mb-8">
          Rift <span className="text-riot-gold">Rewind</span>
        </h1>
        <p className="text-xl text-gray-300 max-w-2xl">
          Riot League of Legends 1년치 매치 데이터를 분석하여
          개인화된 연말 리포트와 인사이트를 제공합니다.
        </p>
        <div className="mt-8">
          <button className="bg-riot-gold hover:bg-yellow-500 text-black font-bold py-3 px-6 rounded-lg transition-colors">
            소환사 검색하기
          </button>
        </div>
      </div>
    </main>
  )
}