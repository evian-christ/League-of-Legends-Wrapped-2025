# Rift Rewind Hackathon - Project Notes

## 🎯 Hackathon 목표

**대회**: Rift Rewind Hackathon (AWS + Riot Games)
**마감**: 2025년 11월 10일
**상금**: 1등 $10,000 + World Finals 티켓

### 핵심 요구사항
- AWS AI 서비스와 League API를 사용한 AI 에이전트
- 리그 오브 레전드 플레이어를 위한 **개인 맞춤 연말 인사이트** 제공
- **전체 연도 매치 히스토리** 데이터 사용
- op.gg 같은 기존 통계 툴을 넘어서야 함

### 심사 기준
1. 인사이트 퀄리티 (Insight Quality)
2. 기술적 구현 (Technical Execution)
3. 창의성 & UX (Creativity & UX)
4. AWS 통합 (AWS Integration)
5. 독창성 & 분위기 (Unique & Vibes)

### 제출물
- [ ] 퍼블릭 앱 URL
- [ ] 오픈소스 코드 (MIT/Apache 2.0)
- [ ] 3분 데모 비디오
- [ ] 사용한 AWS AI 서비스 설명

---

## 🎮 프로젝트 방향

### 웹사이트 컨셉
**"2025 시즌 15 솔로랭크 여정"**

- **대상 데이터**: 시즌 15 (2025년) 솔로랭크만
- **이유**:
  - 더 의미있는 데이터 (일관된 경쟁 환경)
  - 명확한 실력 성장 추적
  - 집중된 분석 가능 ("랭크 여정")
  - 요구사항에 어긋나지 않음 (특정 모드 제한 없음)

### 필터링 조건
```javascript
// 시즌 15 (2025년)
gameVersion.startsWith("15.")

// 솔로랭크
queueId === 420
```

---

## 📊 시즌 & 버전 정보

### 리그 오브 레전드 시즌 15 (2025년)

#### 패치 버전 표기법 (2가지)
1. **유저 표기**: `25.S1.2`
   - 25 = 2025년
   - S1 = 시즌 1 (1년에 3시즌 체계)
   - 2 = 해당 시즌의 두 번째 패치

2. **API/내부 표기**: `15.2`
   - 15 = 시즌 15
   - 2 = 두 번째 패치

**예시**: Patch 25.S1.2 = Patch 15.2 (같은 패치)

#### Riot API gameVersion 필드
- Match-V5 API의 `gameVersion` 필드 형식: `"15.1.xxx.xxxx"` (추정)
- 시즌 15 데이터는 `15.`로 시작
- 2024년 데이터는 `14.`로 시작

#### 주요 패치 일정
- Patch 15.1 (25.S1.1) - 2025년 1월 9일 출시 (시즌 15 시작)
- Patch 15.2 (25.S1.2)
- ...

---

## 🏗️ 현재 구현 상태

### ✅ 완료된 기능
- Riot API 통합 (소환사 조회, 매치 데이터)
- AWS DynamoDB 설정 및 데이터 저장
- 데이터 동기화 서비스 (초기/증분 동기화)
- 사용자 프로필 및 통계 관리
- 미니멀 다크모드 UI

### 📦 저장하는 데이터

#### 매치 데이터 (`MatchRecord`)
- 게임 메타: `gameCreation`, `gameDuration`, `gameMode`, `gameType`, `gameVersion`, `queueId`, `platformId`
- 플레이어 통계: K/D/A, 챔피언, 골드, 데미지, CS, 승패, 아이템, 레인, 역할

#### 분석 데이터 (`MatchAnalyticsRecord`)
- `all-time`: 전체 기간 통계
- `monthly-YYYY-MM`: 월별 통계
- `yearly-YYYY`: 연도별 통계
- 각 통계: 총 경기수, 승률, 평균 KDA, 챔피언별 통계, 기간 정보

### ⚠️ 현재 제한사항
- 초기 동기화: 5경기만 (테스트용)
- 증분 업데이트: 3경기만
- 모든 큐 타입 포함 (필터링 없음)

---

## 🚀 다음 단계

### 1. 데이터 수집 개선 (우선순위 높음)
- [ ] 시즌 15 (2025년) 전체 데이터 수집으로 변경
- [ ] 솔로랭크 (queueId = 420) 필터링 추가
- [ ] `gameVersion` 15.x 필터링 추가
- [ ] Rate limit 처리 강화
- [ ] 초기 동기화 경기 수 증가 (5 → 전체)

### 2. AWS Bedrock AI 인사이트 (핵심!)
- [ ] AWS Bedrock Claude 통합
- [ ] 플레이 스타일 분석
- [ ] 챔피언별 추천 전략
- [ ] 자연어 연말 요약 생성
- [ ] 재미있고 공유 가능한 인사이트

### 3. UI/UX 개선
- [ ] 연말 요약 카드 시각화
- [ ] 소셜 공유 기능
- [ ] 인터랙티브 데이터 시각화
- [ ] 성장 타임라인

### 4. 프로덕션 준비
- [ ] 에러 처리 개선
- [ ] 로딩 상태 UX 향상
- [ ] 데모 비디오 제작
- [ ] README 작성

---

## 🔑 Queue ID 참고

| Queue Type | Queue ID |
|-----------|----------|
| **솔로/듀오 랭크** | **420** |
| 자유랭크 | 440 |
| 일반 (5v5) | 430 |
| 일반 (블라인드) | 400 |
| ARAM | 450 |

---

## 📝 기술 스택

- **Frontend**: Next.js 15, React 19, Tailwind CSS v4
- **Backend**: Next.js API Routes
- **Database**: AWS DynamoDB
- **AI**: AWS Bedrock (Claude 3 Sonnet)
- **API**: Riot Games API (Match-V5, Summoner-V4, Account-V1)

---

## 🎨 디자인 방향

- 미니멀하고 깔끔한 다크모드
- 직관적인 UX
- 데이터 중심의 시각화
- 재미있고 공유 가능한 포맷

---

_마지막 업데이트: 2025-09-30_