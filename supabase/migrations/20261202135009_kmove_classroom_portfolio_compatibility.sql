-- Extend the existing portfolio history to new classroom identities.
-- Existing version IDs, rows, Auth identities, and legacy enrollment behavior
-- remain unchanged. This migration contains no student-data or credential DML.
ALTER TABLE public.kmove_portfolio_versions
  DROP CONSTRAINT kmove_portfolio_versions_user_id_fkey,
  ADD CONSTRAINT kmove_portfolio_versions_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES public.kmove_profiles(id);

-- Both the student and an instructor acting for that student use the target's
-- readiness. Completed memberships retain read access; writes need an active
-- membership in an active classroom. The actor cannot inspect another student.
CREATE FUNCTION private.kmove_classroom_portfolio_access(p_user_id uuid,p_write boolean DEFAULT false)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $fn$
  SELECT auth.uid() IS NOT NULL
    AND (auth.uid()=p_user_id OR private.is_kmove_instructor())
    AND EXISTS(SELECT 1 FROM private.kmove_classroom_settings WHERE singleton AND enabled)
    AND EXISTS(
      SELECT 1 FROM public.kmove_classroom_accounts a
      JOIN public.kmove_profiles p ON p.id=a.user_id AND p.role='student'
      JOIN auth.users u ON u.id=a.user_id
      WHERE a.user_id=p_user_id AND a.enabled AND u.email_confirmed_at IS NOT NULL
        AND nullif(u.encrypted_password,'') IS NOT NULL
        AND extensions.crypt('Kmove:1234',u.encrypted_password)<>u.encrypted_password
        AND EXISTS(
          SELECT 1 FROM public.kmove_class_memberships m
          JOIN public.kmove_classrooms c ON c.id=m.class_id AND c.is_test=a.is_test
          WHERE m.user_id=a.user_id
            AND (NOT p_write OR (m.status='active' AND c.status='active'))
        )
    );
$fn$;
REVOKE ALL ON FUNCTION private.kmove_classroom_portfolio_access(uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION private.kmove_classroom_portfolio_access(uuid,boolean) TO authenticated;

-- Existing own-user/instructor RLS still limits whose rows can be read.
-- These restrictive policies only add the classroom readiness requirement.
CREATE POLICY "Classroom portfolio history readiness"
ON public.kmove_portfolio_versions AS RESTRICTIVE FOR SELECT TO authenticated
USING (
  (SELECT private.is_kmove_instructor())
  OR NOT (SELECT private.kmove_is_classroom_account())
  OR (SELECT private.kmove_classroom_portfolio_access(auth.uid(),false))
);
CREATE POLICY "Classroom portfolio readiness"
ON public.kmove_portfolios AS RESTRICTIVE FOR ALL TO authenticated
USING (
  (SELECT private.is_kmove_instructor())
  OR NOT (SELECT private.kmove_is_classroom_account())
  OR (SELECT private.kmove_classroom_portfolio_access(auth.uid(),false))
)
WITH CHECK (
  (SELECT private.is_kmove_instructor())
  OR NOT (SELECT private.kmove_is_classroom_account())
  OR (SELECT private.kmove_classroom_portfolio_access(auth.uid(),true))
);
-- The legacy form uses only SELECT/INSERT/UPDATE; RLS does not protect TRUNCATE.
REVOKE ALL ON public.kmove_portfolios FROM anon;
REVOKE DELETE,TRUNCATE,REFERENCES,TRIGGER ON public.kmove_portfolios FROM authenticated;

CREATE OR REPLACE FUNCTION private.kmove_append_portfolio_version(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p public.kmove_portfolio_versions;uid uuid:=(p_payload->>'user_id')::uuid;key text:=p_payload->>'project_key';v integer;
begin
 if auth.uid() is null or (auth.uid()<>uid and not private.is_kmove_instructor()) then raise exception '본인 포트폴리오만 등록할 수 있습니다.' using errcode='42501';end if;
 if not exists(select 1 from public.kmove_enrollments where user_id=uid and (status='active' or private.is_kmove_instructor()))
   and not private.kmove_classroom_portfolio_access(uid,true) then raise exception '활성 수강생 계정을 확인해 주세요.' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text||':'||key,4));
 select coalesce(max(version),0)+1 into v from public.kmove_portfolio_versions where user_id=uid and project_key=key;
 insert into public.kmove_portfolio_versions(user_id,project_key,title,target_role,next_goal,label,stage,url,notes,version,created_by)
 values(uid,key,btrim(p_payload->>'title'),coalesce(p_payload->>'target_role',''),coalesce(p_payload->>'next_goal',''),coalesce(p_payload->>'label',''),p_payload->>'stage',p_payload->>'url',coalesce(p_payload->>'notes',''),v,auth.uid()) returning * into p;
 insert into public.kmove_operation_log(actor_id,action,target_id,details) values(auth.uid(),'portfolio.version',p.id::text,jsonb_build_object('user_id',uid,'project_key',key,'version',v));return to_jsonb(p);
end $function$
;

-- One roster for the existing PortfolioManager; students receive only self.
CREATE FUNCTION private.kmove_portfolio_students() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE instructor boolean:=private.is_kmove_instructor(); result jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION '로그인이 필요합니다.' USING ERRCODE='42501'; END IF;
  SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.name,s.user_id),'[]'::jsonb) INTO result
  FROM (
    SELECT e.user_id,e.name,e.status,false AS managed,false AS is_test,
      (e.status='active' OR instructor) AS can_append
    FROM public.kmove_enrollments e
    JOIN public.kmove_profiles p ON p.id=e.user_id AND p.role='student'
    WHERE instructor OR e.user_id=auth.uid()
    UNION ALL
    SELECT a.user_id,p.username AS name,
      CASE WHEN EXISTS(SELECT 1 FROM public.kmove_class_memberships m WHERE m.user_id=a.user_id)
        AND NOT EXISTS(SELECT 1 FROM public.kmove_class_memberships m
          JOIN public.kmove_classrooms c ON c.id=m.class_id
          WHERE m.user_id=a.user_id AND m.status='active' AND c.status='active')
        THEN 'completed' ELSE 'active' END AS status,
      true AS managed,a.is_test,
      private.kmove_classroom_portfolio_access(a.user_id,true) AS can_append
    FROM public.kmove_classroom_accounts a
    JOIN public.kmove_profiles p ON p.id=a.user_id AND p.role='student'
    WHERE (instructor OR a.user_id=auth.uid())
      AND NOT EXISTS(SELECT 1 FROM public.kmove_enrollments e WHERE e.user_id=a.user_id)
  ) s;
  RETURN result;
END;
$fn$;
CREATE FUNCTION public.kmove_portfolio_students() RETURNS jsonb
LANGUAGE sql STABLE SET search_path='' AS $fn$
  SELECT private.kmove_portfolio_students();
$fn$;
REVOKE ALL ON FUNCTION private.kmove_portfolio_students(),public.kmove_portfolio_students() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION private.kmove_portfolio_students(),public.kmove_portfolio_students() TO authenticated;

-- During the pilot, existing K-MOVE and TUTORING enrollment must never be
-- switched to the new managed shell. Guard RPCs and direct account/membership
-- inserts, without changing global or account enable/disable behavior.
CREATE FUNCTION private.kmove_classroom_account_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
BEGIN
  IF TG_OP='UPDATE' AND (NEW.user_id<>OLD.user_id OR NEW.is_test<>OLD.is_test) THEN
    RAISE EXCEPTION '계정과 테스트 구분은 변경할 수 없습니다.' USING ERRCODE='23514';
  END IF;
  IF EXISTS(SELECT 1 FROM public.kmove_enrollments WHERE user_id=NEW.user_id) THEN
    RAISE EXCEPTION '기존 수강생은 현재 과정을 유지합니다. 새 교실로 전환할 수 없습니다.' USING ERRCODE='23514';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.kmove_profiles WHERE id=NEW.user_id AND role='student') THEN
    RAISE EXCEPTION '학생 계정을 확인해 주세요.' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION private.kmove_classroom_account_guard() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER classroom_account_guard BEFORE INSERT OR UPDATE ON public.kmove_classroom_accounts
FOR EACH ROW EXECUTE FUNCTION private.kmove_classroom_account_guard();

CREATE OR REPLACE FUNCTION private.kmove_classroom_set_account(p_user_id uuid, p_is_test boolean, p_enabled boolean, p_learning_focus text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE result public.kmove_classroom_accounts;
BEGIN
  PERFORM private.kmove_assert_instructor();
  IF NOT EXISTS(SELECT 1 FROM public.kmove_profiles WHERE id=p_user_id AND role='student') THEN
    RAISE EXCEPTION '학생 계정을 확인해 주세요.' USING ERRCODE='23514';
  END IF;
  IF EXISTS(SELECT 1 FROM public.kmove_enrollments WHERE user_id=p_user_id) THEN
    RAISE EXCEPTION '기존 수강생은 현재 과정을 유지합니다. 새 교실로 전환할 수 없습니다.' USING ERRCODE='23514';
  END IF;
  IF EXISTS(SELECT 1 FROM public.kmove_classroom_accounts WHERE user_id=p_user_id AND is_test<>p_is_test) THEN
    RAISE EXCEPTION '계정의 테스트 구분은 변경할 수 없습니다.' USING ERRCODE='23514';
  END IF;
  INSERT INTO public.kmove_classroom_accounts(user_id,is_test,enabled,learning_focus)
    VALUES(p_user_id,p_is_test,p_enabled,coalesce(p_learning_focus,''))
    ON CONFLICT(user_id) DO UPDATE SET enabled=excluded.enabled,learning_focus=excluded.learning_focus RETURNING * INTO result;
  RETURN to_jsonb(result);
END;
$function$
;

CREATE OR REPLACE FUNCTION private.kmove_classroom_membership_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE c public.kmove_classrooms; a public.kmove_classroom_accounts;
BEGIN
  IF TG_OP='UPDATE' AND (NEW.class_id<>OLD.class_id OR NEW.user_id<>OLD.user_id OR NEW.joined_at<>OLD.joined_at) THEN
    RAISE EXCEPTION '수강 연결은 변경할 수 없습니다.' USING ERRCODE='23514';
  END IF;
  SELECT * INTO c FROM public.kmove_classrooms WHERE id=NEW.class_id FOR UPDATE;
  SELECT * INTO a FROM public.kmove_classroom_accounts WHERE user_id=NEW.user_id;
  IF c.id IS NULL OR a.user_id IS NULL OR c.is_test<>a.is_test THEN
    RAISE EXCEPTION '교실과 학생의 테스트 구분이 일치하지 않습니다.' USING ERRCODE='23514';
  END IF;
  IF EXISTS(SELECT 1 FROM public.kmove_enrollments WHERE user_id=NEW.user_id) THEN
    RAISE EXCEPTION '기존 수강생은 현재 과정을 유지합니다. 새 교실로 배정할 수 없습니다.' USING ERRCODE='23514';
  END IF;
  IF c.kind='tutoring' AND NEW.status='active' AND EXISTS(SELECT 1 FROM public.kmove_class_memberships
      WHERE class_id=c.id AND user_id<>NEW.user_id AND status='active') THEN
    RAISE EXCEPTION 'TUTORING 교실은 활성 학생 한 명만 배정할 수 있습니다.' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION private.kmove_classroom_assign(p_class_id uuid, p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE c public.kmove_classrooms; m public.kmove_class_memberships;
BEGIN
  PERFORM private.kmove_assert_instructor();
  IF EXISTS(SELECT 1 FROM public.kmove_enrollments WHERE user_id=p_user_id) THEN
    RAISE EXCEPTION '기존 수강생은 현재 과정을 유지합니다. 새 교실로 배정할 수 없습니다.' USING ERRCODE='23514';
  END IF;
  SELECT * INTO c FROM public.kmove_classrooms WHERE id=p_class_id FOR UPDATE;
  IF c.id IS NULL OR c.status<>'active' THEN RAISE EXCEPTION '활성 교실을 선택해 주세요.' USING ERRCODE='23514'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.kmove_classroom_accounts WHERE user_id=p_user_id) THEN
    PERFORM private.kmove_classroom_set_account(p_user_id,c.is_test,true,'');
  END IF;
  IF EXISTS(SELECT 1 FROM public.kmove_classroom_accounts WHERE user_id=p_user_id AND NOT enabled) THEN
    RAISE EXCEPTION '비활성 계정은 먼저 활성화한 뒤 배정해 주세요.' USING ERRCODE='23514';
  END IF;
  INSERT INTO public.kmove_class_memberships(class_id,user_id,status) VALUES(p_class_id,p_user_id,'active')
    ON CONFLICT(class_id,user_id) DO UPDATE SET status='active' RETURNING * INTO m;
  RETURN to_jsonb(m);
END;
$function$
;

CREATE OR REPLACE FUNCTION private.kmove_classroom_candidates()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE result jsonb;
BEGIN
  PERFORM private.kmove_assert_instructor();
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.username,'is_test',coalesce(a.is_test,false),'enabled',coalesce(a.enabled,false),'managed',a.user_id IS NOT NULL,'legacy_enrolled',EXISTS(SELECT 1 FROM public.kmove_enrollments e WHERE e.user_id=p.id)) ORDER BY p.username),'[]'::jsonb)
    INTO result FROM public.kmove_profiles p LEFT JOIN public.kmove_classroom_accounts a ON a.user_id=p.id WHERE p.role='student';
  RETURN result;
END;
$function$
;
