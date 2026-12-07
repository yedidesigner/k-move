BEGIN;
-- The owner seeds a fresh identity ONLY in the approved, scrubbed test branch.
CREATE TABLE private.tutor_test_identity (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 instance_id uuid NOT NULL UNIQUE
);
ALTER TABLE private.tutor_test_identity ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.tutor_test_identity FROM PUBLIC,anon,authenticated,service_role;

-- Invalidate outstanding leases across a stop/restart, even when using the same Google account.
CREATE FUNCTION private.tutor_stop_epoch() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF OLD.booking_enabled AND NOT NEW.booking_enabled THEN NEW.generation:=OLD.generation+1; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.tutor_stop_epoch() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER tutor_stop_epoch BEFORE UPDATE OF booking_enabled ON private.tutor_google
 FOR EACH ROW EXECUTE FUNCTION private.tutor_stop_epoch();

-- Keep the existing queue transactions, extending them inside the same transaction.
ALTER FUNCTION public.kmove_google_service(text,jsonb) SET SCHEMA private;
REVOKE ALL ON FUNCTION private.kmove_google_service(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.kmove_google_service(op text,arg jsonb DEFAULT '{}') RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE res jsonb; policy text; booking uuid; prior private.tutor_calendar_jobs; b private.tutor_bookings;
BEGIN
 IF op='test_identity' THEN
   RETURN (SELECT to_jsonb(instance_id) FROM private.tutor_test_identity WHERE singleton);
 END IF;
 IF op='write_guard' THEN
   SELECT x.* INTO b FROM private.tutor_calendar_jobs j
   JOIN private.tutor_bookings x ON x.id=j.booking_id CROSS JOIN private.tutor_google g
   WHERE j.request_id=(arg->>'id')::uuid AND j.lease=(arg->>'lease')::uuid AND j.status='running'
     AND j.due_at>clock_timestamp() AND x.google_managed AND g.booking_enabled AND g.secret IS NOT NULL
     AND g.generation=(arg->>'generation')::int AND g.calendar_id=arg->>'calendar';
   IF NOT FOUND THEN RETURN '"gate_or_lease_changed"'; END IF;
   IF NOT private.tutor_enrolled(b.student) OR EXISTS(SELECT FROM public.kmove_classroom_accounts WHERE user_id=b.student AND is_test)
      OR NOT EXISTS(SELECT FROM private.tutor_google_students WHERE student=b.student AND enabled AND verified_at IS NOT NULL)
   THEN RETURN '"permission_revoked"'; END IF;
   IF NOT EXISTS(SELECT FROM private.tutor_google_students WHERE student=b.student AND lower(email)=lower(b.invite_email))
   THEN RETURN '"recipient_changed"'; END IF;
   RETURN '"ok"';
 END IF;
 -- A grant can change while Google is handling an HTTP request. Keep holds in that case.
 IF op='finish' AND arg->>'result' IN ('ok','conflict') THEN
   SELECT public.kmove_google_service('write_guard',arg||jsonb_build_object('calendar',
          (SELECT calendar_id FROM private.tutor_google))) #>> '{}' INTO policy;
   IF policy='gate_or_lease_changed' THEN RETURN 'false'; END IF;
   IF policy IN ('permission_revoked','recipient_changed') THEN
     arg:=arg||jsonb_build_object('result','retry','error',policy);
   END IF;
 END IF;
 res:=private.kmove_google_service(op,arg);
 IF op IN ('claim','rsvp_due') AND res IS NOT NULL AND res<>'null' THEN
   booking:=coalesce(res->>'booking_id',res->>'id')::uuid;
   SELECT * INTO STRICT b FROM private.tutor_bookings WHERE id=booking;
   -- The last acknowledged write is independent of the possibly resequenced LMS title.
   SELECT * INTO prior FROM private.tutor_calendar_jobs WHERE booking_id=booking AND status='done'
     AND error_kind IS NULL AND operation IN ('create','move','retitle') ORDER BY revision DESC LIMIT 1;
   RETURN res||jsonb_build_object('email',b.invite_email,'prior_title',prior.expected_title,
     'prior_revision',prior.revision,'prior_start',b.start_at);
 ELSIF op='connect' AND arg ? 'sources' THEN
   UPDATE private.tutor_google SET sources=ARRAY(SELECT jsonb_array_elements_text(arg->'sources'));
 ELSIF op='finish' AND res='true' AND arg->>'result'='retry' AND arg->>'error' IN
   ('attendees_changed','external_change','version_ahead','event_identity','permission_revoked','recipient_changed','test_recipient','event_missing') THEN
   UPDATE private.tutor_calendar_jobs SET due_at='infinity' WHERE request_id=(arg->>'id')::uuid AND status='failed';
 END IF;
 IF op='finish' AND res='true' AND policy IN ('permission_revoked','recipient_changed') THEN RETURN '"held"'; END IF;
 RETURN res;
END $$;
REVOKE ALL ON FUNCTION public.kmove_google_service(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kmove_google_service(text,jsonb) TO service_role;
COMMIT;
