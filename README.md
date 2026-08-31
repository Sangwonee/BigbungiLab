# 빅분기 학습실

빅데이터분석기사 필기 기출문제를 한 문제씩 학습하거나 모의고사처럼 풀 수 있는 개인용 로컬 CBT입니다. 문제와 정답은 앱에 포함되고, 풀이 기록은 내 컴퓨터의 SQLite에만 저장됩니다.

## 현재 기능

- 전체 문제은행: 기출복원 923문항 + 본강의 과목별 768문항, 총 1,691문항
- 학습 모드: 회차·과목을 선택하고 한 문제씩 즉시 채점
- 해설 보기: 추출된 텍스트 해설과 PDF 원문 해설 카드 함께 표시
- 실전 모드: 제2~12회 중 회차를 선택하고 80문항을 모두 푼 뒤 일괄 채점
- 풀이 화면을 나가면 진행 기록을 폐기하고, 다시 들어오면 1번부터 새로 시작
- 제출 후 점수, 문항별 정답, 오답 해설 확인
- 아이디·비밀번호로 로그인하고 계정별 응시 기록 관리
- 제출한 모의고사의 점수·소요시간 확인 및 80문항 결과 다시 보기
- 수식·표·그림 문항은 문제용 이미지로 표시

## 로컬 개발

Node.js 24를 권장합니다.

```bash
npm ci
npm run dev
```

<http://127.0.0.1:3000>에서 열 수 있습니다. 개발용 학습 기록은 `data/exam.sqlite`에 생성되며 Git에는 포함되지 않습니다.

```bash
npm run lint
npm run typecheck
npm test
npm run questions:verify
npm run build
```

문제은행 생성 결과와 자동 검증 요약은 `content/question-bank-report.json`에서 확인할 수 있습니다. 문제은행을 다시 만들 때는 번들 Python 환경에서 `scripts/build-question-bank.py`를 실행합니다. 원본 PDF 경로는 생성된 앱 데이터에 포함되지 않습니다.

DB 스키마를 바꾼 뒤에는 다음 명령으로 Drizzle 마이그레이션을 생성합니다.

```bash
npm run db:generate
```

## Docker 실행

```bash
docker compose up --build -d
```

앱은 <http://127.0.0.1:3000>에만 공개됩니다. SQLite 파일은 `bigdata-study-data` named volume에 저장되어 컨테이너를 다시 만들어도 유지됩니다. 자세한 운영 및 데이터 삭제 주의사항은 [DOCKER.md](./DOCKER.md)를 확인하세요.

## 구성

- Next.js App Router + TypeScript
- Tailwind CSS + shadcn/ui
- SQLite + Drizzle ORM + better-sqlite3
- Vitest
- Docker Compose

문제 원문과 해설은 개인 학습 용도로만 관리하고, 공유 전에는 자료의 이용 조건을 별도로 확인하세요.
