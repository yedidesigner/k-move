-- Run once after the instructor's test-account preparation succeeds.
-- This seed adds only three test classrooms and sample lessons. It never
-- creates a legacy enrollment or moves an existing student into the pilot.
BEGIN;
DO $seed$
DECLARE teacher uuid; account record; room_id uuid;
BEGIN
  SELECT id INTO teacher FROM public.kmove_profiles WHERE username='강예지' AND role='instructor';
  IF teacher IS NULL THEN RAISE EXCEPTION 'The existing instructor must be present'; END IF;
  IF (SELECT count(*) FROM public.kmove_profiles p JOIN public.kmove_classroom_accounts a ON a.user_id=p.id
      WHERE p.username IN ('수강생K','수강생T','수강생C') AND p.role='student' AND a.is_test AND a.enabled)<>3 THEN
    RAISE EXCEPTION 'Prepare the three isolated test accounts before seeding';
  END IF;
  FOR account IN SELECT p.id,p.username,v.slug,v.title,v.kind,v.subject,v.cohort_label
    FROM (VALUES
      ('수강생K','test-k-project','K-MOVE 테스트 교실','project','그래픽디자인',''),
      ('수강생T','test-t-tutoring','TUTORING 테스트 개인 수업','tutoring','개인 디자인 진도',''),
      ('수강생C','test-c-cohort-1','COHORT 테스트 1기','cohort','온라인 그룹 디자인','1기')
    ) AS v(name,slug,title,kind,subject,cohort_label)
    JOIN public.kmove_profiles p ON p.username=v.name
  LOOP
    INSERT INTO public.kmove_classrooms(slug,title,kind,is_test,subject,cohort_label,created_by)
      VALUES(account.slug,account.title,account.kind,true,account.subject,account.cohort_label,teacher)
      ON CONFLICT(slug) DO NOTHING;
    SELECT id INTO room_id FROM public.kmove_classrooms WHERE slug=account.slug AND is_test AND kind=account.kind;
    IF room_id IS NULL THEN RAISE EXCEPTION 'A classroom slug conflicts with an existing classroom'; END IF;
    INSERT INTO public.kmove_class_memberships(class_id,user_id) VALUES(room_id,account.id) ON CONFLICT DO NOTHING;
    IF NOT EXISTS(SELECT 1 FROM public.kmove_class_lessons WHERE class_id=room_id) THEN
      IF account.kind='tutoring' THEN
        INSERT INTO public.kmove_class_lessons(class_id,title,body,next_plan,homework,sort_order,is_published)
          VALUES(room_id,'개인 진도 기록 예시',
            '오늘의 진도: 글자 크기와 간격을 비교하며 명함의 정보 순서를 정리했습니다. 이 내용은 테스트용 예시입니다.',
            '다음 진도: 선택한 서체로 명함 레이아웃 두 가지를 만들고 비교합니다.',
            '수업에서 수정한 작업을 CHAT에 과제·작업 공유로 등록해 보세요.',1,true);
      ELSE
        INSERT INTO public.kmove_class_lessons(class_id,title,body,next_plan,homework,sort_order,is_published)
          VALUES(room_id,CASE WHEN account.kind='project' THEN '디자인 관찰과 레퍼런스 정리' ELSE '1기 공통 수업 · 오리엔테이션' END,
            '테스트용 공통 수업입니다. 좋은 디자인 사례 한 가지를 고르고 정보의 순서, 여백, 글자 크기를 관찰해 보세요.',
            '다음 수업: 관찰 내용을 바탕으로 레이아웃 초안을 만듭니다.',
            '관찰 메모나 예시 파일을 CHAT에 과제·작업 공유로 올립니다. 다른 테스트 교실의 과제도 확인할 수 있습니다.',1,true),
          (room_id,'레이아웃 초안 제작 · 강사 준비용',
            '이 수업은 비공개 초안입니다. 강사가 공개로 바꾸기 전에는 학생에게 표시되지 않습니다.',
            '초안 비교와 피드백','',2,false);
      END IF;
    END IF;
  END LOOP;
  UPDATE private.kmove_classroom_settings SET enabled=true WHERE singleton;
END;
$seed$;
COMMIT;
