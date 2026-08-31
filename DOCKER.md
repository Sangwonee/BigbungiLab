# Docker로 로컬 실행하기

이 구성은 앱 서버와 SQLite를 한 컨테이너에서 실행한다. SQLite 파일은 컨테이너 레이어가 아니라 Docker named volume의 `/app/data/exam.sqlite`에 저장되므로 컨테이너를 다시 만들거나 이미지를 갱신해도 학습 기록이 유지된다.

## 시작

```bash
docker compose up --build -d
```

브라우저에서 <http://127.0.0.1:3000>을 연다. 서버는 외부 네트워크가 아닌 이 컴퓨터의 localhost에만 공개된다.

```bash
docker compose logs -f app
```

컨테이너 시작 단계에서 Drizzle 마이그레이션을 적용하고 SQLite 무결성을 확인한다. DB 디렉터리에 쓸 수 없거나 마이그레이션이 실패하면 웹 서버도 시작하지 않는다.

## 종료와 데이터 유지

```bash
docker compose down
```

위 명령은 컨테이너만 제거하며 named volume의 기록은 유지한다. 다음 명령은 기록까지 완전히 지우므로 새로 시작하려는 경우에만 사용한다.

```bash
docker compose down -v
```

이미지를 다른 사람에게 전달하더라도 각 컴퓨터에서는 별도의 named volume을 사용하므로 학습 기록이 서로 섞이지 않는다.
