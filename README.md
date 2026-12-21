# 개발에서 보안으로 · 과제 8

[공개 페이지](https://studio-passkey-t08.nurturingopal32.chatgpt.site/) · [과제 1 원본](https://github.com/krapoi/krapoi.github.io/commit/bdddf774dc184a50f05f956e3ae5e9069c0172aa)

기존 소개와 프로젝트, 근거 탭을 유지하고 새 버전에서 이름과 사진은 가명과 아이콘으로 대체했다. 비공개 메모는 계정별로 생성하는 가상 자료다. 실제 개인 정보를 입력하지 않는다.

Node 24에서 pnpm install --frozen-lockfile, pnpm build, pnpm test 순서로 실행한다. test.mjs는 메모리 SQLite와 가상 인증기로 빌드된 Worker를 호출한다. 공개 사이트에 시험 데이터를 쓰지 않는다. 다른 호스트에 배포할 때 server.js의 origin과 test.mjs의 origin을 해당 HTTPS 주소로 맞추고 DB 바인딩에 drizzle/0001.sql을 적용한다.

## ① 무엇으로 붙였나
WebAuthn 라이브러리 @simplewebauthn/browser 13.3.0과 @simplewebauthn/server 13.3.3, Worker와 D1을 썼다. 계정 비밀번호는 없다. 기기의 패스키 저장소 선택은 사용자에게 맡긴다.

## ② 왜 골랐나
브라우저와 서버 양쪽에서 동일한 WebAuthn 응답 형식을 쓰고 원본 출처와 RP ID, 사용자 확인 및 서명을 라이브러리로 검사하기 위해 선택했다. 직접 서명 검증 코드를 작성하면 검증 항목을 빠뜨릴 위험이 있다.

## ③ 어디를 어떻게 고쳤나
- 등록은 public/index.html의 보관함 → client.js enter → server.js POST /api/options → startRegistration → POST /api/verify 순서다. 120초짜리 챌린지를 D1에 보관하고 검증 시 한 번만 꺼낸다. 취소하면 /api/cancel이 대기 건을 지운다. 인증 정보를 만들지 않는다.
- 등록 응답의 clientDataJSON과 attestationObject에는 개인키가 없다. keys 테이블에는 자격 증명 ID, 계정 ID, 이름, 공개키 바이트, 카운터와 등록 시각을 저장한다. 추가 키는 기존 세션에 연결하며 중복 등록을 막기 위해 excludeCredentials를 보낸다.
- 로그인은 enter → startAuthentication → /api/verify의 verifyAuthenticationResponse를 거친다. 저장한 공개키로 서명을 검증한 뒤 1시간 세션을 발급한다. 브라우저는 sessionStorage에 토큰을 보관하고 Authorization 헤더로 전송한다. DB에는 헤더의 해시만 남는다.
- 로그아웃은 client.js의 logout → server.js POST /api/logout에서 세션 행을 지우고 화면과 탭의 토큰을 비운다.
- 비공개 조회는 show → GET /api/private에서 서버 세션의 uid로만 검색한다. server.js의 LOGIN_REQUIRED와 NOT_OWNER 분기가 거절한다. /api/delete는 본인 키만 삭제하며 마지막 하나는 남긴다. 삭제한 키의 기존 세션도 차단한다.

## ④ 안 열리는 것을 확인한 기록
아래는 test.mjs의 로컬 결과다. A와 B의 가상 자료는 각각 3건이며 내용이 다르다. 키는 테스트 프로세스 메모리에서만 사용했다. 요청의 토큰과 서명은 생략했다.

|검사|성공|거절|
|---|---|---|
|인증|본인 GET /api/private 200|로그인 전 401 LOGIN_REQUIRED|
|타 계정|각자 GET /api/private 200|A → GET /api/private/{B}, B → GET /api/private/{A} 모두 403 NOT_OWNER|
|챌린지|POST /api/verify 200|같은 요청 재전송 403 CHALLENGE_USED_OR_EXPIRED|
|삭제 후|남은 키 POST /api/verify 200|삭제한 키 403 UNKNOWN_KEY|

두 방향 모두 POST /api/private?uid={상대} 본문에도 상대 uid를 보냈으나 자기 자료만 반환됐다. 거절 전후 A 3→3건, B 3→3건이며 전체 응답이 같았다. 다른 계정 키 삭제와 마지막 키 삭제는 403이었다. A의 두 키 중 하나를 지운 뒤 남은 키로 기존 자료를 다시 조회했다. 잘못된 서명은 403 INVALID_SIGNATURE, 로그아웃 뒤 같은 토큰은 401 LOGIN_REQUIRED였다. 취소 직후 키 수는 0이었다.

evidence.txt는 실행 결과다. register, add, login 뒤 값은 챌린지 SHA-256의 첫 12자리다. test public COSE는 테스트 DB에 저장한 공개키를 base64url로 표시한 값이다. 기기 인증기 사용 여부는 로컬 테스트만으로 확인할 수 없다.

## ⑤ AI와 나
AI는 서버 구현과 테스트를 맡았다. 사용자는 과제 1의 기존 소개 페이지를 기반으로 확장하기로 했다. 제안 채택 여부와 실제 기기 저장소는 제출 전 본인이 확인한다.

## ⑥ 아직 못 막은 것
마지막 키를 지우는 기능은 막았지만 유일한 기기를 잃으면 복구할 수 없다. 두 번째 키를 별도 저장소에 등록해야 한다. 가입 요청 횟수 제한도 없어 반복 요청이 저장 용량을 소모할 수 있다.
