# m.community — GitHub Pages + Google Apps Script

## 포함 기능
- 회원가입 / 로그인 / 로그아웃
- 사진 포함 게시글 작성, 목록, 상세, 삭제
- 댓글, 좋아요
- 마이페이지
- 관리자 통계, 회원 권한 변경 및 계정 정지/복구

## 1. Google Sheets 및 Drive 백엔드 준비
1. Google 계정으로 `script.google.com`에 접속해 새 프로젝트를 만듭니다.
2. 기본 `Code.gs` 내용을 이 프로젝트의 `Code.gs`로 교체합니다.
3. 저장 후 함수 선택에서 `setup`을 선택하고 실행합니다. 권한 요청을 승인합니다.
4. 실행 로그에서 `Spreadsheet` 링크를 열어 `Users`, `Posts`, `Comments`, `Likes` 시트가 생성됐는지 확인합니다.
5. Drive에 `Modern Community Uploads` 폴더가 만들어졌는지 확인합니다.

## 2. 첫 관리자 만들기
1. 웹사이트에서 일반 회원가입을 먼저 합니다.
2. Apps Script 편집기에서 아래처럼 실행합니다.
   `promoteAdmin("가입한아이디")`
3. 해당 회원이 관리자 권한을 갖습니다. `admin`이라는 기본 계정은 생성되지 않습니다.

## 3. Apps Script 웹 앱 배포
1. 우측 상단 **배포 → 새 배포**를 누릅니다.
2. 유형(톱니바퀴)에서 **웹 앱**을 선택합니다.
3. 다음 사용자로 실행: **나**
4. 액세스 권한: **모든 사용자** (로그인하지 않은 방문자도 API URL에 접근 가능해야 합니다. 실제 권한은 API의 토큰/역할 검사로 제어합니다.)
5. 배포하고 `/exec`로 끝나는 웹 앱 URL을 복사합니다.
6. 코드를 변경한 뒤에는 **배포 → 배포 관리 → 수정 → 새 버전**으로 업데이트합니다.

## 4. GitHub Pages 프런트엔드 연결
1. 이 프로젝트 폴더 전체를 GitHub 저장소에 업로드합니다.
2. `js/api.js`를 열고 `API_URL`의 `PASTE_YOUR_APPS_SCRIPT_WEB_APP_URL_HERE`를 실제 `/exec` URL로 교체합니다.
3. GitHub 저장소 → **Settings → Pages**로 이동합니다.
4. 배포 소스를 `Deploy from a branch`, 브랜치를 `main`, 폴더를 `/ (root)`로 설정하고 저장합니다.
5. 잠시 후 표시되는 `https://계정명.github.io/저장소명/` 주소로 접속합니다.

## 5. 테스트 순서
1. 회원가입 → 로그인
2. 글쓰기에서 텍스트 게시글 작성
3. JPG/PNG 이미지(3MB 이하)를 첨부해 게시글 작성
4. 게시글 상세에서 댓글과 좋아요 테스트
5. 마이페이지 확인
6. 첫 회원을 `promoteAdmin("아이디")`로 승격한 후 관리자 페이지에서 회원 관리

## 데이터 구조
- Users: userId, username, passwordHash, salt, nickname, createdAt, role, status
- Posts: postId, authorId, authorNickname, title, content, imageUrl, createdAt, updatedAt
- Comments: commentId, postId, authorId, authorNickname, content, createdAt
- Likes: likeId, postId, userId, createdAt

## 중요 보안 / 운영 주의
이 프로젝트는 기능 검증용 프로토타입입니다. Apps Script는 전통적인 백엔드 서버나 인증 서비스가 아닙니다.
- 비밀번호는 샘플 구현에서 salt를 붙인 SHA-256으로 저장합니다. 이는 bcrypt/Argon2/PBKDF2 같은 느린 비밀번호 해싱을 대체하지 못하므로 실제 공개 서비스의 민감한 계정에 사용하지 마세요. 운영 전 Firebase Authentication 등 검증된 인증 서비스를 권장합니다.
- 세션 토큰은 Apps Script CacheService에 저장되며 최대 6시간 동안 유지됩니다. 캐시 만료/퇴출 시 재로그인이 필요합니다.
- Apps Script 웹 앱 URL은 공개됩니다. 비밀 API 키를 프런트엔드에 넣지 마세요. CORS/리디렉션 동작은 배포 환경과 브라우저에 따라 확인이 필요합니다.
- 사진은 `링크가 있는 모든 사용자`가 볼 수 있도록 공유 설정됩니다. 비공개 사진에는 이 방식을 사용하지 마세요.
- Apps Script 실행 시간, 일일 할당량, Google Drive/Sheets 용량 제한이 있습니다. 대규모 서비스에 적합하지 않습니다.
- 스팸/봇 방지, 요청 속도 제한, 계정 복구, 이메일 인증, 개인정보 처리방침/이용약관, 신고/차단, 댓글 삭제, 이미지 검사 등은 별도 구현이 필요합니다.
- 관리자는 일반 회원을 `admin`으로 승격할 수 있으므로 관리자 계정을 안전하게 보호하세요.
- Apps Script API는 JSON POST를 사용합니다. 웹 앱 URL을 `js/api.js`에 정확히 입력하고 실제 GitHub Pages 도메인에서 브라우저 콘솔/네트워크 오류를 확인하세요.

## 파일
- `Code.gs`: Apps Script 백엔드
- `index.html`, `login.html`, `register.html`, `write.html`, `board.html`, `mypage.html`, `admin.html`
- `css/style.css`: 모던 반응형 디자인
- `js/`: API 통신 및 페이지 동작
