-- Additive classroom rollout. Existing course tables and their rows are untouched.
-- A managed account remains managed when disabled; clients must not fall back
-- to the legacy course when the rollout switch is off.
CREATE TABLE public.kmove_classroom_accounts (
  user_id uuid PRIMARY KEY REFERENCES public.kmove_profiles(id),
  is_test boolean NOT NULL DEFAULT true,
  enabled boolean NOT NULL DEFAULT false,
  learning_focus text NOT NULL DEFAULT '' CHECK (char_length(learning_focus)<=100),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE private.kmove_classroom_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  enabled boolean NOT NULL DEFAULT false
);
INSERT INTO private.kmove_classroom_settings(singleton,enabled) VALUES(true,false);

CREATE TABLE public.kmove_classrooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,79}$'),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
  kind text NOT NULL CHECK (kind IN ('project','tutoring','cohort')),
  is_test boolean NOT NULL DEFAULT true,
  cohort_label text NOT NULL DEFAULT '' CHECK (char_length(cohort_label)<=100),
  legacy_course boolean NOT NULL DEFAULT false CHECK (NOT (legacy_course AND is_test)),
  subject text NOT NULL DEFAULT '' CHECK (char_length(subject)<=100),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  created_by uuid REFERENCES public.kmove_profiles(id) DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.kmove_class_memberships (
  class_id uuid NOT NULL REFERENCES public.kmove_classrooms(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES public.kmove_classroom_accounts(user_id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (class_id,user_id)
);
CREATE INDEX kmove_class_memberships_user_idx ON public.kmove_class_memberships(user_id,class_id);
CREATE TABLE public.kmove_class_lessons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.kmove_classrooms(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
  lesson_date date,
  body text NOT NULL DEFAULT '' CHECK (char_length(body)<=100000),
  next_plan text NOT NULL DEFAULT '' CHECK (char_length(next_plan)<=20000),
  homework text NOT NULL DEFAULT '' CHECK (char_length(homework)<=20000),
  resource_urls jsonb NOT NULL DEFAULT '[]'::jsonb,
  sort_order integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT false,
  version integer NOT NULL DEFAULT 1 CHECK (version>0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id,class_id)
);
CREATE INDEX kmove_class_lessons_class_idx ON public.kmove_class_lessons(class_id,sort_order,lesson_date);
CREATE TABLE public.kmove_class_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.kmove_classrooms(id) ON DELETE RESTRICT,
  lesson_id uuid,
  author_id uuid NOT NULL REFERENCES public.kmove_profiles(id) DEFAULT auth.uid(),
  author_name text NOT NULL DEFAULT '',
  kind text NOT NULL DEFAULT 'message' CHECK (kind IN ('message','homework')),
  body text NOT NULL DEFAULT '' CHECK (char_length(body)<=20000),
  links jsonb NOT NULL DEFAULT '[]'::jsonb,
  attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
  parent_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  UNIQUE (id,class_id),
  FOREIGN KEY (lesson_id,class_id) REFERENCES public.kmove_class_lessons(id,class_id) ON DELETE RESTRICT,
  FOREIGN KEY (parent_id,class_id) REFERENCES public.kmove_class_posts(id,class_id) ON DELETE RESTRICT,
  CHECK (parent_id IS DISTINCT FROM id),
  CHECK (jsonb_typeof(links)='array' AND jsonb_array_length(links)<=10),
  CHECK (jsonb_typeof(attachments)='array' AND jsonb_array_length(attachments)<=5),
  CHECK (deleted_at IS NOT NULL OR btrim(body)<>'' OR links<>'[]'::jsonb OR attachments<>'[]'::jsonb)
);
CREATE INDEX kmove_class_posts_class_idx ON public.kmove_class_posts(class_id,created_at DESC);
CREATE INDEX kmove_class_posts_homework_idx ON public.kmove_class_posts(created_at DESC) WHERE kind='homework' AND deleted_at IS NULL;
CREATE INDEX kmove_class_posts_author_idx ON public.kmove_class_posts(author_id);

ALTER TABLE public.kmove_classroom_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.kmove_classroom_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kmove_classrooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kmove_class_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kmove_class_lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kmove_class_posts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.kmove_classroom_settings FROM PUBLIC,anon,authenticated;
REVOKE ALL ON public.kmove_classroom_accounts,public.kmove_classrooms,public.kmove_class_memberships,public.kmove_class_lessons,public.kmove_class_posts FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.kmove_classroom_accounts,public.kmove_class_memberships TO authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.kmove_classrooms,public.kmove_class_lessons,public.kmove_class_posts TO authenticated;
GRANT ALL ON public.kmove_classroom_accounts,public.kmove_classrooms,public.kmove_class_memberships,public.kmove_class_lessons,public.kmove_class_posts,private.kmove_classroom_settings TO service_role;

CREATE FUNCTION private.kmove_classroom_needs_pin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $fn$
  SELECT EXISTS (
    SELECT 1 FROM public.kmove_classroom_accounts a JOIN auth.users u ON u.id=a.user_id
    WHERE a.user_id=auth.uid() AND CASE WHEN nullif(u.encrypted_password,'') IS NULL THEN true
      ELSE extensions.crypt('Kmove:1234',u.encrypted_password)=u.encrypted_password END
  );
$fn$;
CREATE FUNCTION public.kmove_classroom_needs_pin() RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $fn$
  SELECT private.kmove_classroom_needs_pin();
$fn$;
-- Used as an initPlan in policies so bcrypt is evaluated once per statement.
CREATE FUNCTION private.kmove_classroom_student_ready() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $fn$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (SELECT 1 FROM private.kmove_classroom_settings WHERE singleton AND enabled)
    AND EXISTS (SELECT 1 FROM public.kmove_classroom_accounts a
      JOIN public.kmove_profiles p ON p.id=a.user_id AND p.role='student'
      WHERE a.user_id=auth.uid() AND a.enabled)
    AND NOT private.kmove_classroom_needs_pin();
$fn$;
-- Membership/scope checks deliberately omit the PIN check: callers must combine
-- this with student_ready (or instructor authority) to avoid per-row hashing.
CREATE FUNCTION private.kmove_classroom_member(p_class_id uuid,p_write boolean DEFAULT false) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $fn$
  SELECT EXISTS (SELECT 1 FROM public.kmove_class_memberships m
    JOIN public.kmove_classroom_accounts a ON a.user_id=m.user_id
    JOIN public.kmove_classrooms c ON c.id=m.class_id AND c.is_test=a.is_test
    WHERE m.class_id=p_class_id AND m.user_id=auth.uid() AND a.enabled
      AND (NOT p_write OR (m.status='active' AND c.status='active')));
$fn$;
CREATE FUNCTION private.kmove_classroom_same_scope(p_class_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $fn$
  SELECT EXISTS (SELECT 1 FROM public.kmove_classrooms c
    JOIN public.kmove_classroom_accounts a ON a.is_test=c.is_test
    WHERE c.id=p_class_id AND a.user_id=auth.uid() AND a.enabled);
$fn$;

CREATE POLICY classroom_accounts_read ON public.kmove_classroom_accounts FOR SELECT TO authenticated
USING (user_id=(SELECT auth.uid()) OR (SELECT private.is_kmove_instructor()));
CREATE POLICY classrooms_read ON public.kmove_classrooms FOR SELECT TO authenticated
USING ((SELECT private.is_kmove_instructor()) OR ((SELECT private.kmove_classroom_student_ready()) AND private.kmove_classroom_member(id)));
CREATE POLICY classrooms_insert ON public.kmove_classrooms FOR INSERT TO authenticated WITH CHECK ((SELECT private.is_kmove_instructor()));
CREATE POLICY classrooms_update ON public.kmove_classrooms FOR UPDATE TO authenticated USING ((SELECT private.is_kmove_instructor())) WITH CHECK ((SELECT private.is_kmove_instructor()));
CREATE POLICY classrooms_delete ON public.kmove_classrooms FOR DELETE TO authenticated USING ((SELECT private.is_kmove_instructor()));
CREATE POLICY classroom_memberships_read ON public.kmove_class_memberships FOR SELECT TO authenticated
USING ((SELECT private.is_kmove_instructor()) OR (user_id=(SELECT auth.uid()) AND (SELECT private.kmove_classroom_student_ready()) AND private.kmove_classroom_member(class_id)));
CREATE POLICY classroom_lessons_read ON public.kmove_class_lessons FOR SELECT TO authenticated
USING ((SELECT private.is_kmove_instructor()) OR (is_published AND (SELECT private.kmove_classroom_student_ready()) AND private.kmove_classroom_member(class_id)));
CREATE POLICY classroom_lessons_insert ON public.kmove_class_lessons FOR INSERT TO authenticated WITH CHECK ((SELECT private.is_kmove_instructor()));
CREATE POLICY classroom_lessons_update ON public.kmove_class_lessons FOR UPDATE TO authenticated USING ((SELECT private.is_kmove_instructor())) WITH CHECK ((SELECT private.is_kmove_instructor()));
CREATE POLICY classroom_lessons_delete ON public.kmove_class_lessons FOR DELETE TO authenticated USING ((SELECT private.is_kmove_instructor()));
CREATE POLICY classroom_posts_read ON public.kmove_class_posts FOR SELECT TO authenticated
USING ((SELECT private.is_kmove_instructor()) OR ((SELECT private.kmove_classroom_student_ready())
  AND ((author_id=(SELECT auth.uid()) AND private.kmove_classroom_member(class_id))
    OR (deleted_at IS NULL AND (private.kmove_classroom_member(class_id)
      OR (kind='homework' AND parent_id IS NULL AND private.kmove_classroom_same_scope(class_id)))))));
CREATE POLICY classroom_posts_insert ON public.kmove_class_posts FOR INSERT TO authenticated
WITH CHECK (author_id=(SELECT auth.uid()) AND ((SELECT private.is_kmove_instructor())
  OR ((SELECT private.kmove_classroom_student_ready()) AND private.kmove_classroom_member(class_id,true))));
CREATE POLICY classroom_posts_update ON public.kmove_class_posts FOR UPDATE TO authenticated
USING ((SELECT private.is_kmove_instructor()) OR (author_id=(SELECT auth.uid()) AND (SELECT private.kmove_classroom_student_ready()) AND private.kmove_classroom_member(class_id,true)))
WITH CHECK ((SELECT private.is_kmove_instructor()) OR (author_id=(SELECT auth.uid()) AND (SELECT private.kmove_classroom_student_ready()) AND private.kmove_classroom_member(class_id,true)));
CREATE POLICY classroom_posts_delete ON public.kmove_class_posts FOR DELETE TO authenticated
USING ((SELECT private.is_kmove_instructor()) OR (author_id=(SELECT auth.uid()) AND (SELECT private.kmove_classroom_student_ready()) AND private.kmove_classroom_member(class_id,true)));

CREATE FUNCTION private.kmove_classroom_valid_links(p_links jsonb,p_limit integer DEFAULT 10) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path='' AS $fn$
  SELECT CASE WHEN jsonb_typeof(p_links)<>'array' THEN false ELSE jsonb_array_length(p_links)<=p_limit
    AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(p_links) x WHERE jsonb_typeof(x)<>'object'
      OR coalesce(x->>'url','') !~ '^https?://[^[:space:]/?#@]+([/?#][^[:space:]]*)?$'
      OR char_length(x->>'url')>2048 OR char_length(coalesce(x->>'title',''))>240) END;
$fn$;
CREATE FUNCTION private.kmove_classroom_update_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $fn$
BEGIN
  IF TG_OP='UPDATE' THEN
    IF NEW.id<>OLD.id OR NEW.created_at<>OLD.created_at THEN
      RAISE EXCEPTION '생성 정보는 변경할 수 없습니다.' USING ERRCODE='23514';
    END IF;
    IF TG_TABLE_NAME='kmove_classrooms' THEN
      IF NEW.is_test<>OLD.is_test OR NEW.kind<>OLD.kind OR NEW.created_by IS DISTINCT FROM OLD.created_by THEN
        RAISE EXCEPTION '교실 유형, 테스트 구분과 작성자는 변경할 수 없습니다.' USING ERRCODE='23514';
      END IF;
    END IF;
    IF TG_TABLE_NAME='kmove_class_lessons' THEN
      IF NEW.class_id<>OLD.class_id THEN RAISE EXCEPTION '다른 교실로 이동할 수 없습니다.' USING ERRCODE='23514'; END IF;
      IF NEW.version<>OLD.version THEN RAISE EXCEPTION '버전은 서버에서 관리합니다.' USING ERRCODE='23514'; END IF;
      NEW.version:=OLD.version+1;
    END IF;
  ELSIF TG_TABLE_NAME='kmove_class_lessons' THEN
    NEW.version:=1;
  ELSE
    NEW.created_by:=coalesce(auth.uid(),NEW.created_by);
  END IF;
  IF TG_TABLE_NAME='kmove_class_lessons' THEN
    IF NOT private.kmove_classroom_valid_links(NEW.resource_urls,30) THEN
      RAISE EXCEPTION '수업 자료 링크를 확인해 주세요.' USING ERRCODE='23514';
    END IF;
  END IF;
  NEW.updated_at:=statement_timestamp();
  RETURN NEW;
END;
$fn$;
CREATE TRIGGER classroom_guard BEFORE INSERT OR UPDATE ON public.kmove_classrooms FOR EACH ROW EXECUTE FUNCTION private.kmove_classroom_update_guard();
CREATE TRIGGER classroom_lesson_guard BEFORE INSERT OR UPDATE ON public.kmove_class_lessons FOR EACH ROW EXECUTE FUNCTION private.kmove_classroom_update_guard();

CREATE FUNCTION private.kmove_classroom_membership_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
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
  IF c.is_test AND EXISTS(SELECT 1 FROM public.kmove_enrollments WHERE user_id=NEW.user_id) THEN
    RAISE EXCEPTION '기존 수강생을 테스트 교실에 배정할 수 없습니다.' USING ERRCODE='23514';
  END IF;
  IF c.kind='tutoring' AND NEW.status='active' AND EXISTS(SELECT 1 FROM public.kmove_class_memberships
      WHERE class_id=c.id AND user_id<>NEW.user_id AND status='active') THEN
    RAISE EXCEPTION 'TUTORING 교실은 활성 학생 한 명만 배정할 수 있습니다.' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$fn$;
CREATE TRIGGER classroom_membership_guard BEFORE INSERT OR UPDATE ON public.kmove_class_memberships FOR EACH ROW EXECUTE FUNCTION private.kmove_classroom_membership_guard();

CREATE FUNCTION private.kmove_classroom_post_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $fn$
DECLARE attachment jsonb; expected_prefix text;
BEGIN
  IF TG_OP='UPDATE' AND OLD.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION '삭제된 게시글은 수정하거나 복구할 수 없습니다.' USING ERRCODE='23514';
  END IF;
  IF TG_OP='UPDATE' AND (NEW.id<>OLD.id OR NEW.class_id<>OLD.class_id OR NEW.author_id<>OLD.author_id
    OR NEW.author_name<>OLD.author_name OR NEW.created_at<>OLD.created_at OR NEW.parent_id IS DISTINCT FROM OLD.parent_id
    OR NEW.lesson_id IS DISTINCT FROM OLD.lesson_id OR NEW.kind<>OLD.kind) THEN
    RAISE EXCEPTION '게시글의 소속과 작성 정보는 변경할 수 없습니다.' USING ERRCODE='23514';
  END IF;
  IF TG_OP='INSERT' THEN
    IF auth.uid() IS NOT NULL AND NEW.author_id<>auth.uid() THEN
      RAISE EXCEPTION '본인 이름으로만 게시할 수 있습니다.' USING ERRCODE='42501';
    END IF;
    SELECT username INTO NEW.author_name FROM public.kmove_profiles WHERE id=NEW.author_id;
    IF NEW.author_name IS NULL THEN RAISE EXCEPTION '작성자 계정을 확인해 주세요.' USING ERRCODE='23514'; END IF;
    NEW.created_at:=statement_timestamp();
  END IF;
  IF NEW.parent_id IS NOT NULL AND NEW.kind<>'message' THEN
    RAISE EXCEPTION '댓글은 교실 대화로 작성해 주세요.' USING ERRCODE='23514';
  END IF;
  IF TG_OP='INSERT' AND NEW.parent_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.kmove_class_posts
      WHERE id=NEW.parent_id AND class_id=NEW.class_id AND deleted_at IS NULL AND parent_id IS NULL) THEN
    RAISE EXCEPTION '같은 교실의 삭제되지 않은 원글에 댓글을 남겨 주세요.' USING ERRCODE='23514';
  END IF;
  IF auth.uid() IS NOT NULL AND NEW.lesson_id IS NOT NULL AND NOT private.is_kmove_instructor()
    AND NOT EXISTS(SELECT 1 FROM public.kmove_class_lessons WHERE id=NEW.lesson_id AND class_id=NEW.class_id AND is_published) THEN
    RAISE EXCEPTION '공개된 본인 교실 수업만 연결할 수 있습니다.' USING ERRCODE='42501';
  END IF;
  IF NEW.deleted_at IS NOT NULL THEN
    NEW.body:='';NEW.links:='[]'::jsonb;NEW.attachments:='[]'::jsonb;
  END IF;
  IF NOT private.kmove_classroom_valid_links(NEW.links) OR jsonb_typeof(NEW.attachments)<>'array' OR jsonb_array_length(NEW.attachments)>5 THEN
    RAISE EXCEPTION '링크 또는 첨부파일을 확인해 주세요.' USING ERRCODE='23514';
  END IF;
  expected_prefix:=NEW.class_id::text||'/'||NEW.author_id::text||'/'||NEW.id::text||'/';
  FOR attachment IN SELECT value FROM jsonb_array_elements(NEW.attachments) LOOP
    IF jsonb_typeof(attachment)<>'object' OR coalesce(attachment->>'path','') NOT LIKE expected_prefix||'%'
      OR coalesce(attachment->>'path','') !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}[.](jpg|jpeg|png|webp|pdf|zip|txt|docx|pptx|xlsx|psd|ai|fig)$'
      OR coalesce(attachment->>'kind','') NOT IN ('image','file')
      OR char_length(coalesce(attachment->>'name','')) NOT BETWEEN 1 AND 240
      OR jsonb_typeof(attachment->'size') IS DISTINCT FROM 'number'
      OR (attachment->>'size')::numeric NOT BETWEEN 1 AND 10485760 THEN
      RAISE EXCEPTION '첨부파일 형식 또는 경로가 올바르지 않습니다.' USING ERRCODE='23514';
    END IF;
    IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='kmove-classroom-files' AND name=attachment->>'path') THEN
      RAISE EXCEPTION '업로드된 첨부파일을 찾을 수 없습니다.' USING ERRCODE='23514';
    END IF;
  END LOOP;
  NEW.updated_at:=statement_timestamp();
  RETURN NEW;
END;
$fn$;
CREATE TRIGGER classroom_post_guard BEFORE INSERT OR UPDATE ON public.kmove_class_posts FOR EACH ROW EXECUTE FUNCTION private.kmove_classroom_post_guard();

CREATE FUNCTION private.kmove_classroom_context() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE a public.kmove_classroom_accounts; instructor boolean:=private.is_kmove_instructor(); active boolean; result jsonb;
BEGIN
  SELECT * INTO a FROM public.kmove_classroom_accounts WHERE user_id=auth.uid();
  active:=instructor OR (coalesce(a.enabled,false) AND EXISTS(SELECT 1 FROM private.kmove_classroom_settings WHERE singleton AND enabled));
  SELECT coalesce(jsonb_agg(to_jsonb(c) ORDER BY c.created_at),'[]'::jsonb) INTO result FROM public.kmove_classrooms c
    WHERE instructor OR (active AND NOT private.kmove_classroom_needs_pin() AND private.kmove_classroom_member(c.id));
  RETURN jsonb_build_object('managed',instructor OR a.user_id IS NOT NULL,'enabled',active,
    'is_test',coalesce(a.is_test,false),'role',CASE WHEN instructor THEN 'instructor' ELSE 'student' END,'classes',result);
END;
$fn$;
CREATE FUNCTION public.kmove_classroom_context() RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $fn$ SELECT private.kmove_classroom_context(); $fn$;

CREATE FUNCTION private.kmove_classroom_set_enabled(p_enabled boolean) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
BEGIN
  PERFORM private.kmove_assert_instructor();
  UPDATE private.kmove_classroom_settings SET enabled=p_enabled WHERE singleton;
  RETURN p_enabled;
END;
$fn$;
CREATE FUNCTION public.kmove_classroom_set_enabled(p_enabled boolean) RETURNS boolean LANGUAGE sql SET search_path='' AS $fn$ SELECT private.kmove_classroom_set_enabled(p_enabled); $fn$;
CREATE FUNCTION private.kmove_classroom_set_account(p_user_id uuid,p_is_test boolean,p_enabled boolean,p_learning_focus text DEFAULT '') RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE result public.kmove_classroom_accounts;
BEGIN
  PERFORM private.kmove_assert_instructor();
  IF NOT EXISTS(SELECT 1 FROM public.kmove_profiles WHERE id=p_user_id AND role='student') THEN
    RAISE EXCEPTION '학생 계정을 확인해 주세요.' USING ERRCODE='23514';
  END IF;
  IF p_is_test AND EXISTS(SELECT 1 FROM public.kmove_enrollments WHERE user_id=p_user_id) THEN
    RAISE EXCEPTION '기존 학생을 테스트 계정으로 전환할 수 없습니다.' USING ERRCODE='23514';
  END IF;
  IF EXISTS(SELECT 1 FROM public.kmove_classroom_accounts WHERE user_id=p_user_id AND is_test<>p_is_test) THEN
    RAISE EXCEPTION '계정의 테스트 구분은 변경할 수 없습니다.' USING ERRCODE='23514';
  END IF;
  INSERT INTO public.kmove_classroom_accounts(user_id,is_test,enabled,learning_focus)
    VALUES(p_user_id,p_is_test,p_enabled,coalesce(p_learning_focus,''))
    ON CONFLICT(user_id) DO UPDATE SET enabled=excluded.enabled,learning_focus=excluded.learning_focus RETURNING * INTO result;
  RETURN to_jsonb(result);
END;
$fn$;
CREATE FUNCTION public.kmove_classroom_set_account(p_user_id uuid,p_is_test boolean,p_enabled boolean,p_learning_focus text DEFAULT '') RETURNS jsonb LANGUAGE sql SET search_path='' AS $fn$ SELECT private.kmove_classroom_set_account(p_user_id,p_is_test,p_enabled,p_learning_focus); $fn$;
CREATE FUNCTION private.kmove_classroom_assign(p_class_id uuid,p_user_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE c public.kmove_classrooms; m public.kmove_class_memberships;
BEGIN
  PERFORM private.kmove_assert_instructor();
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
$fn$;
CREATE FUNCTION public.kmove_classroom_assign(p_class_id uuid,p_user_id uuid) RETURNS jsonb LANGUAGE sql SET search_path='' AS $fn$ SELECT private.kmove_classroom_assign(p_class_id,p_user_id); $fn$;
CREATE FUNCTION private.kmove_classroom_candidates() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE result jsonb;
BEGIN
  PERFORM private.kmove_assert_instructor();
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.username,'is_test',coalesce(a.is_test,false),'enabled',coalesce(a.enabled,false),'managed',a.user_id IS NOT NULL) ORDER BY p.username),'[]'::jsonb)
    INTO result FROM public.kmove_profiles p LEFT JOIN public.kmove_classroom_accounts a ON a.user_id=p.id WHERE p.role='student';
  RETURN result;
END;
$fn$;
CREATE FUNCTION public.kmove_classroom_candidates() RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $fn$ SELECT private.kmove_classroom_candidates(); $fn$;

CREATE FUNCTION private.kmove_classroom_feed() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE result jsonb; instructor boolean:=private.is_kmove_instructor();
BEGIN
  IF NOT instructor AND NOT private.kmove_classroom_student_ready() THEN RETURN '[]'::jsonb; END IF;
  SELECT coalesce(jsonb_agg(x.document ORDER BY x.created_at DESC),'[]'::jsonb) INTO result FROM (
    SELECT to_jsonb(p)||jsonb_build_object('class_title',c.title,'class_kind',c.kind,'cohort_label',c.cohort_label,'is_test',c.is_test) AS document,p.created_at
    FROM public.kmove_class_posts p JOIN public.kmove_classrooms c ON c.id=p.class_id
    WHERE p.deleted_at IS NULL
      AND (instructor OR private.kmove_classroom_member(c.id)
        OR (p.kind='homework' AND p.parent_id IS NULL AND private.kmove_classroom_same_scope(c.id)))
    ORDER BY p.created_at DESC LIMIT 200
  ) x;
  RETURN result;
END;
$fn$;
CREATE FUNCTION public.kmove_classroom_feed() RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $fn$ SELECT private.kmove_classroom_feed(); $fn$;

-- Private files: unposted uploads are visible only to their owner. Published
-- homework attachments may be read across classrooms in the same test/live scope.
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES('kmove-classroom-files','kmove-classroom-files',false,10485760,
  ARRAY['image/jpeg','image/png','image/webp','application/pdf','application/zip','text/plain','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.presentationml.presentation','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','image/vnd.adobe.photoshop','application/postscript','application/octet-stream']);
CREATE FUNCTION private.kmove_classroom_file_read(p_name text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $fn$
  SELECT EXISTS(SELECT 1 FROM public.kmove_classrooms c WHERE c.id::text=split_part(p_name,'/',1)
    AND ((split_part(p_name,'/',2)=auth.uid()::text AND private.kmove_classroom_member(c.id))
      OR EXISTS(SELECT 1 FROM public.kmove_class_posts p WHERE p.class_id=c.id AND p.deleted_at IS NULL
        AND (private.kmove_classroom_member(c.id) OR (p.kind='homework' AND p.parent_id IS NULL AND private.kmove_classroom_same_scope(c.id)))
        AND EXISTS(SELECT 1 FROM jsonb_array_elements(p.attachments) a WHERE a->>'path'=p_name))));
$fn$;
CREATE FUNCTION private.kmove_classroom_file_write(p_name text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $fn$
  SELECT split_part(p_name,'/',2)=auth.uid()::text
    AND p_name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}[.](jpg|jpeg|png|webp|pdf|zip|txt|docx|pptx|xlsx|psd|ai|fig)$'
    AND EXISTS(SELECT 1 FROM public.kmove_classrooms c WHERE c.id::text=split_part(p_name,'/',1)
      AND (private.is_kmove_instructor() OR private.kmove_classroom_member(c.id,true)));
$fn$;
CREATE POLICY classroom_files_read ON storage.objects FOR SELECT TO authenticated
USING (bucket_id='kmove-classroom-files' AND ((SELECT private.is_kmove_instructor())
  OR ((SELECT private.kmove_classroom_student_ready()) AND private.kmove_classroom_file_read(name))));
CREATE POLICY classroom_files_insert ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id='kmove-classroom-files' AND ((SELECT private.is_kmove_instructor()) OR (SELECT private.kmove_classroom_student_ready()))
  AND private.kmove_classroom_file_write(name));
CREATE POLICY classroom_files_delete ON storage.objects FOR DELETE TO authenticated
USING (bucket_id='kmove-classroom-files' AND ((SELECT private.is_kmove_instructor())
  OR ((SELECT private.kmove_classroom_student_ready()) AND private.kmove_classroom_file_write(name))));

-- Never rely on Postgres' default PUBLIC function EXECUTE privilege.
DO $grants$
DECLARE f record;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS signature,n.nspname,p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname IN ('private','public') AND p.proname LIKE 'kmove_classroom_%'
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role',f.signature);
    IF f.proname NOT IN ('kmove_classroom_update_guard','kmove_classroom_post_guard','kmove_classroom_membership_guard') THEN
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role',f.signature);
    END IF;
  END LOOP;
END;
$grants$;
