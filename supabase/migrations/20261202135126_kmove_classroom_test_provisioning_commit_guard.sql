-- Supabase Auth Admin createUser performs INSERT, then app_metadata UPDATE,
-- then COMMIT in one transaction. Defer the existing strict test guard until
-- that transaction completes, without exposing an unmapped account in between.
-- An unsigned reserved name/email still aborts the complete Auth transaction.
CREATE OR REPLACE FUNCTION private.kmove_create_classroom_test_account() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE student_name text; expected_email text; reserved_identity boolean; persisted auth.users;
BEGIN
  -- Admin createUser writes app_metadata after its first INSERT, inside the
  -- same transaction. Read that final row rather than the INSERT event tuple.
  SELECT * INTO persisted FROM auth.users WHERE id=NEW.id;
  IF persisted.id IS NULL THEN RETURN NEW; END IF;
  student_name:=persisted.raw_user_meta_data->>'username';
  reserved_identity:=coalesce(lower(normalize(btrim(student_name),NFKC)) IN ('수강생k','수강생t','수강생c'),false)
    OR EXISTS(SELECT 1 FROM unnest(ARRAY['수강생K','수강생T','수강생C']) n(name)
      WHERE lower(persisted.email)=encode(extensions.digest(lower(normalize(n.name,NFKC)),'sha256'),'hex')||'@login.kmove.local');
  IF persisted.raw_app_meta_data->'kmove_classroom_test' IS DISTINCT FROM 'true'::jsonb THEN
    IF reserved_identity THEN
      RAISE EXCEPTION '예약된 테스트 계정은 강사 준비 기능으로 생성해 주세요.' USING ERRCODE='42501';
    END IF;
    RETURN NEW;
  END IF;
  IF persisted.raw_app_meta_data->'kmove_classroom_managed' IS DISTINCT FROM 'true'::jsonb
    OR student_name IS NULL OR student_name NOT IN ('수강생K','수강생T','수강생C')
    OR coalesce(persisted.raw_app_meta_data->>'kmove_external_type','')<>''
    OR NOT EXISTS(SELECT 1 FROM public.kmove_profiles p
      WHERE p.id::text=persisted.raw_app_meta_data->>'kmove_invited_by' AND p.role='instructor') THEN
    RAISE EXCEPTION '승인된 테스트 학생만 생성할 수 있습니다.' USING ERRCODE='42501';
  END IF;
  expected_email:=encode(extensions.digest(lower(normalize(student_name,NFKC)),'sha256'),'hex')||'@login.kmove.local';
  IF lower(persisted.email) IS DISTINCT FROM expected_email
    OR NOT EXISTS(SELECT 1 FROM public.kmove_profiles WHERE id=persisted.id AND username=student_name AND role='student')
    OR EXISTS(SELECT 1 FROM public.kmove_enrollments WHERE user_id=persisted.id)
    OR EXISTS(SELECT 1 FROM public.kmove_feedback_students WHERE user_id=persisted.id)
    OR EXISTS(SELECT 1 FROM public.kmove_profiles WHERE id<>persisted.id
      AND lower(normalize(btrim(username),NFKC))=lower(normalize(student_name,NFKC))) THEN
    RAISE EXCEPTION '테스트 계정 연결을 확인해 주세요.' USING ERRCODE='23514';
  END IF;
  INSERT INTO public.kmove_classroom_accounts(user_id,is_test,enabled) VALUES(persisted.id,true,true);
  RETURN NEW;
END;
$fn$;

DROP TRIGGER zz_kmove_classroom_test_account_created ON auth.users;
CREATE CONSTRAINT TRIGGER zz_kmove_classroom_test_account_created
AFTER INSERT ON auth.users
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION private.kmove_create_classroom_test_account();
