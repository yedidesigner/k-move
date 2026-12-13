-- Run only in a clean local test DB built from fixture.sql and the Quest migration.
-- Everything below runs under anon/authenticated and rolls back.
BEGIN;
CREATE FUNCTION public.assert_fixture(ok boolean, label text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
 IF ok IS NOT TRUE THEN RAISE EXCEPTION 'Quest fixture assertion failed: %',label; END IF;
END $$;
CREATE FUNCTION public.fixture_player(board jsonb, n int) RETURNS jsonb LANGUAGE sql
AS $$ SELECT x FROM jsonb_array_elements(board->'players') AS x WHERE (x->>'key')::uuid=public.fixture_id(n+100) $$;
CREATE FUNCTION public.fixture_create(title text) RETURNS jsonb LANGUAGE sql
AS $$ SELECT jsonb_build_object('kind','new','title',title,'start','2026-12-01','due','2026-12-31',
  'progress',0,'note','','link','','review',false) $$;
CREATE FUNCTION public.fixture_forbid(target int, rev int, change jsonb, reason text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 BEGIN
   PERFORM public.kmove_quest_save(public.fixture_id(100+target),rev,change);
 EXCEPTION WHEN insufficient_privilege THEN RETURN;
 END;
 RAISE EXCEPTION 'Expected denied write: %',reason;
END $$;
CREATE FUNCTION public.fixture_offboard(who int) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 PERFORM set_config('request.jwt.claim.sub',coalesce(public.fixture_id(who)::text,''),true);
 BEGIN
  PERFORM public.kmove_quest_board();
  RAISE EXCEPTION 'Expected denied board read for fixture %',who;
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 PERFORM public.fixture_forbid(1,0,public.fixture_create('Not allowed'),'non-member');
END $$;

CREATE FUNCTION public.fixture_direct_access() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 PERFORM public.assert_fixture(
   NOT has_table_privilege(current_user,'private.kmove_project_quest','SELECT, INSERT, UPDATE, DELETE, TRUNCATE')
   AND NOT has_function_privilege(current_user,'private.kmove_quest_members()','EXECUTE'),
   'No direct table privileges or unfiltered roster');
 BEGIN
   PERFORM * FROM private.kmove_project_quest;
   RAISE EXCEPTION 'Expected direct table read to be denied';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 BEGIN
   UPDATE private.kmove_project_quest SET plan_size=5 WHERE false;
   RAISE EXCEPTION 'Expected direct table write to be denied';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END $$;
SET LOCAL ROLE anon;
SELECT public.fixture_direct_access();
SELECT public.fixture_offboard(NULL);

SET LOCAL ROLE authenticated;
SET LOCAL fixture.pin_required='true';
SELECT public.fixture_offboard(1);
SET LOCAL fixture.pin_required='false';
SELECT public.fixture_direct_access();
-- No session, inactive, private tutoring, test, no enrollment and no profile.
SELECT public.fixture_offboard(n) FROM unnest(ARRAY[null,17,18,19,20,22,23,24,99]) AS n;
DO $$
DECLARE
  target int;
  b jsonb;
  a jsonb;
  other jsonb;
  previous jsonb;
  project_id text;
  patch jsonb;
  other_project_id text;
  revision int;
BEGIN
 FOR target IN 1..15 LOOP
   PERFORM set_config('request.jwt.claim.sub',public.fixture_id(target)::text,true);
   b := public.kmove_quest_board();
   PERFORM public.assert_fixture((b->>'teacher')::boolean = false, 'Regular role');
   PERFORM public.assert_fixture(jsonb_array_length(b->'players')=15, 'Full active regular roster');
   PERFORM public.assert_fixture((SELECT count(*) FROM jsonb_array_elements(b->'players') p WHERE (p->>'mine')::boolean)=1, 'Unique ownership');
   PERFORM public.assert_fixture((public.fixture_player(b,target)->>'mine')::boolean, 'Own player marked correctly');
   PERFORM public.assert_fixture((SELECT count(DISTINCT p->>'key') FROM jsonb_array_elements(b->'players') p)=15, 'Stable unique IDs');
 END LOOP;
 PERFORM set_config('request.jwt.claim.sub',public.fixture_id(1)::text,true);
 b := public.kmove_quest_board();
 a := public.fixture_player(b,1);
 other := public.fixture_player(b,2);
 PERFORM public.assert_fixture((a->>'revision')::int=0 AND (other->>'revision')::int=0,'Initial versions');
 PERFORM public.assert_fixture(jsonb_array_length(a->'projects')=1,'One portfolio initially');
 other_project_id := other#>>'{projects,0,id}';
 PERFORM public.assert_fixture(other_project_id IS NOT NULL,'Portfolio ID');
 PERFORM public.fixture_forbid(1,0,'{"kind":"rename","planSize":7}'::jsonb,'Change own instructor settings');
 PERFORM public.fixture_forbid(2,0,public.fixture_create('Wrong player'),'Create as other');
 PERFORM public.fixture_forbid(2,0,jsonb_build_object('kind','edit','project',other_project_id,'title','Wrong player',
    'start','2026-12-01','due','2026-12-31'),'Edit other portfolio');
 PERFORM public.fixture_forbid(2,0,jsonb_build_object('kind','log','project',other_project_id,
    'progress',50,'note','Wrong student','link','','review',false),'Log on other portfolio');
 -- A can create and edit their own project.
 b := public.kmove_quest_save(public.fixture_id(101),0,public.fixture_create('Student A project'));
 a := public.fixture_player(b,1);
 PERFORM public.assert_fixture((a->>'revision')::int=1 AND jsonb_array_length(a->'projects')=2,'A created own project');
 SELECT x->>'id' INTO project_id FROM jsonb_array_elements(a->'projects') x WHERE x->>'title'='Student A project';
 PERFORM public.assert_fixture(project_id IS NOT NULL,'Assigned project ID');
 patch := jsonb_build_object('kind','edit','project',project_id,'title','Edited by A','start','2026-12-03','due','2026-12-30');
 b := public.kmove_quest_save(public.fixture_id(101),1,patch);
 a := public.fixture_player(b,1);
 PERFORM public.assert_fixture(a->>'revision'='2' AND EXISTS(SELECT FROM jsonb_array_elements(a->'projects') x WHERE x->>'id'=project_id AND x->>'title'='Edited by A'),'A edited own project');
 BEGIN
   PERFORM public.kmove_quest_save(public.fixture_id(101),1,patch);
   RAISE EXCEPTION 'Expected conflict: stale revision';
 EXCEPTION WHEN serialization_failure THEN NULL;
 END;
 PERFORM public.assert_fixture(public.fixture_player(public.kmove_quest_board(),1)=a,'Conflict did not write');
 patch := jsonb_build_object('kind','log','project',project_id,'progress',55,'note','A log','link','https://example.org/a','review',true);
 b := public.kmove_quest_save(public.fixture_id(101),2,patch);
 a := public.fixture_player(b,1);
 PERFORM public.assert_fixture(a->>'revision'='3' AND EXISTS(SELECT FROM jsonb_array_elements(a->'projects') x WHERE x->>'id'=project_id AND x#>>'{history,0,progress}'='55'),'A logged own progress');
 PERFORM public.assert_fixture(public.fixture_player(b,2)=other,'A did not alter B');
 PERFORM public.assert_fixture(a#>>'{projects,0,history,0,byTeacher}'='false' AND a#>>'{projects,0,history,0,status}'='피드백 요청','Student feedback flag');
 BEGIN
  PERFORM public.kmove_quest_save(public.fixture_id(101),3,patch||jsonb_build_object('project',other_project_id));
  RAISE EXCEPTION 'Mismatched project should not be found';
 EXCEPTION WHEN invalid_parameter_value THEN NULL;
 END;
 BEGIN
  PERFORM public.kmove_quest_save(public.fixture_id(101),3,patch||jsonb_build_object('progress',101));
  RAISE EXCEPTION 'Expected invalid progress to be denied';
 EXCEPTION WHEN invalid_parameter_value THEN NULL;
 END;
 PERFORM public.assert_fixture(public.fixture_player(public.kmove_quest_board(),1)=a,'Invalid entries did not change A');
 -- B sees A's saved status and cannot overwrite it.
 PERFORM set_config('request.jwt.claim.sub',public.fixture_id(2)::text,true);
 b := public.kmove_quest_board();
 PERFORM public.assert_fixture(public.fixture_player(b,1)#>>'{projects,0,history,0,progress}'='55','Cross-student progress');
 PERFORM public.assert_fixture(public.fixture_player(b,1)#>>'{projects,0,history,0,note}'='' AND public.fixture_player(b,1)#>>'{projects,0,history,0,link}'='', 'No peer notes or links');
 PERFORM public.fixture_forbid(1,3,patch,'B cannot log as A');
 PERFORM public.assert_fixture(public.fixture_player(public.kmove_quest_board(),1)->'projects'=public.fixture_player(b,1)->'projects','B denied write preserved A');
 b := public.kmove_quest_save(public.fixture_id(102),0,public.fixture_create('Student B project'));
 PERFORM public.assert_fixture(public.fixture_player(b,2)->>'revision'='1','B created own project');
 -- Instructor updates every participant.
 PERFORM set_config('request.jwt.claim.sub',public.fixture_id(16)::text,true);
 b := public.kmove_quest_board();
 PERFORM public.assert_fixture((b->>'teacher')::boolean AND jsonb_array_length(b->'players')=15,'Instructor sees all members');
 PERFORM public.assert_fixture(public.fixture_player(b,1)#>>'{projects,0,history,0,note}'='A log' AND public.fixture_player(b,1)#>>'{projects,0,history,0,link}'='https://example.org/a','Instructor sees notes and links');
 FOR target IN 1..15 LOOP
   previous:=public.fixture_player(b,target);
   revision:=(previous->>'revision')::int;
   b := public.kmove_quest_save(public.fixture_id(100+target),revision,public.fixture_create('Instructor project'));
   a:=public.fixture_player(b,target);
   PERFORM public.assert_fixture((a->>'revision')::int=revision+1 AND jsonb_array_length(a->'projects')=jsonb_array_length(previous->'projects')+1,'Instructor created for target');
   SELECT x->>'id' INTO project_id FROM jsonb_array_elements(a->'projects') x WHERE x->>'title'='Instructor project';
   b := public.kmove_quest_save(public.fixture_id(100+target),revision+1,jsonb_build_object('kind','edit','project',project_id,'title','Teacher edit','start','2026-12-08','due','2026-12-29'));
   a:=public.fixture_player(b,target);
   PERFORM public.assert_fixture((a->>'revision')::int=revision+2 AND EXISTS(SELECT FROM jsonb_array_elements(a->'projects') x WHERE x->>'id'=project_id AND x->>'title'='Teacher edit'),'Instructor edited for target');
   b := public.kmove_quest_save(public.fixture_id(100+target),revision+2,jsonb_build_object('kind','log','project',project_id,'progress',100,'note','Instructor review','link','','review',false));
   a:=public.fixture_player(b,target);
   PERFORM public.assert_fixture((a->>'revision')::int=revision+3 AND EXISTS(SELECT FROM jsonb_array_elements(a->'projects') x WHERE x->>'id'=project_id AND x#>>'{history,0,progress}'='100'),'Instructor logged for target');
   PERFORM public.assert_fixture(a#>>'{projects,0,history,0,byTeacher}'='true' AND a#>>'{projects,0,history,0,status}'='완료','Teacher completion flag');
   b := public.kmove_quest_save(public.fixture_id(100+target),revision+3,'{"kind":"rename","planSize":7}'::jsonb);
   a:=public.fixture_player(b,target);
   PERFORM public.assert_fixture((a->>'revision')::int=revision+4 AND a->>'planSize'='7' AND a->>'name'=previous->>'name','Instructor changed planning only');
 END LOOP;
 PERFORM public.fixture_forbid(18,0,public.fixture_create('Other class'),'Instructor cannot write non-target account');
 PERFORM public.fixture_direct_access();
END $$;

RESET ROLE;
-- Removing enrollment must immediately revoke access, even when a student
-- already has a saved project. Role change is synthetic and rolled back.
UPDATE public.kmove_enrollments SET status='inactive' WHERE user_id=public.fixture_id(1);
SET LOCAL ROLE authenticated;
SET LOCAL fixture.pin_required='true';
SELECT public.fixture_offboard(1);
SET LOCAL fixture.pin_required='false';
SELECT public.fixture_offboard(1);
SELECT set_config('request.jwt.claim.sub',public.fixture_id(2)::text,true);
SELECT public.assert_fixture(public.fixture_player(public.kmove_quest_board(),1) IS NULL,'Inactive player is no longer visible');
RESET ROLE;
ROLLBACK;
