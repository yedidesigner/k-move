# 강사 Google Calendar 연결 안내

강사 한 명이 여러 캘린더의 바쁜 시간을 합쳐 개인과외 시간표를 운영합니다. 학생은 기존 LMS 이름과 PIN으로 로그인합니다. 공개 주간·월간 화면에는 가능 시간만 표시합니다. 예약 운영 스위치의 초기값은 꺼짐입니다.

## 1. 기존 Google Cloud 프로젝트에서 API 켜기

1. 강사용 Google 계정으로 Google Cloud Console에 로그인하고 조직에서 이 LMS용으로 사용할 프로젝트를 선택합니다. 프로젝트를 변경하면 기존 OAuth 클라이언트와 전용 캘린더 연결에도 영향을 줍니다.
2. **API 및 서비스 → 라이브러리 → Google Calendar API → 사용**을 선택합니다.
3. **Google Auth Platform → 브랜딩**에서 앱 이름, 지원 이메일, 개발자 연락처를 등록합니다. 장기 운영용으로 게시할 때는 실제 앱 홈페이지, 개인정보 처리방침, 소유권을 확인할 수 있는 도메인을 준비합니다. 공유 호스팅 도메인 검증이 요구되는 경우 소유권을 확인할 수 있는 기존 LMS 도메인과 콜백 주소를 함께 맞춥니다.

[Calendar API 시작하기](https://developers.google.com/workspace/calendar/api/quickstart/js) · [Google Auth Platform 설정](https://developers.google.com/workspace/guides/configure-oauth-consent)

## 2. 동의 화면과 테스트 강사 지정

**대상**에서 Workspace 조직 내부 사용자만 접속하면 조직 정책에 맞게 Internal을 선택할 수 있습니다. 개인 Gmail이나 조직 밖 계정을 사용하면 External을 선택하고 Testing 상태에서 강사 테스트 계정을 **테스트 사용자**에 추가합니다. 학생 이메일은 일정 초대 수신 주소입니다. OAuth 테스트 사용자는 강사입니다.

**데이터 액세스**에 다음 세 권한을 등록합니다.

| 범위 | 용도 |
| --- | --- |
| `openid` | 재연결할 때 동일한 강사 Google 계정인지 확인 |
| `https://www.googleapis.com/auth/calendar.events.freebusy` | 강사가 선택한 캘린더의 바쁜 구간 조회 |
| `https://www.googleapis.com/auth/calendar.app.created` | 앱이 만든 보조 캘린더와 그 안의 수업 이벤트 관리 |

캘린더 목록 전체를 읽는 권한을 줄이기 위해 강사가 반영할 캘린더 ID를 지정합니다. 개인 일정은 FreeBusy의 시작·종료만 저장합니다. 참석 상태 조회는 앱의 전용 캘린더에서 LMS가 발급한 이벤트 ID에 한정합니다. [범위 목록](https://developers.google.com/workspace/calendar/api/auth) · [FreeBusy](https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query)

## 3. 웹 OAuth 클라이언트 만들기

**클라이언트 → 클라이언트 만들기 → 웹 애플리케이션**을 선택합니다. 해당 환경에 사용할 주소를 **승인된 리디렉션 URI**에 그대로 등록합니다. 마지막에 슬래시를 추가하지 않습니다.

| 환경 | 승인할 URI |
| --- | --- |
| 운영 LMS | `https://k-move.vercel.app/api/tutoring/google/callback` |
| PR #36의 고정 브랜치 Preview | `https://k-move-git-feature-tutoring-weekly-availability-yedi3.vercel.app/api/tutoring/google/callback` |

테스트용과 운영용 웹 클라이언트를 분리합니다. Preview에서 로그인과 연결은 위에 등록한 **고정 브랜치 주소**로 시작합니다. 서버가 발급한 10분짜리 일회용 state, PKCE, 같은 브라우저의 HttpOnly 쿠키를 확인합니다. 최초 연결이 끝나면 강사 캘린더 화면으로 돌아옵니다. [웹 서버 OAuth](https://developers.google.com/identity/protocols/oauth2/web-server)

## 4. Vercel에서 서버 환경변수 설정

기존 **Vercel → k-move → Settings → Environment Variables**에서 각 값을 설정합니다. Preview는 승인된 격리 DB에 연결된 환경에서만 실연동합니다. 비밀값은 Vercel의 민감값 설정 또는 비밀 관리자를 통해 입력합니다. Preview 환경과 Production 환경의 값을 따로 관리합니다.

| 이름 | 입력할 값 |
| --- | --- |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | 해당 환경에 이미 사용하는 Supabase URL과 공개 키 |
| `TUTOR_SUPABASE_SERVICE_ROLE_KEY` | 같은 DB의 서버 전용 service role 키 |
| `TUTOR_GOOGLE_CLIENT_ID`, `TUTOR_GOOGLE_CLIENT_SECRET` | 3단계에서 만든 웹 클라이언트의 ID와 비밀값 |
| `TUTOR_GOOGLE_REDIRECT_URI` | 3단계에서 해당 환경에 승인한 정확한 URI |
| `TUTOR_GOOGLE_TOKEN_KEY` | 비밀 관리자에서 생성한 무작위 32바이트의 Base64 값. AES-256-GCM으로 refresh token을 암호화할 때 사용 |
| `TUTOR_GOOGLE_WORKER_SECRET` | 주기 실행기 전용의 독립적인 고엔트로피 비밀값 |
| `TUTOR_GOOGLE_DELIVERY` | 테스트는 `test`. 기본 동작도 테스트 수신처 제한. 승인된 장기 운영 환경에서만 `live`. 서버가 Vercel 시스템 변수 `VERCEL_ENV=production`도 확인 |
| `TUTOR_GOOGLE_TEST_CALENDAR_ID`, `TUTOR_GOOGLE_TEST_EMAILS` | 지정된 앱 전용 테스트 캘린더 ID와 초대 수신에 동의한 테스트 주소 목록(쉼표 구분) |

토큰 키는 백업을 보관합니다. 키를 변경하면 기존 암호문을 읽기 위한 키 마이그레이션 또는 강사 재연결이 필요합니다. 서버 변수에는 `VITE_` 접두어를 붙이지 않습니다. Vercel 환경변수는 해당 환경의 다음 빌드부터 적용됩니다.

Preview에서 다음 서버 전용 변수를 추가합니다. Vercel의 시스템 환경변수 노출을 켜서 빌드와 함수에 `VERCEL_ENV=preview`가 제공되는지 확인합니다.

| 변수 | 강사가 준비할 값 |
| --- | --- |
| `TUTOR_TEST_SUPABASE_REF`, `TUTOR_PRODUCTION_SUPABASE_REF` | 기존 Supabase 프로젝트의 격리 테스트 브랜치 ref와 운영 ref. 대시보드 Connect에 나오는 각 HTTPS 주소의 첫 호스트 라벨. 두 값은 달라야 합니다. 승인된 운영 서버에서도 운영 ref를 지정해야 합니다. |
| `TUTOR_TEST_DB_ID` | 승인된 테스트 DB에서만 새로 발급한 `private.tutor_test_identity.instance_id` UUID. 서버의 ref, URL, DB의 UUID 세 값을 대조합니다. |
| `TUTOR_GOOGLE_TEST_INSTRUCTOR_SUB` | 지정 강사의 검증된 Google OpenID Connect `sub`. Workspace 관리자가 확인한 Google 사용자 ID 또는 동일 테스트 계정으로 이미 검증한 OIDC 기록에서 가져옵니다. 이메일이나 로그인 화면에 입력한 문자열로 대체할 수 없습니다. |
| `TUTOR_GOOGLE_TEST_SOURCE_IDS` | FreeBusy에 사용할 테스트 원본 ID들(쉼표 구분). 예약 대상 ID와 분리합니다. `primary`는 지정 강사의 기본 계정만 가리킵니다. |
| `TUTOR_GOOGLE_TEST_CALENDAR_ID`, `TUTOR_GOOGLE_TEST_EMAILS` | 동일 OAuth 앱이 관리하는 강사 소유 비공개 테스트 보조 캘린더와 동의받은 개인 테스트 수신함. 그룹·별칭·전달 규칙이 있는 주소는 제외합니다. |

최초 테스트 연결 전에 대상 캘린더가 필요합니다. 기존에 동일 앱이 만든 테스트 캘린더가 없다면 해당 자원 생성은 별도로 승인받아 지정 강사와 동일 앱으로 한 번 준비한 뒤 ID와 공유 설정을 확인합니다. 테스트 콜백은 등록한 캘린더만 열 수 있습니다. 실연동의 단계별 승인·검증은 [테스트 절차](tutoring-google-preview-test.md)를 따릅니다.

## 5. 강사 계정에서 캘린더 연결

1. DB 마이그레이션과 서버 설정이 적용된 **격리 환경**에서 강사 이름·PIN으로 로그인합니다. TUTORING 캘린더의 **Google 캘린더 관리 → Google 계정 연결**을 누릅니다.
2. 지정한 강사 테스트 계정으로 승인합니다. Preview는 서버에 미리 등록한 전용 테스트 캘린더의 접근 권한을 확인합니다. Google Calendar 웹 설정에서 이 캘린더의 **공개 사용 설정, 조직 공유, 특정 사용자 공유**를 확인하고 강사만 관리하도록 설정합니다. 조직이 공유를 강제하면 관리자와 확인한 뒤 테스트를 시작합니다. 이벤트는 private이며 해당 학생 한 명에게만 초대를 보냅니다.
3. 강사 관리 화면의 전용 캘린더 ID와 서버에 등록한 테스트 대상을 대조합니다. 예약 전용 캘린더는 LMS가 점유를 관리하므로 다른 일정을 직접 등록하지 않습니다.
4. 개인, 휴무, K-MOVE, COHORT, 기존 개인과외 등 각 원본 캘린더의 **설정 및 공유 → 캘린더 통합 → 캘린더 ID**를 복사합니다. 강사 관리 화면에 한 줄씩 입력하고 **선택 저장**을 누릅니다. 기본 캘린더는 `primary`입니다. 공유 캘린더에도 강사가 바쁜 시간을 볼 권한이 있어야 합니다. Google에서 “한가함”으로 표시한 일정은 시간을 차단하지 않습니다.
5. **지금 조회** 후 최근 조회 시각을 확인합니다. 하나의 원본이라도 실패하거나 조회한 지 2분이 지나면 공개·학생 후보가 닫힙니다. 신청 시 서버가 조회를 갱신하며 DB는 20초 이내 확인 결과만 접수합니다. Google 생성·시간 변경 직전에는 해당 180분과 양쪽 여유 시간을 한 번 더 조회합니다.
6. **학생별 예약 권한**에서 기존 수강생을 선택하고 학생과 직접 확인한 수신 주소를 저장합니다. 초기 누적 회차와 주기 위치는 **전체 예약 관리**에서 설정합니다. 일정을 대신 신청하면 강사의 LMS 사용자 ID와 대상 학생, 시각이 DB 이력에 기록됩니다.

## 6. 백그라운드 동기화와 승인 경계

기존 Supabase의 **승인된 환경**에서 Cron, pg_net, Vault를 사용합니다. Vault에서 `tutor_worker_endpoint`에 해당 환경의 `/api/tutoring/google/tick` 전체 HTTPS URL을 넣고, `tutor_worker_secret`에는 Vercel의 작업자 비밀값과 같은 값을 넣습니다. 아래 설치 SQL은 1분마다 인증된 POST를 전송합니다. 서버 함수 실행 제한은 작업에 충분한지 확인합니다. Preview에 Vercel 배포 보호가 걸려 있다면 작업자가 그 환경에 접근할 수 있도록 팀의 승인된 보호 예외를 별도로 구성합니다. [설치 SQL](sql/tutor-google-worker.sql) · [Supabase Cron](https://supabase.com/docs/guides/cron)

브라우저를 닫아도 작업이 실행됩니다. DB가 예약 및 작업 등록을 한 트랜잭션에서 처리합니다. 작업자는 임대 만료 후 다시 점유하며 실패 시 재시도 간격을 늘립니다. 참석자·권한·버전 등 수동 확인 대상은 자동 재시도를 중지합니다. 예약마다 결정적인 Google 이벤트 ID를 사용하고 변경·삭제는 ETag를 검사합니다. 응답이 유실되면 기존 이벤트부터 조회합니다. 변경 확인 전에는 원래 시간과 새 시간을, 취소 확인 전에는 원래 시간을 계속 점유합니다. Google이 요청을 받았는지 불분명하면 강사에게 실패 상태를 표시하고 점유를 유지합니다. 강사는 원인을 해결한 뒤 **재시도**할 수 있습니다. 학생 초대 수락 여부는 일정 확정과 독립적으로 갱신합니다.

**운영 개방은 별도 승인 작업입니다.** 마이그레이션 자체는 `private.tutor_google.booking_enabled=false`로 시작합니다. 브라우저에서 이 값을 켤 수 없습니다. 실제 송신을 검증할 때는 운영과 격리된 DB에서만 DBA가 점검 후 활성화하고 `test` 전달 모드와 지정한 캘린더·수신 주소를 유지합니다. 실제 운영에서는 최종 승인 후 DBA가 운영 게이트를 변경하고 서버 관리자가 운영 전달 모드를 명시적으로 설정합니다.

## 7. 테스트 인증과 장기 운영

External 앱이 Testing 상태이고 Calendar 범위를 사용하면 일반적으로 refresh token이 **7일 후 만료**됩니다. 짧은 access token은 서버가 갱신하지만 refresh token 만료, 권한 철회, 계정 정책에 따른 거절은 강사 재연결이 필요합니다. 장기 운영 시 External 앱은 **In production** 게시와 범위·대상에 따라 필요한 OAuth 검증을 완료합니다. 조직 내부 전용 앱은 Workspace 관리자의 정책을 확인합니다. 게시 후에도 권한 철회와 토큰 만료가 발생할 수 있습니다. 강사 관리의 **다시 연결**에는 원래 Google 계정을 사용합니다. **연결 해제**는 LMS의 암호문을 폐기하고 Google 토큰 철회를 요청합니다. 철회 서비스에 장애가 있으면 Google 계정의 앱 액세스 화면에서도 철회합니다. [토큰 만료 조건](https://developers.google.com/identity/protocols/oauth2#expiration) · [운영 준비 및 OAuth 검증](https://developers.google.com/identity/protocols/oauth2/production-readiness)

## 실제 연동 인수 검증

- 지정된 테스트 강사·테스트 캘린더로 승인, 해제, 동일 계정 재연결을 수행하고 캘린더 공유 설정과 조직 정책을 확인합니다.
- 각 원본 캘린더에 바쁜 구간을 설정해 공개 주간·월간 및 신청 창에서 여유 시간까지 차단되는지 확인합니다.
- 지정된 테스트 수신함 한 곳에서 생성·변경·취소 알림, 제목, 180분, 참석자 권한, 응답 상태를 확인합니다. 알림 요청은 `sendUpdates=all`이며 실제 메일 전달과 학생 캘린더 자동 추가는 Google 및 수신자 설정의 영향을 받습니다.
- Cron 실행 이력, Vercel 함수 시간 제한, 재연결·재시도 후 큐 회복, 초대 응답 갱신을 확인합니다. FreeBusy 확인 후 외부 사용자가 사적으로 일정을 추가하는 경쟁은 Google과 LMS 사이의 단일 트랜잭션으로 차단할 수 없습니다. 강사 시간표에서 후속 충돌을 확인합니다.

## 로컬 재현

Linux x64, Node.js 24에서 저장소 의존성을 설치하고 일반 사용자로 `node scripts/test-tutoring-bookings.mjs`를 실행합니다. 폐기 가능한 PostgreSQL, 가상 수강생, 모의 Google HTTP 응답으로 회차와 작업자의 재시도까지 검증합니다. OAuth 요청 경계는 `npx vitest run src/test/tutor-google-oauth.test.ts`로 확인합니다. 실제 Google 키나 배포 프로젝트 접근은 필요하지 않습니다.
