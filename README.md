# 빅분기 학습실

빅데이터분석기사 필기 기출문제를 한 문제씩 학습하거나 모의고사처럼 풀 수 있는 개인용 로컬 CBT입니다. 문제와 정답은 앱에 포함되고, 풀이 기록은 내 컴퓨터의 SQLite에만 저장됩니다.

## 현재 기능

- 학습 모드: 한 문제를 선택하면 즉시 채점하고 해설 표시
- 실전 모드: 전 문항 제출 전까지 정답·해설 비공개
- 진행 위치, 선택 답안, 경과 시간 자동 저장 및 이어 풀기
- 제출 후 점수, 문항별 정답, 오답 해설 확인
- 텍스트·수식·표 문항을 포함한 검증된 MVP 10문항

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
npm run build
```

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
