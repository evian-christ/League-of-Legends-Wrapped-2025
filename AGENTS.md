# agents.md  
Rift Rewind – Riot + AWS 기반 개인 맞춤 LoL 연말 인사이트 웹앱

---

## 0. 프로젝트 개요 (Overall)
- **목적**  
  Riot League of Legends 1년치 매치 데이터를 Riot API로 수집하고  
  Amazon Bedrock 등 AWS AI 서비스로 가공·요약해  
  **개인화된 연말 리포트 및 인사이트**를 제공하는 웹 애플리케이션.
- **상태**  
  - 컨셉(주요 기능·스토리텔링 방향): **아직 미정**
  - 기술스택, 데이터 수집·저장 파이프라인: **기본 뼈대 확정**
- **핵심 기능 계획**  
  1. 소환사명 입력 → puuid 조회 → 1년치 match 데이터 수집  
  2. 매치별/연간 요약 통계 및 피처 생성  
  3. Amazon Bedrock을 활용한 자연어 인사이트/카드 텍스트 생성  
  4. 웹 UI에 그래프·카드·SNS 공유 기능 제공  

---

## 1. 현재 기술스택

### Frontend
| 기술 | 용도 | 상태 |
|------|------|------|
| **Next.js (React)** | 페이지·API 라우트 | ✅ 선택 완료 |
| Tailwind CSS | UI 스타일 | ✅ |
| Recharts or Chart.js | 데이터 시각화 | 미정(둘 중 선택) |

### Backend
| 기술 | 용도 | 상태 |
|------|------|------|
| **Node.js (Next.js API routes)** | Riot API 연동, 간단 집계 | ✅ |
| AWS Lambda + API Gateway | 서버리스 수집·배포 (차후 이관) | 미정 |
| DynamoDB | 연간 요약 데이터 저장 | ✅(계획) |
| S3 | 원본 매치 JSON 저장 | ✅(계획) |

### AI/ML
| 기술 | 용도 | 상태 |
|------|------|------|
| **Amazon Bedrock** | 텍스트 요약·카드 생성 | ✅ |
| Amazon SageMaker | 군집화·고급 모델 (What-if, Persona 등) | 미정 |

### Infra & 기타
| 기술 | 용도 | 상태 |
|------|------|------|
| AWS Secrets Manager | Riot API Key 등 비밀 관리 | ✅ |
| CloudWatch | 로그·모니터링 | ✅ |
| IaC(Terraform or AWS CDK) | 인프라 정의 | 미정 |

---

## 2. 개발 단계별 목표

### Phase 1 — Data Backbone (진행 중)
- [x] Riot dev account, AWS account 생성
- [ ] Next.js 기본 프로젝트 + 환경변수 설정
- [ ] `/api/summoner` : puuid 조회 테스트
- [ ] `/api/matches` : 최근 20경기 수집 및 S3 저장

### Phase 2 — Insights & Visualization (미정 세부)
- [ ] DynamoDB 집계: 챔피언별 승률, 라인별 KDA 등
- [ ] Recharts/Chart.js로 그래프 구현
- [ ] Bedrock으로 간단 문장 생성 ("당신의 연승 구간은 ___이었다")

### Phase 3 — Advanced/Creative Features (미정)
- Persona 분석, Rivalry Network, What-if 시뮬레이션 등 컨셉 결정 후 개발
- 이미지/사운드 생성 모델 연결 가능성 검토

---

## 3. 향후 결정 필요 (미정 항목)
- **최종 컨셉**: 예) Persona Mirror, Rivalry Map, Parallel Universe 등 중 선택 또는 혼합
- **시각화 라이브러리 확정**: Recharts vs Chart.js vs D3.js
- **고급 AI 활용 범위**: SageMaker 사용 여부, Bedrock 모델 종류(Claude, Llama 등)
- **유저 인증**: 로그인 필요 여부 (익명 보고서만 제공할 수도 있음)
- **배포 전략**: Amplify vs S3+CloudFront vs Vercel
- **코스트 최적화 전략**: S3 수명주기, DynamoDB 용량 설정 등

---

## 4. 운영/보안
- 모든 AWS 리소스는 `key: rift-rewind-hackathon, value: 2025` 태그 적용
- Riot API Key는 `AWS Secrets Manager`에 저장 후 Lambda에서 환경 변수로 로드
- CloudWatch로 Lambda 실행 로깅 및 에러 모니터링

---

## 5. 제출 시 요구사항 체크리스트
- [ ] 공개 URL (배포 완료)
- [ ] MIT 또는 Apache-2.0 라이선스 포함한 GitHub 저장소
- [ ] 3분 이내 데모 영상
- [ ] 방법론 문서(데이터 분석·AI 로직·AWS 서비스 활용 설명)
- [ ] Bedrock, DynamoDB, Lambda 등 주요 리소스에 태그 부여

---
