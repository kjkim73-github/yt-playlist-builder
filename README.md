# YT Playlist Builder

Text, Markdown, HTML, JSON 형식의 YouTube 영상 목록을 파싱하여 **YouTube Data API v3**로 새 재생목록을 생성하거나 기존 재생목록에 이어 붙이는 순수 프론트엔드(Vite + React + TypeScript + Google Identity Services) 웹 애플리케이션입니다.

## 주요 기능

- **Google OAuth 2.0 (GIS)**: 백엔드 없이 브라우저에서 직접 YouTube 권한(`https://www.googleapis.com/auth/youtube`) 로그인
- **대상 모드 2종 지원**:
  - **새 재생목록 생성**: 제목(최대 150자), 설명, 공개 설정(`비공개` / `일부 공개` / `공개`)
  - **기존 재생목록에 추가**: 내 재생목록 목록 불러오기/검색 + 이미 포함된 영상 자동 건너뛰기(중복 방지)
- **4종 포맷 자동 감지 및 파싱**: `Text`, `Markdown`, `HTML`(브라우저 북마크 포함), `JSON` 붙여넣기 및 파일 드래그 앤 드롭
- **미리보기 & 편집**: 항목 순서 이동, 개별 삭제, 중복·오류 일괄 제거, 예상 YouTube API 일일 쿼터(10,000 units/day) 실시간 계산
- **순차 실행 & 복구**: `playlists.insert` / `playlistItems.insert` 순차 호출, 일시적 오류 자동 재시도, 중단(Cancel), 실패·미처리 항목 JSON 복사 및 재시도

## 시작하기

### 1. Google Cloud Console 설정 (테스트 모드)

1. [Google Cloud Console](https://console.cloud.google.com/)에서 프로젝트를 생성하고 **YouTube Data API v3**를 활성화합니다.
2. **OAuth 동의 화면**에서 User Type을 `External`로 설정하고 게시 상태를 **테스트(Testing)**로 유지한 뒤, 사용할 Google 계정 이메일을 테스트 사용자(최대 100명)에 등록합니다.
3. **사용자 인증 정보 → OAuth 클라이언트 ID 만들기(웹 애플리케이션)**에서 승인된 JavaScript 원본에 `http://localhost:5173`을 추가하고 Client ID를 발급받습니다.

### 2. 환경변수 설정 및 실행

```bash
cp .env.example .env
# .env 파일에 발급받은 VITE_GOOGLE_CLIENT_ID 입력
# (또는 앱 실행 후 우측 상단 [OAuth 설정]에서 직접 입력 가능)

npm install
npm run dev
```

### 3. 테스트 및 빌드

```bash
npm test       # 파서 및 Video ID 추출기 단위 테스트 (Vitest)
npm run build  # TypeScript 타입 검사 + 프로덕션 빌드
npm run lint   # Oxlint 정적 검사
```
