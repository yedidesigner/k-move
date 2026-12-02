# PR #36 Google Calendar 실연동 테스트

모든 단계는 기존 프로젝트의 승인된 격리 환경에서 진행합니다. A의 증빙이 확보되어야 Google 연결을 시작할 수 있습니다. DB 적용, 외부 OAuth, 초대 발송은 대상과 동작별로 강사가 별도 승인합니다. 환경변수 이름과 콜백 URI는 [강사 설정 안내](tutoring-google-calendar.md)에 있습니다.

## Phase A · 배포와 데이터 격리

- [ ] PR head SHA와 Vercel의 Ready 배포 SHA, 고정 브랜치 별칭을 대조합니다. Vercel에서 해당 브랜치 전용 Preview 변수 범위와 시스템 변수 노출을 확인합니다.
- [ ] 강사가 Supabase 대시보드에서 운영 ref와 기존 프로젝트에 속한 별도의 테스트 DB 브랜치 ref를 확인합니다. 별도 스키마나 테스트 학생 표시만으로는 브라우저 Auth와 PostgREST 접근을 격리할 수 없습니다. 독립 DB와 테스트용 Auth 사용자·키를 사용합니다. 테스트 DB의 실제 학생, 운영 refresh token, Vault 비밀, cron 스케줄, 미완료 운영 작업이 없음을 관리자가 확인합니다.
- [ ] **테스트 DB에 대한 승인 후** 필요한 마이그레이션을 적용하고 승인된 테스트 DB의 SQL Editor에서 아래 SQL로 식별자를 한 번 발급합니다. 이미 등록된 식별자는 해당 DB에서 조회합니다. 복제본에서 재사용하지 않습니다.

```sql
insert into private.tutor_test_identity(instance_id) values (gen_random_uuid())
on conflict (singleton) do nothing;
select instance_id from private.tutor_test_identity;
select booking_enabled, secret is not null as connected from private.tutor_google;
```

- [ ] Preview의 VITE URL·공개 키, 서버 전용 service role 키·두 ref·UUID를 입력하고 해당 Preview를 다시 빌드합니다. 운영 예약 게이트가 닫혔음을 확인합니다.
- [ ] Preview의 `GET /api/tutoring/google/preview-db` 응답 ref를 Supabase 대시보드와 대조합니다. 배포 관리자만 작업자 비밀을 Authorization Bearer 헤더로 전달해 읽기 전용 `POST /api/tutoring/google/preflight`에서 `isolated_test_db=true`와 같은 ref를 확인합니다. 브라우저의 Supabase 호출은 이 Preview 검사가 성공한 뒤에 시작합니다. 보고서에 인증 헤더를 붙여넣지 않습니다.

## Phase B · 승인받은 강사 연결과 읽기

- [ ] 대상 강사의 Google sub, OAuth 테스트 사용자, 고정 콜백, 비공개 전용 캘린더 ID, 허용할 테스트 원본 ID와 수신함을 입력합니다. 테스트 계정에 조직 전체 공개, 자동 전달·그룹 주소가 없는지 확인합니다.
- [ ] OAuth 승인 후 지정한 강사만 최초 연결·재연결에 성공하는지 확인합니다. 캘린더의 소유·공유 권한을 확인하고 FreeBusy에 넣을 원본만 선택합니다.
- [ ] 테스트 원본에 미리 승인된 가상 바쁜 구간으로 여유 시간까지 닫히는지 봅니다. 원본 접근 실패·조회 만료 시 후보가 닫히고 공개 응답에 식별자·제목·참석자가 없는지 확인합니다.

## Phase C · 테스트 수신함으로만 초대

- [ ] 초대 대상과 생성·변경·취소 작업을 승인받은 후 **격리 DB에서만** 예약 게이트를 엽니다. 확인한 테스트 수신 주소와 활성 수강 권한을 지정합니다.
- [ ] 180분 예약 1건을 제출하고 같은 요청을 재시도합니다. 이벤트 하나, 참석자 한 명, 결정적 ID, 시간·제목·회차, 수신함 알림과 LMS 확정 상태를 대조합니다. 변경·취소 및 앞 회차 삽입 시 제목 갱신도 확인합니다.
- [ ] 승인 범위에서 테스트 이벤트의 제목·참석자 또는 학생의 이메일·권한을 변경한 경우 쓰기 중단, 강사 경고, 기존 시간 점유를 확인합니다. 추가 참석자가 필요한 검증은 모의 API를 기본으로 합니다. Google UI 자체에서 초대가 발송될 수 있습니다.
- [ ] 응답 유실, 오래된 임대, 역전된 버전은 로컬 모의 API 검증 결과를 사용합니다. 실제 재시도가 승인된 경우 이벤트 ID, etag, 버전, 마지막 승인 결과를 먼저 대조합니다.

## Phase D · 작업 추적, 중지, 대조

- [ ] 승인된 테스트 DB의 Vault에 **고정 브랜치** worker HTTPS 주소와 해당 Preview 전용 자격 증명을 설정합니다. 배포 보호를 쓰면 승인된 호출 경로를 먼저 마련합니다. 승인 후 [Cron 설치 SQL](sql/tutor-google-worker.sql)을 적용합니다.
- [ ] 같은 실행에 대해 Cron 제출 → pg_net HTTP 응답 → Vercel 함수 로그의 `tutor_worker`와 `run` → 큐의 `request_id`를 연결합니다. 다음 쿼리는 소유자 전용 읽기 검사입니다.

```sql
select d.runid, r.run_id, d.start_time, d.end_time, d.status
from cron.job_run_details d join cron.job j using(jobid)
left join private.tutor_worker_runs r on r.cron_pid=d.job_pid
 and r.submitted_at between d.start_time and coalesce(d.end_time,now())
where j.jobname='kmove-tutor-google' order by d.start_time desc limit 10;

select r.run_id, r.submitted_at, r.request_id, h.status_code, h.timed_out,
       h.error_msg, h.content
from private.tutor_worker_runs r left join net._http_response h on h.id=r.request_id
order by r.submitted_at desc limit 10;

select j.request_id,j.operation,j.revision,j.status,j.attempts,j.error_kind,
       b.pending_action,b.sync_state,b.provider_issue
from private.tutor_calendar_jobs j join private.tutor_bookings b on b.id=j.booking_id
where j.request_id = '<worker 응답 jobs[].id>'::uuid;
```

- [ ] 정상 처리의 증빙은 HTTP 200, 일치하는 run ID, 해당 작업의 `result=ok`, `acknowledged=true`, DB `status=done`과 기대한 예약 상태입니다. `jobs=[]`는 처리할 작업이 없었다는 뜻입니다. `retry`, `held`, `conflict`, `acknowledged=false`는 각각 재확인합니다. 함수가 중간 종료된 경우 같은 run의 `tutor_worker_job` 로그와 DB 큐를 대조합니다. 응답 지연·배포 보호의 401/403, 함수 시간 초과와 5xx도 기록합니다. pg_net 응답은 기본적으로 약 6시간 뒤 정리되므로 즉시 확인합니다.
- [ ] 게이트를 닫을 때 승인된 테스트 DB에서 `booking_enabled=false`로 설정하고 시각과 미완료 작업을 기록합니다. 중지로 연결 세대가 바뀌며 예전 작업자는 결과를 확정할 수 없습니다. Cron은 `gate_closed`를 반환합니다. 이미 Google로 전송된 요청은 성공했을 수 있습니다.
- [ ] 해당 요청의 결정적 이벤트 ID로 **읽기만** 하여 예약 식별자·Google 버전·제목·시간·전체 참석자와 마지막 완료 작업을 대조합니다. 생성은 대상 하나, 변경은 기존·요청 시간 둘 다, 취소는 이벤트의 생존·삭제 여부를 확인합니다. 응답 유실 시 점유를 유지하고 임대를 임의 해제하거나 재초대하지 않습니다.
- [ ] 강사가 원인을 해소하고 재개를 승인한 후 테스트 게이트를 다시 엽니다. 만료된 임대는 다시 읽고 처리합니다. 수동 확인으로 보류된 작업은 해당 예약의 **재시도**로만 깨웁니다. 큐·실제 이벤트·점유를 대조한 후 게이트를 다시 닫고 테스트 Cron 중단 및 연결 해제는 별도로 승인받습니다.

### 수신 주소·권한 변경 정책

초대 수신 주소는 예약 생성 때 고정합니다. 주소가 바뀌어도 기존 이벤트의 참석자를 자동 교체하지 않습니다. 새 예약에는 현재 검증된 주소를 사용합니다. 수강 권한 해제는 기존 Google 초대를 회수하지 않습니다. 기존 예약과 회차는 보존하며 작업자는 생성·시간 변경·취소·제목 갱신 직전에 현재 권한·주소·게이트·임대를 다시 확인합니다. 불일치 시 자동 전송을 보류하고 기존 시간 및 임시 점유를 유지합니다. 강사는 해당 학생과 기존 초대의 처리 방안을 확인하고 별도 승인된 조치로 해결합니다. 확인을 통과하기 위해 이전 주소나 권한을 임의로 복원하지 않습니다. 제출된 Google 요청과 이후 권한 변경 사이에는 분산 트랜잭션이 없으므로 이 경우 Phase D의 읽기 대조가 필요합니다.
