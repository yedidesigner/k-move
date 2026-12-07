BEGIN;

-- This migration never enables writes. Only a disposable database owner seeds
-- the sandbox roster and opts in. No client RPC can change the gate or roster.
CREATE TABLE private.tutor_sandbox (
  singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
  enabled boolean NOT NULL DEFAULT false,
  fixture_calendar_ready boolean NOT NULL DEFAULT false
);
INSERT INTO private.tutor_sandbox DEFAULT VALUES;
CREATE TABLE private.tutor_accounts (
  student uuid PRIMARY KEY REFERENCES public.kmove_profiles(id),
  test_scope boolean NOT NULL,
  last_total integer NOT NULL DEFAULT 0 CHECK(last_total BETWEEN 0 AND 1000000),
  last_cycle integer NOT NULL DEFAULT 4 CHECK(last_cycle BETWEEN 1 AND 4),
  settled_through timestamptz,
  UNIQUE(student,test_scope)
);
CREATE TABLE private.tutor_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student uuid NOT NULL,
  test_scope boolean NOT NULL,
  student_name text NOT NULL,
  start_at timestamptz NOT NULL,
  end_at timestamptz NOT NULL CHECK(end_at-start_at=interval '180 minutes'),
  state text NOT NULL DEFAULT 'scheduled' CHECK(state IN ('scheduled','cancelled','completed','no_show','makeup')),
  consumed boolean,
  total integer NOT NULL,
  cycle integer NOT NULL CHECK(cycle BETWEEN 1 AND 4),
  revision integer NOT NULL DEFAULT 1,
  external_event_id text UNIQUE,
  sync_state text NOT NULL DEFAULT 'local' CHECK(sync_state IN ('local','pending','confirmed','failed','cancel_pending','cancelled')),
  FOREIGN KEY(student,test_scope) REFERENCES private.tutor_accounts(student,test_scope),
  CHECK ((state='scheduled')=(consumed IS NULL))
);
-- Each sandbox has its own instructor timetable. Keep concurrent insert
-- protection even if a future writer bypasses the scheduling RPC.
CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;
SET LOCAL search_path = pg_catalog,extensions;
ALTER TABLE private.tutor_bookings ADD CONSTRAINT tutor_exclusive_time
  EXCLUDE USING gist (test_scope WITH =, tstzrange(start_at,end_at,'[)') WITH &&)
  WHERE (state <> 'cancelled');
-- Phase 3 worker contract: a move retains the booking's confirmed interval
-- until provider acknowledgement. A revision + operation has one durable key.
-- No worker or Google credentials are installed in phase 2.
CREATE TABLE private.tutor_calendar_jobs (
  booking_id uuid NOT NULL REFERENCES private.tutor_bookings(id),
  revision integer NOT NULL,
  operation text NOT NULL CHECK(operation IN ('create','move','retitle','cancel')),
  request_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  proposed_start timestamptz,
  expected_title text,
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','running','failed','done')),
  external_check text NOT NULL DEFAULT 'unknown' CHECK(external_check IN ('unknown','busy','free','unavailable')),
  attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0),
  PRIMARY KEY(booking_id,revision,operation)
);
ALTER TABLE private.tutor_calendar_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.tutor_calendar_jobs FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE private.tutor_commands (
  actor uuid NOT NULL, request_id uuid NOT NULL, command jsonb NOT NULL, result uuid,
  PRIMARY KEY(actor,request_id)
);
ALTER TABLE private.tutor_sandbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.tutor_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.tutor_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.tutor_commands ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.tutor_sandbox,private.tutor_accounts,private.tutor_bookings,private.tutor_commands
  FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE private.kmove_tutoring_settings ADD COLUMN allow_overnight boolean NOT NULL DEFAULT false;

-- A managed account must still be enabled and past its initial PIN.
-- Either an active tutoring membership or active private enrollment qualifies.
CREATE FUNCTION private.tutor_enrolled(who uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT EXISTS (SELECT FROM public.kmove_profiles p WHERE p.id=who AND p.role='student')
 AND (NOT EXISTS (SELECT FROM public.kmove_classroom_accounts WHERE user_id=who)
      OR EXISTS(SELECT FROM public.kmove_classroom_accounts a,private.kmove_classroom_settings s
                WHERE a.user_id=who AND a.enabled AND s.enabled))
 AND (EXISTS(SELECT FROM public.kmove_classroom_accounts a
             JOIN public.kmove_class_memberships m ON m.user_id=a.user_id AND m.status='active'
             JOIN public.kmove_classrooms c ON c.id=m.class_id AND c.is_test=a.is_test
             WHERE a.user_id=who AND c.kind='tutoring' AND c.status='active')
      OR EXISTS(SELECT FROM public.kmove_enrollments e WHERE e.user_id=who AND e.student_type='private' AND e.status='active'))
$$;
REVOKE ALL ON FUNCTION private.tutor_enrolled(uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.kmove_tutoring_role() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT CASE WHEN private.is_kmove_instructor() THEN 'instructor'
 WHEN private.tutor_enrolled(auth.uid()) AND NOT private.kmove_classroom_needs_pin()
 AND NOT private.kmove_tutoring_needs_pin() THEN 'student'
 ELSE 'ineligible' END
$$;

ALTER FUNCTION public.kmove_tutoring_save_settings(jsonb,integer) SET SCHEMA private;
ALTER FUNCTION private.kmove_tutoring_save_settings(jsonb,integer) RENAME TO tutor_save_windows;
REVOKE ALL ON FUNCTION private.tutor_save_windows(jsonb,integer) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.kmove_tutoring_save_settings(p_settings jsonb,p_revision integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT private.is_kmove_instructor() THEN RAISE insufficient_privilege; END IF;
 IF p_settings ? 'allow_overnight' AND jsonb_typeof(p_settings->'allow_overnight') <> 'boolean'
 THEN RAISE invalid_parameter_value; END IF;
 PERFORM private.tutor_save_windows(p_settings-'allow_overnight',p_revision);
 UPDATE private.kmove_tutoring_settings SET allow_overnight=coalesce((p_settings->>'allow_overnight')::boolean,allow_overnight) WHERE singleton;
 RETURN public.kmove_tutoring_get_settings();
END $$;

CREATE FUNCTION private.tutor_hours(d date,s private.kmove_tutoring_settings) RETURNS int4multirange
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 WITH spans AS (
 SELECT int4range(start_minute,end_minute,'[)') r,true opened FROM jsonb_to_recordset(s.windows) w(weekday int,start_minute int,end_minute int)
 WHERE weekday=extract(dow FROM d)
 UNION ALL SELECT int4range(start_minute,end_minute,'[)'),kind='open' FROM jsonb_to_recordset(s.exceptions) e(date date,kind text,start_minute int,end_minute int)
 WHERE date=d
 )
 SELECT CASE WHEN d=ANY(s.holidays) THEN '{}'::int4multirange ELSE
 coalesce(range_agg(r) FILTER(WHERE opened),'{}')-coalesce(range_agg(r) FILTER(WHERE NOT opened),'{}') END FROM spans
$$;

CREATE FUNCTION private.tutor_day_slots(d date,s private.kmove_tutoring_settings) RETURNS SETOF timestamptz
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT (d::timestamp+make_interval(mins=>m)) AT TIME ZONE 'Asia/Seoul'
 FROM unnest(private.tutor_hours(d,s)) r
 CROSS JOIN LATERAL generate_series(((lower(r)+s.step_minutes-1)/s.step_minutes)*s.step_minutes,upper(r)-1,s.step_minutes) m
 WHERE m+180<=upper(r) OR (s.allow_overnight AND upper(r)=1440 AND m+180>1440
 AND private.tutor_hours(d+1,s) @> int4range(0,greatest(0,m+180-1440),'[)'))
$$;

CREATE OR REPLACE FUNCTION private.kmove_tutoring_week_slots(p_week_start date,p_at timestamptz,include_carry boolean)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('start_at',t,'end_at',t+interval '3 hours') ORDER BY t),'[]')
 FROM private.kmove_tutoring_settings s CROSS JOIN generate_series(CASE WHEN include_carry THEN -1 ELSE 0 END,6) i
 CROSS JOIN LATERAL private.tutor_day_slots(p_week_start+i,s) t
 WHERE p_week_start BETWEEN (p_at AT TIME ZONE 'Asia/Seoul')::date-6 AND (p_at AT TIME ZONE 'Asia/Seoul')::date+s.horizon_days
 AND t BETWEEN p_at+make_interval(hours=>s.notice_hours) AND p_at+s.horizon_days*interval '24 hours'
 AND (i>=0 OR t+interval '3 hours' > p_week_start::timestamp AT TIME ZONE 'Asia/Seoul')
$$;

CREATE FUNCTION private.tutor_actor_role() RETURNS text LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE actor_role text:=public.kmove_tutoring_role();
BEGIN
 IF actor_role='ineligible' OR auth.uid() IS NULL THEN RAISE insufficient_privilege; END IF;
 RETURN actor_role;
END $$;

CREATE FUNCTION private.tutor_enabled() RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT enabled AND (private.is_kmove_instructor() OR EXISTS(
 SELECT FROM private.tutor_accounts a LEFT JOIN public.kmove_classroom_accounts c ON c.user_id=a.student
 WHERE a.student=auth.uid() AND a.test_scope=coalesce(c.is_test,false))) FROM private.tutor_sandbox
$$;

CREATE FUNCTION private.tutor_overlaps(t timestamptz, scope boolean, skip uuid, buffer_m int) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT EXISTS(SELECT FROM private.tutor_bookings b WHERE b.test_scope=scope AND b.id IS DISTINCT FROM skip
 AND b.state<>'cancelled' AND b.start_at < t+interval '3 hours'+make_interval(mins=>buffer_m)
 AND b.end_at > t-make_interval(mins=>buffer_m))
$$;

CREATE FUNCTION private.tutor_resequence(who uuid) RETURNS void LANGUAGE sql SET search_path='' AS $$
 WITH planned AS (
 SELECT b.id,a.last_total+row_number() OVER w AS n,1+mod(a.last_cycle+row_number() OVER w-1,4) AS c
 FROM private.tutor_bookings b JOIN private.tutor_accounts a ON a.student=b.student
 WHERE b.student=who AND b.state='scheduled' WINDOW w AS (ORDER BY b.start_at,b.id)
 )
 UPDATE private.tutor_bookings b SET total=p.n,cycle=p.c,revision=b.revision+1,
 sync_state=CASE WHEN b.sync_state='local' THEN 'local' ELSE 'pending' END
 FROM planned p WHERE b.id=p.id AND (b.total,b.cycle) IS DISTINCT FROM (p.n,p.c)
$$;

CREATE FUNCTION public.kmove_tutor_dashboard() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path='' AS $$
DECLARE teacher boolean:=private.tutor_actor_role()='instructor'; result jsonb;
BEGIN
 IF NOT private.tutor_enabled() THEN RETURN '{"enabled":false,"accounts":[],"bookings":[]}'::jsonb; END IF;
 SELECT jsonb_build_object('enabled',true,'accounts',(
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.student,'name',p.username,'last_total',a.last_total,'last_cycle',a.last_cycle,'test_scope',a.test_scope) ORDER BY p.username),'[]')
 FROM private.tutor_accounts a JOIN public.kmove_profiles p ON p.id=a.student WHERE teacher OR a.student=auth.uid()),
 'bookings',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',b.id,'student',b.student,'name',b.student_name,
 'start_at',b.start_at,'end_at',b.end_at,'state',b.state,'total',b.total,'cycle',b.cycle,'revision',b.revision,'consumed',b.consumed,
 'can_change',b.state='scheduled' AND b.start_at>statement_timestamp() AND b.start_at>=statement_timestamp()+make_interval(hours=>s.change_notice_hours),
 'can_settle',teacher AND b.state='scheduled' AND b.end_at<=statement_timestamp() AND NOT EXISTS(
   SELECT FROM private.tutor_bookings older WHERE older.student=b.student AND older.state='scheduled' AND older.start_at<b.start_at),
 'conflict',teacher AND b.state='scheduled' AND b.start_at>=statement_timestamp() AND
 (NOT EXISTS (SELECT FROM private.tutor_day_slots((b.start_at AT TIME ZONE 'Asia/Seoul')::date,s) t WHERE t=b.start_at)
 OR private.tutor_overlaps(b.start_at,b.test_scope,b.id,s.buffer_minutes))) ORDER BY b.start_at),'[]')
 FROM private.tutor_bookings b WHERE teacher OR b.student=auth.uid())) INTO result
 FROM private.kmove_tutoring_settings s;
 RETURN result;
END $$;

-- Offer the same choices the write RPC will accept. Re-evaluate after taking
-- the policy row lock when committing; the preview itself never holds a slot.
CREATE FUNCTION public.kmove_tutor_choices(p_week date,p_booking uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path='' AS $$
DECLARE teacher boolean:=private.tutor_actor_role()='instructor'; who uuid:=auth.uid(); scope boolean;
 s private.kmove_tutoring_settings; a private.tutor_accounts; b private.tutor_bookings;
 result jsonb; at_time timestamptz:=statement_timestamp();
BEGIN
 IF NOT private.tutor_enabled() OR NOT (SELECT fixture_calendar_ready FROM private.tutor_sandbox) THEN RETURN '[]'; END IF;
 SELECT * INTO STRICT s FROM private.kmove_tutoring_settings;
 IF p_booking IS NOT NULL THEN
 SELECT * INTO b FROM private.tutor_bookings WHERE id=p_booking AND (teacher OR student=who);
 IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
 IF b.state<>'scheduled' OR b.start_at<=at_time OR b.start_at<at_time+make_interval(hours=>s.change_notice_hours) THEN RETURN '[]'; END IF;
 who:=b.student;
 END IF;
 SELECT * INTO a FROM private.tutor_accounts WHERE student=who;
 IF NOT FOUND OR NOT private.tutor_enrolled(who) OR a.test_scope<>coalesce((SELECT is_test FROM public.kmove_classroom_accounts WHERE user_id=who),false) THEN RETURN '[]'; END IF;
 IF p_booking IS NULL AND (SELECT count(*) FROM private.tutor_bookings WHERE student=who AND state='scheduled' AND start_at>at_time)>=s.max_future THEN RETURN '[]'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('start_at',t,'end_at',t+interval '3 hours',
 'total',a.last_total+n+1,'cycle',1+mod(a.last_cycle+n,4)) ORDER BY t),'[]') INTO result
 FROM jsonb_array_elements(private.kmove_tutoring_week_slots(p_week,at_time,true)) j
 CROSS JOIN LATERAL (SELECT (j->>'start_at')::timestamptz t) slot
 CROSS JOIN LATERAL (SELECT count(*) n FROM private.tutor_bookings x WHERE x.student=who AND x.id IS DISTINCT FROM p_booking AND x.state='scheduled' AND x.start_at<t) previous
 WHERE t>at_time AND NOT private.tutor_overlaps(t,a.test_scope,p_booking,s.buffer_minutes);
 RETURN result;
END $$;

CREATE FUNCTION public.kmove_tutor_command(p_action text,p_request uuid,p_booking uuid DEFAULT NULL,p_start timestamptz DEFAULT NULL,
 p_revision int DEFAULT NULL,p_student uuid DEFAULT NULL,p_total int DEFAULT NULL,p_cycle int DEFAULT NULL,p_consume boolean DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET timezone='UTC' AS $$
DECLARE teacher boolean:=private.tutor_actor_role()='instructor'; who uuid:=auth.uid(); actor_id uuid:=who;
 s private.kmove_tutoring_settings; a private.tutor_accounts; b private.tutor_bookings; prev private.tutor_commands;
 payload jsonb:=jsonb_build_array(p_action,p_booking,p_start,p_revision,p_student,p_total,p_cycle,p_consume);
 result uuid; at_time timestamptz;
BEGIN
 -- One instructor resource. Serialize against settings edits AND all student
 -- writes, then take a fresh clock and snapshots at READ COMMITTED.
 IF NOT private.tutor_enabled() THEN RAISE insufficient_privilege; END IF;
 -- Mark the shared tuple as written as well as locked. A repeatable-read
 -- writer with an obsolete snapshot then receives a serialization failure.
 UPDATE private.kmove_tutoring_settings SET singleton=true WHERE singleton RETURNING * INTO STRICT s;
 IF NOT private.tutor_enabled() OR p_request IS NULL THEN RAISE insufficient_privilege; END IF;
 at_time:=clock_timestamp();
 SELECT * INTO prev FROM private.tutor_commands WHERE actor=who AND request_id=p_request;
 IF FOUND THEN
   IF prev.command IS DISTINCT FROM payload THEN RAISE EXCEPTION '다른 요청에 사용된 키입니다.'; END IF;
   RETURN prev.result;
 END IF;
 IF p_action='baseline' THEN
   IF NOT teacher OR p_student IS NULL THEN RAISE insufficient_privilege; END IF;
   UPDATE private.tutor_accounts SET last_total=p_total,last_cycle=p_cycle WHERE student=p_student AND settled_through IS NULL;
   IF NOT FOUND THEN RAISE EXCEPTION '소모 기록 확정 후에는 시작값을 변경할 수 없습니다.'; END IF;
   who:=p_student;
 ELSIF p_action IN ('create','move','cancel','completed','no_show','makeup') THEN
   IF p_action='create' THEN
     IF teacher OR p_booking IS NOT NULL OR p_student IS NOT NULL THEN RAISE insufficient_privilege; END IF;
   ELSE
     SELECT * INTO b FROM private.tutor_bookings WHERE id=p_booking AND (teacher OR student=actor_id);
     IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
     IF b.state<>'scheduled' OR b.revision IS DISTINCT FROM p_revision THEN RAISE EXCEPTION '예약이 변경되었습니다. 다시 확인하세요.'; END IF;
     who:=b.student; result:=b.id;
   END IF;
   SELECT * INTO STRICT a FROM private.tutor_accounts WHERE student=who;
   IF p_action IN ('move','cancel') AND (b.start_at<=at_time OR b.start_at<at_time+make_interval(hours=>s.change_notice_hours))
      THEN RAISE EXCEPTION '변경·취소 가능 시간이 지났습니다.'; END IF;
   IF p_action IN ('create','move') THEN
     IF NOT (SELECT fixture_calendar_ready FROM private.tutor_sandbox) THEN
       RAISE EXCEPTION '일정 조회가 확인되지 않아 예약할 수 없습니다.';
     END IF;
     IF NOT private.tutor_enrolled(who) OR a.test_scope<>coalesce((SELECT is_test FROM public.kmove_classroom_accounts WHERE user_id=who),false)
       THEN RAISE insufficient_privilege; END IF;
     IF p_start IS NULL OR NOT isfinite(p_start) OR p_start<=at_time
       OR p_start NOT BETWEEN at_time+make_interval(hours=>s.notice_hours) AND at_time+s.horizon_days*interval '24 hours'
       OR NOT EXISTS (SELECT FROM private.tutor_day_slots((p_start AT TIME ZONE 'Asia/Seoul')::date,s) t WHERE t=p_start)
       THEN RAISE EXCEPTION '운영 시간 또는 예약 기한을 확인하세요.'; END IF;
     IF private.tutor_overlaps(p_start,a.test_scope,p_booking,s.buffer_minutes) THEN RAISE EXCEPTION '수업 또는 여유 시간과 겹칩니다.'; END IF;
     IF p_action='create' AND (SELECT count(*) FROM private.tutor_bookings WHERE student=who AND state='scheduled' AND start_at>at_time)>=s.max_future
       THEN RAISE EXCEPTION '예정 예약 한도에 도달했습니다.'; END IF;
     IF p_action='create' THEN
       INSERT INTO private.tutor_bookings(student,test_scope,student_name,start_at,end_at,total,cycle)
       SELECT who,a.test_scope,username,p_start,p_start+interval '3 hours',a.last_total+1,1+mod(a.last_cycle,4)
       FROM public.kmove_profiles WHERE id=who RETURNING id INTO STRICT result;
     ELSE
       UPDATE private.tutor_bookings SET start_at=p_start,end_at=p_start+interval '3 hours',revision=revision+1,
       sync_state=CASE WHEN sync_state='local' THEN 'local' ELSE 'pending' END WHERE id=result;
     END IF;
   ELSIF p_action='cancel' THEN
     UPDATE private.tutor_bookings SET state='cancelled',consumed=false,revision=revision+1,
     sync_state=CASE WHEN sync_state='local' THEN 'local' ELSE 'cancel_pending' END WHERE id=result;
   ELSE
     IF NOT teacher THEN RAISE insufficient_privilege; END IF;
     IF b.end_at>at_time OR p_consume IS NULL OR (p_action='makeup' AND p_consume)
       OR EXISTS(SELECT FROM private.tutor_bookings WHERE student=who AND state='scheduled' AND start_at<b.start_at)
       THEN RAISE EXCEPTION '종료된 수업부터 시간순으로 처리하세요. 무료 보충은 미소모입니다.'; END IF;
     UPDATE private.tutor_bookings SET state=p_action,consumed=p_consume,revision=revision+1 WHERE id=result;
     UPDATE private.tutor_accounts SET settled_through=b.start_at,
       last_total=CASE WHEN p_consume THEN b.total ELSE last_total END,
       last_cycle=CASE WHEN p_consume THEN b.cycle ELSE last_cycle END WHERE student=who;
   END IF;
 ELSE RAISE invalid_parameter_value;
 END IF;
 PERFORM private.tutor_resequence(who);
 INSERT INTO private.tutor_commands VALUES(actor_id,p_request,payload,result);
 RETURN result;
END $$;

REVOKE ALL ON FUNCTION private.tutor_hours(date,private.kmove_tutoring_settings), private.tutor_day_slots(date,private.kmove_tutoring_settings),
 private.tutor_actor_role(),private.tutor_enabled(),private.tutor_overlaps(timestamptz,boolean,uuid,int),private.tutor_resequence(uuid)
 FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.kmove_tutoring_save_settings(jsonb,int),public.kmove_tutor_dashboard(),public.kmove_tutor_choices(date,uuid),
 public.kmove_tutor_command(text,uuid,uuid,timestamptz,int,uuid,int,int,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kmove_tutoring_save_settings(jsonb,int),public.kmove_tutor_dashboard(),public.kmove_tutor_choices(date,uuid),
 public.kmove_tutor_command(text,uuid,uuid,timestamptz,int,uuid,int,int,boolean) TO authenticated;
COMMIT;
