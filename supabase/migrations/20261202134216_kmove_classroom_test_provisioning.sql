-- Restricted provisioning for exactly the three classroom test identities.
-- No existing Auth user, password, enrollment, or learning row is changed here.
-- An initial setup credential is stored only as SHA-256 and consumed once.
CREATE TABLE private.kmove_classroom_setup_tokens (
  token_hash text PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz NOT NULL,
  instructor_id uuid NOT NULL REFERENCES public.kmove_profiles(id),
  allowed_action text NOT NULL CHECK (allowed_action IN ('prepare','reset')),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.kmove_classroom_setup_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.kmove_classroom_setup_tokens FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.kmove_classroom_consume_setup(p_token text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE consumed private.kmove_classroom_setup_tokens;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[0-9a-f]{64}$' THEN RETURN NULL; END IF;
  DELETE FROM private.kmove_classroom_setup_tokens WHERE expires_at<=clock_timestamp();
  DELETE FROM private.kmove_classroom_setup_tokens
    WHERE token_hash=encode(extensions.digest(p_token,'sha256'),'hex')
      AND expires_at>clock_timestamp()
    RETURNING * INTO consumed;
  IF consumed.token_hash IS NULL OR NOT EXISTS(
    SELECT 1 FROM public.kmove_profiles WHERE id=consumed.instructor_id AND role='instructor'
  ) THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('instructor_id',consumed.instructor_id,'allowed_action',consumed.allowed_action);
END;
$fn$;
REVOKE ALL ON FUNCTION public.kmove_classroom_consume_setup(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kmove_classroom_consume_setup(text) TO service_role;

-- Alphabetical trigger ordering runs this after on_auth_user_created_kmove.
-- The trusted Admin API app_metadata markers are required; editable username
-- metadata alone never grants a classroom account or an instructor role.
CREATE FUNCTION private.kmove_create_classroom_test_account() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE student_name text; expected_email text; reserved_identity boolean;
BEGIN
  student_name:=NEW.raw_user_meta_data->>'username';
  reserved_identity:=coalesce(lower(normalize(btrim(student_name),NFKC)) IN ('수강생k','수강생t','수강생c'),false)
    OR EXISTS(SELECT 1 FROM unnest(ARRAY['수강생K','수강생T','수강생C']) n(name)
      WHERE lower(NEW.email)=encode(extensions.digest(lower(normalize(n.name,NFKC)),'sha256'),'hex')||'@login.kmove.local');
  IF NEW.raw_app_meta_data->'kmove_classroom_test' IS DISTINCT FROM 'true'::jsonb THEN
    IF reserved_identity THEN
      RAISE EXCEPTION '예약된 테스트 계정은 강사 준비 기능으로 생성해 주세요.' USING ERRCODE='42501';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.raw_app_meta_data->'kmove_classroom_managed' IS DISTINCT FROM 'true'::jsonb
    OR student_name IS NULL OR student_name NOT IN ('수강생K','수강생T','수강생C')
    OR coalesce(NEW.raw_app_meta_data->>'kmove_external_type','')<>''
    OR NOT EXISTS(SELECT 1 FROM public.kmove_profiles p
      WHERE p.id::text=NEW.raw_app_meta_data->>'kmove_invited_by' AND p.role='instructor') THEN
    RAISE EXCEPTION '승인된 테스트 학생만 생성할 수 있습니다.' USING ERRCODE='42501';
  END IF;
  expected_email:=encode(extensions.digest(lower(normalize(student_name,NFKC)),'sha256'),'hex')||'@login.kmove.local';
  IF lower(NEW.email) IS DISTINCT FROM expected_email
    OR NOT EXISTS(SELECT 1 FROM public.kmove_profiles WHERE id=NEW.id AND username=student_name AND role='student')
    OR EXISTS(SELECT 1 FROM public.kmove_enrollments WHERE user_id=NEW.id)
    OR EXISTS(SELECT 1 FROM public.kmove_feedback_students WHERE user_id=NEW.id)
    OR EXISTS(SELECT 1 FROM public.kmove_profiles WHERE id<>NEW.id
      AND lower(normalize(btrim(username),NFKC))=lower(normalize(student_name,NFKC))) THEN
    RAISE EXCEPTION '테스트 계정 연결을 확인해 주세요.' USING ERRCODE='23514';
  END IF;
  INSERT INTO public.kmove_classroom_accounts(user_id,is_test,enabled) VALUES(NEW.id,true,true);
  RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION private.kmove_create_classroom_test_account() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER zz_kmove_classroom_test_account_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION private.kmove_create_classroom_test_account();

-- Exact-name lookup is service-role-only and checks all ownership markers.
-- This also detects an email/name collision before the Edge function makes
-- any Auth write. No password hash or raw credential leaves this function.
CREATE FUNCTION public.kmove_classroom_test_target(p_name text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE target auth.users; expected_email text;
BEGIN
  IF p_name IS NULL OR p_name NOT IN ('수강생K','수강생T','수강생C') THEN
    RAISE EXCEPTION '허용된 테스트 계정이 아닙니다.' USING ERRCODE='42501';
  END IF;
  expected_email:=encode(extensions.digest(lower(normalize(p_name,NFKC)),'sha256'),'hex')||'@login.kmove.local';
  SELECT * INTO target FROM auth.users WHERE lower(email)=expected_email;
  IF target.id IS NULL THEN
    IF EXISTS(SELECT 1 FROM public.kmove_profiles WHERE lower(normalize(btrim(username),NFKC))=lower(normalize(p_name,NFKC))) THEN
      RAISE EXCEPTION '기존 계정과 테스트 이름이 충돌합니다.' USING ERRCODE='23514';
    END IF;
    RETURN jsonb_build_object('found',false);
  END IF;
  IF target.raw_app_meta_data->'kmove_classroom_managed' IS DISTINCT FROM 'true'::jsonb
    OR target.raw_app_meta_data->'kmove_classroom_test' IS DISTINCT FROM 'true'::jsonb
    OR coalesce(target.raw_app_meta_data->>'kmove_external_type','')<>''
    OR target.raw_user_meta_data->>'username' IS DISTINCT FROM p_name
    OR NOT EXISTS(SELECT 1 FROM public.kmove_profiles WHERE id=target.id AND username=p_name AND role='student')
    OR NOT EXISTS(SELECT 1 FROM public.kmove_profiles WHERE id::text=target.raw_app_meta_data->>'kmove_invited_by' AND role='instructor')
    OR NOT EXISTS(SELECT 1 FROM public.kmove_classroom_accounts WHERE user_id=target.id AND is_test)
    OR EXISTS(SELECT 1 FROM public.kmove_enrollments WHERE user_id=target.id)
    OR EXISTS(SELECT 1 FROM public.kmove_feedback_students WHERE user_id=target.id)
    OR EXISTS(SELECT 1 FROM public.kmove_student_drive_folders WHERE user_id=target.id) THEN
    RAISE EXCEPTION '기존 계정을 테스트 계정으로 변경할 수 없습니다.' USING ERRCODE='23514';
  END IF;
  RETURN jsonb_build_object(
    'found',true,'user_id',target.id,'email',target.email,
    'login_ready',target.email_confirmed_at IS NOT NULL AND nullif(target.encrypted_password,'') IS NOT NULL,
    'temporary_password',CASE WHEN nullif(target.encrypted_password,'') IS NULL THEN false
      ELSE extensions.crypt('Kmove:1234',target.encrypted_password)=target.encrypted_password END
  );
END;
$fn$;
REVOKE ALL ON FUNCTION public.kmove_classroom_test_target(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kmove_classroom_test_target(text) TO service_role;
