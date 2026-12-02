-- dayLine: 여러 프로젝트 2/2 — 키로 부르는 함수 (mylog · team) (2026-12-02)
-- 설계: docs/superpowers/specs/2026-12-02-multi-project-design.md ("3. MCP")
-- 테스트: supabase/tests/multi_project_test.sql
--
-- 삭제가 들어 있으므로 사람이 Supabase SQL Editor 에서 실행한다. 한 번만 실행한다.
-- 1/2(2026-12-02_multi_project_1_schema.sql) 바로 뒤에 이어서 실행한다.
-- 전체가 begin … commit 한 묶음이라 중간에 실패하면 아무것도 바뀌지 않는다.
-- 이 파일을 실행하는 순간부터 옛 MCP 서버(mylog · team)는 동작하지 않는다. 새 서버 코드와 같이 나가야 한다.
--
-- ■ 바뀌는 것
--   · MCP 서버가 키(p_key)로 부르는 함수가 모두 프로젝트(p_project = slug)를 같이 받는다.
--     키 주인이 그 프로젝트의 (나가지 않은) 팀원이 아니면 '없거나 내 프로젝트가 아닙니다' —
--     없는 프로젝트와 내 것이 아닌 프로젝트를 구분하지 않는다. 키가 틀리면(폐기한 키 포함) '키가 올바르지 않습니다'.
--   · 할 일은 id 가 아니라 프로젝트 안 번호(no)로 가리킨다.
--   · mylog (쓰기 포함, 관리자 키여도 본인 것만. 키의 "마지막 사용" 시각을 남긴다)
--       mylog_whoami(p_key)                                   계정(github_id · name)만
--       mylog_tasks(p_key, p_project)                         그 프로젝트의 내 할 일
--       mylog_logs(p_key, p_project, p_days = 7)              그 프로젝트의 내 기록
--       mylog_add_task(p_key, p_project, p_title, p_due)
--       mylog_update_task(p_key, p_project, p_no, p_title, p_due, p_status)
--       mylog_delete_task(p_key, p_project, p_no)             남의 기록이 붙어 있으면 실패
--       mylog_log_work(p_key, p_project, p_no, p_note)        그 프로젝트의 아무 할 일에나. 시간은 받지 않는다
--       mylog_update_log(p_key, p_project, p_id, p_note, p_no)
--       mylog_delete_log(p_key, p_project, p_id)
--   · 새로 생기는 읽기 전용(STABLE) 함수 — DB 가 쓰기를 막는다. "마지막 사용" 시각도 건드리지 않는다
--       mylog_projects(p_key)                                 내가 (나가지 않은) 팀원인 프로젝트 목록
--       team_tasks(p_key, p_project)                          그 프로젝트의 모든 할 일
--       team_members(p_key, p_project)                        그 프로젝트의 팀원(나간 사람은 left = true)
--       team_logs(p_key, p_project, p_days = 0)               그 프로젝트의 모든 기록 (0 = 전체)
--   · 안에서만 쓰는 도우미 2개(실행 권한 없음): _member_by_key_ro(p_key), _project_by_key(p_member, p_project)
--   · 실행 권한: 위 13개만 anon · authenticated 에 준다(키가 곧 인증이다). 그 밖에 새로 주는 권한은 없다.
--
-- ■ 지워지는 것 — 옛 서명의 함수 9개 (같은 이름의 새 함수로 바뀐다)
--     public.mylog_whoami(text)
--     public.mylog_tasks(text)
--     public.mylog_logs(text, int)
--     public.mylog_add_task(text, text, date)
--     public.mylog_update_task(text, bigint, text, date, text)
--     public.mylog_delete_task(text, bigint)
--     public.mylog_log_work(text, bigint, numeric, text)
--     public.mylog_update_log(text, bigint, numeric, text, bigint)
--     public.mylog_delete_log(text, bigint)
--   테이블 · 칸 · 정책 · 트리거 · 데이터(행)는 하나도 지우지 않는다.
--
-- ■ 건드리지 않는 것
--   _member_by_key(text) · create_api_key · revoke_api_key · current_member, api_keys 의 행,
--   facecheck_photos 테이블과 그 정책, auth.users

begin;

-- ============================================================
-- 1. 옛 서명 삭제 (9개)
-- ============================================================
drop function public.mylog_whoami(text);
drop function public.mylog_tasks(text);
drop function public.mylog_logs(text, int);
drop function public.mylog_add_task(text, text, date);
drop function public.mylog_update_task(text, bigint, text, date, text);
drop function public.mylog_delete_task(text, bigint);
drop function public.mylog_log_work(text, bigint, numeric, text);
drop function public.mylog_update_log(text, bigint, numeric, text, bigint);
drop function public.mylog_delete_log(text, bigint);

-- ============================================================
-- 2. 안에서만 쓰는 도우미 (실행 권한을 주지 않는다)
-- ============================================================
-- 키 → 계정 아이디, 읽기만. _member_by_key 와 같은 조건이되 "마지막 사용" 시각을 남기지 않는다.
-- STABLE 함수는 쓰기를 할 수 없으므로 읽기 전용 함수는 이것을 쓴다
create function public._member_by_key_ro(p_key text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare v text;
begin
  select k.member into v
    from public.api_keys k
    join public.members m on m.github_id = k.member
   where k.key_hash = encode(extensions.digest(coalesce(p_key, ''), 'sha256'), 'hex')
     and k.revoked_at is null
     and m.left_at is null;
  if v is null then raise exception '키가 올바르지 않습니다'; end if;
  return v;
end $$;

-- (계정 아이디, slug) → 프로젝트 id. 그 사람이 그 프로젝트의 나가지 않은 팀원일 때만.
-- 없는 프로젝트와 내 프로젝트가 아닌 것은 같은 오류를 낸다
create function public._project_by_key(p_member text, p_project text) returns bigint
language plpgsql stable security definer set search_path = '' as $$
declare v_id bigint;
begin
  select pm.project_id into v_id
    from public.projects p
    join public.project_members pm on pm.project_id = p.id
   where p.slug = p_project and pm.member = p_member and pm.left_at is null;
  if v_id is null then raise exception '없거나 내 프로젝트가 아닙니다'; end if;
  return v_id;
end $$;

-- ============================================================
-- 3. mylog: 내 것만 (관리자 키여도). 할 일 · 기록은 항상 "그 프로젝트 + 키 주인"으로 거른다
-- ============================================================
-- 내 프로젝트 목록 (읽기 전용)
create function public.mylog_projects(p_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v text := public._member_by_key_ro(p_key);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('slug', p.slug, 'name', p.name, 'role', pm.role, 'is_admin', pm.is_admin)
                     order by p.name, p.slug)
      from public.project_members pm
      join public.projects p on p.id = pm.project_id
     where pm.member = v and pm.left_at is null), '[]'::jsonb);
end $$;

-- 내 계정
create function public.mylog_whoami(p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v text := public._member_by_key(p_key);
begin
  return (select jsonb_build_object('github_id', m.github_id, 'name', m.name)
            from public.members m where m.github_id = v);
end $$;

-- 그 프로젝트의 내 할 일
create function public.mylog_tasks(p_key text, p_project text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v     text := public._member_by_key(p_key);
  v_pid bigint := public._project_by_key(v, p_project);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('no', t.no, 'title', t.title, 'role', t.role,
                                        'status', t.status, 'due_date', t.due_date)
                     order by t.due_date nulls last, t.no)
      from public.tasks t
     where t.project_id = v_pid and t.assignee = v), '[]'::jsonb);
end $$;

-- 그 프로젝트의 내 기록 (최근 p_days 일)
create function public.mylog_logs(p_key text, p_project text, p_days int default 7) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v     text := public._member_by_key(p_key);
  v_pid bigint := public._project_by_key(v, p_project);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', w.id, 'task_no', t.no, 'task_title', t.title,
                                        'note', w.note, 'logged_at', w.logged_at)
                     order by w.logged_at desc, w.id desc)
      from public.work_logs w
      join public.tasks t on t.id = w.task_id
     where w.project_id = v_pid and w.member = v
       and w.logged_at >= now() - make_interval(days => greatest(coalesce(p_days, 7), 1))), '[]'::jsonb);
end $$;

-- 내 할 일 추가 (번호는 DB 가 붙인다)
create function public.mylog_add_task(p_key text, p_project text, p_title text, p_due date default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v       text := public._member_by_key(p_key);
  v_pid   bigint := public._project_by_key(v, p_project);
  v_title text := btrim(coalesce(p_title, ''));
  j       jsonb;
begin
  if v_title = '' then raise exception '할 일 제목을 적어 주세요'; end if;
  insert into public.tasks as t (project_id, title, assignee, due_date)
  values (v_pid, v_title, v, p_due)
  returning jsonb_build_object('no', t.no, 'title', t.title, 'status', t.status, 'due_date', t.due_date) into j;
  return j;
end $$;

-- 내 할 일 고치기. 넘기지 않은(null) 칸은 그대로 둔다
create function public.mylog_update_task(p_key text, p_project text, p_no int, p_title text default null,
                                         p_due date default null, p_status text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v       text := public._member_by_key(p_key);
  v_pid   bigint := public._project_by_key(v, p_project);
  v_title text := btrim(p_title);
  j       jsonb;
begin
  if v_title = '' then raise exception '할 일 제목을 적어 주세요'; end if;
  if p_status is not null and p_status not in ('할 일', '진행 중', '완료') then
    raise exception '상태는 할 일 · 진행 중 · 완료 중 하나여야 합니다';
  end if;
  update public.tasks t
     set title = coalesce(v_title, t.title),
         due_date = coalesce(p_due, t.due_date),
         status = coalesce(p_status, t.status)
   where t.project_id = v_pid and t.no = p_no and t.assignee = v
  returning jsonb_build_object('no', t.no, 'title', t.title, 'status', t.status, 'due_date', t.due_date) into j;
  if j is null then raise exception '내 것이 아니거나 없는 항목입니다'; end if;
  return j;
end $$;

-- 내 할 일 삭제. 다른 팀원의 기록이 붙어 있으면 지우지 않는다. 지워진 (내) 기록 수를 돌려준다
create function public.mylog_delete_task(p_key text, p_project text, p_no int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v      text := public._member_by_key(p_key);
  v_pid  bigint := public._project_by_key(v, p_project);
  v_task bigint;
  n      int;
begin
  select t.id into v_task
    from public.tasks t
   where t.project_id = v_pid and t.no = p_no and t.assignee = v
     for update;
  if v_task is null then raise exception '내 것이 아니거나 없는 항목입니다'; end if;
  if exists (select 1 from public.work_logs w where w.task_id = v_task and w.member <> v) then
    raise exception '다른 팀원의 작업 기록이 있어 관리자만 지울 수 있습니다';
  end if;
  select count(*) into n from public.work_logs w where w.task_id = v_task;
  delete from public.tasks t where t.id = v_task and t.project_id = v_pid;
  return jsonb_build_object('deleted_logs', n);
end $$;

-- 작업 기록 남기기. 그 프로젝트의 아무 할 일에나 남길 수 있다(남의 할 일 포함). 시간은 받지 않는다
create function public.mylog_log_work(p_key text, p_project text, p_no int, p_note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v      text := public._member_by_key(p_key);
  v_pid  bigint := public._project_by_key(v, p_project);
  v_task bigint;
  j      jsonb;
begin
  select t.id into v_task from public.tasks t where t.project_id = v_pid and t.no = p_no;
  if v_task is null then raise exception '이 프로젝트에 없는 할 일 번호입니다'; end if;
  insert into public.work_logs as w (project_id, task_id, member, note)
  values (v_pid, v_task, v, nullif(left(btrim(p_note), 200), ''))
  returning jsonb_build_object('id', w.id, 'task_no', p_no, 'note', w.note, 'logged_at', w.logged_at) into j;
  return j;
end $$;

-- 내 기록 고치기. 메모(p_note)와 할 일(p_no) 중 넘긴 것만 바꾼다. 다른 프로젝트의 할 일로는 옮길 수 없다
create function public.mylog_update_log(p_key text, p_project text, p_id bigint, p_note text default null,
                                        p_no int default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v      text := public._member_by_key(p_key);
  v_pid  bigint := public._project_by_key(v, p_project);
  v_task bigint;
  j      jsonb;
begin
  perform 1 from public.work_logs w
    where w.id = p_id and w.project_id = v_pid and w.member = v
      for update;
  if not found then raise exception '내 것이 아니거나 없는 항목입니다'; end if;
  if p_no is not null then
    select t.id into v_task from public.tasks t where t.project_id = v_pid and t.no = p_no;
    if v_task is null then raise exception '이 프로젝트에 없는 할 일 번호입니다'; end if;
  end if;
  update public.work_logs w
     set note = coalesce(nullif(left(btrim(p_note), 200), ''), w.note),
         task_id = coalesce(v_task, w.task_id)
   where w.id = p_id and w.project_id = v_pid and w.member = v
  returning jsonb_build_object(
              'id', w.id,
              'task_no', (select t.no from public.tasks t where t.id = w.task_id),
              'note', w.note, 'logged_at', w.logged_at) into j;
  return j;
end $$;

-- 내 기록 삭제
create function public.mylog_delete_log(p_key text, p_project text, p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v     text := public._member_by_key(p_key);
  v_pid bigint := public._project_by_key(v, p_project);
begin
  delete from public.work_logs w where w.id = p_id and w.project_id = v_pid and w.member = v;
  if not found then raise exception '내 것이 아니거나 없는 항목입니다'; end if;
end $$;

-- ============================================================
-- 4. team: 그 프로젝트 전체를 읽기만 한다 (STABLE — DB 가 쓰기를 막는다)
-- ============================================================
create function public.team_tasks(p_key text, p_project text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v     text := public._member_by_key_ro(p_key);
  v_pid bigint := public._project_by_key(v, p_project);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('no', t.no, 'title', t.title, 'role', t.role,
                                        'assignee', t.assignee, 'assignee_name', m.name,
                                        'status', t.status, 'due_date', t.due_date)
                     order by t.no)
      from public.tasks t
      left join public.members m on m.github_id = t.assignee
     where t.project_id = v_pid), '[]'::jsonb);
end $$;

-- 나간 사람도 남은 할 일 · 기록에 이름이 필요하므로 left = true 로 함께 돌려준다
create function public.team_members(p_key text, p_project text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v     text := public._member_by_key_ro(p_key);
  v_pid bigint := public._project_by_key(v, p_project);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('github_id', pm.member, 'name', m.name, 'role', pm.role,
                                        'is_admin', pm.is_admin, 'left', pm.left_at is not null)
                     order by (pm.left_at is not null), m.name, pm.member)
      from public.project_members pm
      join public.members m on m.github_id = pm.member
     where pm.project_id = v_pid), '[]'::jsonb);
end $$;

-- p_days 가 0(또는 그보다 작거나 비어 있음)이면 전체
create function public.team_logs(p_key text, p_project text, p_days int default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v     text := public._member_by_key_ro(p_key);
  v_pid bigint := public._project_by_key(v, p_project);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', w.id, 'task_no', t.no, 'member', w.member,
                                        'note', w.note, 'logged_at', w.logged_at)
                     order by w.logged_at desc, w.id desc)
      from public.work_logs w
      join public.tasks t on t.id = w.task_id
     where w.project_id = v_pid
       and (coalesce(p_days, 0) <= 0 or w.logged_at >= now() - make_interval(days => p_days))), '[]'::jsonb);
end $$;

-- ============================================================
-- 5. 권한: 새 함수는 모두 회수한 뒤, 키로 부르는 13개만 준다
-- ============================================================
revoke execute on function
  public._member_by_key_ro(text), public._project_by_key(text, text),
  public.mylog_projects(text), public.mylog_whoami(text),
  public.mylog_tasks(text, text), public.mylog_logs(text, text, int),
  public.mylog_add_task(text, text, text, date),
  public.mylog_update_task(text, text, int, text, date, text),
  public.mylog_delete_task(text, text, int),
  public.mylog_log_work(text, text, int, text),
  public.mylog_update_log(text, text, bigint, text, int),
  public.mylog_delete_log(text, text, bigint),
  public.team_tasks(text, text), public.team_members(text, text), public.team_logs(text, text, int)
  from public, anon, authenticated;

-- 옛 도우미도 다시 확인한다(1/2 에서 이미 회수했다)
revoke execute on function public._member_by_key(text) from public, anon, authenticated;

-- 키가 곧 인증이므로 비로그인(anon) 자리에서 부를 수 있어야 한다
grant execute on function
  public.mylog_projects(text), public.mylog_whoami(text),
  public.mylog_tasks(text, text), public.mylog_logs(text, text, int),
  public.mylog_add_task(text, text, text, date),
  public.mylog_update_task(text, text, int, text, date, text),
  public.mylog_delete_task(text, text, int),
  public.mylog_log_work(text, text, int, text),
  public.mylog_update_log(text, text, bigint, text, int),
  public.mylog_delete_log(text, text, bigint),
  public.team_tasks(text, text), public.team_members(text, text), public.team_logs(text, text, int)
  to anon, authenticated;

commit;

-- 적용 뒤 확인: 13줄이 나오고, 읽기 전용 4개(mylog_projects · team_*)는 volatile = s 여야 한다
select p.proname                                       as function,
       pg_get_function_identity_arguments(p.oid)        as arguments,
       p.provolatile                                    as volatile,
       has_function_privilege('anon', p.oid, 'execute') as anon_can_call
  from pg_catalog.pg_proc p
 where p.pronamespace = 'public'::regnamespace
   and (p.proname like 'mylog\_%' or p.proname like 'team\_%')
 order by p.proname;
