-- spaceLog 권한 테스트 (supabase/2026-11-17_self_service.sql 적용 후 실행)
--
-- 전체가 DO 블록 하나라서, 성공해도 마지막에 일부러 예외를 던져 모든 변경을 되돌린다.
--   성공: ERROR  ALL_TESTS_PASSED
--   실패: ERROR  FAIL t_<테스트 이름>: <이유>
-- 테스트 계정 · 행은 남지 않는다.

create or replace function pg_temp.as_user(uid uuid) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;

create or replace function pg_temp.as_anon() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  set local role anon;
end $$;

create or replace function pg_temp.as_owner() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
end $$;

do $$
declare
  ua  constant uuid := '00000000-0000-4000-8000-00000000000a';
  ub  constant uuid := '00000000-0000-4000-8000-00000000000b';
  uc  constant uuid := '00000000-0000-4000-8000-00000000000c';
  adm constant uuid := '00000000-0000-4000-8000-0000000000ad';
  at_id bigint; at2_id bigint; bt_id bigint; key_a text; key_id bigint; n int; v text; j jsonb;
begin
  perform pg_temp.as_owner();
  insert into auth.users (id, email, aud, role) values
    (ua, 'test-a@example.invalid', 'authenticated', 'authenticated'),
    (ub, 'test-b@example.invalid', 'authenticated', 'authenticated'),
    (uc, 'test-c@example.invalid', 'authenticated', 'authenticated'),
    (adm, 'test-adm@example.invalid', 'authenticated', 'authenticated');

  -- t_register_creates_member
  perform pg_temp.as_user(ua);
  perform public.register_member('test-a', 'A', '개발');
  perform pg_temp.as_owner();
  select count(*) into n from public.members where github_id = 'test-a' and user_id = ua;
  if n <> 1 then raise exception 'FAIL t_register_creates_member: rows=%', n; end if;

  -- t_register_twice_fails
  perform pg_temp.as_user(ua);
  begin
    perform public.register_member('test-a9', 'A', '개발');
    raise exception 'FAIL t_register_twice_fails: no error';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;

  -- t_cannot_claim_admin_row
  perform pg_temp.as_owner();
  insert into public.members (github_id, name, role, is_admin) values ('test-adm0', '관리자 자리', 'PO', true);
  perform pg_temp.as_user(ub);
  begin
    perform public.register_member('test-adm0', 'B', '디자인');
    raise exception 'FAIL t_cannot_claim_admin_row: no error';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
  perform public.register_member('test-b', 'B', '디자인');

  -- 관리자 준비
  perform pg_temp.as_user(adm);
  perform public.register_member('test-adm', '관리자', 'PO');
  perform pg_temp.as_owner();
  update public.members set is_admin = true where github_id = 'test-adm';

  -- t_own_task_crud
  perform pg_temp.as_user(ua);
  insert into public.tasks (title, assignee) values ('A 할 일', 'test-a') returning id, role into at_id, v;
  if v <> '개발' then raise exception 'FAIL t_own_task_crud: role=%', v; end if;
  update public.tasks set title = 'A 할 일 (수정)' where id = at_id;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL t_own_task_crud: update rows=%', n; end if;
  insert into public.tasks (title, assignee) values ('지울 일', 'test-a') returning id into at2_id;
  delete from public.tasks where id = at2_id;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL t_own_task_crud: delete rows=%', n; end if;

  -- t_cannot_insert_task_for_other
  begin
    insert into public.tasks (title, assignee) values ('남의 일', 'test-b');
    raise exception 'FAIL t_cannot_insert_task_for_other: no error';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;

  -- t_non_admin_cannot_edit_others
  perform pg_temp.as_user(ub);
  insert into public.tasks (title, assignee) values ('B 할 일', 'test-b') returning id into bt_id;
  perform pg_temp.as_user(ua);
  update public.tasks set title = '가로채기' where id = bt_id;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL t_non_admin_cannot_edit_others: rows=%', n; end if;

  -- t_task_delete_blocked_by_others_logs
  perform pg_temp.as_user(ub);
  insert into public.work_logs (task_id, member, hours) values (at_id, 'test-b', 1);
  perform pg_temp.as_user(ua);
  insert into public.work_logs (task_id, member, hours) values (at_id, 'test-a', 2);
  delete from public.tasks where id = at_id;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL t_task_delete_blocked_by_others_logs: rows=%', n; end if;

  -- t_member_self_delete_blocked
  delete from public.members where github_id = 'test-a';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL t_member_self_delete_blocked: rows=%', n; end if;

  -- t_role_follows_member
  update public.members set role = '디자인' where github_id = 'test-a';
  perform pg_temp.as_owner();
  select role into v from public.tasks where id = at_id;
  if v <> '디자인' then raise exception 'FAIL t_role_follows_member: role=%', v; end if;

  -- t_github_id_cascade
  perform pg_temp.as_user(ua);
  update public.members set github_id = 'test-a2' where github_id = 'test-a';
  perform pg_temp.as_owner();
  select assignee into v from public.tasks where id = at_id;
  if v <> 'test-a2' then raise exception 'FAIL t_github_id_cascade: assignee=%', v; end if;
  select count(*) into n from public.work_logs where member = 'test-a2';
  if n <> 1 then raise exception 'FAIL t_github_id_cascade: logs=%', n; end if;

  -- t_cannot_set_is_admin
  perform pg_temp.as_user(ua);
  begin
    update public.members set is_admin = true where github_id = 'test-a2';
    raise exception 'FAIL t_cannot_set_is_admin: no error';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;

  -- t_blank_title_rejected
  begin
    insert into public.tasks (title, assignee) values ('   ', 'test-a2');
    raise exception 'FAIL t_blank_title_rejected: no error';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;

  -- t_key_roundtrip
  key_a := public.create_api_key('pc');
  if key_a not like 'slk\_%' then raise exception 'FAIL t_key_roundtrip: key format'; end if;
  perform pg_temp.as_anon();
  j := public.mylog_whoami(key_a);
  if j->>'github_id' <> 'test-a2' then raise exception 'FAIL t_key_roundtrip: whoami=%', j; end if;
  j := public.mylog_add_task(key_a, '키로 만든 일', null);
  perform pg_temp.as_owner();
  select assignee into v from public.tasks where id = (j->>'id')::bigint;
  if v is distinct from 'test-a2' then raise exception 'FAIL t_key_roundtrip: assignee=%', v; end if;
  select count(*) into n from public.api_keys where member = 'test-a2' and key_hash = key_a;
  if n <> 0 then raise exception 'FAIL t_key_roundtrip: raw key stored'; end if;

  -- t_mylog_cannot_touch_others
  perform pg_temp.as_anon();
  begin
    perform public.mylog_update_task(key_a, bt_id, '가로채기', null, null);
    raise exception 'FAIL t_mylog_cannot_touch_others: no error';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;

  -- t_revoked_key_rejected
  perform pg_temp.as_user(ua);
  select id into key_id from public.api_keys where member = 'test-a2' limit 1;
  perform public.revoke_api_key(key_id);
  perform pg_temp.as_anon();
  begin
    perform public.mylog_tasks(key_a);
    raise exception 'FAIL t_revoked_key_rejected: no error';
  exception when others then
    if sqlerrm like 'FAIL%' then raise; end if;
    if sqlerrm <> '키가 올바르지 않습니다' then raise exception 'FAIL t_revoked_key_rejected: msg=%', sqlerrm; end if;
  end;

  -- t_anon_cannot_write
  begin
    insert into public.tasks (title, assignee) values ('익명', 'test-b');
    raise exception 'FAIL t_anon_cannot_write: no error';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;

  -- t_admin_edits_others
  perform pg_temp.as_user(adm);
  update public.tasks set title = '관리자가 수정' where id = bt_id;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL t_admin_edits_others: rows=%', n; end if;
  -- (t_task_delete_blocked_by_others_logs 의 나머지) 관리자는 남의 기록이 붙은 할 일도 삭제
  delete from public.tasks where id = at_id;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL t_admin_deletes_task: rows=%', n; end if;

  -- t_leave_keeps_data
  perform pg_temp.as_user(ua);
  perform public.create_api_key('pc2');
  perform public.leave_team();
  perform pg_temp.as_owner();
  select count(*) into n from public.members where github_id = 'test-a2' and user_id is null and left_at is not null;
  if n <> 1 then raise exception 'FAIL t_leave_keeps_data: member row'; end if;
  select count(*) into n from public.tasks where assignee = 'test-a2';
  if n < 1 then raise exception 'FAIL t_leave_keeps_data: tasks gone'; end if;
  select count(*) into n from public.api_keys where member = 'test-a2' and revoked_at is null;
  if n <> 0 then raise exception 'FAIL t_leave_keeps_data: live keys=%', n; end if;
  perform pg_temp.as_user(ua);
  begin
    insert into public.tasks (title, assignee) values ('탈퇴 후', 'test-a2');
    raise exception 'FAIL t_leave_keeps_data: insert after leave';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;

  -- t_cannot_claim_left_row
  perform pg_temp.as_user(uc);
  begin
    perform public.register_member('test-a2', 'C', '개발');
    raise exception 'FAIL t_cannot_claim_left_row: no error';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;

  -- t_admin_deletes_left_member
  perform pg_temp.as_user(adm);
  delete from public.members where github_id = 'test-a2';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL t_admin_deletes_left_member: rows=%', n; end if;
  perform pg_temp.as_owner();
  select count(*) into n from public.tasks where assignee = 'test-a2';
  if n <> 0 then raise exception 'FAIL t_admin_deletes_left_member: tasks left=%', n; end if;

  raise exception 'ALL_TESTS_PASSED';
end $$;
