-- Run as the database owner after the three test classrooms/accounts are provisioned.
-- All writes, including temporary test-account PINs and Storage metadata, roll back.
-- No existing student's password, account, enrollment, or learning data is changed.
-- psql callers must use -v ON_ERROR_STOP=1.
BEGIN;
SET LOCAL statement_timeout='30s';
SET LOCAL lock_timeout='3s';
DO $test$
DECLARE
  teacher uuid; legacy_student uuid;
  ku uuid; tu uuid; cu uuid; kc uuid; tc uuid; cc uuid;
  live_class uuid:=gen_random_uuid(); lesson uuid:=gen_random_uuid(); draft_lesson uuid:=gen_random_uuid(); other_lesson uuid:=gen_random_uuid();
  kh uuid:=gen_random_uuid(); th uuid:=gen_random_uuid(); ch uuid:=gen_random_uuid(); km uuid:=gen_random_uuid(); tm uuid:=gen_random_uuid(); lh uuid:=gen_random_uuid();
  reply_id uuid:=gen_random_uuid();
  file_id uuid:=gen_random_uuid(); shared_path text; private_path text; live_path text;
  denied boolean; affected integer; context jsonb; before_legacy jsonb; after_legacy jsonb;
BEGIN
  SELECT id INTO teacher FROM public.kmove_profiles WHERE role='instructor' ORDER BY id LIMIT 1;
  SELECT e.user_id INTO legacy_student FROM public.kmove_enrollments e
    WHERE e.student_type='regular' AND NOT EXISTS(SELECT 1 FROM public.kmove_classroom_accounts a WHERE a.user_id=e.user_id)
    ORDER BY e.user_id LIMIT 1;
  SELECT c.id,m.user_id INTO kc,ku FROM public.kmove_classrooms c
    JOIN public.kmove_class_memberships m ON m.class_id=c.id AND m.status='active'
    JOIN public.kmove_classroom_accounts a ON a.user_id=m.user_id AND a.is_test
    WHERE c.is_test AND c.kind='project' AND c.status='active' ORDER BY c.created_at LIMIT 1;
  SELECT c.id,m.user_id INTO tc,tu FROM public.kmove_classrooms c
    JOIN public.kmove_class_memberships m ON m.class_id=c.id AND m.status='active'
    JOIN public.kmove_classroom_accounts a ON a.user_id=m.user_id AND a.is_test
    WHERE c.is_test AND c.kind='tutoring' AND c.status='active' ORDER BY c.created_at LIMIT 1;
  SELECT c.id,m.user_id INTO cc,cu FROM public.kmove_classrooms c
    JOIN public.kmove_class_memberships m ON m.class_id=c.id AND m.status='active'
    JOIN public.kmove_classroom_accounts a ON a.user_id=m.user_id AND a.is_test
    WHERE c.is_test AND c.kind='cohort' AND c.status='active' ORDER BY c.created_at LIMIT 1;
  IF teacher IS NULL OR legacy_student IS NULL OR ku IS NULL OR tu IS NULL OR cu IS NULL
    OR ku=tu OR ku=cu OR tu=cu THEN
    RAISE EXCEPTION 'Requires one legacy student, an instructor, and three distinct project/tutoring/cohort test accounts';
  END IF;
  IF EXISTS(SELECT 1 FROM public.kmove_enrollments WHERE user_id IN (ku,tu,cu)) THEN
    RAISE EXCEPTION 'Test accounts must not have legacy enrollments';
  END IF;
  SELECT jsonb_build_object(
    'enrollments',(SELECT md5(coalesce(jsonb_agg(to_jsonb(e) ORDER BY user_id)::text,'[]')) FROM public.kmove_enrollments e),
    'profiles',(SELECT md5(coalesce(jsonb_agg(to_jsonb(p) ORDER BY id)::text,'[]')) FROM public.kmove_profiles p WHERE EXISTS(SELECT 1 FROM public.kmove_enrollments e WHERE e.user_id=p.id)),
    'notes',(SELECT md5(coalesce(jsonb_agg(to_jsonb(n) ORDER BY user_id)::text,'[]')) FROM public.kmove_student_notes n)
  ) INTO before_legacy;

  -- Existing real users are never used as write fixtures. These three accounts
  -- are authoritatively marked test-only, and all their changes are transactional.
  UPDATE auth.users SET encrypted_password=extensions.crypt('Kmove:8073',extensions.gen_salt('bf',10)) WHERE id IN (ku,tu,cu);
  UPDATE public.kmove_classroom_accounts SET enabled=true WHERE user_id IN (ku,tu,cu);
  UPDATE private.kmove_classroom_settings SET enabled=true WHERE singleton;
  PERFORM set_config('request.jwt.claim.sub','',true);
  PERFORM set_config('request.jwt.claims','{}',true);
  INSERT INTO public.kmove_classrooms(id,slug,title,kind,is_test,created_by)
    VALUES(live_class,'permission-'||replace(live_class::text,'-',''),'Permission fixture','project',false,teacher);
  INSERT INTO public.kmove_class_lessons(id,class_id,title,is_published)
    VALUES(lesson,kc,'Permission published fixture',true),(draft_lesson,kc,'Permission draft fixture',false),(other_lesson,tc,'Other classroom fixture',true);
  INSERT INTO public.kmove_class_posts(id,class_id,author_id,kind,body)
    VALUES(kh,kc,ku,'homework','K homework fixture'),(th,tc,tu,'homework','T homework fixture'),
      (ch,cc,cu,'homework','C homework fixture'),(km,kc,ku,'message','K private message fixture'),
      (tm,tc,tu,'message','T private message fixture'),(lh,live_class,teacher,'homework','Live homework fixture');
  shared_path:=kc::text||'/'||ku::text||'/'||kh::text||'/'||file_id::text||'.png';
  private_path:=kc::text||'/'||ku::text||'/'||km::text||'/'||gen_random_uuid()::text||'.png';
  live_path:=live_class::text||'/'||teacher::text||'/'||lh::text||'/'||gen_random_uuid()::text||'.png';
  INSERT INTO storage.objects(bucket_id,name,metadata)
    VALUES('kmove-classroom-files',shared_path,'{"size":32,"mimetype":"image/png"}'),
      ('kmove-classroom-files',private_path,'{"size":32,"mimetype":"image/png"}'),
      ('kmove-classroom-files',live_path,'{"size":32,"mimetype":"image/png"}');
  UPDATE public.kmove_class_posts SET attachments=jsonb_build_array(jsonb_build_object('id',file_id,'path',shared_path,'name','fixture.png','size',32,'mime','image/png','kind','image')) WHERE id=kh;
  UPDATE public.kmove_class_posts SET attachments=jsonb_build_array(jsonb_build_object('id',file_id,'path',private_path,'name','fixture.png','size',32,'mime','image/png','kind','image')) WHERE id=km;
  UPDATE public.kmove_class_posts SET attachments=jsonb_build_array(jsonb_build_object('id',file_id,'path',live_path,'name','fixture.png','size',32,'mime','image/png','kind','image')) WHERE id=lh;

  PERFORM set_config('request.jwt.claim.sub',ku::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',ku,'role','authenticated')::text,true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  IF (SELECT count(*) FROM public.kmove_classrooms WHERE id IN (kc,tc,cc,live_class))<>1
    OR (SELECT count(*) FROM public.kmove_class_lessons WHERE id IN (lesson,draft_lesson,other_lesson))<>1 THEN
    RAISE EXCEPTION 'Student read access leaked another classroom or a draft lesson';
  END IF;
  IF (SELECT count(*) FROM public.kmove_class_posts WHERE id IN (kh,th,ch,km,tm,lh))<>4 THEN
    RAISE EXCEPTION 'Expected own classroom messages plus same-scope homework only';
  END IF;
  IF (SELECT count(*) FROM jsonb_array_elements(public.kmove_classroom_feed()) p WHERE (p->>'id')::uuid IN (kh,th,ch,km,tm,lh))<>4 THEN
    RAISE EXCEPTION 'Classroom feed crossed test/live scope or exposed another classroom conversation';
  END IF;
  denied:=false;
  BEGIN INSERT INTO public.kmove_class_posts(class_id,body) VALUES(tc,'forbidden'); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
  IF NOT denied THEN RAISE EXCEPTION 'Cross-class post insert succeeded'; END IF;
  denied:=false;
  BEGIN INSERT INTO public.kmove_class_posts(class_id,author_id,body) VALUES(kc,tu,'forged'); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
  IF NOT denied THEN RAISE EXCEPTION 'Author forgery succeeded'; END IF;
  denied:=false;
  BEGIN PERFORM public.kmove_classroom_set_enabled(false); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
  IF NOT denied THEN RAISE EXCEPTION 'Student changed global rollout settings'; END IF;
  denied:=false;
  BEGIN UPDATE public.kmove_classroom_accounts SET is_test=false WHERE user_id=ku; EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
  IF NOT denied THEN RAISE EXCEPTION 'Student changed trusted scope mapping'; END IF;
  denied:=false;
  BEGIN UPDATE public.kmove_class_posts SET class_id=tc WHERE id=km; EXCEPTION WHEN check_violation THEN denied:=true; END;
  IF NOT denied THEN RAISE EXCEPTION 'Post was moved between classrooms'; END IF;
  UPDATE public.kmove_class_posts SET body='forbidden edit' WHERE id=th;
  GET DIAGNOSTICS affected=ROW_COUNT;
  IF affected<>0 THEN RAISE EXCEPTION 'Student changed another student homework'; END IF;
  INSERT INTO public.kmove_class_posts(id,class_id,parent_id,body) VALUES(reply_id,kc,kh,'Reply permission fixture');
  denied:=false;
  BEGIN INSERT INTO public.kmove_class_posts(class_id,parent_id,body) VALUES(kc,reply_id,'nested reply'); EXCEPTION WHEN check_violation THEN denied:=true; END;
  IF NOT denied THEN RAISE EXCEPTION 'Nested reply was accepted'; END IF;
  UPDATE public.kmove_class_posts SET deleted_at=statement_timestamp() WHERE id=reply_id;
  denied:=false;
  BEGIN UPDATE public.kmove_class_posts SET deleted_at=null,body='restored' WHERE id=reply_id; EXCEPTION WHEN check_violation THEN denied:=true; END;
  IF NOT denied THEN RAISE EXCEPTION 'Deleted post was restored'; END IF;
  EXECUTE 'RESET ROLE';

  PERFORM set_config('request.jwt.claim.sub',tu::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',tu,'role','authenticated')::text,true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  IF (SELECT count(*) FROM storage.objects WHERE bucket_id='kmove-classroom-files' AND name IN (shared_path,private_path,live_path))<>1
    OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='kmove-classroom-files' AND name=shared_path) THEN
    RAISE EXCEPTION 'Shared homework file was missing or classroom/live attachments leaked';
  END IF;
  EXECUTE 'RESET ROLE';

  PERFORM set_config('request.jwt.claim.sub',legacy_student::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',legacy_student,'role','authenticated')::text,true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  IF EXISTS(SELECT 1 FROM public.kmove_classrooms WHERE id IN(kc,tc,cc,live_class))
    OR EXISTS(SELECT 1 FROM public.kmove_class_posts WHERE id IN(kh,th,ch,km,tm,lh))
    OR EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='kmove-classroom-files' AND name IN(shared_path,private_path,live_path))
    OR public.kmove_classroom_context()->>'managed'<>'false' THEN
    RAISE EXCEPTION 'Unmanaged real student gained access to rollout data';
  END IF;
  EXECUTE 'RESET ROLE';

  PERFORM set_config('request.jwt.claim.sub',teacher::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',teacher,'role','authenticated')::text,true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  IF (SELECT count(*) FROM public.kmove_classrooms WHERE id IN(kc,tc,cc,live_class))<>4
    OR (SELECT count(*) FROM public.kmove_class_lessons WHERE id IN(lesson,draft_lesson,other_lesson))<>3 THEN
    RAISE EXCEPTION 'Instructor cannot manage classrooms and drafts';
  END IF;
  UPDATE public.kmove_class_lessons SET title='Version fixture' WHERE id=lesson AND version=1;
  IF (SELECT version FROM public.kmove_class_lessons WHERE id=lesson)<>2 THEN RAISE EXCEPTION 'Lesson version did not increment'; END IF;
  UPDATE public.kmove_class_lessons SET title='Stale fixture' WHERE id=lesson AND version=1;
  GET DIAGNOSTICS affected=ROW_COUNT;
  IF affected<>0 THEN RAISE EXCEPTION 'Stale lesson save was accepted'; END IF;
  denied:=false;
  BEGIN UPDATE public.kmove_classrooms SET kind='cohort' WHERE id=kc; EXCEPTION WHEN check_violation THEN denied:=true; END;
  IF NOT denied THEN RAISE EXCEPTION 'Classroom kind was changed'; END IF;
  PERFORM public.kmove_classroom_set_account(ku,true,false,'');
  denied:=false;
  BEGIN PERFORM public.kmove_classroom_assign(kc,ku); EXCEPTION WHEN check_violation THEN denied:=true; END;
  IF NOT denied THEN RAISE EXCEPTION 'Disabled managed account was assigned'; END IF;
  PERFORM public.kmove_classroom_set_account(ku,true,true,'');
  denied:=false;
  BEGIN PERFORM public.kmove_classroom_assign(kc,legacy_student); EXCEPTION WHEN check_violation THEN denied:=true; END;
  IF NOT denied THEN RAISE EXCEPTION 'Legacy student was assigned to a test classroom'; END IF;
  denied:=false;
  BEGIN PERFORM public.kmove_classroom_assign(tc,cu); EXCEPTION WHEN check_violation THEN denied:=true; END;
  IF NOT denied THEN RAISE EXCEPTION 'A second active tutoring student was assigned'; END IF;
  denied:=false;
  BEGIN PERFORM public.kmove_classroom_assign(live_class,ku); EXCEPTION WHEN check_violation THEN denied:=true; END;
  IF NOT denied THEN RAISE EXCEPTION 'Test student was assigned to a live classroom'; END IF;
  EXECUTE 'RESET ROLE';

  UPDATE auth.users SET encrypted_password=extensions.crypt('Kmove:1234',extensions.gen_salt('bf',10)) WHERE id=ku;
  PERFORM set_config('request.jwt.claim.sub',ku::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',ku,'role','authenticated')::text,true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  context:=public.kmove_classroom_context();
  IF public.kmove_classroom_needs_pin() IS DISTINCT FROM true OR context->>'managed'<>'true'
    OR jsonb_array_length(context->'classes')<>0
    OR EXISTS(SELECT 1 FROM public.kmove_class_posts WHERE id IN(kh,th,ch,km))
    OR EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='kmove-classroom-files' AND name=shared_path) THEN
    RAISE EXCEPTION 'Temporary PIN did not block classroom, feed, or file data';
  END IF;
  EXECUTE 'RESET ROLE';
  UPDATE auth.users SET encrypted_password=extensions.crypt('Kmove:8073',extensions.gen_salt('bf',10)) WHERE id=ku;
  UPDATE private.kmove_classroom_settings SET enabled=false WHERE singleton;
  EXECUTE 'SET LOCAL ROLE authenticated';
  context:=public.kmove_classroom_context();
  IF context->>'managed'<>'true' OR context->>'enabled'<>'false' OR jsonb_array_length(context->'classes')<>0
    OR EXISTS(SELECT 1 FROM public.kmove_class_posts WHERE id IN(kh,th,ch,km)) THEN
    RAISE EXCEPTION 'Global off switch permitted data or removed managed-account classification';
  END IF;
  EXECUTE 'RESET ROLE';

  SELECT jsonb_build_object(
    'enrollments',(SELECT md5(coalesce(jsonb_agg(to_jsonb(e) ORDER BY user_id)::text,'[]')) FROM public.kmove_enrollments e),
    'profiles',(SELECT md5(coalesce(jsonb_agg(to_jsonb(p) ORDER BY id)::text,'[]')) FROM public.kmove_profiles p WHERE EXISTS(SELECT 1 FROM public.kmove_enrollments e WHERE e.user_id=p.id)),
    'notes',(SELECT md5(coalesce(jsonb_agg(to_jsonb(n) ORDER BY user_id)::text,'[]')) FROM public.kmove_student_notes n)
  ) INTO after_legacy;
  IF before_legacy IS DISTINCT FROM after_legacy THEN RAISE EXCEPTION 'Legacy student records changed'; END IF;
END;
$test$;
ROLLBACK;
SELECT true AS classroom_permissions_passed;
