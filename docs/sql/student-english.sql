create function public.kmove_can_study_english() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.kmove_enrollments where user_id=(select auth.uid()) and status='active' and student_type='regular')
      or exists(select 1 from public.kmove_profiles where id=(select auth.uid()) and role='instructor');
$$;
revoke all on function public.kmove_can_study_english() from public,anon;
grant execute on function public.kmove_can_study_english() to authenticated;

create table public.kmove_english_lessons (
  id text primary key, app text not null, title text not null, prompt text not null,
  options text[] not null, answer text not null, explanation text not null
);
alter table public.kmove_english_lessons enable row level security;
revoke all on public.kmove_english_lessons from public,anon,authenticated;
grant select on public.kmove_english_lessons to authenticated;
create policy english_curriculum on public.kmove_english_lessons for select to authenticated
using ((select public.kmove_can_study_english()));

create table public.kmove_english_progress (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  lesson_id text not null references public.kmove_english_lessons(id),
  correct boolean not null, created_at timestamptz not null default now(),
  primary key(user_id,lesson_id,correct)
);
alter table public.kmove_english_progress enable row level security;
revoke all on public.kmove_english_progress from public,anon,authenticated;
grant select on public.kmove_english_progress to authenticated;
create policy english_own_progress on public.kmove_english_progress for select to authenticated
using (user_id=(select auth.uid()) and (select public.kmove_can_study_english()));

create function public.kmove_submit_english(p_lesson text,p_answer text) returns boolean
language plpgsql security definer set search_path='' as $$
declare expected text; result boolean;
begin
  if not public.kmove_can_study_english() then raise insufficient_privilege; end if;
  select answer into strict expected from public.kmove_english_lessons where id=p_lesson;
  result := lower(btrim(coalesce(p_answer,'')))=lower(expected);
  insert into public.kmove_english_progress(lesson_id,correct) values(p_lesson,result) on conflict do nothing;
  return result;
end $$;
revoke all on function public.kmove_submit_english(text,text) from public,anon;
grant execute on function public.kmove_submit_english(text,text) to authenticated;

insert into public.kmove_english_lessons values
('a01','arcade','평소 하는 일','나는 매일 포스터를 디자인해요.',array['posters','every day','I','design'],'I design posters every day','주어 I 뒤에 동사 design을 놓고, 무엇을 디자인하는지와 빈도를 차례로 붙여요.'),
('a02','arcade','지금 하는 일','팀이 지금 시안을 검토하고 있어요.',array['reviewing','the draft','is','The team'],'The team is reviewing the draft','진행 중인 동작은 be동사와 -ing로 표현해요.'),
('a03','arcade','과거의 질문','어제 파일을 보냈나요?',array['the file','send','Did','yesterday','you'],'Did you send the file yesterday','과거 질문은 Did로 시작하고 본동사 send는 원형을 써요.'),
('a04','arcade','정중한 부탁','피드백을 공유해 주시겠어요?',array['share','your feedback','Could','you'],'Could you share your feedback','Could you 뒤에 동사원형을 붙이면 정중한 부탁이 돼요.'),
('m01','mew','카페 · 주문','Barista: What can I get for you? 아이스 라테 한 잔을 주문하세요.',array['For here, please.','An iced latte, please.','No sugar, thanks.'],'An iced latte, please.','음료를 묻는 질문이에요. 메뉴 이름 뒤에 please를 붙여 주문해요.'),
('m02','mew','카페 · 포장','Barista: Is that for here or to go? 가지고 가겠다고 답하세요.',array['To go, please.','That sounds good.','An iced latte, please.'],'To go, please.','미국 카페에서 to go는 포장, for here는 매장에서 먹는다는 뜻이에요.'),
('m03','mew','스튜디오 · 다시 묻기','Designer: Let’s increase the contrast. 마지막 말을 다시 듣고 싶어요.',array['I agree with you.','It looks finished.','Could you say that again?'],'Could you say that again?','잘 듣지 못했을 때 다시 말해 달라고 부탁하는 표현이에요.'),
('m04','mew','스튜디오 · 기한 확인','Designer: Could you revise the layout? 언제까지 필요한지 물어보세요.',array['When do you need it by?','Where did you find it?','How did it go?'],'When do you need it by?','need it by는 작업물이 필요한 마감 시점을 물을 때 써요.'),
('g01','giu','현재시제 · 주어와 동사','괄호 속 동사를 알맞게 바꾸세요. Mina ___ (teach) design on Mondays.','{}','teaches','반복되는 일은 현재시제를 써요. 3인칭 단수 주어 뒤 teach는 teaches가 돼요.'),
('g02','giu','현재진행형 · 진행 중인 일','괄호 속 동사를 현재진행형으로 쓰세요. We ___ (prepare) the slides right now.','{}','are preparing','복수 주어 We에는 are가 와요. prepare는 끝의 e를 빼고 -ing를 붙여요.'),
('g03','giu','과거시제 · 불규칙 동사','괄호 속 동사를 알맞게 바꾸세요. I ___ (send) the final file yesterday.','{}','sent','yesterday가 가리키는 일은 이미 끝났어요. send의 과거형은 sent예요.'),
('g04','giu','시간 전치사 · 요일','빈칸에 전치사를 쓰세요. The workshop starts ___ Friday.','{}','on','요일 앞에는 on을 써요. 시각 앞에는 at, 월 앞에는 in을 써요.');
