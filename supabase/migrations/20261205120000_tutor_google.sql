BEGIN;
CREATE TABLE private.tutor_google (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 booking_enabled boolean NOT NULL DEFAULT false,
 owner_id uuid REFERENCES public.kmove_profiles(id), subject text, secret text, calendar_id text,
 sources text[] NOT NULL DEFAULT '{}', generation integer NOT NULL DEFAULT 0,
 checked_at timestamptz, check_started timestamptz, coverage tstzrange, busy tstzmultirange,
 issue text
);
INSERT INTO private.tutor_google DEFAULT VALUES;
CREATE TABLE private.tutor_oauth (
 state text PRIMARY KEY, owner_id uuid NOT NULL, verifier text NOT NULL, expires timestamptz NOT NULL
);
CREATE TABLE private.tutor_google_students (
 student uuid PRIMARY KEY REFERENCES private.tutor_accounts(student), enabled boolean NOT NULL,
 email text, verified_by uuid, verified_at timestamptz
);
CREATE TABLE private.tutor_google_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor uuid NOT NULL, student uuid NOT NULL,
 booking uuid, action text NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now(),
 old_start timestamptz, new_start timestamptz
);
ALTER TABLE private.tutor_google ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.tutor_oauth ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.tutor_google_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.tutor_google_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.tutor_google,private.tutor_oauth,private.tutor_google_students,private.tutor_google_audit FROM PUBLIC,anon,authenticated,service_role;

ALTER TABLE private.tutor_bookings ADD COLUMN google_managed boolean NOT NULL DEFAULT false,
 ADD COLUMN pending_action text CHECK(pending_action IN ('create','move','cancel')),
 ADD COLUMN move_to timestamptz, ADD COLUMN provider_issue text, ADD COLUMN rsvp_checked timestamptz, ADD COLUMN invitation text, ADD COLUMN invite_email text;
ALTER TABLE private.tutor_calendar_jobs ADD COLUMN lease uuid, ADD COLUMN due_at timestamptz NOT NULL DEFAULT now(),
 ADD COLUMN error_kind text;
CREATE INDEX tutor_jobs_due ON private.tutor_calendar_jobs(due_at) WHERE status<>'done';
CREATE INDEX tutor_jobs_booking ON private.tutor_calendar_jobs(booking_id,revision);

-- A database contains either fixture writers or live writers. Existing fixture rows cannot be enrolled as live.
CREATE FUNCTION private.tutor_sandbox_guard() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF new.enabled AND EXISTS(SELECT FROM private.tutor_google_students) THEN RAISE EXCEPTION '개발 데이터베이스를 분리하세요.'; END IF;
 RETURN new;
END $$;
CREATE TRIGGER tutor_sandbox_guard BEFORE UPDATE ON private.tutor_sandbox FOR EACH ROW EXECUTE FUNCTION private.tutor_sandbox_guard();

CREATE FUNCTION public.kmove_tutor_google_student(p_student uuid,p_enabled boolean,p_email text,p_verified boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE address text:=lower(trim(p_email));
BEGIN
 IF NOT private.is_kmove_instructor() THEN RAISE insufficient_privilege; END IF;
 PERFORM 1 FROM private.tutor_sandbox FOR UPDATE;
 IF (SELECT enabled FROM private.tutor_sandbox) OR NOT private.tutor_enrolled(p_student)
 OR EXISTS(SELECT FROM public.kmove_classroom_accounts WHERE user_id=p_student AND is_test)
 THEN RAISE insufficient_privilege; END IF;
 IF p_enabled AND (p_verified IS NOT TRUE OR address IS NULL OR length(address)>254 OR address !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
 OR address ~ '\.(local|invalid|test|localhost|example)$' OR address ~ '@(example\.(org|net|com)|localhost)$')
 THEN RAISE EXCEPTION '학생과 확인한 실제 초대 이메일을 입력하세요.'; END IF;
 IF EXISTS(SELECT FROM private.tutor_accounts WHERE student=p_student) AND NOT EXISTS(SELECT FROM private.tutor_google_students WHERE student=p_student)
 THEN RAISE EXCEPTION '개발용 명단과 실제 학생은 분리해야 합니다.'; END IF;
 INSERT INTO private.tutor_accounts(student,test_scope) VALUES(p_student,false) ON CONFLICT DO NOTHING;
 INSERT INTO private.tutor_google_students VALUES(p_student,p_enabled,CASE WHEN p_enabled THEN address END,auth.uid(),now())
 ON CONFLICT(student) DO UPDATE SET enabled=excluded.enabled,email=CASE WHEN excluded.enabled THEN excluded.email ELSE private.tutor_google_students.email END,
 verified_by=excluded.verified_by,verified_at=excluded.verified_at;
 INSERT INTO private.tutor_google_audit(actor,student,action) VALUES(auth.uid(),p_student,CASE WHEN p_enabled THEN 'enable' ELSE 'disable' END);
END $$;

CREATE FUNCTION private.tutor_live_clear(t timestamptz,skip_id uuid,buffer_m int) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 WITH span AS (SELECT tstzrange(t-make_interval(mins=>buffer_m),t+interval '3 hours'+make_interval(mins=>buffer_m),'[)') r)
 SELECT coalesce(g.booking_enabled AND g.secret IS NOT NULL AND g.issue IS NULL AND g.checked_at>statement_timestamp()-interval '2 minutes'
 AND g.coverage @> span.r AND NOT(g.busy && tstzmultirange(span.r))
 AND NOT EXISTS(SELECT FROM private.tutor_bookings b WHERE b.google_managed AND b.state<>'cancelled'
 AND b.id IS DISTINCT FROM skip_id AND (span.r && tstzrange(b.start_at,b.end_at,'[)')
 OR (b.move_to IS NOT NULL AND span.r && tstzrange(b.move_to,b.move_to+interval '3 hours','[)')))),false)
 FROM private.tutor_google g,span
$$;
CREATE FUNCTION private.tutor_public_slots(slots jsonb) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(j ORDER BY j->>'start_at'),'[]') FROM private.kmove_tutoring_settings s,
 jsonb_array_elements(slots) j WHERE private.tutor_live_clear((j->>'start_at')::timestamptz,NULL,s.buffer_minutes)
$$;
CREATE OR REPLACE FUNCTION public.kmove_tutoring_calendar_week(p_week_start date) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_set(w,'{slots}',private.tutor_public_slots(w->'slots')) ||
 jsonb_build_object('valid_until',coalesce(g.checked_at+interval '2 minutes',statement_timestamp()))
 FROM private.tutor_google g,private.kmove_tutoring_calendar_week_at(p_week_start,statement_timestamp()) w
$$;
CREATE OR REPLACE FUNCTION public.kmove_tutoring_week(p_week_start date) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT private.tutor_public_slots(private.kmove_tutoring_week_slots(p_week_start,statement_timestamp(),false))
$$;

ALTER FUNCTION public.kmove_tutor_dashboard() SET SCHEMA private;
ALTER FUNCTION private.kmove_tutor_dashboard() RENAME TO tutor_base_dashboard;
ALTER FUNCTION public.kmove_tutor_choices(date,uuid) SET SCHEMA private;
ALTER FUNCTION private.kmove_tutor_choices(date,uuid) RENAME TO tutor_fixture_choices;
ALTER FUNCTION public.kmove_tutor_command(text,uuid,uuid,timestamptz,int,uuid,int,int,boolean) SET SCHEMA private;
ALTER FUNCTION private.kmove_tutor_command(text,uuid,uuid,timestamptz,int,uuid,int,int,boolean) RENAME TO tutor_base_command;
CREATE OR REPLACE FUNCTION private.tutor_enabled() RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT private.is_kmove_instructor() OR EXISTS(SELECT FROM private.tutor_accounts a LEFT JOIN public.kmove_classroom_accounts c ON c.user_id=a.student
 WHERE a.student=auth.uid() AND a.test_scope=coalesce(c.is_test,false) AND
 (s.enabled OR EXISTS(SELECT FROM private.tutor_google_students g WHERE g.student=a.student))) FROM private.tutor_sandbox s
$$;
CREATE OR REPLACE FUNCTION private.tutor_resequence(who uuid) RETURNS void LANGUAGE sql SET search_path='' AS $$
 WITH planned AS (SELECT b.id,a.last_total+row_number() OVER w AS n,1+mod(a.last_cycle+row_number() OVER w-1,4) AS c
 FROM private.tutor_bookings b JOIN private.tutor_accounts a ON a.student=b.student WHERE b.student=who AND b.state='scheduled'
 WINDOW w AS (ORDER BY b.start_at,b.id))
 UPDATE private.tutor_bookings b SET total=p.n,cycle=p.c,revision=b.revision+1
 FROM planned p WHERE b.id=p.id AND (b.total,b.cycle) IS DISTINCT FROM (p.n,p.c)
$$;
CREATE FUNCTION private.tutor_job(b private.tutor_bookings,op text) RETURNS void LANGUAGE sql SET search_path='' AS $$
 INSERT INTO private.tutor_calendar_jobs(booking_id,revision,operation,proposed_start,expected_title)
 VALUES(b.id,b.revision,op,coalesce(b.move_to,b.start_at),format('%s / %s회차 (%s/4)',b.student_name,b.total,b.cycle))
 ON CONFLICT(booking_id,revision,operation) DO NOTHING
$$;
CREATE FUNCTION private.tutor_title_changed() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF new.google_managed AND new.state='scheduled' AND (old.total,old.cycle) IS DISTINCT FROM (new.total,new.cycle)
 THEN PERFORM private.tutor_job(new,'retitle'); END IF;
 RETURN new;
END $$;
CREATE TRIGGER tutor_title AFTER UPDATE OF total,cycle ON private.tutor_bookings FOR EACH ROW EXECUTE FUNCTION private.tutor_title_changed();

CREATE FUNCTION public.kmove_tutor_dashboard() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE d jsonb:=private.tutor_base_dashboard(); fixture boolean:=(SELECT enabled FROM private.tutor_sandbox);
BEGIN
 IF fixture THEN RETURN d || '{"mode":"fixture"}'::jsonb; END IF;
 RETURN d||jsonb_build_object('mode','google','can_book',EXISTS(SELECT FROM private.tutor_google_students x,private.tutor_google g
 WHERE x.student=auth.uid() AND x.enabled AND g.booking_enabled AND g.secret IS NOT NULL),
 'accounts',(SELECT coalesce(jsonb_agg(a ORDER BY a->>'name'),'[]') FROM jsonb_array_elements(d->'accounts') a JOIN private.tutor_google_students s ON s.student=(a->>'id')::uuid),
 'bookings',(SELECT coalesce(jsonb_agg(j || jsonb_build_object('pending',b.pending_action,'sync',b.sync_state,'invitation',b.invitation,
 'acknowledged',b.external_event_id IS NOT NULL,'provider_issue',b.provider_issue,'move_to',b.move_to,'can_change',(j->>'can_change')::boolean AND b.pending_action IS NULL,
 'can_settle',(j->>'can_settle')::boolean AND b.pending_action IS NULL,
 'conflict',(private.is_kmove_instructor() AND b.provider_issue IS NOT NULL) OR (j->>'conflict')::boolean OR (private.is_kmove_instructor() AND b.state='scheduled' AND EXISTS(SELECT FROM private.tutor_google g,private.kmove_tutoring_settings s
 WHERE g.busy && tstzmultirange(tstzrange(b.start_at-make_interval(mins=>s.buffer_minutes),b.end_at+make_interval(mins=>s.buffer_minutes),'[)')))))
 ORDER BY b.start_at),'[]') FROM jsonb_array_elements(d->'bookings') j JOIN private.tutor_bookings b ON b.id=(j->>'id')::uuid WHERE b.google_managed));
END $$;

CREATE FUNCTION public.kmove_tutor_choices(p_week date,p_booking uuid DEFAULT NULL,p_student uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE teacher boolean:=private.tutor_actor_role()='instructor'; who uuid:=coalesce(p_student,auth.uid()); b private.tutor_bookings;
 s private.kmove_tutoring_settings; a private.tutor_accounts;
BEGIN
 IF p_student IS NOT NULL AND NOT teacher THEN RAISE insufficient_privilege; END IF;
 IF (SELECT enabled FROM private.tutor_sandbox) THEN RETURN private.tutor_fixture_choices(p_week,p_booking); END IF;
 SELECT * INTO STRICT s FROM private.kmove_tutoring_settings;
 IF p_booking IS NOT NULL THEN
 SELECT * INTO b FROM private.tutor_bookings WHERE id=p_booking AND google_managed AND (teacher OR student=auth.uid());
 IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
 IF b.state<>'scheduled' OR b.pending_action IS NOT NULL OR b.start_at<=now() OR b.start_at<now()+make_interval(hours=>s.change_notice_hours) THEN RETURN '[]'; END IF;
 who:=b.student;
 END IF;
 IF NOT private.tutor_enrolled(who) OR NOT EXISTS(SELECT FROM private.tutor_google_students WHERE student=who AND enabled)
 OR EXISTS(SELECT FROM public.kmove_classroom_accounts WHERE user_id=who AND is_test) THEN RETURN '[]'; END IF;
 SELECT * INTO STRICT a FROM private.tutor_accounts WHERE student=who;
 IF p_booking IS NULL AND (SELECT count(*) FROM private.tutor_bookings WHERE student=who AND start_at>now() AND state='scheduled')>=s.max_future THEN RETURN '[]'; END IF;
 RETURN (SELECT coalesce(jsonb_agg(j||jsonb_build_object('total',a.last_total+n+1,'cycle',1+mod(a.last_cycle+n,4)) ORDER BY t),'[]')
 FROM jsonb_array_elements(private.kmove_tutoring_week_slots(p_week,now(),true)) j CROSS JOIN LATERAL (SELECT (j->>'start_at')::timestamptz t) slot
 CROSS JOIN LATERAL (SELECT count(*) n FROM private.tutor_bookings x WHERE x.student=who AND x.id IS DISTINCT FROM p_booking AND x.state='scheduled' AND x.start_at<t) previous
 WHERE t>now() AND private.tutor_live_clear(t,p_booking,s.buffer_minutes));
END $$;
SET LOCAL search_path=pg_catalog,extensions;
ALTER TABLE private.tutor_bookings DROP CONSTRAINT tutor_exclusive_time,
 ADD CONSTRAINT tutor_exclusive_time EXCLUDE USING gist(google_managed WITH =,test_scope WITH =,tstzrange(start_at,end_at,'[)') WITH &&) WHERE(state<>'cancelled');
CREATE OR REPLACE FUNCTION private.tutor_overlaps(t timestamptz,scope boolean,skip uuid,buffer_m int) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT EXISTS(SELECT FROM private.tutor_bookings b WHERE b.test_scope=scope AND b.google_managed=coalesce((SELECT google_managed FROM private.tutor_bookings WHERE id=skip),false)
 AND b.id IS DISTINCT FROM skip AND b.state<>'cancelled' AND b.start_at<t+interval '3 hours'+make_interval(mins=>buffer_m)
 AND b.end_at>t-make_interval(mins=>buffer_m))
$$;

CREATE FUNCTION public.kmove_tutor_command(p_action text,p_request uuid,p_booking uuid DEFAULT NULL,p_start timestamptz DEFAULT NULL,
 p_revision int DEFAULT NULL,p_student uuid DEFAULT NULL,p_total int DEFAULT NULL,p_cycle int DEFAULT NULL,p_consume boolean DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET timezone='UTC' AS $$
DECLARE teacher boolean:=private.tutor_actor_role()='instructor'; who uuid:=auth.uid(); b private.tutor_bookings; a private.tutor_accounts;
 s private.kmove_tutoring_settings; email text; old_start timestamptz; at_time timestamptz; preceding int;
 payload jsonb:=jsonb_build_array(p_action,p_booking,p_start,p_revision,p_student,p_total,p_cycle,p_consume); prev private.tutor_commands;
BEGIN
 IF (SELECT enabled FROM private.tutor_sandbox) THEN
 RETURN private.tutor_base_command(p_action,p_request,p_booking,p_start,p_revision,p_student,p_total,p_cycle,p_consume);
 END IF;
 UPDATE private.kmove_tutoring_settings SET singleton=true WHERE singleton RETURNING * INTO STRICT s;
 at_time:=clock_timestamp();
 IF p_request IS NULL OR (p_student IS NOT NULL AND NOT teacher) THEN RAISE insufficient_privilege; END IF;
 SELECT * INTO prev FROM private.tutor_commands WHERE actor=auth.uid() AND request_id=p_request;
 IF FOUND THEN IF prev.command IS DISTINCT FROM payload THEN RAISE EXCEPTION '이미 사용한 요청 키입니다.'; END IF; RETURN prev.result; END IF;
 IF p_action='baseline' THEN
 IF NOT teacher OR NOT EXISTS(SELECT FROM private.tutor_google_students WHERE student=p_student) THEN RAISE insufficient_privilege; END IF;
 RETURN private.tutor_base_command(p_action,p_request,p_booking,p_start,p_revision,p_student,p_total,p_cycle,p_consume);
 ELSIF p_action='create' THEN
 IF teacher<>(p_student IS NOT NULL) OR p_booking IS NOT NULL THEN RAISE insufficient_privilege; END IF;
 who:=coalesce(p_student,who);
 ELSE
 SELECT * INTO b FROM private.tutor_bookings WHERE id=p_booking AND google_managed AND (teacher OR student=who);
 IF NOT FOUND THEN RAISE insufficient_privilege; END IF;
 who:=b.student; old_start:=b.start_at;
 IF b.state<>'scheduled' OR b.pending_action IS NOT NULL OR b.revision IS DISTINCT FROM p_revision THEN RAISE EXCEPTION '처리 상태를 다시 확인하세요.'; END IF;
 END IF;
 IF p_action IN ('completed','no_show','makeup') THEN
 RETURN private.tutor_base_command(p_action,p_request,p_booking,p_start,p_revision,p_student,p_total,p_cycle,p_consume);
 END IF;
 IF p_action NOT IN ('create','move','cancel') OR NOT (SELECT booking_enabled FROM private.tutor_google) THEN RAISE insufficient_privilege; END IF;
 IF p_action IN ('move','cancel') AND (b.start_at<=at_time OR b.start_at<at_time+make_interval(hours=>s.change_notice_hours)) THEN RAISE EXCEPTION '변경·취소 마감 시간이 지났습니다.'; END IF;
 IF p_action IN ('create','move') THEN
 SELECT g.email INTO email FROM private.tutor_google_students g WHERE g.student=who AND g.enabled AND g.verified_at IS NOT NULL;
 IF email IS NULL OR NOT private.tutor_enrolled(who) OR EXISTS(SELECT FROM public.kmove_classroom_accounts WHERE user_id=who AND is_test) THEN RAISE insufficient_privilege; END IF;
 IF p_start IS NULL OR NOT isfinite(p_start) OR p_start<=at_time OR p_start NOT BETWEEN at_time+make_interval(hours=>s.notice_hours) AND at_time+s.horizon_days*interval '24 hours'
 OR NOT EXISTS(SELECT FROM private.tutor_day_slots((p_start AT TIME ZONE 'Asia/Seoul')::date,s) t WHERE t=p_start)
 OR NOT private.tutor_live_clear(p_start,p_booking,s.buffer_minutes)
 OR NOT EXISTS(SELECT FROM private.tutor_google WHERE checked_at>at_time-interval '20 seconds')
 THEN RAISE EXCEPTION '현재 예약 불가 · 최신 가능 시간을 확인해 주세요.'; END IF;
 END IF;
 IF p_action IN ('create','move') THEN
 SELECT count(*) INTO preceding FROM private.tutor_bookings WHERE student=who AND id IS DISTINCT FROM p_booking AND state='scheduled' AND start_at<p_start;
 SELECT * INTO STRICT a FROM private.tutor_accounts WHERE student=who;
 END IF;
 IF p_action='create' THEN
 IF (SELECT count(*) FROM private.tutor_bookings WHERE student=who AND start_at>at_time AND state='scheduled')>=s.max_future THEN RAISE EXCEPTION '예정 예약 한도에 도달했습니다.'; END IF;
 INSERT INTO private.tutor_bookings(student,test_scope,student_name,start_at,end_at,total,cycle,google_managed,pending_action,sync_state,invite_email)
 SELECT who,false,username,p_start,p_start+interval '3 hours',a.last_total+preceding+1,1+mod(a.last_cycle+preceding,4),true,'create','pending',email FROM public.kmove_profiles WHERE id=who RETURNING * INTO STRICT b;
 ELSE
 UPDATE private.tutor_bookings SET revision=revision+1,pending_action=p_action,move_to=CASE WHEN p_action='move' THEN p_start END,
 sync_state=CASE WHEN p_action='cancel' THEN 'cancel_pending' ELSE 'pending' END WHERE id=b.id RETURNING * INTO STRICT b;
 END IF;
 -- Use the proposed chronological position for the provider title while the DB still holds the original time.
 IF p_action='move' THEN b.total:=a.last_total+preceding+1; b.cycle:=1+mod(a.last_cycle+preceding,4); END IF;
 PERFORM private.tutor_job(b,p_action);
 PERFORM private.tutor_resequence(who);
 INSERT INTO private.tutor_google_audit(actor,student,booking,action,old_start,new_start) VALUES(auth.uid(),who,b.id,p_action,old_start,p_start);
 INSERT INTO private.tutor_commands VALUES(auth.uid(),p_request,payload,b.id);
 RETURN b.id;
END $$;

CREATE FUNCTION public.kmove_tutor_google_admin() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path='' AS $$
BEGIN
 IF NOT private.is_kmove_instructor() THEN RAISE insufficient_privilege; END IF;
 RETURN (SELECT jsonb_build_object('connected',g.secret IS NOT NULL,'open',g.booking_enabled,'checked',g.checked_at,'issue',g.issue,
 'calendar',g.calendar_id,'sources',g.sources,'fixture',s.enabled,'students',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.username,'enabled',coalesce(x.enabled,false),'email',x.email) ORDER BY p.username),'[]')
 FROM public.kmove_profiles p LEFT JOIN private.tutor_google_students x ON x.student=p.id
 WHERE private.tutor_enrolled(p.id) AND (x.student IS NOT NULL OR NOT EXISTS(SELECT FROM private.tutor_accounts f WHERE f.student=p.id)) AND NOT EXISTS(SELECT FROM public.kmove_classroom_accounts WHERE user_id=p.id AND is_test)),
 'failures',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',j.request_id,'name',b.student_name,'operation',j.operation,'issue',j.error_kind,'attempts',j.attempts,'retryable',j.status='failed')),'[]')
 FROM private.tutor_calendar_jobs j JOIN private.tutor_bookings b ON b.id=j.booking_id WHERE b.google_managed AND (j.status='failed' OR (j.error_kind='busy' AND b.sync_state='failed'))))
 FROM private.tutor_google g,private.tutor_sandbox s);
END $$;

-- Only the server service role can persist ciphertext, consume OAuth state, publish FreeBusy or acknowledge provider work.
CREATE FUNCTION public.kmove_google_service(op text,arg jsonb DEFAULT '{}') RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE g private.tutor_google; o private.tutor_oauth; j private.tutor_calendar_jobs; b private.tutor_bookings;
 s private.kmove_tutoring_settings; v uuid; checked timestamptz; spans tstzmultirange; now_at timestamptz:=clock_timestamp();
BEGIN
 IF op='context' THEN
 SELECT * INTO STRICT g FROM private.tutor_google;
 RETURN to_jsonb(g)-'busy'-'coverage'||jsonb_build_object('horizon',(SELECT horizon_days FROM private.kmove_tutoring_settings),'buffer',(SELECT buffer_minutes FROM private.kmove_tutoring_settings));
 ELSIF op='oauth_start' THEN
 DELETE FROM private.tutor_oauth WHERE expires<=now_at OR owner_id=(arg->>'owner')::uuid;
 INSERT INTO private.tutor_oauth VALUES(arg->>'state',(arg->>'owner')::uuid,arg->>'verifier',now_at+interval '10 minutes'); RETURN 'true';
 ELSIF op='oauth_consume' THEN
 DELETE FROM private.tutor_oauth WHERE state=arg->>'state' AND expires>now_at RETURNING * INTO STRICT o;
 IF NOT EXISTS(SELECT FROM public.kmove_profiles WHERE id=o.owner_id AND role='instructor') THEN RAISE insufficient_privilege; END IF;
 RETURN to_jsonb(o);
 ELSIF op IN ('connect','disconnect','sources') THEN
 SELECT * INTO STRICT g FROM private.tutor_google FOR UPDATE;
 IF g.generation<>(arg->>'generation')::int OR (g.owner_id IS NOT NULL AND g.owner_id<>(arg->>'owner')::uuid) THEN RAISE serialization_failure; END IF;
 IF op='connect' THEN
 IF g.subject IS NOT NULL AND g.subject<>arg->>'subject' THEN RAISE EXCEPTION '원래 연결한 Google 계정을 선택하세요.'; END IF;
 UPDATE private.tutor_google SET secret=arg->>'secret',owner_id=(arg->>'owner')::uuid,subject=arg->>'subject',calendar_id=arg->>'calendar',
 generation=generation+1,busy=NULL,checked_at=NULL,check_started=NULL,issue=NULL,sources=CASE WHEN cardinality(sources)=0 THEN ARRAY['primary'] ELSE sources END;
 ELSIF op='disconnect' THEN UPDATE private.tutor_google SET secret=NULL,checked_at=NULL,check_started=NULL,busy=NULL,issue='disconnected',generation=generation+1;
 ELSE UPDATE private.tutor_google SET sources=ARRAY(SELECT jsonb_array_elements_text(arg->'sources')),checked_at=NULL,busy=NULL,check_started=NULL,issue=NULL,generation=generation+1; END IF;
 RETURN 'true';
 ELSIF op IN ('snapshot','observed_busy') THEN
 SELECT * INTO STRICT g FROM private.tutor_google FOR UPDATE;
 checked:=(arg->>'started')::timestamptz;
 IF g.generation<>(arg->>'generation')::int OR checked<g.check_started THEN RETURN 'false'; END IF;
 SELECT coalesce(range_agg(tstzrange((i->>'start')::timestamptz,(i->>'end')::timestamptz,'[)')),'{}') INTO spans FROM jsonb_array_elements(arg->'busy') i;
 IF op='observed_busy' THEN
 -- A targeted read can close additional slots, but cannot extend freshness of the full horizon.
 UPDATE private.tutor_google SET busy=busy+spans,check_started=checked; RETURN 'true';
 END IF;
 UPDATE private.tutor_google SET check_started=checked,checked_at=CASE WHEN arg->>'error' IS NULL THEN least(now_at,checked) END,
 coverage=CASE WHEN arg->>'error' IS NULL THEN tstzrange((arg->>'from')::timestamptz,(arg->>'to')::timestamptz,'[)') END,
 busy=CASE WHEN arg->>'error' IS NULL THEN spans END,issue=arg->>'error';
 RETURN 'true';
 ELSIF op='retry' THEN
 UPDATE private.tutor_calendar_jobs SET due_at=now_at WHERE request_id=(arg->>'id')::uuid AND status='failed'; RETURN to_jsonb(FOUND);
 END IF;
 IF op='rsvp_due' THEN
 SELECT * INTO STRICT g FROM private.tutor_google;
 IF NOT g.booking_enabled OR g.secret IS NULL THEN RETURN 'null'; END IF;
 SELECT * INTO b FROM private.tutor_bookings WHERE google_managed AND state='scheduled' AND sync_state='confirmed'
 AND pending_action IS NULL AND end_at>now_at AND coalesce(rsvp_checked,'-infinity')<now_at-interval '5 minutes'
 ORDER BY rsvp_checked NULLS FIRST,start_at LIMIT 1 FOR UPDATE SKIP LOCKED;
 IF NOT FOUND THEN RETURN 'null'; END IF;
 UPDATE private.tutor_bookings SET rsvp_checked=now_at WHERE id=b.id;
 RETURN jsonb_build_object('id',b.id,'event',b.external_event_id,'start',b.start_at,'revision',b.revision,'generation',g.generation,'calendar',g.calendar_id);
 ELSIF op='rsvp_save' THEN
 UPDATE private.tutor_bookings SET invitation=coalesce(arg->>'invitation',invitation),provider_issue=arg->>'error' WHERE id=(arg->>'id')::uuid AND google_managed
 AND revision=(arg->>'revision')::int AND state='scheduled' AND (SELECT generation FROM private.tutor_google)=(arg->>'generation')::int;
 RETURN to_jsonb(FOUND);
 END IF;
 IF op NOT IN ('claim','finish') THEN RAISE invalid_parameter_value; END IF;
 UPDATE private.kmove_tutoring_settings SET singleton=true WHERE singleton RETURNING * INTO STRICT s;
 SELECT * INTO STRICT g FROM private.tutor_google FOR UPDATE;
 IF NOT g.booking_enabled OR g.secret IS NULL THEN RETURN 'null'; END IF;
 IF op='claim' THEN
 SELECT q.* INTO j FROM private.tutor_calendar_jobs q JOIN private.tutor_bookings x ON x.id=q.booking_id
 WHERE x.google_managed AND q.status<>'done' AND q.due_at<=now_at AND NOT EXISTS(SELECT FROM private.tutor_calendar_jobs older
 WHERE older.booking_id=q.booking_id AND older.status<>'done' AND older.revision<q.revision)
 ORDER BY q.due_at,q.revision LIMIT 1 FOR UPDATE OF q SKIP LOCKED;
 IF NOT FOUND THEN RETURN 'null'; END IF;
 UPDATE private.tutor_calendar_jobs SET lease=gen_random_uuid(),due_at=now_at+interval '90 seconds',attempts=attempts+1,status='running'
 WHERE request_id=j.request_id RETURNING * INTO STRICT j;
 SELECT * INTO STRICT b FROM private.tutor_bookings WHERE id=j.booking_id;
 RETURN to_jsonb(j)||jsonb_build_object('email',b.invite_email,'state',b.state,'event',replace(b.id::text,'-',''),'calendar',g.calendar_id,'generation',g.generation,'buffer',s.buffer_minutes);
 END IF;
 SELECT * INTO j FROM private.tutor_calendar_jobs WHERE request_id=(arg->>'id')::uuid AND lease=(arg->>'lease')::uuid AND status='running';
 IF NOT FOUND OR g.generation<>(arg->>'generation')::int THEN RETURN 'false'; END IF;
 SELECT * INTO STRICT b FROM private.tutor_bookings WHERE id=j.booking_id;
 IF arg->>'result'='retry' THEN
 UPDATE private.tutor_calendar_jobs SET status='failed',lease=NULL,external_check=CASE WHEN arg->>'error'='busy_uncertain' THEN 'busy' ELSE 'unavailable' END,error_kind=arg->>'error',due_at=now_at+make_interval(secs=>least(1800,5*(1<<least(j.attempts,8)))) WHERE request_id=j.request_id;
 UPDATE private.tutor_bookings SET sync_state='failed' WHERE id=b.id;
 RETURN 'true';
 ELSIF arg->>'result'='conflict' THEN
 -- Only a reconciled, definitively unapplied create/move can release the proposed interval.
 IF j.operation NOT IN ('create','move') THEN RAISE invalid_parameter_value; END IF;
 UPDATE private.tutor_bookings SET state=CASE WHEN j.operation='create' THEN 'cancelled' ELSE state END,
 consumed=CASE WHEN j.operation='create' THEN false ELSE consumed END,move_to=NULL,pending_action=NULL,sync_state='failed',provider_issue='busy',revision=revision+1 WHERE id=b.id;
 ELSE
 IF arg->>'result'<>'ok' THEN RAISE invalid_parameter_value; END IF;
 IF j.operation='cancel' THEN
 UPDATE private.tutor_bookings SET state='cancelled',consumed=false,pending_action=NULL,sync_state='cancelled',revision=revision+1 WHERE id=b.id;
 ELSIF j.operation IN ('create','move') THEN
 UPDATE private.tutor_bookings SET start_at=j.proposed_start,end_at=j.proposed_start+interval '3 hours',move_to=NULL,pending_action=NULL,sync_state='confirmed',
 external_event_id=replace(id::text,'-',''),provider_issue=NULL,invitation=arg->>'invitation',revision=revision+1 WHERE id=b.id;
 ELSIF b.state='scheduled' AND b.pending_action IS NULL THEN UPDATE private.tutor_bookings SET sync_state='confirmed',invitation=coalesce(arg->>'invitation',invitation) WHERE id=b.id; END IF;
 END IF;
 UPDATE private.tutor_calendar_jobs SET status='done',lease=NULL,external_check=CASE WHEN arg->>'result'='conflict' THEN 'busy' WHEN j.operation IN ('create','move') THEN 'free' ELSE external_check END,error_kind=CASE WHEN arg->>'result'='conflict' THEN 'busy' END WHERE request_id=j.request_id;
 PERFORM private.tutor_resequence(b.student);
 RETURN 'true';
END $$;

REVOKE ALL ON FUNCTION private.tutor_base_dashboard(),private.tutor_fixture_choices(date,uuid),private.tutor_base_command(text,uuid,uuid,timestamptz,int,uuid,int,int,boolean),
 private.tutor_sandbox_guard(),private.tutor_live_clear(timestamptz,uuid,int),private.tutor_public_slots(jsonb),private.tutor_job(private.tutor_bookings,text),private.tutor_title_changed(),
 public.kmove_google_service(text,jsonb),public.kmove_tutor_google_admin(),public.kmove_tutor_google_student(uuid,boolean,text,boolean),
 public.kmove_tutor_dashboard(),public.kmove_tutor_choices(date,uuid,uuid),public.kmove_tutor_command(text,uuid,uuid,timestamptz,int,uuid,int,int,boolean)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kmove_google_service(text,jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.kmove_tutor_google_admin(),public.kmove_tutor_google_student(uuid,boolean,text,boolean),public.kmove_tutor_dashboard(),
 public.kmove_tutor_choices(date,uuid,uuid),public.kmove_tutor_command(text,uuid,uuid,timestamptz,int,uuid,int,int,boolean) TO authenticated;
COMMIT;
