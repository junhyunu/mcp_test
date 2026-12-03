-- dayLine: 논의(투표 · 댓글) 1 — 테이블 · 정책 · 규칙 함수 · 웹용 함수 (2026-12-03)
-- 설계: docs/superpowers/specs/2026-12-03-discussions-design.md ("데이터")
-- 테스트: supabase/tests/discussions_test.sql
--
-- 사람이 Supabase SQL Editor 에서 실행한다. 한 번만 실행한다.
-- 여러 프로젝트 1 → 2 → 4 → 5 파일이 이미 적용된 상태에서 실행한다.
-- 전체가 begin … commit 한 묶음이라 중간에 실패하면 아무것도 바뀌지 않는다.
-- 이 파일 자체는 아무것도 지우지 않지만, 새 함수 안에 delete 문이 들어 있다
-- (표 바꾸기 · 댓글 지우기 · 논의 지우기). 그래서 Claude 가 아니라 사람이 실행한다.
--
-- ■ 바뀌는 것
--   · projects 에 next_discussion_no 칸 추가(프로젝트 안 다음 논의 번호, 기본 1. 지운 번호는 다시 쓰지 않는다)
--   · 새 테이블 4개 (모두 RLS 켬, 그 프로젝트의 나가지 않은 팀원만 읽기. 쓰기 권한 · 쓰기 정책은 없다)
--       discussions          논의 (프로젝트 안 번호 no, 화면 · MCP 에서는 D4 처럼 부른다)
--       discussion_options   선택지 (찬반은 동의 · 비동의 · 보류 자동, 의견만은 없음)
--       discussion_votes     표 (한 사람이 같은 선택지에 두 번 못 넣는다)
--       discussion_comments  댓글
--   · 새 트리거: discussions_assign_no (번호 채우기, 할 일 번호와 같은 방식)
--   · 안에서만 쓰는 함수 _disc_* (실행 권한 없음). MCP 키 함수(다음 파일)도 이것을 감싼다
--   · 웹이 부르는 함수 12개 (로그인한 사람 = authenticated 만 실행)
--       create_discussion · update_discussion · vote_discussion · comment_discussion ·
--       update_discussion_comment · delete_discussion_comment · close_discussion ·
--       reopen_discussion · delete_discussion · project_discussions · discussion_detail ·
--       my_pending_discussions
--
-- ■ 지워지는 것
--   없음. 테이블 · 칸 · 정책 · 함수 · 트리거 · 행을 지우는 문장이 없다.
--   지금 있는 테이블의 정책 · 권한도 바꾸지 않는다(projects 에 칸 하나만 더한다).
--
-- ■ 건드리지 않는 것
--   auth.users 의 행, 다른 앱의 테이블(facecheck_photos 등), 지금 있는 dayLine 함수 · 정책

begin;

-- ============================================================
-- 1. projects 에 논의 번호 칸
-- ============================================================
-- 다음에 만들 논의의 번호. 논의를 지워도 줄어들지 않는다(번호를 다시 쓰지 않는다)
alter table public.projects
  add column next_discussion_no int not null default 1 check (next_discussion_no > 0);

-- ============================================================
-- 2. 새 테이블 4개 (길이 규칙은 함수에서도 한 번 더 검사한다)
-- ============================================================
create table public.discussions (
  id          bigint generated always as identity primary key,
  project_id  bigint not null references public.projects (id) on delete cascade,
  no          int not null check (no > 0),
  title       text not null check (title ~ '[^[:space:]]' and char_length(title) <= 100),
  body        text not null default '' check (char_length(body) <= 1000),
  kind        text not null check (kind in ('의견', '찬반', '하나', '여러개')),
  due_at      timestamptz,
  task_id     bigint,
  slack_url   text check (slack_url is null
                          or (char_length(slack_url) <= 500 and slack_url ~ '^https://[a-z0-9-]+\.slack\.com/')),
  created_by  text not null references public.members (github_id) on update cascade on delete cascade,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  closed_at   timestamptz,
  -- 닫은 사람의 프로필이 없어져도 논의 · 결론은 남긴다
  closed_by   text references public.members (github_id) on update cascade on delete set null,
  conclusion  text check (conclusion is null
                          or (conclusion ~ '[^[:space:]]' and char_length(conclusion) <= 200)),
  -- 닫힘과 결론은 함께 있거나 함께 없다
  constraint discussions_closed_has_conclusion check ((closed_at is null) = (conclusion is null)),
  constraint discussions_project_no_key unique (project_id, no),
  -- 관련 할 일은 같은 프로젝트의 것만. 할 일이 지워지면 연결만 비운다(논의는 남는다)
  constraint discussions_project_task_fkey foreign key (project_id, task_id)
    references public.tasks (project_id, id) on delete set null (task_id)
);
alter table public.discussions enable row level security;
create index discussions_project_task_idx on public.discussions (project_id, task_id);
create index discussions_created_by_idx on public.discussions (created_by);
create index discussions_closed_by_idx on public.discussions (closed_by);

create table public.discussion_options (
  id            bigint generated always as identity primary key,
  discussion_id bigint not null references public.discussions (id) on delete cascade,
  position      int not null check (position between 1 and 8),
  label         text not null check (char_length(label) between 1 and 40 and label !~ '^[[:space:]]|[[:space:]]$'),
  constraint discussion_options_position_key unique (discussion_id, position),
  -- 표가 "그 논의의" 선택지만 가리키게 하는 외래 키용
  constraint discussion_options_discussion_id_id_key unique (discussion_id, id)
);
alter table public.discussion_options enable row level security;
-- 같은 논의 안에서 대소문자만 다른 선택지 금지
create unique index discussion_options_label_key on public.discussion_options (discussion_id, lower(label));

create table public.discussion_votes (
  discussion_id bigint not null references public.discussions (id) on delete cascade,
  option_id     bigint not null,
  member        text not null references public.members (github_id) on update cascade on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (discussion_id, option_id, member),
  -- 다른 논의의 선택지로는 표를 넣을 수 없다
  constraint discussion_votes_option_fkey foreign key (discussion_id, option_id)
    references public.discussion_options (discussion_id, id) on delete cascade
);
alter table public.discussion_votes enable row level security;
create index discussion_votes_member_idx on public.discussion_votes (member);

create table public.discussion_comments (
  id            bigint generated always as identity primary key,
  discussion_id bigint not null references public.discussions (id) on delete cascade,
  member        text not null references public.members (github_id) on update cascade on delete cascade,
  body          text not null check (body ~ '[^[:space:]]' and char_length(body) <= 1000),
  created_at    timestamptz not null default now(),
  edited_at     timestamptz
);
alter table public.discussion_comments enable row level security;
create index discussion_comments_discussion_idx on public.discussion_comments (discussion_id, created_at);
create index discussion_comments_member_idx on public.discussion_comments (member);

-- ============================================================
-- 3. 트리거: 논의 번호
-- ============================================================
-- 그 프로젝트 행을 잠근 뒤 projects.next_discussion_no 를 받아 쓰고 1 올린다.
-- 동시에 넣어도 겹치지 않고, 논의를 지워도 그 번호를 다시 쓰지 않는다 (할 일 _task_assign_no 와 같은 방식)
create function public._disc_assign_no() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_no int;
begin
  select p.next_discussion_no into v_no from public.projects p where p.id = new.project_id for update;
  update public.projects set next_discussion_no = v_no + 1 where id = new.project_id;
  new.no := v_no;
  return new;
end $$;

create trigger discussions_assign_no
  before insert on public.discussions
  for each row execute function public._disc_assign_no();

-- ============================================================
-- 4. RLS 정책: 읽기만 (그 프로젝트의 나가지 않은 팀원). 쓰기는 아래 함수로만
-- ============================================================
create policy "project member reads discussions" on public.discussions for select to authenticated
  using (public.is_project_member(project_id));

create policy "project member reads discussion options" on public.discussion_options for select to authenticated
  using (exists (select 1 from public.discussions d
                  where d.id = discussion_options.discussion_id and public.is_project_member(d.project_id)));

create policy "project member reads discussion votes" on public.discussion_votes for select to authenticated
  using (exists (select 1 from public.discussions d
                  where d.id = discussion_votes.discussion_id and public.is_project_member(d.project_id)));

create policy "project member reads discussion comments" on public.discussion_comments for select to authenticated
  using (exists (select 1 from public.discussions d
                  where d.id = discussion_comments.discussion_id and public.is_project_member(d.project_id)));

-- ============================================================
-- 5. 안에서만 쓰는 도우미 (실행 권한을 주지 않는다)
--    호출하는 쪽이 (p_pid, p_me) 를 이미 확인했어도 팀원인지는 여기서 한 번 더 본다
-- ============================================================
-- p_me 가 그 프로젝트의 (나가지 않은) 팀원인지 확인하고, 관리자인지를 돌려준다
create function public._disc_member_admin(p_pid bigint, p_me text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare v_admin boolean;
begin
  select pm.is_admin into v_admin
    from public.project_members pm
   where pm.project_id = p_pid and pm.member = p_me and pm.left_at is null;
  if v_admin is null then raise exception '없거나 내 프로젝트가 아닙니다'; end if;
  return v_admin;
end $$;

-- 쓰기 함수용: 위와 같되 내 팀원 줄을 "for share" 로 잠근 채 확인한다(읽기 함수는 위의 잠그지 않는 것을 쓴다).
--   왜: 팀원 내보내기(remove_member) · 나가기(leave_project) · 관리자 바꾸기는 이 줄을 update 한다.
--       update 는 for share 와 부딪히므로(for key share 와는 안 부딪힌다 — 바뀌는 칸이 키가 아니라서),
--       · 내가 먼저 잠그면: 그쪽은 내 표 · 댓글 쓰기가 끝날(commit) 때까지 기다린 뒤 지운다(remove_member 는
--         지우기 전에 이 줄을 먼저 잠근다) → 내보낸 뒤에 표 · 댓글이 남지 않는다.
--       · 그쪽이 먼저 바꾸면: 나는 기다렸다가 바뀐 줄로 조건(left_at is null)을 다시 보고 '없거나 내 프로젝트가 아닙니다'.
--   잠금 순서(모든 함수 공통): 프로젝트 행 → 팀원 줄 → 논의 행. 이 함수는 프로젝트 행을 잠그지 않으므로,
--   프로젝트 행이 필요한 _disc_create 는 이것을 부르기 전에 프로젝트 행부터 잠근다.
--   STABLE 함수 안에서는 행을 잠글 수 없으므로 이 함수는 VOLATILE 이다.
create function public._disc_member_lock(p_pid bigint, p_me text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_admin boolean;
begin
  select pm.is_admin into v_admin
    from public.project_members pm
   where pm.project_id = p_pid and pm.member = p_me and pm.left_at is null
     for share;
  if v_admin is null then raise exception '없거나 내 프로젝트가 아닙니다'; end if;
  return v_admin;
end $$;

-- 논의 행을 잠그고 돌려준다. 쓰기 함수는 모두 (팀원 줄을 잠가 확인한 뒤) 이것을 부른다.
-- 같은 논의에 대한 쓰기(같은 사람의 거의 동시 투표 포함)가 한 줄로 서서 차례로 실행된다
create function public._disc_lock(p_pid bigint, p_no int) returns public.discussions
language plpgsql security definer set search_path = '' as $$
declare r public.discussions;
begin
  select d.* into r
    from public.discussions d
   where d.project_id = p_pid and d.no = p_no
     for update;
  if not found then raise exception '없는 논의입니다'; end if;
  return r;
end $$;

-- 앞뒤 공백 제거: 스페이스뿐 아니라 탭 · 줄바꿈 등 모든 공백 글자. null 은 ''
create function public._disc_trim(p text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(coalesce(p, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g')
$$;

-- 올린 사람 또는 관리자만
create function public._disc_require_manager(r public.discussions, p_me text, p_admin boolean) returns void
language plpgsql stable set search_path = '' as $$
begin
  if not (coalesce(p_admin, false) or r.created_by = p_me) then
    raise exception '올린 사람이나 관리자만 할 수 있습니다';
  end if;
end $$;

create function public._disc_title(p_title text) returns text
language plpgsql stable set search_path = '' as $$
declare v text := public._disc_trim(p_title);
begin
  if char_length(v) not between 1 and 100 then raise exception '제목은 1~100자로 적어 주세요'; end if;
  return v;
end $$;

create function public._disc_body(p_body text) returns text
language plpgsql stable set search_path = '' as $$
declare v text := public._disc_trim(p_body);
begin
  if char_length(v) > 1000 then raise exception '내용은 1000자까지 적을 수 있습니다'; end if;
  return v;
end $$;

create function public._disc_comment_body(p_body text) returns text
language plpgsql stable set search_path = '' as $$
declare v text := public._disc_trim(p_body);
begin
  if char_length(v) not between 1 and 1000 then raise exception '댓글은 1~1000자로 적어 주세요'; end if;
  return v;
end $$;

-- 선택지 정리: 앞뒤 공백(탭 · 줄바꿈 포함)을 빼고 빈 칸은 버린다. 2~8개, 각 1~40자, 대소문자 무시 중복 금지
create function public._disc_clean_options(p_options text[]) returns text[]
language plpgsql stable set search_path = '' as $$
declare v text[];
begin
  v := array(select public._disc_trim(u.o)
               from unnest(coalesce(p_options, '{}'::text[])) with ordinality u(o, i)
              where public._disc_trim(u.o) <> ''
              order by u.i);
  if cardinality(v) not between 2 and 8 then raise exception '선택지는 2~8개입니다'; end if;
  if exists (select 1 from unnest(v) x where char_length(x) > 40) then
    raise exception '선택지는 40자까지 적을 수 있습니다';
  end if;
  if (select count(distinct lower(x)) from unnest(v) x) <> cardinality(v) then
    raise exception '같은 선택지가 있습니다';
  end if;
  return v;
end $$;

-- 마감 날짜 → 그날 23:59:59 한국 시간. 오늘(한국 날짜)보다 앞선 날짜는 받지 않는다
create function public._disc_due(p_due date) returns timestamptz
language plpgsql stable set search_path = '' as $$
begin
  if p_due is null then return null; end if;
  if p_due < (now() at time zone 'Asia/Seoul')::date then
    raise exception '마감은 오늘이나 그 뒤 날짜로 정해 주세요';
  end if;
  return (p_due + time '23:59:59') at time zone 'Asia/Seoul';
end $$;

-- 슬랙 대화 링크: 비어 있으면 null. https://<워크스페이스>.slack.com/ 으로 시작하고 500자 이하
create function public._disc_slack(p_url text) returns text
language plpgsql stable set search_path = '' as $$
declare v text := nullif(public._disc_trim(p_url), '');
begin
  if v is null then return null; end if;
  if char_length(v) > 500 or v !~ '^https://[a-z0-9-]+\.slack\.com/' then
    raise exception '슬랙 대화 링크(https://….slack.com/)만 넣을 수 있습니다';
  end if;
  return v;
end $$;

-- 할 일 번호 → 그 프로젝트의 할 일 id. 비어 있으면 null
create function public._disc_task_id(p_pid bigint, p_task_no int) returns bigint
language plpgsql stable security definer set search_path = '' as $$
declare v bigint;
begin
  if p_task_no is null then return null; end if;
  select t.id into v from public.tasks t where t.project_id = p_pid and t.no = p_task_no;
  if v is null then raise exception '이 프로젝트에 없는 할 일입니다'; end if;
  return v;
end $$;

-- 목록 한 줄 (목록 · 상세 · 배지가 같이 쓴다)
--   voter_count  : 지금(나가지 않은) 팀원 중 1표 이상 넣은 사람 수
--   member_count : 지금 팀원 수
--   overdue      : 안 닫혔고 마감이 지남
create function public._disc_summary(p_me text, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return (
    select jsonb_build_object(
             'no', d.no, 'title', d.title, 'kind', d.kind,
             'created_by', d.created_by, 'created_by_name', coalesce(cm.name, d.created_by),
             'created_at', d.created_at, 'due_at', d.due_at,
             'overdue', (d.closed_at is null and d.due_at is not null and d.due_at <= now()),
             'closed_at', d.closed_at,
             'closed_by_name', case when d.closed_by is null then null else coalesce(xm.name, d.closed_by) end,
             'conclusion', d.conclusion,
             'task_no', t.no,
             'comment_count', (select count(*) from public.discussion_comments c where c.discussion_id = d.id),
             'voter_count', (select count(distinct v.member)
                               from public.discussion_votes v
                               join public.project_members pm
                                 on pm.project_id = d.project_id and pm.member = v.member and pm.left_at is null
                              where v.discussion_id = d.id),
             'member_count', (select count(*) from public.project_members pm
                               where pm.project_id = d.project_id and pm.left_at is null),
             'my_voted', exists (select 1 from public.discussion_votes v
                                  where v.discussion_id = d.id and v.member = p_me),
             'my_commented', exists (select 1 from public.discussion_comments c
                                      where c.discussion_id = d.id and c.member = p_me))
      from public.discussions d
      left join public.members cm on cm.github_id = d.created_by
      left join public.members xm on xm.github_id = d.closed_by
      left join public.tasks t on t.id = d.task_id
     where d.id = p_id);
end $$;

-- ============================================================
-- 6. 규칙 함수 _disc_* (첫 두 인자는 항상 프로젝트 id · 내 아이디. 실행 권한 없음)
--    웹용 함수(아래 7)와 MCP 키 함수(다음 파일)가 이것을 감싼다
-- ============================================================
-- 논의 올리기. 새 논의 번호를 돌려준다
--   찬반: 선택지 동의 · 비동의 · 보류 자동(p_options 는 쓰지 않는다)
--   의견: 선택지 없음(p_options 는 쓰지 않는다)
--   하나 · 여러개: p_options 2~8개
create function public._disc_create(p_pid bigint, p_me text, p_title text, p_body text, p_kind text,
                                    p_options text[], p_due date, p_task_no int, p_slack_url text) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_title text;
  v_body  text;
  v_opts  text[];
  v_due   timestamptz;
  v_task  bigint;
  v_slack text;
  v_id    bigint;
  v_no    int;
begin
  -- 번호 트리거가 어차피 프로젝트 행을 잠근다. 잠금 순서(프로젝트 → 팀원 줄)를 지키려고 그것을 먼저 한다
  -- (팀원 줄을 먼저 잠그면, 프로젝트를 잠근 채 내 팀원 줄을 바꾸려는 remove_member 등과 서로 기다리게 된다)
  perform 1 from public.projects p where p.id = p_pid for update;
  perform public._disc_member_lock(p_pid, p_me);
  v_title := public._disc_title(p_title);
  v_body  := public._disc_body(p_body);
  if p_kind is null or p_kind not in ('의견', '찬반', '하나', '여러개') then
    raise exception '투표 방식은 의견 · 찬반 · 하나 · 여러개 중 하나여야 합니다';
  end if;
  if p_kind = '찬반' then
    v_opts := array['동의', '비동의', '보류'];
  elsif p_kind in ('하나', '여러개') then
    v_opts := public._disc_clean_options(p_options);
  else
    v_opts := '{}'::text[];
  end if;
  v_due   := public._disc_due(p_due);
  v_task  := public._disc_task_id(p_pid, p_task_no);
  v_slack := public._disc_slack(p_slack_url);

  insert into public.discussions (project_id, title, body, kind, due_at, task_id, slack_url, created_by)
  values (p_pid, v_title, v_body, p_kind, v_due, v_task, v_slack, p_me)
  returning id, no into v_id, v_no;

  insert into public.discussion_options (discussion_id, position, label)
  select v_id, u.i, u.label from unnest(v_opts) with ordinality u(label, i);
  return v_no;
end $$;

-- 논의 고치기: 올린 사람 · 관리자, 열려 있을 때만. p_patch 에 있는 키만 바꾼다
--   title · body · due(null = 마감 없앰) · options(하나 · 여러개, 표가 0개일 때만) · task_no(null = 연결 끊기) · slack_url
create function public._disc_update(p_pid bigint, p_me text, p_no int, p_patch jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin boolean := public._disc_member_lock(p_pid, p_me);
  r       public.discussions;
  v_key   text;
  v_opts  text[];
  v_date  date;
  v_txt   text;
begin
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception '고칠 내용이 올바르지 않습니다';
  end if;
  select k into v_key from jsonb_object_keys(p_patch) k
   where k <> all (array['title', 'body', 'due', 'options', 'task_no', 'slack_url']) limit 1;
  if v_key is not null then raise exception '고칠 수 없는 칸입니다: %', v_key; end if;

  r := public._disc_lock(p_pid, p_no);
  perform public._disc_require_manager(r, p_me, v_admin);
  if r.closed_at is not null then raise exception '닫힌 논의입니다'; end if;

  if p_patch ? 'title' then r.title := public._disc_title(p_patch->>'title'); end if;
  if p_patch ? 'body' then r.body := public._disc_body(p_patch->>'body'); end if;
  -- due: json null → 마감 없앰. 'YYYY-MM-DD' 글자만 받는다.
  -- 지금 마감과 같은 날짜를 다시 보내면 그대로 둔다(마감이 지난 논의의 제목만 고칠 때 거절되지 않게)
  if p_patch ? 'due' then
    if jsonb_typeof(p_patch->'due') = 'null' then
      r.due_at := null;
    else
      v_txt := p_patch->>'due';
      if jsonb_typeof(p_patch->'due') <> 'string' or v_txt !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
        raise exception '마감 날짜 형식이 올바르지 않습니다';
      end if;
      begin
        v_date := v_txt::date;
      exception when others then
        raise exception '마감 날짜 형식이 올바르지 않습니다';
      end;
      if r.due_at is null or v_date <> (r.due_at at time zone 'Asia/Seoul')::date then
        r.due_at := public._disc_due(v_date);
      end if;
    end if;
  end if;
  -- task_no: json null → 연결 끊기. 0 이상의 정수(숫자 또는 숫자 글자)만 받는다
  if p_patch ? 'task_no' then
    if jsonb_typeof(p_patch->'task_no') = 'null' then
      r.task_id := null;
    else
      v_txt := p_patch->>'task_no';
      if jsonb_typeof(p_patch->'task_no') not in ('number', 'string') or v_txt !~ '^[0-9]{1,9}$' then
        raise exception '할 일 번호가 올바르지 않습니다';
      end if;
      r.task_id := public._disc_task_id(p_pid, v_txt::int);
    end if;
  end if;
  if p_patch ? 'slack_url' then r.slack_url := public._disc_slack(p_patch->>'slack_url'); end if;

  if p_patch ? 'options' then
    if r.kind not in ('하나', '여러개') then
      raise exception '이 방식은 선택지를 고칠 수 없습니다';
    end if;
    if exists (select 1 from public.discussion_votes v where v.discussion_id = r.id) then
      raise exception '표가 있어 선택지를 바꿀 수 없습니다';
    end if;
    if jsonb_typeof(p_patch->'options') <> 'array' then raise exception '선택지는 2~8개입니다'; end if;
    v_opts := public._disc_clean_options(array(select jsonb_array_elements_text(p_patch->'options')));
    -- 표가 0개이므로 선택지를 지워도 지워지는 표가 없다
    delete from public.discussion_options o where o.discussion_id = r.id;
    insert into public.discussion_options (discussion_id, position, label)
    select r.id, u.i, u.label from unnest(v_opts) with ordinality u(label, i);
  end if;

  update public.discussions d
     set title = r.title, body = r.body, due_at = r.due_at, task_id = r.task_id,
         slack_url = r.slack_url, updated_at = now()
   where d.id = r.id;
end $$;

-- 투표: 내 표를 통째로 바꾼다. 빈 배열 = 내 표 취소
--   닫힘 · 마감 지남 · 의견만 → 거절. 하나 · 찬반은 1개만. 다른 논의의 선택지 → 거절
create function public._disc_vote(p_pid bigint, p_me text, p_no int, p_option_ids bigint[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r     public.discussions;
  v_ids bigint[];
begin
  perform public._disc_member_lock(p_pid, p_me);
  r := public._disc_lock(p_pid, p_no);
  if r.closed_at is not null then raise exception '닫힌 논의입니다'; end if;
  if r.kind = '의견' then raise exception '투표가 없는 논의입니다'; end if;
  if r.due_at is not null and r.due_at <= now() then raise exception '마감이 지나 투표할 수 없습니다'; end if;

  v_ids := array(select distinct x from unnest(coalesce(p_option_ids, '{}'::bigint[])) x where x is not null);
  if exists (select 1 from unnest(v_ids) x
              where not exists (select 1 from public.discussion_options o
                                 where o.id = x and o.discussion_id = r.id)) then
    raise exception '선택지가 이 논의의 것이 아닙니다';
  end if;
  if r.kind in ('찬반', '하나') and cardinality(v_ids) > 1 then
    raise exception '하나만 고를 수 있습니다';
  end if;

  delete from public.discussion_votes v where v.discussion_id = r.id and v.member = p_me;
  insert into public.discussion_votes (discussion_id, option_id, member)
  select r.id, x, p_me from unnest(v_ids) x;
end $$;

-- 댓글 달기: 열려 있는 논의에만(마감이 지나도 닫히기 전까지는 된다). 새 댓글 id 를 돌려준다
create function public._disc_comment(p_pid bigint, p_me text, p_no int, p_body text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_body text := public._disc_comment_body(p_body);
  r      public.discussions;
  v_id   bigint;
begin
  perform public._disc_member_lock(p_pid, p_me);
  r := public._disc_lock(p_pid, p_no);
  if r.closed_at is not null then raise exception '닫힌 논의입니다'; end if;
  insert into public.discussion_comments (discussion_id, member, body)
  values (r.id, p_me, v_body)
  returning id into v_id;
  return v_id;
end $$;

-- 댓글 고치기: 내 댓글만, 열려 있는 논의에서만
create function public._disc_update_comment(p_pid bigint, p_me text, p_id bigint, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_body   text := public._disc_comment_body(p_body);
  v_no     int;
  v_author text;
  r        public.discussions;
begin
  perform public._disc_member_lock(p_pid, p_me);
  select d.no into v_no
    from public.discussion_comments c
    join public.discussions d on d.id = c.discussion_id
   where c.id = p_id and d.project_id = p_pid;
  if v_no is null then raise exception '없는 댓글입니다'; end if;
  r := public._disc_lock(p_pid, v_no);
  -- 잠금을 기다리는 사이 지워졌을 수 있으므로 다시 읽는다
  select c.member into v_author
    from public.discussion_comments c where c.id = p_id and c.discussion_id = r.id;
  if not found then raise exception '없는 댓글입니다'; end if;
  if v_author <> p_me then raise exception '내 댓글만 고칠 수 있습니다'; end if;
  if r.closed_at is not null then raise exception '닫힌 논의입니다'; end if;
  update public.discussion_comments
     set body = v_body, edited_at = now()
   where id = p_id;
end $$;

-- 댓글 지우기: 내 댓글 또는 관리자. 닫힌 논의에서는 관리자만(댓글이 멈춘다. 관리자는 정리할 수 있게)
create function public._disc_delete_comment(p_pid bigint, p_me text, p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin  boolean := public._disc_member_lock(p_pid, p_me);
  v_no     int;
  v_author text;
  r        public.discussions;
begin
  select d.no into v_no
    from public.discussion_comments c
    join public.discussions d on d.id = c.discussion_id
   where c.id = p_id and d.project_id = p_pid;
  if v_no is null then raise exception '없는 댓글입니다'; end if;
  r := public._disc_lock(p_pid, v_no);
  select c.member into v_author
    from public.discussion_comments c where c.id = p_id and c.discussion_id = r.id;
  if not found then raise exception '없는 댓글입니다'; end if;
  if v_author <> p_me and not v_admin then raise exception '내 댓글이나 관리자만 지울 수 있습니다'; end if;
  if r.closed_at is not null and not v_admin then raise exception '닫힌 논의입니다'; end if;
  delete from public.discussion_comments where id = p_id;
end $$;

-- 결론 적고 닫기: 올린 사람 · 관리자. 결론 1~200자
create function public._disc_close(p_pid bigint, p_me text, p_no int, p_conclusion text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin boolean := public._disc_member_lock(p_pid, p_me);
  v_text  text := public._disc_trim(p_conclusion);
  r       public.discussions;
begin
  r := public._disc_lock(p_pid, p_no);
  perform public._disc_require_manager(r, p_me, v_admin);
  if r.closed_at is not null then raise exception '이미 닫힌 논의입니다'; end if;
  if v_text = '' then raise exception '결론을 적어 주세요'; end if;
  if char_length(v_text) > 200 then raise exception '결론은 200자까지 적을 수 있습니다'; end if;
  update public.discussions
     set closed_at = now(), closed_by = p_me, conclusion = v_text, updated_at = now()
   where id = r.id;
end $$;

-- 다시 열기: 올린 사람 · 관리자. 결론 · 닫은 사람 · 닫은 때를 지운다
--   p_no_due = 참  → 마감 없앰
--   p_due 있음     → 새 마감
--   둘 다 없음     → 마감 그대로. 단 마감이 이미 지났으면 거절(새 마감이나 마감 없음을 골라야 한다)
create function public._disc_reopen(p_pid bigint, p_me text, p_no int, p_due date, p_no_due boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin boolean := public._disc_member_lock(p_pid, p_me);
  r       public.discussions;
  v_due   timestamptz;
begin
  r := public._disc_lock(p_pid, p_no);
  perform public._disc_require_manager(r, p_me, v_admin);
  if r.closed_at is null then raise exception '이미 열려 있는 논의입니다'; end if;
  if coalesce(p_no_due, false) then
    v_due := null;
  elsif p_due is not null then
    v_due := public._disc_due(p_due);
  else
    if r.due_at is not null and r.due_at <= now() then
      raise exception '마감이 지났어요. 새 마감을 정하거나 마감 없음을 고르세요';
    end if;
    v_due := r.due_at;
  end if;
  update public.discussions
     set closed_at = null, closed_by = null, conclusion = null, due_at = v_due, updated_at = now()
   where id = r.id;
end $$;

-- 논의 지우기: 관리자, 또는 올린 사람(남의 표 · 댓글이 없을 때). 선택지 · 표 · 댓글이 함께 지워진다
create function public._disc_delete(p_pid bigint, p_me text, p_no int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin boolean := public._disc_member_lock(p_pid, p_me);
  r       public.discussions;
begin
  r := public._disc_lock(p_pid, p_no);
  perform public._disc_require_manager(r, p_me, v_admin);
  if not v_admin
     and (exists (select 1 from public.discussion_votes v where v.discussion_id = r.id and v.member <> p_me)
          or exists (select 1 from public.discussion_comments c where c.discussion_id = r.id and c.member <> p_me)) then
    raise exception '다른 사람의 표나 댓글이 있어 지울 수 없습니다. 관리자에게 부탁하세요';
  end if;
  delete from public.discussions where id = r.id;
end $$;

-- 목록: 최근 올린 순 (진행 중 · 결정됨 탭과 정렬은 화면이 나눈다)
create function public._disc_list(p_pid bigint, p_me text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._disc_member_admin(p_pid, p_me);
  return coalesce((
    select jsonb_agg(public._disc_summary(p_me, d.id) order by d.created_at desc, d.no desc)
      from public.discussions d
     where d.project_id = p_pid), '[]'::jsonb);
end $$;

-- 상세: 목록 칸 + 내용 · 선택지별 표와 이름 · 아직 안 한 사람 · 댓글. 없으면 null
--   voters · comments 의 left = 지금 이 프로젝트의 팀원이 아님(나감)
--   not_voted = 지금 팀원 중 표가 없는 사람(의견만 논의는 빈 배열)
--   choice_labels = 그 댓글을 쓴 사람이 지금 고른 선택지
create function public._disc_detail(p_pid bigint, p_me text, p_no int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_admin boolean := public._disc_member_admin(p_pid, p_me);
  v_id    bigint;
begin
  select d.id into v_id from public.discussions d where d.project_id = p_pid and d.no = p_no;
  if v_id is null then return null; end if;
  return public._disc_summary(p_me, v_id) || (
    select jsonb_build_object(
             'body', d.body,
             'slack_url', d.slack_url,
             'task_title', t.title,
             'can_manage', (v_admin or d.created_by = p_me),
             'options', coalesce((
               select jsonb_agg(jsonb_build_object(
                        'id', o.id, 'position', o.position, 'label', o.label,
                        'votes', (select count(*) from public.discussion_votes v
                                   where v.discussion_id = d.id and v.option_id = o.id),
                        'voters', coalesce((
                          select jsonb_agg(jsonb_build_object(
                                   'member', v.member, 'name', coalesce(m.name, v.member),
                                   'left', (pm.member is null or pm.left_at is not null))
                                   order by v.created_at, v.member)
                            from public.discussion_votes v
                            left join public.members m on m.github_id = v.member
                            left join public.project_members pm
                              on pm.project_id = d.project_id and pm.member = v.member
                           where v.discussion_id = d.id and v.option_id = o.id), '[]'::jsonb))
                        order by o.position)
                 from public.discussion_options o
                where o.discussion_id = d.id), '[]'::jsonb),
             'my_option_ids', coalesce((
               select jsonb_agg(v.option_id order by o.position)
                 from public.discussion_votes v
                 join public.discussion_options o on o.id = v.option_id
                where v.discussion_id = d.id and v.member = p_me), '[]'::jsonb),
             'not_voted', case when d.kind = '의견' then '[]'::jsonb else coalesce((
               select jsonb_agg(jsonb_build_object('member', pm.member, 'name', coalesce(m.name, pm.member))
                                order by coalesce(m.name, pm.member), pm.member)
                 from public.project_members pm
                 left join public.members m on m.github_id = pm.member
                where pm.project_id = d.project_id and pm.left_at is null
                  and not exists (select 1 from public.discussion_votes v
                                   where v.discussion_id = d.id and v.member = pm.member)), '[]'::jsonb) end,
             'comments', coalesce((
               select jsonb_agg(jsonb_build_object(
                        'id', c.id, 'member', c.member, 'name', coalesce(m.name, c.member),
                        'left', (pm.member is null or pm.left_at is not null),
                        'body', c.body, 'created_at', c.created_at, 'edited_at', c.edited_at,
                        'choice_labels', coalesce((
                          select jsonb_agg(o.label order by o.position)
                            from public.discussion_votes v
                            join public.discussion_options o on o.id = v.option_id
                           where v.discussion_id = d.id and v.member = c.member), '[]'::jsonb),
                        'mine', c.member = p_me)
                        order by c.created_at, c.id)
                 from public.discussion_comments c
                 left join public.members m on m.github_id = c.member
                 left join public.project_members pm on pm.project_id = d.project_id and pm.member = c.member
                where c.discussion_id = d.id), '[]'::jsonb))
      from public.discussions d
      left join public.tasks t on t.id = d.task_id
     where d.id = v_id);
end $$;

-- 배지 · 대시보드 카드: 안 닫힘 · 마감 전 · 의견만 아님 · 내 표 없음.
-- 마감 가까운 순(마감 없음은 뒤) → 최근 올린 순
create function public._disc_pending(p_pid bigint, p_me text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._disc_member_admin(p_pid, p_me);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'no', d.no, 'title', d.title, 'kind', d.kind, 'due_at', d.due_at,
             'voter_count', s.j->'voter_count', 'member_count', s.j->'member_count')
             order by d.due_at nulls last, d.created_at desc, d.no desc)
      from public.discussions d
      cross join lateral (select public._disc_summary(p_me, d.id) as j) s
     where d.project_id = p_pid
       and d.closed_at is null
       and (d.due_at is null or d.due_at > now())
       and d.kind <> '의견'
       and not exists (select 1 from public.discussion_votes v
                        where v.discussion_id = d.id and v.member = p_me)), '[]'::jsonb);
end $$;

-- ============================================================
-- 7. 웹이 부르는 함수 (로그인한 사람. 프로젝트는 slug 로 받는다)
--    _project_id: 없는 프로젝트 · 내가 (나가지 않은) 팀원이 아닌 프로젝트 → '없거나 내 프로젝트가 아닙니다'
-- ============================================================
create function public.create_discussion(p_project text, p_title text, p_body text, p_kind text, p_options text[],
                                         p_due date, p_task_no int, p_slack_url text) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_pid bigint := public._project_id(p_project, false);
  v_me  text := public._require_me();
begin
  return public._disc_create(v_pid, v_me, p_title, p_body, p_kind, p_options, p_due, p_task_no, p_slack_url);
end $$;

create function public.update_discussion(p_project text, p_no int, p_patch jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_pid bigint := public._project_id(p_project, false);
  v_me  text := public._require_me();
begin
  perform public._disc_update(v_pid, v_me, p_no, p_patch);
end $$;

create function public.vote_discussion(p_project text, p_no int, p_option_ids bigint[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_pid bigint := public._project_id(p_project, false);
  v_me  text := public._require_me();
begin
  perform public._disc_vote(v_pid, v_me, p_no, p_option_ids);
end $$;

create function public.comment_discussion(p_project text, p_no int, p_body text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_pid bigint := public._project_id(p_project, false);
  v_me  text := public._require_me();
begin
  return public._disc_comment(v_pid, v_me, p_no, p_body);
end $$;

create function public.update_discussion_comment(p_project text, p_id bigint, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_pid bigint := public._project_id(p_project, false);
  v_me  text := public._require_me();
begin
  perform public._disc_update_comment(v_pid, v_me, p_id, p_body);
end $$;

create function public.delete_discussion_comment(p_project text, p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_pid bigint := public._project_id(p_project, false);
  v_me  text := public._require_me();
begin
  perform public._disc_delete_comment(v_pid, v_me, p_id);
end $$;

create function public.close_discussion(p_project text, p_no int, p_conclusion text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_pid bigint := public._project_id(p_project, false);
  v_me  text := public._require_me();
begin
  perform public._disc_close(v_pid, v_me, p_no, p_conclusion);
end $$;

create function public.reopen_discussion(p_project text, p_no int, p_due date, p_no_due boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_pid bigint := public._project_id(p_project, false);
  v_me  text := public._require_me();
begin
  perform public._disc_reopen(v_pid, v_me, p_no, p_due, p_no_due);
end $$;

create function public.delete_discussion(p_project text, p_no int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_pid bigint := public._project_id(p_project, false);
  v_me  text := public._require_me();
begin
  perform public._disc_delete(v_pid, v_me, p_no);
end $$;

create function public.project_discussions(p_project text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_pid bigint := public._project_id(p_project, false);
  v_me  text := public._require_me();
begin
  return public._disc_list(v_pid, v_me);
end $$;

create function public.discussion_detail(p_project text, p_no int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_pid bigint := public._project_id(p_project, false);
  v_me  text := public._require_me();
begin
  return public._disc_detail(v_pid, v_me, p_no);
end $$;

create function public.my_pending_discussions(p_project text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_pid bigint := public._project_id(p_project, false);
  v_me  text := public._require_me();
begin
  return public._disc_pending(v_pid, v_me);
end $$;

-- ============================================================
-- 8. 권한
-- ============================================================
-- 새 테이블: 로그인한 사람은 읽기만(무엇이 보이는지는 RLS 가 정한다). 쓰기는 함수로만. 비로그인은 아무것도
revoke all on public.discussions, public.discussion_options, public.discussion_votes, public.discussion_comments
  from public, anon, authenticated;
grant select on public.discussions, public.discussion_options, public.discussion_votes, public.discussion_comments
  to authenticated;

-- 새 함수: 모두 회수한 뒤 웹용 12개만 로그인한 사람에게 준다
revoke execute on function
  public._disc_assign_no(),
  public._disc_member_admin(bigint, text),
  public._disc_member_lock(bigint, text),
  public._disc_lock(bigint, int),
  public._disc_trim(text),
  public._disc_require_manager(public.discussions, text, boolean),
  public._disc_title(text), public._disc_body(text), public._disc_comment_body(text),
  public._disc_clean_options(text[]), public._disc_due(date), public._disc_slack(text),
  public._disc_task_id(bigint, int),
  public._disc_summary(text, bigint),
  public._disc_create(bigint, text, text, text, text, text[], date, int, text),
  public._disc_update(bigint, text, int, jsonb),
  public._disc_vote(bigint, text, int, bigint[]),
  public._disc_comment(bigint, text, int, text),
  public._disc_update_comment(bigint, text, bigint, text),
  public._disc_delete_comment(bigint, text, bigint),
  public._disc_close(bigint, text, int, text),
  public._disc_reopen(bigint, text, int, date, boolean),
  public._disc_delete(bigint, text, int),
  public._disc_list(bigint, text),
  public._disc_detail(bigint, text, int),
  public._disc_pending(bigint, text),
  public.create_discussion(text, text, text, text, text[], date, int, text),
  public.update_discussion(text, int, jsonb),
  public.vote_discussion(text, int, bigint[]),
  public.comment_discussion(text, int, text),
  public.update_discussion_comment(text, bigint, text),
  public.delete_discussion_comment(text, bigint),
  public.close_discussion(text, int, text),
  public.reopen_discussion(text, int, date, boolean),
  public.delete_discussion(text, int),
  public.project_discussions(text),
  public.discussion_detail(text, int),
  public.my_pending_discussions(text)
  from public, anon, authenticated;

grant execute on function
  public.create_discussion(text, text, text, text, text[], date, int, text),
  public.update_discussion(text, int, jsonb),
  public.vote_discussion(text, int, bigint[]),
  public.comment_discussion(text, int, text),
  public.update_discussion_comment(text, bigint, text),
  public.delete_discussion_comment(text, bigint),
  public.close_discussion(text, int, text),
  public.reopen_discussion(text, int, date, boolean),
  public.delete_discussion(text, int),
  public.project_discussions(text),
  public.discussion_detail(text, int),
  public.my_pending_discussions(text)
  to authenticated;

commit;

-- 적용 뒤 확인: 새 함수 38개. 웹용 12개만 authenticated = true, anon 은 모두 false
select p.proname                                                as function,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated_can_call,
       has_function_privilege('anon', p.oid, 'execute')          as anon_can_call
  from pg_catalog.pg_proc p
 where p.pronamespace = 'public'::regnamespace
   and (p.proname like '\_disc\_%' or p.proname like '%discussion%')
 order by authenticated_can_call desc, p.proname;
