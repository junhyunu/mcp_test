-- dayLine: 여러 프로젝트 1/2 — 스키마 · 권한 · 웹용 함수 · 데이터 옮기기 (2026-12-02)
-- 설계: docs/superpowers/specs/2026-12-02-multi-project-design.md
-- 테스트: supabase/tests/multi_project_test.sql
--
-- 삭제가 들어 있으므로 사람이 Supabase SQL Editor 에서 실행한다. 한 번만 실행한다.
-- 전체가 begin … commit 한 묶음이라 중간에 실패하면 아무것도 바뀌지 않는다.
-- 이 파일 바로 뒤에 2/2(키로 부르는 함수) 파일을 이어서 실행한다.
-- 그 사이에는 옛 mylog_* 함수가 동작하지 않는다(할 일 · 기록에 project_id 가 필수가 되므로).
--
-- ■ 바뀌는 것
--   · 새 테이블 4개: projects, project_members, invite_links, invitations (모두 RLS 켬)
--   · tasks 에 project_id · no(프로젝트 안 번호) 칸, work_logs 에 project_id 칸 추가
--   · 할 일 번호는 projects.next_task_no(프로젝트마다 다음 번호)에서 받는다. 지운 번호는 다시 쓰지 않는다
--   · 지금 데이터는 모두 'dayline' 프로젝트로 옮긴다
--       members 전 줄 → project_members (role · is_admin · left_at 그대로)
--       tasks · work_logs 전 줄 → project_id = dayline, tasks.no = id 순서대로 1부터
--       dayline 의 next_task_no = 마지막 번호 + 1
--       api_keys 는 손대지 않는다
--   · members.role 은 "기본 직군"으로 뜻이 바뀐다. members.is_admin · left_at 칸은 남지만 권한 판단에 쓰지 않는다
--   · 할 일 직군은 members.role 이 아니라 project_members.role 을 따른다
--   · register_member 는 "프로필 등록"만 한다(미리 만든 줄을 차지하는 로직 제거)
--   · _task_role_from_assignee() 는 내용만 교체한다(트리거 tasks_role_from_assignee 는 그대로)
--   · 새 트리거: tasks_assign_no(번호 채우기), tasks_keep_project · work_logs_keep_project(프로젝트 옮기기 금지),
--     project_members_role_to_tasks(직군 따라가기)
--   · 비로그인(anon)은 members · tasks · work_logs 를 더 이상 읽지 못한다
--   · 지정 초대(invitations)는 invitee_user(묶인 계정) 칸을 뺀 나머지만 직접 읽을 수 있다
--   · 로그인한 사람은 자기가 (나가지 않은) 팀원인 프로젝트의 것만 읽고 쓴다
--   · members 를 직접 추가 · 삭제하는 권한이 없어진다(추가는 register_member 로만)
--
-- ■ 지워지는 것
--   정책(policy)
--     members   : "read members", "admin inserts members", "own member or admin updates", "admin deletes members"
--     tasks     : "read tasks", "own task or admin inserts", "own task or admin updates",
--                 "own task without others logs or admin deletes"
--     work_logs : "read work_logs", "own log or admin inserts", "own log or admin updates", "own log or admin deletes"
--     api_keys  : "read own keys" (같은 내용으로 다시 만든다)
--   함수
--     public.is_admin()                 → is_project_admin(project_id) 로 대체
--     public.leave_team()               → leave_project(slug) 로 대체
--     public._member_role_to_tasks()    → _project_member_role_to_tasks() 로 대체
--   트리거
--     members_role_to_tasks (on members)
--   외래 키
--     tasks_assignee_fkey      (tasks.assignee → members)          → tasks_project_assignee_fkey
--     work_logs_member_fkey    (work_logs.member → members)        → work_logs_project_member_fkey
--   권한(grant)
--     anon          : members · tasks · work_logs 의 select, current_member() 실행
--     authenticated : members 의 insert(github_id, name, role) · delete
--   데이터(행)는 한 줄도 지우지 않는다.
--
-- ■ 건드리지 않는 것
--   facecheck_photos 테이블과 그 정책, auth.users 의 행, api_keys 의 행,
--   옛 mylog_* · _member_by_key · create_api_key · revoke_api_key · current_member 함수(2/2 에서 다룬다)

begin;

-- ============================================================
-- 1. 새 테이블 4개
-- ============================================================
create table public.projects (
  id          bigint generated always as identity primary key,
  slug        text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$'),
  name        text not null check (char_length(btrim(name)) between 1 and 40),
  description text check (description is null or char_length(description) <= 120),
  created_by  text references public.members (github_id) on update cascade on delete set null,
  created_at  timestamptz not null default now(),
  -- 다음에 만들 할 일의 번호. 할 일을 지워도 줄어들지 않는다(번호를 다시 쓰지 않는다)
  next_task_no int not null default 1 check (next_task_no > 0)
);
alter table public.projects enable row level security;

create table public.project_members (
  project_id bigint not null references public.projects (id) on delete cascade,
  member     text not null references public.members (github_id) on update cascade on delete cascade,
  role       text not null check (role in ('개발', '디자인', 'PO', '마케팅')),
  is_admin   boolean not null default false,
  joined_at  timestamptz not null default now(),
  left_at    timestamptz,
  removed    boolean not null default false,
  primary key (project_id, member)
);
alter table public.project_members enable row level security;
create index project_members_member_idx on public.project_members (member);

create table public.invite_links (
  id         bigint generated always as identity primary key,
  project_id bigint not null references public.projects (id) on delete cascade,
  code       text not null unique,
  created_by text references public.members (github_id) on update cascade on delete set null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  uses       int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.invite_links enable row level security;
-- 폐기하지 않은 링크는 프로젝트당 1개
create unique index invite_links_one_live_per_project on public.invite_links (project_id) where revoked_at is null;

create table public.invitations (
  id           bigint generated always as identity primary key,
  project_id   bigint not null references public.projects (id) on delete cascade,
  invitee      text not null check (char_length(btrim(invitee)) > 0 and invitee = lower(invitee)),
  invitee_kind text not null check (invitee_kind in ('github', 'email')),
  invitee_user uuid references auth.users (id) on delete set null,
  invited_by   text references public.members (github_id) on update cascade on delete set null,
  status       text not null default '대기' check (status in ('대기', '수락', '거절', '취소')),
  created_at   timestamptz not null default now(),
  answered_at  timestamptz
);
alter table public.invitations enable row level security;
-- 같은 프로젝트 · 같은 상대에게 대기 중인 초대는 하나만
create unique index invitations_one_pending on public.invitations (project_id, invitee) where status = '대기';
create index invitations_invitee_user_idx on public.invitations (invitee_user);

-- ============================================================
-- 2. tasks · work_logs 에 칸 추가 (일단 비어 있어도 되게)
-- ============================================================
alter table public.tasks
  add column project_id bigint,
  add column no int;
alter table public.work_logs
  add column project_id bigint;

-- ============================================================
-- 3. 데이터 옮기기: 지금 있는 것은 모두 'dayline' 프로젝트로
-- ============================================================
insert into public.projects (slug, name, created_by)
values ('dayline', 'dayLine',
        (select m.github_id from public.members m where m.is_admin order by m.github_id limit 1));

insert into public.project_members (project_id, member, role, is_admin, left_at, removed)
select p.id, m.github_id, m.role, m.is_admin, m.left_at, false
  from public.members m
 cross join public.projects p
 where p.slug = 'dayline';

update public.tasks t
   set project_id = (select p.id from public.projects p where p.slug = 'dayline'),
       no = s.n
  from (select id, (row_number() over (order by id))::int as n from public.tasks) s
 where s.id = t.id;

update public.work_logs
   set project_id = (select p.id from public.projects p where p.slug = 'dayline');

update public.projects p
   set next_task_no = coalesce((select max(t.no) from public.tasks t where t.project_id = p.id), 0) + 1
 where p.slug = 'dayline';

-- ============================================================
-- 4. 필수 · 유일 · 외래 키 (옛 외래 키 2개는 프로젝트 팀원을 가리키는 것으로 교체)
-- ============================================================
alter table public.tasks
  alter column project_id set not null,
  alter column no set not null,
  add constraint tasks_no_positive check (no > 0),
  add constraint tasks_project_id_fkey foreign key (project_id)
    references public.projects (id) on delete cascade,
  add constraint tasks_project_no_key unique (project_id, no),
  add constraint tasks_project_id_id_key unique (project_id, id);

-- 아이디 변경은 members → project_members → tasks 한 줄로만 흐른다.
-- 팀원 줄이 지워지면 담당자만 비운다(할 일은 남긴다).
alter table public.tasks
  drop constraint if exists tasks_assignee_fkey,
  add constraint tasks_project_assignee_fkey foreign key (project_id, assignee)
    references public.project_members (project_id, member)
    on update cascade on delete set null (assignee);

alter table public.work_logs
  alter column project_id set not null,
  -- 기록의 프로젝트는 할 일의 프로젝트와 같아야 한다
  add constraint work_logs_project_task_fkey foreign key (project_id, task_id)
    references public.tasks (project_id, id) on delete cascade;

alter table public.work_logs
  drop constraint if exists work_logs_member_fkey,
  add constraint work_logs_project_member_fkey foreign key (project_id, member)
    references public.project_members (project_id, member)
    on update cascade on delete cascade;

create index tasks_project_assignee_idx on public.tasks (project_id, assignee);
create index work_logs_project_task_idx on public.work_logs (project_id, task_id);
create index work_logs_project_member_idx on public.work_logs (project_id, member);

-- ============================================================
-- 5. 트리거
-- ============================================================
-- 할 일 번호: 그 프로젝트 행을 잠근 뒤 projects.next_task_no 를 받아 쓰고 1 올린다.
-- 동시에 넣어도 겹치지 않고, 할 일을 지워도 그 번호를 다시 쓰지 않는다
create function public._task_assign_no() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_no int;
begin
  select p.next_task_no into v_no from public.projects p where p.id = new.project_id for update;
  update public.projects set next_task_no = v_no + 1 where id = new.project_id;
  new.no := v_no;
  return new;
end $$;

create trigger tasks_assign_no
  before insert on public.tasks
  for each row execute function public._task_assign_no();

-- 할 일 · 기록은 다른 프로젝트로 옮길 수 없다
create function public._keep_project() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.project_id is distinct from old.project_id then
    raise exception '프로젝트는 바꿀 수 없습니다';
  end if;
  return new;
end $$;

create trigger tasks_keep_project
  before update of project_id on public.tasks
  for each row execute function public._keep_project();
create trigger work_logs_keep_project
  before update of project_id on public.work_logs
  for each row execute function public._keep_project();

-- 할 일 직군은 그 프로젝트에서의 담당자 직군을 따른다 (트리거 tasks_role_from_assignee 는 그대로, 함수만 교체)
create or replace function public._task_role_from_assignee() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_role text;
begin
  if new.assignee is not null then
    select pm.role into v_role
      from public.project_members pm
     where pm.project_id = new.project_id and pm.member = new.assignee;
    if v_role is not null then new.role := v_role; end if;
  end if;
  return new;
end $$;

-- 프로젝트에서의 직군이 바뀌면 그 프로젝트의 내 할 일도 따라간다
drop trigger if exists members_role_to_tasks on public.members;
drop function if exists public._member_role_to_tasks();

create function public._project_member_role_to_tasks() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.tasks set role = new.role
   where project_id = new.project_id and assignee = new.member;
  return null;
end $$;

create trigger project_members_role_to_tasks
  after update of role on public.project_members
  for each row when (old.role is distinct from new.role)
  execute function public._project_member_role_to_tasks();

-- ============================================================
-- 6. 함수
-- ============================================================
-- ---------- 6-1. 정책이 쓰는 도우미 (호출자 = auth.uid()) ----------
-- 그 프로젝트의 (나가지 않은) 팀원인가
create function public.is_project_member(p_project bigint) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (
    select 1
      from public.project_members pm
      join public.members m on m.github_id = pm.member
     where pm.project_id = p_project and pm.left_at is null and m.user_id = auth.uid());
end $$;

-- 그 프로젝트의 (나가지 않은) 관리자인가
create function public.is_project_admin(p_project bigint) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (
    select 1
      from public.project_members pm
      join public.members m on m.github_id = pm.member
     where pm.project_id = p_project and pm.left_at is null and pm.is_admin and m.user_id = auth.uid());
end $$;

-- 내가 (나가지 않은) 팀원인 프로젝트에 그 사람의 팀원 줄이 있는가. members 보기 정책용.
-- 나간 사람의 이름도 남은 할 일 · 기록 옆에 보여야 하므로 상대의 left_at 은 따지지 않는다.
create function public._shares_project(p_member text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (
    select 1
      from public.members me
      join public.project_members mine on mine.member = me.github_id and mine.left_at is null
      join public.project_members other on other.project_id = mine.project_id
     where me.user_id = auth.uid() and other.member = p_member);
end $$;

-- 이 초대가 나에게 온 것인가.
--   깃허브 초대: 초대한 순간 묶인 계정이 나일 때만
--   이메일 초대: 내 계정의 "확인된" 이메일과 같을 때만
create function public._invitation_is_mine(p_kind text, p_invitee text, p_user uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then return false; end if;
  if p_kind = 'github' then
    return coalesce(p_user = auth.uid(), false);
  end if;
  return exists (
    select 1 from auth.users u
     where u.id = auth.uid()
       and u.email_confirmed_at is not null
       and lower(u.email) = p_invitee);
end $$;

-- ---------- 6-2. 함수 안에서만 쓰는 도우미 (실행 권한을 주지 않는다) ----------
-- 로그인 + 프로필 등록을 확인하고 내 아이디를 돌려준다
create function public._require_me() returns text
language plpgsql stable security definer set search_path = '' as $$
declare v_me text;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  v_me := public.current_member();
  if v_me is null then raise exception '프로필을 먼저 등록해 주세요'; end if;
  return v_me;
end $$;

-- slug → 프로젝트 id. 없는 프로젝트와 내가 팀원이 아닌 프로젝트는 같은 오류를 낸다
create function public._project_id(p_slug text, p_need_admin boolean) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_me    text := public.current_member();
  v_id    bigint;
  v_admin boolean;
begin
  select pm.project_id, pm.is_admin into v_id, v_admin
    from public.projects p
    join public.project_members pm on pm.project_id = p.id
   where p.slug = p_slug and pm.member = v_me and pm.left_at is null;
  if v_id is null then raise exception '없거나 내 프로젝트가 아닙니다'; end if;
  if p_need_admin and not v_admin then raise exception '관리자만 할 수 있습니다'; end if;
  return v_id;
end $$;

-- 위와 같되 프로젝트 행을 잠근 뒤에 권한을 "다시" 확인한다.
-- 팀원 · 관리자 구성을 바꾸는 함수가 쓴다. 잠금을 기다리는 사이 내가 관리자에서 내려왔거나
-- 내보내졌다면 여기서 멈춘다(그래야 "관리자는 항상 1명 이상"이 동시에 불러도 깨지지 않는다)
create function public._project_id_locked(p_slug text, p_need_admin boolean) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  v_id := public._project_id(p_slug, p_need_admin);        -- 내 프로젝트가 아니면 잠그지도 않는다
  perform 1 from public.projects p where p.id = v_id for update;
  v_id := public._project_id(p_slug, p_need_admin);        -- 잠금을 얻은 뒤의 상태로 다시 확인
  return v_id;
end $$;

-- 직군 확인. 비어 있으면 기본값을 쓴다
create function public._valid_role(p_role text, p_default text) returns text
language plpgsql immutable set search_path = '' as $$
declare v_role text := coalesce(nullif(btrim(p_role), ''), p_default);
begin
  if v_role is null or v_role not in ('개발', '디자인', 'PO', '마케팅') then
    raise exception '직군은 개발 · 디자인 · PO · 마케팅 중 하나여야 합니다';
  end if;
  return v_role;
end $$;

-- 데이터까지 지우며 내보낼 때 무엇이 얼마나 바뀌는지
--   deleted_logs     : 그 사람의 기록
--   deleted_tasks    : 그 사람의 할 일 중 다른 팀원의 기록이 없는 것
--   unassigned_tasks : 다른 팀원의 기록이 붙어 있어 담당자만 비우고 남기는 할 일
create function public._remove_counts(p_pid bigint, p_member text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  return jsonb_build_object(
    'deleted_tasks', (
      select count(*) from public.tasks t
       where t.project_id = p_pid and t.assignee = p_member
         and not exists (select 1 from public.work_logs w where w.task_id = t.id and w.member <> p_member)),
    'deleted_logs', (
      select count(*) from public.work_logs w
       where w.project_id = p_pid and w.member = p_member),
    'unassigned_tasks', (
      select count(*) from public.tasks t
       where t.project_id = p_pid and t.assignee = p_member
         and exists (select 1 from public.work_logs w where w.task_id = t.id and w.member <> p_member)));
end $$;

-- 프로젝트에 들어가기(링크 참여 · 초대 수락이 같이 쓴다). 새로 들어왔거나 다시 들어왔으면 참.
--   팀원 줄이 없으면 만든다. 동시에 같은 줄이 만들어졌으면 오류 없이 그 줄을 다시 읽는다
--   이미 팀원이면 아무것도 바꾸지 않고 거짓
--   나갔던 사람은 다시 들어온다. 내보내졌던 사람은 초대 수락으로만(링크로는 오류)
create function public._join_project(p_pid bigint, p_member text, p_role text, p_via_link boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_left    timestamptz;
  v_removed boolean;
  v_old     text;
begin
  insert into public.project_members (project_id, member, role)
  values (p_pid, p_member,
          public._valid_role(p_role, (select m.role from public.members m where m.github_id = p_member)))
  on conflict (project_id, member) do nothing;
  if found then return true; end if;

  select pm.left_at, pm.removed, pm.role into v_left, v_removed, v_old
    from public.project_members pm
   where pm.project_id = p_pid and pm.member = p_member
     for update;
  if v_left is null then return false; end if;
  if p_via_link and v_removed then
    raise exception '관리자가 다시 초대해야 참여할 수 있습니다';
  end if;
  update public.project_members
     set left_at = null, removed = false, role = public._valid_role(p_role, v_old)
   where project_id = p_pid and member = p_member;
  return true;
end $$;

-- ---------- 6-3. 웹이 부르는 함수 ----------
-- 프로필 등록: 계정당 한 줄
create or replace function public.register_member(p_github_id text, p_name text, p_role text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_id   text := btrim(coalesce(p_github_id, ''));
  v_name text := btrim(coalesce(p_name, ''));
  v_role text;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then
    raise exception '이미 프로필을 등록한 계정입니다';
  end if;
  if v_id = '' then raise exception '깃허브 아이디를 적어 주세요'; end if;
  if v_name = '' then raise exception '이름을 적어 주세요'; end if;
  v_role := public._valid_role(p_role, null);
  if exists (select 1 from public.members where github_id = v_id) then
    raise exception '이미 쓰는 아이디입니다';
  end if;
  begin
    insert into public.members (github_id, name, role, user_id) values (v_id, v_name, v_role, auth.uid());
  exception when unique_violation then
    raise exception '이미 쓰는 아이디입니다';
  end;
  return v_id;
end $$;

-- 내 프로젝트 목록: 내가 가장 최근에 기록한 순, 그다음은 최근에 만든 프로젝트 순
--   last_log_at    : 그 프로젝트에서 팀 전체의 마지막 기록 시각 (카드에 보여 주는 값)
--   my_last_log_at : 그 프로젝트에 내가 마지막으로 기록한 시각 (정렬 기준)
create function public.my_projects() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me    text := public.current_member();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if v_me is null then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(
             jsonb_build_object(
               'slug', x.slug, 'name', x.name, 'role', x.role, 'is_admin', x.is_admin,
               'member_count', x.member_count, 'total', x.total, 'done', x.done,
               'my_open', x.my_open, 'my_due7', x.my_due7,
               'last_log_at', x.last_log_at, 'my_last_log_at', x.my_last_log_at)
             order by x.my_last_log_at desc nulls last, x.created_at desc, x.slug)
      from (
        select p.slug, p.name, pm.role, pm.is_admin, p.created_at,
               (select count(*) from public.project_members o
                 where o.project_id = p.id and o.left_at is null) as member_count,
               (select count(*) from public.tasks t where t.project_id = p.id) as total,
               (select count(*) from public.tasks t where t.project_id = p.id and t.status = '완료') as done,
               (select count(*) from public.tasks t
                 where t.project_id = p.id and t.assignee = v_me and t.status <> '완료') as my_open,
               -- 7일 안 마감인 내 미완료 할 일 (지난 것 포함)
               (select count(*) from public.tasks t
                 where t.project_id = p.id and t.assignee = v_me and t.status <> '완료'
                   and t.due_date is not null and t.due_date <= v_today + 7) as my_due7,
               (select max(w.logged_at) from public.work_logs w
                 where w.project_id = p.id) as last_log_at,
               (select max(w.logged_at) from public.work_logs w
                 where w.project_id = p.id and w.member = v_me) as my_last_log_at
          from public.project_members pm
          join public.projects p on p.id = pm.project_id
         where pm.member = v_me and pm.left_at is null
      ) x), '[]'::jsonb);
end $$;

-- 나에게 온 대기 중인 초대
create function public.my_invitations() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(
             jsonb_build_object(
               'id', i.id, 'project_name', p.name,
               'invited_by_name', coalesce(m.name, i.invited_by), 'created_at', i.created_at)
             order by i.created_at desc, i.id desc)
      from public.invitations i
      join public.projects p on p.id = i.project_id
      left join public.members m on m.github_id = i.invited_by
     where i.status = '대기'
       and public._invitation_is_mine(i.invitee_kind, i.invitee, i.invitee_user)), '[]'::jsonb);
end $$;

-- 프로젝트 만들기: 만든 사람이 관리자
create function public.create_project(p_slug text, p_name text, p_description text, p_role text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_me   text := public._require_me();
  v_name text := btrim(coalesce(p_name, ''));
  v_desc text := nullif(btrim(coalesce(p_description, '')), '');
  v_role text;
  v_pid  bigint;
begin
  if p_slug is null or p_slug !~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$' then
    raise exception '주소는 영문 소문자 · 숫자 · - 로 3~30자여야 합니다';
  end if;
  if char_length(v_name) not between 1 and 40 then
    raise exception '프로젝트 이름은 1~40자로 적어 주세요';
  end if;
  if char_length(v_desc) > 120 then
    raise exception '설명은 120자까지 적을 수 있습니다';
  end if;
  v_role := public._valid_role(p_role, (select m.role from public.members m where m.github_id = v_me));
  if exists (select 1 from public.projects where slug = p_slug) then
    raise exception '이미 쓰는 주소입니다';
  end if;
  begin
    insert into public.projects (slug, name, description, created_by)
    values (p_slug, v_name, v_desc, v_me)
    returning id into v_pid;
  exception when unique_violation then
    raise exception '이미 쓰는 주소입니다';
  end;
  insert into public.project_members (project_id, member, role, is_admin)
  values (v_pid, v_me, v_role, true);
  return p_slug;
end $$;

-- 프로젝트 삭제: 그 프로젝트의 할 일 · 기록 · 팀원 · 초대가 함께 지워진다. 계정 · 키는 남는다
create function public.delete_project(p_project text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_pid bigint := public._project_id_locked(p_project, true);
begin
  delete from public.projects where id = v_pid;
end $$;

-- 초대 링크 만들기: 앞의 링크는 폐기된다
create function public.create_invite_link(p_project text, p_days int) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_pid  bigint;
  v_code text;
begin
  if p_days is null or p_days not in (1, 7, 30) then
    -- 내 프로젝트가 아니면 기간 오류보다 권한 오류가 먼저다
    perform public._project_id(p_project, true);
    raise exception '기간은 1일 · 7일 · 30일 중에서 고르세요';
  end if;
  v_pid := public._project_id_locked(p_project, true);     -- 잠금 순서: 프로젝트 → 링크
  update public.invite_links set revoked_at = now() where project_id = v_pid and revoked_at is null;
  v_code := translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
  insert into public.invite_links (project_id, code, created_by, expires_at)
  values (v_pid, v_code, public.current_member(), now() + make_interval(days => p_days));
  return v_code;
end $$;

create function public.revoke_invite_link(p_project text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_pid bigint := public._project_id(p_project, true);
begin
  update public.invite_links set revoked_at = now() where project_id = v_pid and revoked_at is null;
end $$;

-- 참여 확인 화면용. 쓸 수 없는 코드는 valid=false 만 알려 준다
create function public.peek_invite_link(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me     text := public.current_member();
  v_pid    bigint;
  v_slug   text;
  v_name   text;
  v_left   timestamptz;
  v_removed boolean;
  v_found  boolean;
begin
  if auth.uid() is not null then
    select p.id, p.slug, p.name into v_pid, v_slug, v_name
      from public.invite_links l
      join public.projects p on p.id = l.project_id
     where l.code = p_code and l.revoked_at is null and l.expires_at > now();
  end if;
  if v_pid is null then
    return jsonb_build_object('valid', false, 'slug', null, 'project_name', null, 'member_count', null,
                              'already_member', false, 'blocked', false);
  end if;
  select true, pm.left_at, pm.removed into v_found, v_left, v_removed
    from public.project_members pm
   where pm.project_id = v_pid and pm.member = v_me;
  return jsonb_build_object(
    'valid', true,
    'slug', v_slug,
    'project_name', v_name,
    'member_count', (select count(*) from public.project_members o where o.project_id = v_pid and o.left_at is null),
    'already_member', coalesce(v_found and v_left is null, false),
    'blocked', coalesce(v_found and v_left is not null and v_removed, false));
end $$;

-- 링크로 참여. 이미 팀원이면 그대로 slug 만 돌려준다(uses 는 실제로 들어온 횟수만 센다)
create function public.join_by_link(p_code text, p_role text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_me   text := public._require_me();
  v_link bigint;
  v_pid  bigint;
  v_slug text;
begin
  -- 잠금 순서는 create_invite_link 와 같게: 프로젝트 → 링크
  select l.project_id into v_pid from public.invite_links l where l.code = p_code;
  if v_pid is not null then
    perform 1 from public.projects p where p.id = v_pid for update;
  end if;
  select l.id into v_link
    from public.invite_links l
   where l.code = p_code and l.revoked_at is null and l.expires_at > now()
     for update;
  if v_link is null then raise exception '이 초대 링크는 더 이상 쓸 수 없습니다'; end if;
  select p.slug into v_slug from public.projects p where p.id = v_pid;

  if public._join_project(v_pid, v_me, p_role, true) then
    update public.invite_links set uses = uses + 1 where id = v_link;
  end if;
  return v_slug;
end $$;

-- 지정 초대. 무엇으로 볼지는 이 순서로 정한다. 어느 경우든 응답은 같다(가입 여부를 캐낼 수 없게)
--   (가) 입력이 지금 누군가의 깃허브 아이디와 같으면(대소문자 무시) 깃허브 초대, 그 계정에 묶는다
--        ('@' 가 들어 있는 아이디도 여기에 든다)
--   (나) 아니고 '@' 가 있으면 이메일 초대
--   (다) 아니면 깃허브 초대인데 받을 계정이 없다(invitee_user 가 비어 있다)
-- 받을 계정이 없던 대기 중 초대를 다시 보내면, 지금 그 아이디를 쓰는 계정에 묶는다
create function public.invite_member(p_project text, p_invitee text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_pid   bigint := public._project_id(p_project, true);
  v_raw   text := btrim(coalesce(p_invitee, ''));
  v_inv   text := lower(btrim(coalesce(p_invitee, '')));
  v_kind  text;
  v_gid   text;
  v_user  uuid;
begin
  if v_inv = '' then raise exception '초대할 아이디나 이메일을 적어 주세요'; end if;

  select m.github_id, m.user_id into v_gid, v_user
    from public.members m
   where lower(m.github_id) = v_inv
   order by (m.github_id = v_raw) desc, m.github_id
   limit 1;
  if v_gid is not null then
    v_kind := 'github';
  elsif position('@' in v_inv) > 0 then
    v_kind := 'email';
  else
    v_kind := 'github';
  end if;

  -- 팀원 목록은 관리자에게 이미 보이므로 알려 줘도 새로 드러나는 것이 없다
  if v_kind = 'github'
     and exists (select 1 from public.project_members pm
                  where pm.project_id = v_pid and lower(pm.member) = v_inv and pm.left_at is null) then
    raise exception '이미 이 프로젝트의 팀원입니다';
  end if;

  insert into public.invitations (project_id, invitee, invitee_kind, invitee_user, invited_by)
  values (v_pid, v_inv, v_kind, v_user, public.current_member())
  on conflict (project_id, invitee) where status = '대기'
  do update set invitee_user = excluded.invitee_user
   where invitations.invitee_kind = 'github'
     and invitations.invitee_user is null
     and excluded.invitee_kind = 'github'
     and excluded.invitee_user is not null;
end $$;

-- 초대 수락 · 거절: 초대받은 본인만. 수락하면 slug, 거절하면 null
create function public.answer_invitation(p_id bigint, p_accept boolean, p_role text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_me   text := public._require_me();
  v_pid  bigint;
  v_slug text;
begin
  -- 잠금 순서는 remove_member 와 같게: 프로젝트 → 초대 → 팀원 줄.
  -- (초대를 먼저 잠그면, 프로젝트를 잠근 채 초대를 취소하려는 remove_member 와 서로 기다리게 된다)
  select i.project_id into v_pid
    from public.invitations i
   where i.id = p_id and i.status = '대기'
     and public._invitation_is_mine(i.invitee_kind, i.invitee, i.invitee_user);
  if v_pid is null then raise exception '없거나 내 초대가 아닙니다'; end if;
  perform 1 from public.projects p where p.id = v_pid for update;
  -- 프로젝트 잠금을 기다리는 사이 초대가 취소 · 처리됐을 수 있으므로 잠근 뒤 다시 확인한다
  v_pid := null;
  select i.project_id into v_pid
    from public.invitations i
   where i.id = p_id and i.status = '대기'
     and public._invitation_is_mine(i.invitee_kind, i.invitee, i.invitee_user)
     for update;
  if v_pid is null then raise exception '없거나 내 초대가 아닙니다'; end if;

  if not coalesce(p_accept, false) then
    update public.invitations set status = '거절', answered_at = now() where id = p_id;
    return null;
  end if;

  -- 나갔거나 내보내졌던 사람도 초대를 수락하면 다시 들어온다
  perform public._join_project(v_pid, v_me, p_role, false);
  update public.invitations set status = '수락', answered_at = now() where id = p_id;
  select p.slug into v_slug from public.projects p where p.id = v_pid;
  return v_slug;
end $$;

-- 초대 취소: 그 프로젝트 관리자만
create function public.cancel_invitation(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_pid    bigint;
  v_status text;
begin
  select i.project_id, i.status into v_pid, v_status
    from public.invitations i where i.id = p_id for update;
  if v_pid is null or not public.is_project_member(v_pid) then
    raise exception '없거나 내 프로젝트가 아닙니다';
  end if;
  if not public.is_project_admin(v_pid) then raise exception '관리자만 할 수 있습니다'; end if;
  if v_status <> '대기' then raise exception '이미 처리된 초대입니다'; end if;
  update public.invitations set status = '취소', answered_at = now() where id = p_id;
end $$;

-- 프로젝트 나가기: 내 할 일 · 기록은 남는다. 마지막 관리자는 나갈 수 없다
create function public.leave_project(p_project text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  -- 프로젝트 행을 잠근 뒤의 상태로 확인한다
  v_pid bigint := public._project_id_locked(p_project, false);
  v_me  text := public.current_member();
begin
  if exists (select 1 from public.project_members pm
              where pm.project_id = v_pid and pm.member = v_me and pm.is_admin)
     and not exists (select 1 from public.project_members pm
                      where pm.project_id = v_pid and pm.member <> v_me and pm.is_admin and pm.left_at is null) then
    raise exception '마지막 관리자는 나가거나 내려놓을 수 없습니다';
  end if;
  update public.project_members
     set left_at = now(), is_admin = false
   where project_id = v_pid and member = v_me and left_at is null;
end $$;

-- 내보내기 전에 보여 줄 숫자 (데이터까지 지울 때 기준)
create function public.remove_member_preview(p_project text, p_member text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_pid bigint := public._project_id(p_project, true);
begin
  if not exists (select 1 from public.project_members pm where pm.project_id = v_pid and pm.member = p_member) then
    raise exception '이 프로젝트의 팀원이 아닙니다';
  end if;
  return public._remove_counts(v_pid, p_member);
end $$;

-- 내보내기. 내보낸 사람은 링크로 못 돌아온다(관리자가 다시 초대해야 한다).
-- p_delete_data 가 참이면 그 사람의 기록과, 남의 기록이 없는 그 사람의 할 일을 지운다.
-- 남의 기록이 붙은 할 일은 담당자만 비우고 남긴다. 남의 기록은 지우지 않는다.
-- 그 사람에게 가 있던 대기 중 초대도 취소한다(내보낸 뒤에는 새로 초대해야 들어온다)
create function public.remove_member(p_project text, p_member text, p_delete_data boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  -- 프로젝트 행을 잠근 뒤의 상태로 "내가 관리자인지"를 확인한다
  v_pid bigint := public._project_id_locked(p_project, true);
  v_me  text := public.current_member();
  v_uid uuid;
  v_out jsonb := jsonb_build_object('deleted_tasks', 0, 'deleted_logs', 0, 'unassigned_tasks', 0);
begin
  if p_member = v_me then
    raise exception '나 자신은 내보낼 수 없습니다. 프로젝트 나가기를 쓰세요';
  end if;
  if not exists (select 1 from public.project_members pm where pm.project_id = v_pid and pm.member = p_member) then
    raise exception '이 프로젝트의 팀원이 아닙니다';
  end if;
  select m.user_id into v_uid from public.members m where m.github_id = p_member;

  if coalesce(p_delete_data, false) then
    v_out := public._remove_counts(v_pid, p_member);
    delete from public.work_logs where project_id = v_pid and member = p_member;
    -- 그 사람의 기록을 지운 뒤에도 기록이 남아 있는 할 일 = 남의 기록이 붙은 할 일
    delete from public.tasks t
     where t.project_id = v_pid and t.assignee = p_member
       and not exists (select 1 from public.work_logs w where w.task_id = t.id);
    update public.tasks set assignee = null where project_id = v_pid and assignee = p_member;
  end if;

  update public.project_members
     set left_at = coalesce(left_at, now()), removed = true, is_admin = false
   where project_id = v_pid and member = p_member;

  -- 그 사람에게 가 있던 대기 중 초대는 취소
  update public.invitations i
     set status = '취소', answered_at = now()
   where i.project_id = v_pid and i.status = '대기'
     and ((i.invitee_kind = 'github' and (i.invitee_user = v_uid or i.invitee = lower(p_member)))
       or (i.invitee_kind = 'email'
           and i.invitee = (select lower(u.email) from auth.users u where u.id = v_uid)));

  -- 마지막 안전장치: 관리자는 항상 1명 이상
  if not exists (select 1 from public.project_members pm
                  where pm.project_id = v_pid and pm.is_admin and pm.left_at is null) then
    raise exception '마지막 관리자는 나가거나 내려놓을 수 없습니다';
  end if;
  return v_out;
end $$;

-- 관리자 지정 · 해제. 마지막 관리자는 내려놓을 수 없다
create function public.set_member_admin(p_project text, p_member text, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  -- 프로젝트 행을 잠근 뒤의 상태로 "내가 관리자인지"를 확인한다
  v_pid   bigint := public._project_id_locked(p_project, true);
  v_on    boolean := coalesce(p_on, false);
  v_admin boolean;
begin
  select pm.is_admin into v_admin
    from public.project_members pm
   where pm.project_id = v_pid and pm.member = p_member and pm.left_at is null;
  if v_admin is null then raise exception '이 프로젝트의 팀원이 아닙니다'; end if;
  if not v_on and v_admin
     and (select count(*) from public.project_members pm
           where pm.project_id = v_pid and pm.is_admin and pm.left_at is null) <= 1 then
    raise exception '마지막 관리자는 나가거나 내려놓을 수 없습니다';
  end if;
  update public.project_members set is_admin = v_on where project_id = v_pid and member = p_member;
end $$;

-- 남의 직군 바꾸기: 관리자만 (그 사람의 할 일 직군도 따라간다)
create function public.set_member_role(p_project text, p_member text, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_pid  bigint := public._project_id(p_project, true);
  v_role text := public._valid_role(p_role, null);
begin
  update public.project_members
     set role = v_role
   where project_id = v_pid and member = p_member and left_at is null;
  if not found then raise exception '이 프로젝트의 팀원이 아닙니다'; end if;
end $$;

-- 이 프로젝트에서의 내 직군 바꾸기 (내 할 일의 직군도 따라간다)
create function public.set_my_role(p_project text, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_pid bigint := public._project_id(p_project, false);
begin
  update public.project_members
     set role = public._valid_role(p_role, null)
   where project_id = v_pid and member = public.current_member();
end $$;

-- ============================================================
-- 7. RLS 정책: 옛 것을 모두 지우고 프로젝트 단위로 다시 만든다
--    (dayLine 테이블만. facecheck_photos 는 건드리지 않는다)
-- ============================================================
drop policy if exists "read members" on public.members;
drop policy if exists "admin inserts members" on public.members;
drop policy if exists "own member or admin updates" on public.members;
drop policy if exists "admin deletes members" on public.members;

drop policy if exists "read tasks" on public.tasks;
drop policy if exists "own task or admin inserts" on public.tasks;
drop policy if exists "own task or admin updates" on public.tasks;
drop policy if exists "own task without others logs or admin deletes" on public.tasks;

drop policy if exists "read work_logs" on public.work_logs;
drop policy if exists "own log or admin inserts" on public.work_logs;
drop policy if exists "own log or admin updates" on public.work_logs;
drop policy if exists "own log or admin deletes" on public.work_logs;

drop policy if exists "read own keys" on public.api_keys;

-- 계정 프로필: 본인 + 나와 같은 프로젝트에 있는 사람. 추가는 register_member 로만, 삭제는 없다
create policy "own profile or teammate reads" on public.members for select to authenticated
  using (user_id = (select auth.uid()) or public._shares_project(github_id));
create policy "own profile updates" on public.members for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- 프로젝트: 보기는 팀원, 이름 · 설명 수정은 관리자. 만들기 · 삭제는 함수로만
create policy "project member reads" on public.projects for select to authenticated
  using (public.is_project_member(id));
create policy "project admin updates" on public.projects for update to authenticated
  using (public.is_project_admin(id))
  with check (public.is_project_admin(id));

-- 팀원 목록: 보기는 팀원. 쓰기는 함수로만
create policy "project member reads members" on public.project_members for select to authenticated
  using (public.is_project_member(project_id));

-- 초대 링크: 관리자만 본다. 만들기 · 폐기는 함수로만
create policy "project admin reads links" on public.invite_links for select to authenticated
  using (public.is_project_admin(project_id));

-- 지정 초대: 관리자 + 초대받은 본인. 쓰기는 함수로만
create policy "project admin or invitee reads" on public.invitations for select to authenticated
  using (public.is_project_admin(project_id)
         or public._invitation_is_mine(invitee_kind, invitee, invitee_user));

-- 할 일: 보기는 팀원, 쓰기는 내 것(담당자 = 나) 또는 그 프로젝트 관리자
create policy "project member reads tasks" on public.tasks for select to authenticated
  using (public.is_project_member(project_id));
create policy "own task or project admin inserts" on public.tasks for insert to authenticated
  with check (public.is_project_admin(project_id)
              or (public.is_project_member(project_id) and assignee = (select public.current_member())));
create policy "own task or project admin updates" on public.tasks for update to authenticated
  using (public.is_project_admin(project_id)
         or (public.is_project_member(project_id) and assignee = (select public.current_member())))
  with check (public.is_project_admin(project_id)
              or (public.is_project_member(project_id) and assignee = (select public.current_member())));
create policy "own task without others logs or project admin deletes" on public.tasks for delete to authenticated
  using (public.is_project_admin(project_id)
         or (public.is_project_member(project_id)
             and assignee = (select public.current_member())
             and not exists (select 1 from public.work_logs w
                              where w.task_id = tasks.id and w.member <> tasks.assignee)));

-- 작업 기록: 보기는 팀원, 쓰기는 내 것 또는 그 프로젝트 관리자
create policy "project member reads logs" on public.work_logs for select to authenticated
  using (public.is_project_member(project_id));
create policy "own log or project admin inserts" on public.work_logs for insert to authenticated
  with check (public.is_project_admin(project_id)
              or (public.is_project_member(project_id) and member = (select public.current_member())));
create policy "own log or project admin updates" on public.work_logs for update to authenticated
  using (public.is_project_admin(project_id)
         or (public.is_project_member(project_id) and member = (select public.current_member())))
  with check (public.is_project_admin(project_id)
              or (public.is_project_member(project_id) and member = (select public.current_member())));
create policy "own log or project admin deletes" on public.work_logs for delete to authenticated
  using (public.is_project_admin(project_id)
         or (public.is_project_member(project_id) and member = (select public.current_member())));

-- Claude 연결 키: 그대로 (본인 것만 보기)
create policy "read own keys" on public.api_keys for select to authenticated
  using (member = (select public.current_member()));

-- ============================================================
-- 8. 옛 전역 함수 삭제 (이를 쓰던 정책은 위에서 모두 지웠다)
-- ============================================================
drop function if exists public.is_admin();
drop function if exists public.leave_team();

-- ============================================================
-- 9. 권한: 회수한 뒤 필요한 것만 준다
-- ============================================================
-- 비로그인은 아무 테이블도 읽지 못한다
revoke all on public.members, public.tasks, public.work_logs, public.api_keys from anon;

-- 새 테이블: 로그인한 사람은 읽기만(무엇이 보이는지는 RLS 가 정한다). 쓰기는 함수로
revoke all on public.projects, public.project_members, public.invite_links, public.invitations
  from anon, authenticated;
grant select on public.projects, public.project_members, public.invite_links
  to authenticated;
-- 지정 초대는 invitee_user(초대가 묶인 계정) 칸만 빼고 읽는다.
-- 이 칸이 보이면 관리자가 "그 깃허브 아이디로 가입한 계정이 있는지"를 알아낼 수 있다.
-- (정책 · my_invitations() 같은 함수는 이 칸을 그대로 쓴다. 칸 권한은 직접 조회에만 걸린다)
grant select (id, project_id, invitee, invitee_kind, invited_by, status, created_at, answered_at)
  on public.invitations to authenticated;
grant update (name, description) on public.projects to authenticated;

-- 계정 프로필: 직접 추가 · 삭제 없음. 내 아이디 · 이름 · 기본 직군 수정은 그대로
revoke insert, delete on public.members from authenticated;
revoke insert (github_id, name, role) on public.members from authenticated;

-- 할 일 · 기록: 프로젝트 칸을 넣을 수 있게 (바꾸는 것은 트리거가 막는다. no 는 DB 가 채운다)
grant insert (project_id), update (project_id) on public.tasks to authenticated;
grant insert (project_id) on public.work_logs to authenticated;

-- 함수 실행 권한: 모두 회수한 뒤 필요한 것만
revoke execute on all functions in schema public from public, anon, authenticated;

-- (그대로 두는 것) 키로 부르는 옛 함수 — 2/2 파일에서 새 것으로 바꾼다
grant execute on function
  public.mylog_whoami(text), public.mylog_tasks(text), public.mylog_logs(text, int),
  public.mylog_add_task(text, text, date), public.mylog_update_task(text, bigint, text, date, text),
  public.mylog_delete_task(text, bigint), public.mylog_log_work(text, bigint, numeric, text),
  public.mylog_update_log(text, bigint, numeric, text, bigint), public.mylog_delete_log(text, bigint)
  to anon, authenticated;
grant execute on function public.current_member(), public.create_api_key(text), public.revoke_api_key(bigint)
  to authenticated;

-- 정책이 쓰는 도우미
grant execute on function
  public.is_project_member(bigint), public.is_project_admin(bigint),
  public._shares_project(text), public._invitation_is_mine(text, text, uuid)
  to authenticated;

-- 웹이 부르는 함수
grant execute on function
  public.register_member(text, text, text),
  public.my_projects(), public.my_invitations(),
  public.create_project(text, text, text, text), public.delete_project(text),
  public.create_invite_link(text, int), public.revoke_invite_link(text),
  public.peek_invite_link(text), public.join_by_link(text, text),
  public.invite_member(text, text), public.answer_invitation(bigint, boolean, text),
  public.cancel_invitation(bigint),
  public.leave_project(text),
  public.remove_member_preview(text, text), public.remove_member(text, text, boolean),
  public.set_member_admin(text, text, boolean), public.set_member_role(text, text, text),
  public.set_my_role(text, text)
  to authenticated;

commit;

-- 옮긴 뒤 줄 수 확인 (옮기기 전: members 1 · tasks 13 · work_logs 14 · api_keys 7)
select
  (select count(*) from public.members)                               as members,
  (select count(*) from public.tasks)                                 as tasks,
  (select count(*) from public.work_logs)                             as work_logs,
  (select count(*) from public.api_keys)                              as api_keys,
  (select count(*) from public.projects)                              as projects,
  (select count(*) from public.project_members)                       as project_members,
  (select count(*) from public.tasks where project_id is null)        as tasks_without_project,
  (select count(*) from public.work_logs where project_id is null)    as logs_without_project;
