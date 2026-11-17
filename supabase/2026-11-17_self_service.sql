-- spaceLog: 직접 입력 · 관리자 · Claude 연결 키 (2026-11-17)
-- 설계: docs/superpowers/specs/2026-11-17-self-service-admin-mylog-design.md
-- 테스트: supabase/tests/self_service_test.sql
-- 한 번만 실행한다. (apply_migration 은 전체를 한 트랜잭션으로 실행)

-- ============================================================
-- 1. 가짜 데이터 비우기 (가입 계정 auth.users 는 그대로)
-- ============================================================
delete from public.work_logs;
delete from public.tasks;
delete from public.members;
alter table public.tasks alter column id restart with 1;
alter table public.work_logs alter column id restart with 1;

-- ============================================================
-- 2. 스키마
-- ============================================================
alter table public.members
  add column if not exists is_admin boolean not null default false,
  add column if not exists left_at timestamptz,
  add constraint members_github_id_not_blank check (char_length(btrim(github_id)) > 0),
  add constraint members_name_not_blank check (char_length(btrim(name)) > 0);

alter table public.tasks
  add constraint tasks_title_not_blank check (char_length(btrim(title)) > 0);

-- 팀원 아이디가 바뀌면 따라가고, 팀원이 지워지면 함께 지운다
alter table public.tasks
  drop constraint if exists tasks_assignee_fkey,
  add constraint tasks_assignee_fkey foreign key (assignee)
    references public.members (github_id) on update cascade on delete cascade;
alter table public.work_logs
  drop constraint if exists work_logs_member_fkey,
  add constraint work_logs_member_fkey foreign key (member)
    references public.members (github_id) on update cascade on delete cascade;

-- Claude 연결 키: 원문은 저장하지 않고 sha256 만 저장
create table public.api_keys (
  id           bigint generated always as identity primary key,
  member       text not null references public.members (github_id) on update cascade on delete cascade,
  key_hash     text not null unique,
  label        text not null check (char_length(btrim(label)) > 0),
  created_at   timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at   timestamptz
);
alter table public.api_keys enable row level security;

-- ============================================================
-- 3. 예전 정책 · 함수 정리
-- ============================================================
drop policy if exists "member updates task status" on public.tasks;
drop policy if exists "member logs own work" on public.work_logs;
drop function if exists public.claim_member(text);

-- ============================================================
-- 4. 함수
-- ============================================================
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select m.is_admin from public.members m where m.user_id = auth.uid()), false)
$$;

-- 가입한 사람이 스스로 팀원 등록. 관리자 칸 · 탈퇴한 칸 · 남이 쓰는 칸은 차지할 수 없다
create or replace function public.register_member(p_github_id text, p_name text, p_role text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_id text := btrim(coalesce(p_github_id, ''));
  r public.members;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then
    raise exception '이미 팀원으로 등록된 계정입니다';
  end if;
  select * into r from public.members where github_id = v_id for update;
  if found then
    if r.user_id is not null or r.is_admin or r.left_at is not null then
      raise exception '이미 쓰는 아이디입니다';
    end if;
    update public.members set user_id = auth.uid(), name = btrim(p_name), role = p_role where github_id = v_id;
  else
    insert into public.members (github_id, name, role, user_id) values (v_id, btrim(p_name), p_role, auth.uid());
  end if;
  return v_id;
end $$;

-- 본인 탈퇴: 연결만 끊고 데이터는 남긴다. 키는 모두 폐기
create or replace function public.leave_team() returns void
language plpgsql security definer set search_path = '' as $$
declare v text := public.current_member();
begin
  if v is null then raise exception '팀원으로 등록된 계정이 아닙니다'; end if;
  update public.api_keys set revoked_at = now() where member = v and revoked_at is null;
  update public.members set user_id = null, left_at = now() where github_id = v;
end $$;

create or replace function public.create_api_key(p_label text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v text := public.current_member();
  k text;
begin
  if v is null then raise exception '팀원으로 등록된 계정만 키를 만들 수 있습니다'; end if;
  if (select count(*) from public.api_keys where member = v and revoked_at is null) >= 5 then
    raise exception '살아 있는 키는 5개까지입니다. 안 쓰는 키를 폐기하세요';
  end if;
  k := 'slk_' || translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_');
  insert into public.api_keys (member, key_hash, label)
  values (v, encode(extensions.digest(k, 'sha256'), 'hex'), coalesce(nullif(btrim(p_label), ''), 'Claude'));
  return k;
end $$;

create or replace function public.revoke_api_key(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.api_keys set revoked_at = now()
   where id = p_id and member = public.current_member() and revoked_at is null;
  if not found then raise exception '내 것이 아니거나 없는 항목입니다'; end if;
end $$;

-- 키 → 팀원 아이디 (mylog_* 내부용)
create or replace function public._member_by_key(p_key text) returns text
language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  update public.api_keys k set last_used_at = now()
    from public.members m
   where k.key_hash = encode(extensions.digest(coalesce(p_key, ''), 'sha256'), 'hex')
     and k.revoked_at is null
     and m.github_id = k.member
     and m.left_at is null
  returning k.member into v;
  if v is null then raise exception '키가 올바르지 않습니다'; end if;
  return v;
end $$;

-- ---------- mylog: Claude 가 키로 부르는 함수. 관리자 키여도 본인 것만 ----------
create or replace function public.mylog_whoami(p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v text := public._member_by_key(p_key);
begin
  return (select jsonb_build_object('github_id', github_id, 'name', name, 'role', role)
            from public.members where github_id = v);
end $$;

create or replace function public.mylog_tasks(p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v text := public._member_by_key(p_key);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'role', role, 'status', status, 'due_date', due_date)
                     order by due_date nulls last, id)
      from public.tasks where assignee = v), '[]'::jsonb);
end $$;

create or replace function public.mylog_logs(p_key text, p_days int default 7) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v text := public._member_by_key(p_key);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', w.id, 'task_id', w.task_id, 'task_title', t.title,
                                        'hours', w.hours, 'note', w.note, 'logged_at', w.logged_at)
                     order by w.logged_at desc)
      from public.work_logs w join public.tasks t on t.id = w.task_id
     where w.member = v
       and w.logged_at >= now() - make_interval(days => greatest(coalesce(p_days, 7), 1))), '[]'::jsonb);
end $$;

create or replace function public.mylog_add_task(p_key text, p_title text, p_due date default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v text := public._member_by_key(p_key); j jsonb;
begin
  insert into public.tasks (title, assignee, due_date) values (btrim(p_title), v, p_due)
  returning to_jsonb(tasks.*) into j;
  return j;
end $$;

create or replace function public.mylog_update_task(p_key text, p_id bigint, p_title text default null,
                                                    p_due date default null, p_status text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v text := public._member_by_key(p_key); j jsonb;
begin
  update public.tasks
     set title = coalesce(btrim(p_title), title),
         due_date = coalesce(p_due, due_date),
         status = coalesce(p_status, status)
   where id = p_id and assignee = v
  returning to_jsonb(tasks.*) into j;
  if j is null then raise exception '내 것이 아니거나 없는 항목입니다'; end if;
  return j;
end $$;

create or replace function public.mylog_delete_task(p_key text, p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v text := public._member_by_key(p_key); n int;
begin
  if not exists (select 1 from public.tasks where id = p_id and assignee = v) then
    raise exception '내 것이 아니거나 없는 항목입니다';
  end if;
  if exists (select 1 from public.work_logs where task_id = p_id and member <> v) then
    raise exception '다른 팀원의 작업 기록이 있어 관리자만 지울 수 있습니다';
  end if;
  select count(*) into n from public.work_logs where task_id = p_id;
  delete from public.tasks where id = p_id;
  return jsonb_build_object('deleted_logs', n);
end $$;

create or replace function public.mylog_log_work(p_key text, p_task_id bigint, p_hours numeric,
                                                 p_note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v text := public._member_by_key(p_key); j jsonb;
begin
  insert into public.work_logs (task_id, member, hours, note)
  values (p_task_id, v, round(p_hours, 1), nullif(btrim(left(p_note, 200)), ''))
  returning to_jsonb(work_logs.*) into j;
  return j;
end $$;

create or replace function public.mylog_update_log(p_key text, p_id bigint, p_hours numeric default null,
                                                   p_note text default null, p_task_id bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v text := public._member_by_key(p_key); j jsonb;
begin
  update public.work_logs
     set hours = coalesce(round(p_hours, 1), hours),
         note = coalesce(nullif(btrim(left(p_note, 200)), ''), note),
         task_id = coalesce(p_task_id, task_id)
   where id = p_id and member = v
  returning to_jsonb(work_logs.*) into j;
  if j is null then raise exception '내 것이 아니거나 없는 항목입니다'; end if;
  return j;
end $$;

create or replace function public.mylog_delete_log(p_key text, p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v text := public._member_by_key(p_key);
begin
  delete from public.work_logs where id = p_id and member = v;
  if not found then raise exception '내 것이 아니거나 없는 항목입니다'; end if;
end $$;

-- ============================================================
-- 5. 트리거: 할 일 직군은 담당자 직군을 따른다
-- ============================================================
create or replace function public._task_role_from_assignee() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.assignee is not null then
    select m.role into new.role from public.members m where m.github_id = new.assignee;
  end if;
  return new;
end $$;

create trigger tasks_role_from_assignee
  before insert or update of assignee on public.tasks
  for each row execute function public._task_role_from_assignee();

create or replace function public._member_role_to_tasks() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.tasks set role = new.role where assignee = new.github_id;
  return null;
end $$;

create trigger members_role_to_tasks
  after update of role on public.members
  for each row when (old.role is distinct from new.role)
  execute function public._member_role_to_tasks();

-- ============================================================
-- 6. RLS 정책 (읽기 정책 read members / read tasks / read work_logs 는 그대로)
-- ============================================================
create policy "admin inserts members" on public.members for insert to authenticated
  with check ((select public.is_admin()));
create policy "own member or admin updates" on public.members for update to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()))
  with check (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "admin deletes members" on public.members for delete to authenticated
  using ((select public.is_admin()));

create policy "own task or admin inserts" on public.tasks for insert to authenticated
  with check (assignee = (select public.current_member()) or (select public.is_admin()));
create policy "own task or admin updates" on public.tasks for update to authenticated
  using (assignee = (select public.current_member()) or (select public.is_admin()))
  with check (assignee = (select public.current_member()) or (select public.is_admin()));
create policy "own task without others logs or admin deletes" on public.tasks for delete to authenticated
  using (
    (select public.is_admin())
    or (assignee = (select public.current_member())
        and not exists (select 1 from public.work_logs w where w.task_id = tasks.id and w.member <> tasks.assignee))
  );

create policy "own log or admin inserts" on public.work_logs for insert to authenticated
  with check (member = (select public.current_member()) or (select public.is_admin()));
create policy "own log or admin updates" on public.work_logs for update to authenticated
  using (member = (select public.current_member()) or (select public.is_admin()))
  with check (member = (select public.current_member()) or (select public.is_admin()));
create policy "own log or admin deletes" on public.work_logs for delete to authenticated
  using (member = (select public.current_member()) or (select public.is_admin()));

create policy "read own keys" on public.api_keys for select to authenticated
  using (member = (select public.current_member()));

-- ============================================================
-- 7. 권한: 일단 모두 회수한 뒤 필요한 것만 준다
-- ============================================================
revoke insert, update, delete, truncate, references, trigger
  on public.members, public.tasks, public.work_logs, public.api_keys from anon, authenticated;
revoke insert (github_id, name, role, user_id, is_admin, left_at),
       update (github_id, name, role, user_id, is_admin, left_at) on public.members from anon, authenticated;
revoke insert (id, title, role, assignee, status, due_date, created_at),
       update (id, title, role, assignee, status, due_date, created_at) on public.tasks from anon, authenticated;
revoke insert (id, task_id, member, hours, note, logged_at),
       update (id, task_id, member, hours, note, logged_at) on public.work_logs from anon, authenticated;
revoke all on public.api_keys from anon;

grant select on public.members, public.tasks, public.work_logs to anon, authenticated;
grant select on public.api_keys to authenticated;

grant insert (github_id, name, role), update (github_id, name, role), delete on public.members to authenticated;
grant insert (title, assignee, status, due_date), update (title, assignee, status, due_date), delete
  on public.tasks to authenticated;
grant insert (task_id, member, hours, note), update (task_id, member, hours, note), delete
  on public.work_logs to authenticated;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.current_member(), public.is_admin() to anon, authenticated;
grant execute on function public.register_member(text, text, text), public.leave_team(),
  public.create_api_key(text), public.revoke_api_key(bigint) to authenticated;
grant execute on function
  public.mylog_whoami(text), public.mylog_tasks(text), public.mylog_logs(text, int),
  public.mylog_add_task(text, text, date), public.mylog_update_task(text, bigint, text, date, text),
  public.mylog_delete_task(text, bigint), public.mylog_log_work(text, bigint, numeric, text),
  public.mylog_update_log(text, bigint, numeric, text, bigint), public.mylog_delete_log(text, bigint)
  to anon, authenticated;
