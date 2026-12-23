# 세아이랩 윷놀이

[게임 실행](https://seailab-yut-play.poeticanchovy64.chatgpt.site/) · [세아이랩 게임허브](https://ssw3200-ops.github.io/kids-games/)

전통 윷놀이를 혼자서 AI와 대결하거나, 2~4명이 한 기기에서 또는 온라인 방 코드로 즐기는 모바일 웹 게임입니다. 4인 2대2 팀전에서는 팀이 말 네 개를 공유합니다. AI, 한 기기, 온라인 모드에서 8종의 오리지널 말 캐릭터와 음향 효과를 사용할 수 있습니다.

## 구성
- `worker/index.js`: 윷판 UI, AI, 윷놀이 규칙, 방 API (Cloudflare Worker ES module)
- `drizzle/0000_rooms.sql`: D1 온라인 방 테이블 스키마
- `tests/game.mjs`: 규칙·온라인 API·경합·권한·동기화 테스트
- `scripts/dev.mjs`: 메모리 SQLite를 이용한 로컬 테스트 서버

## 로컬 실행 (Node.js 24 이상)

```sh
npm test
npm run build
npm run validate
npm run dev
```

브라우저에서 http://localhost:3000 에 접속하세요. 같은 서버에 접속한 탭끼리 온라인 기능도 시험할 수 있습니다. 로컬 데이터는 서버 재시작 시 초기화됩니다.

## 운영
게임허브는 공개 게임의 URL을 가리키며, 게임과 온라인 방 데이터는 독립적인 Worker 및 D1에서 관리합니다. 배포 환경에 DB라는 D1 바인딩과 위 마이그레이션이 필요합니다. 온라인 경기에서 40초 넘게 연결이 없는 참가자의 차례는 AI가 대신하고, 돌아오면 본인이 이어서 합니다. GitHub Pages만으로는 온라인 방 API를 실행할 수 없습니다.

GitHub 저장소는 독립적인 소스 관리용이며, 현재 ChatGPT Sites 운영 배포는 별도로 이루어집니다. 운영 변경 시 호스팅에 소스도 함께 반영해야 합니다. 운영 계정 정보와 DB ID는 저장소에 포함하지 않았습니다.

## 규칙
도·개·걸·윷·모, 빽도, 업기, 잡기, 지름길. 윷·모 및 상대 말 잡기는 추가 던지기 기회가 주어집니다. 개인전에서는 자기 말 4개, 팀전에서는 팀의 공유 말 4개를 완주하면 승리합니다.
