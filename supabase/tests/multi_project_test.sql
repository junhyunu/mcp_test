-- dayLine 여러 프로젝트 격리 테스트
-- (supabase/2026-12-02_multi_project_1_schema.sql → 2026-12-02_multi_project_2_keys.sql
--  → 2026-12-02_multi_project_4_counts.sql → 2026-12-03_multi_project_5_invite_fix.sql 적용 후 실행)
--
-- 전체가 DO 블록 하나라서, 성공해도 마지막에 일부러 예외를 던져 모든 변경을 되돌린다.
--   성공: ERROR  ALL_TESTS_PASSED
--   실패: ERROR  FAIL t_<테스트 이름>: <이유>
-- 테스트 계정 · 행은 남지 않는다. 초대 코드 값은 어디에도 찍지 않는다.
-- 키 테스트는 실제 키가 아닌 지어낸 글자를 쓰고, DB 에는 그 sha256 만 넣는다.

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

-- q 가 오류 없이 끝나면 실패. expect 를 주면 오류 문구까지 같아야 한다. (q 는 찍지 않는다: 코드가 들어갈 수 있다)
create or replace function pg_temp.must_fail(label text, q text, expect text default null) returns void
language plpgsql as $$
begin
  begin
    execute q;
  exception when others then
    if expect is not null and sqlerrm <> expect then
      raise exception 'FAIL %: msg=% (기대: %)', label, sqlerrm, expect;
    end if;
    return;
  end;
  raise exception 'FAIL %: no error', label;
end $$;

-- q(update/delete)가 한 줄이라도 건드리면 실패. 권한 오류로 끝나는 것은 통과
create or replace function pg_temp.must_touch_nothing(label text, q text) returns void
language plpgsql as $$
declare n bigint := 0;
begin
  begin
    execute q;
    get diagnostics n = row_count;
  exception when others then
    return;
  end;
  if n > 0 then raise exception 'FAIL %: rows=%', label, n; end if;
end $$;

do $$
declare
  ua constant uuid := '00000000-0000-4000-8000-0000000000a1';
  ub constant uuid := '00000000-0000-4000-8000-0000000000b1';
  uc constant uuid := '00000000-0000-4000-8000-0000000000c1';
  ud constant uuid := '00000000-0000-4000-8000-0000000000d1';
  ue constant uuid := '00000000-0000-4000-8000-0000000000e1';   -- 프로필 없는 계정 (t_invite_github_id_with_at_sign 에서 만든다)
  msg_not_mine  constant text := '없거나 내 프로젝트가 아닙니다';
  msg_admin     constant text := '관리자만 할 수 있습니다';
  msg_slug      constant text := '이미 쓰는 주소입니다';
  msg_link      constant text := '이 초대 링크는 더 이상 쓸 수 없습니다';
  msg_blocked   constant text := '관리자가 다시 초대해야 참여할 수 있습니다';
  msg_lastadmin constant text := '마지막 관리자는 나가거나 내려놓을 수 없습니다';
  msg_key       constant text := '키가 올바르지 않습니다';
  msg_own       constant text := '내 것이 아니거나 없는 항목입니다';
  msg_others    constant text := '다른 팀원의 작업 기록이 있어 관리자만 지울 수 있습니다';
  msg_id_chars  constant text := '깃허브 아이디에는 @ 나 공백을 쓸 수 없습니다';
  msg_id_long   constant text := '깃허브 아이디는 39자까지 쓸 수 있습니다';
  msg_id_taken  constant text := '이미 쓰는 아이디입니다';
  msg_name_long constant text := '이름은 40자까지 쓸 수 있습니다';
  -- 실제 키가 아니다. 테스트 안에서만 쓰는 지어낸 글자
  key_a constant text := 'test-made-up-key-a';
  key_b constant text := 'test-made-up-key-b';
  key_c constant text := 'test-made-up-key-c';
  -- 키 + 프로젝트를 받는 함수 11개. %1$L = 키, %2$L = slug, %3$s = 기록 id
  key_calls constant text[] := array[
    'select public.mylog_tasks(%1$L, %2$L)',
    'select public.mylog_logs(%1$L, %2$L)',
    'select public.mylog_add_task(%1$L, %2$L, ''침입'')',
    'select public.mylog_update_task(%1$L, %2$L, 1, ''침입'')',
    'select public.mylog_delete_task(%1$L, %2$L, 1)',
    'select public.mylog_log_work(%1$L, %2$L, 1, ''침입'')',
    'select public.mylog_update_log(%1$L, %2$L, %3$s, ''침입'')',
    'select public.mylog_delete_log(%1$L, %2$L, %3$s)',
    'select public.team_tasks(%1$L, %2$L)',
    'select public.team_members(%1$L, %2$L)',
    'select public.team_logs(%1$L, %2$L)'];
  ka bigint; kb bigint; code_k text; kl bigint; klc bigint; kno int; q text; s text;
  pa bigint; pb bigint;
  a1 bigint; a2 bigint; a3 bigint; b1 bigint; c1 bigint; c2 bigint; ab1 bigint;
  la bigint; lb bigint; lc bigint; la2 bigint; lc2 bigint;
  code_b text; code1 text; code2 text; code3 text; code4 text;
  inv_d bigint; inv_b bigint; inv_n bigint; inv_c bigint; inv_a bigint; inv_old bigint; inv_at bigint; inv_e bigint; inv_old_at bigint;
  tmp bigint;
  n int; n_t int; n_l int; n_m int;
  v text; tbl text; j jsonb; j2 jsonb;
begin
  perform pg_temp.as_owner();
  insert into auth.users (id, email, aud, role) values
    (ua, 'test-a@example.invalid', 'authenticated', 'authenticated'),
    (ub, 'test-b@example.invalid', 'authenticated', 'authenticated'),
    (uc, 'test-c@example.invalid', 'authenticated', 'authenticated'),
    (ud, 'test-d@example.invalid', 'authenticated', 'authenticated');

  -- ------------------------------------------------------------
  -- t_unregistered_cannot_create : 프로필 없는 계정은 프로젝트를 못 만든다
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ud);
  perform pg_temp.must_fail('t_unregistered_cannot_create',
    $q$select public.create_project('test-pd', 'D 프로젝트', null, '개발')$q$, '프로필을 먼저 등록해 주세요');
  perform pg_temp.as_owner();
  select count(*) into n from public.projects where slug = 'test-pd';
  if n <> 0 then raise exception 'FAIL t_unregistered_cannot_create: project rows=%', n; end if;

  -- 프로필 등록
  perform pg_temp.as_user(ua); perform public.register_member('test-a', 'A', '개발');
  perform pg_temp.as_user(ub); perform public.register_member('test-b', 'B', '디자인');
  perform pg_temp.as_user(uc); perform public.register_member('test-c', 'C', 'PO');
  perform pg_temp.as_user(ud); perform public.register_member('test-d', 'D', '마케팅');
  perform pg_temp.must_fail('setup register twice',
    $q$select public.register_member('test-d9', 'D', '개발')$q$);
  perform pg_temp.must_fail('setup register taken id',
    $q$select public.register_member('test-a', 'D', '개발')$q$);

  -- ------------------------------------------------------------
  -- t_create_project_makes_admin
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ua);
  v := public.create_project('test-pa', '프로젝트 A', '설명', '개발');
  if v <> 'test-pa' then raise exception 'FAIL t_create_project_makes_admin: returned %', v; end if;
  select count(*) into n from public.project_members
   where member = 'test-a' and is_admin and left_at is null and role = '개발';
  if n <> 1 then raise exception 'FAIL t_create_project_makes_admin: admin rows=%', n; end if;
  j := public.my_projects();
  if jsonb_array_length(j) <> 1 or j->0->>'slug' <> 'test-pa' or not (j->0->>'is_admin')::boolean
     or (j->0->>'member_count')::int <> 1 then
    raise exception 'FAIL t_create_project_makes_admin: my_projects=%', j;
  end if;
  if not (j->0 ?& array['slug','name','role','is_admin','member_count','total','done','my_open','my_due7','last_log_at','my_last_log_at']) then
    raise exception 'FAIL t_create_project_makes_admin: keys=%', j->0;
  end if;

  perform pg_temp.as_user(ub);
  perform public.create_project('test-pb', '프로젝트 B', null, null);   -- 직군은 기본 직군(디자인)
  perform pg_temp.as_owner();
  select id into pa from public.projects where slug = 'test-pa';
  select id into pb from public.projects where slug = 'test-pb';
  select role into v from public.project_members where project_id = pb and member = 'test-b';
  if v <> '디자인' then raise exception 'FAIL t_create_project_makes_admin: default role=%', v; end if;

  -- ------------------------------------------------------------
  -- t_slug_rules : 대문자 · 너무 짧음 · '-' 로 시작 · 31자 · 이미 있는 주소
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ua);
  foreach v in array array['AB', 'a', '-ab', repeat('a', 31), 'ABC', 'ab-', 'a_b'] loop
    perform pg_temp.must_fail('t_slug_rules (' || v || ')',
      format('select public.create_project(%L, %L, null, null)', v, '이름'));
  end loop;
  perform pg_temp.must_fail('t_slug_rules (내 것과 같은 주소)',
    $q$select public.create_project('test-pa', '이름', null, null)$q$, msg_slug);
  perform pg_temp.must_fail('t_slug_rules (남의 것과 같은 주소)',
    $q$select public.create_project('test-pb', '이름', null, null)$q$, msg_slug);

  -- ------------------------------------------------------------
  -- t_task_no_sequential : 프로젝트마다 1부터
  -- ------------------------------------------------------------
  insert into public.tasks (project_id, title, assignee) values (pa, 'A1', 'test-a') returning id, no into a1, n;
  if n <> 1 then raise exception 'FAIL t_task_no_sequential: first no=%', n; end if;
  insert into public.tasks (project_id, title, assignee) values (pa, 'A2', 'test-a') returning id, no into a2, n;
  if n <> 2 then raise exception 'FAIL t_task_no_sequential: second no=%', n; end if;
  insert into public.tasks (project_id, title, assignee) values (pa, 'A3', 'test-a') returning id, no into a3, n;
  if n <> 3 then raise exception 'FAIL t_task_no_sequential: third no=%', n; end if;
  -- 가장 큰 번호의 할 일을 지우고 다시 만들면 지운 번호가 아니라 새 번호를 받는다
  insert into public.tasks (project_id, title, assignee) values (pa, '지울 일', 'test-a') returning id, no into tmp, n;
  if n <> 4 then raise exception 'FAIL t_task_no_sequential: fourth no=%', n; end if;
  delete from public.tasks where id = tmp;
  insert into public.tasks (project_id, title, assignee) values (pa, '지운 뒤', 'test-a') returning id, no into tmp, n;
  if n <> 5 then raise exception 'FAIL t_task_no_sequential: number reused after delete, no=%', n; end if;
  delete from public.tasks where id = tmp;
  perform pg_temp.as_user(ub);
  insert into public.tasks (project_id, title, assignee) values (pb, 'B1', 'test-b') returning id, no into b1, n;
  if n <> 1 then raise exception 'FAIL t_task_no_sequential: other project no=%', n; end if;
  perform pg_temp.as_owner();
  select count(*) into n from pg_catalog.pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname = '_task_assign_no'
     and pg_get_functiondef(p.oid) ilike '%public.projects%for update%';
  if n <> 1 then raise exception 'FAIL t_task_no_sequential: no "for update" lock on projects'; end if;

  -- 기록 준비
  perform pg_temp.as_user(ua);
  insert into public.work_logs (project_id, task_id, member, note) values (pa, a1, 'test-a', 'A 기록')
  returning id into la;
  perform pg_temp.as_user(ub);
  insert into public.work_logs (project_id, task_id, member, note) values (pb, b1, 'test-b', 'B 기록')
  returning id into lb;

  -- ------------------------------------------------------------
  -- t_task_role_follows_project_role
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ua);
  select role into v from public.tasks where id = a1;
  if v <> '개발' then raise exception 'FAIL t_task_role_follows_project_role: role=%', v; end if;
  perform public.set_my_role('test-pa', '디자인');
  select role into v from public.tasks where id = a1;
  if v <> '디자인' then raise exception 'FAIL t_task_role_follows_project_role: after set_my_role=%', v; end if;
  select role into v from public.members where github_id = 'test-a';
  if v <> '개발' then raise exception 'FAIL t_task_role_follows_project_role: default role changed to %', v; end if;
  perform pg_temp.must_fail('t_task_role_follows_project_role (없는 직군)',
    $q$select public.set_my_role('test-pa', '영업')$q$);

  -- ------------------------------------------------------------
  -- t_log_project_must_match_task : 내 프로젝트 번호 + 남의 프로젝트 할 일
  -- ------------------------------------------------------------
  perform pg_temp.must_fail('t_log_project_must_match_task',
    format('insert into public.work_logs (project_id, task_id, member, note) values (%s, %s, %L, %L)',
           pa, b1, 'test-a', '엇갈린 기록'));
  perform pg_temp.as_owner();
  select count(*) into n from public.work_logs where task_id = b1 and project_id <> pb;
  if n <> 0 then raise exception 'FAIL t_log_project_must_match_task: mismatched rows=%', n; end if;

  -- B 프로젝트에 링크 · 초대도 만들어 둔다 (A 에게 안 보여야 하는 것)
  perform pg_temp.as_user(ub);
  code_b := public.create_invite_link('test-pb', 7);
  perform public.invite_member('test-pb', 'test-someone-zz');

  -- ------------------------------------------------------------
  -- t_other_project_invisible : A 에게는 test-pa 것만 보인다 (test-pb 도, 옮겨 온 dayline 도 안 보인다)
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ua);
  select count(*) into n from public.projects where id <> pa;
  if n <> 0 then raise exception 'FAIL t_other_project_invisible: projects=%', n; end if;
  select count(*) into n from public.project_members where project_id <> pa;
  if n <> 0 then raise exception 'FAIL t_other_project_invisible: project_members=%', n; end if;
  select count(*) into n from public.tasks where project_id <> pa;
  if n <> 0 then raise exception 'FAIL t_other_project_invisible: tasks=%', n; end if;
  select count(*) into n from public.work_logs where project_id <> pa;
  if n <> 0 then raise exception 'FAIL t_other_project_invisible: work_logs=%', n; end if;
  select count(*) into n from public.invite_links where project_id <> pa;
  if n <> 0 then raise exception 'FAIL t_other_project_invisible: invite_links=%', n; end if;
  select count(*) into n from public.invitations where project_id <> pa;
  if n <> 0 then raise exception 'FAIL t_other_project_invisible: invitations=%', n; end if;
  -- 내 것은 보인다(테스트가 "전부 0행"으로 통과하지 않게)
  select count(*) into n from public.tasks where project_id = pa;
  if n <> 3 then raise exception 'FAIL t_other_project_invisible: own tasks=%', n; end if;

  -- ------------------------------------------------------------
  -- t_other_project_unwritable
  -- ------------------------------------------------------------
  perform pg_temp.must_fail('t_other_project_unwritable (task insert as me)',
    format('insert into public.tasks (project_id, title, assignee) values (%s, %L, %L)', pb, '침입', 'test-a'));
  perform pg_temp.must_fail('t_other_project_unwritable (task insert as owner)',
    format('insert into public.tasks (project_id, title, assignee) values (%s, %L, %L)', pb, '침입', 'test-b'));
  perform pg_temp.must_fail('t_other_project_unwritable (log insert)',
    format('insert into public.work_logs (project_id, task_id, member, note) values (%s, %s, %L, %L)',
           pb, b1, 'test-a', '침입'));
  perform pg_temp.must_touch_nothing('t_other_project_unwritable (task update)',
    format('update public.tasks set title = %L where id = %s', '가로채기', b1));
  perform pg_temp.must_touch_nothing('t_other_project_unwritable (task delete)',
    format('delete from public.tasks where id = %s', b1));
  perform pg_temp.must_touch_nothing('t_other_project_unwritable (log update)',
    format('update public.work_logs set note = %L where id = %s', '가로채기', lb));
  perform pg_temp.must_touch_nothing('t_other_project_unwritable (log delete)',
    format('delete from public.work_logs where id = %s', lb));
  perform pg_temp.must_touch_nothing('t_other_project_unwritable (project update)',
    format('update public.projects set name = %L where id = %s', '가로채기', pb));
  perform pg_temp.must_fail('t_other_project_unwritable (move my task)',
    format('update public.tasks set project_id = %s where id = %s', pb, a1));
  -- 없는 프로젝트와 남의 프로젝트는 같은 오류
  perform pg_temp.must_fail('t_other_project_unwritable (delete_project)',
    $q$select public.delete_project('test-pb')$q$, msg_not_mine);
  perform pg_temp.must_fail('t_other_project_unwritable (delete_project, 없는 프로젝트)',
    $q$select public.delete_project('test-no-such')$q$, msg_not_mine);
  perform pg_temp.must_fail('t_other_project_unwritable (set_my_role)',
    $q$select public.set_my_role('test-pb', '개발')$q$, msg_not_mine);
  perform pg_temp.must_fail('t_other_project_unwritable (invite_member)',
    $q$select public.invite_member('test-pb', 'test-c')$q$, msg_not_mine);
  perform pg_temp.must_fail('t_other_project_unwritable (create_invite_link)',
    $q$select public.create_invite_link('test-pb', 7)$q$, msg_not_mine);
  perform pg_temp.must_fail('t_other_project_unwritable (remove_member)',
    $q$select public.remove_member('test-pb', 'test-b', true)$q$, msg_not_mine);
  perform pg_temp.as_owner();
  select count(*) into n from public.tasks where id = b1 and title = 'B1' and project_id = pb;
  if n <> 1 then raise exception 'FAIL t_other_project_unwritable: B task changed'; end if;
  select count(*) into n from public.work_logs where id = lb and note = 'B 기록';
  if n <> 1 then raise exception 'FAIL t_other_project_unwritable: B log changed'; end if;

  -- ------------------------------------------------------------
  -- t_anon_sees_nothing : 0행이거나 권한 오류
  -- ------------------------------------------------------------
  perform pg_temp.as_anon();
  foreach tbl in array array['projects', 'project_members', 'tasks', 'work_logs', 'invite_links',
                             'invitations', 'members', 'api_keys'] loop
    begin
      execute format('select count(*) from public.%I', tbl) into n;
      if n <> 0 then raise exception 'FAIL t_anon_sees_nothing: % rows=%', tbl, n; end if;
    exception when others then
      if sqlerrm like 'FAIL%' then raise; end if;
    end;
  end loop;
  perform pg_temp.must_fail('t_anon_sees_nothing (my_projects)', $q$select public.my_projects()$q$);
  perform pg_temp.must_fail('t_anon_sees_nothing (peek_invite_link)',
    format('select public.peek_invite_link(%L)', code_b));

  -- ------------------------------------------------------------
  -- t_link_join : 링크로 C 가 test-pa 참여
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ua);
  code1 := public.create_invite_link('test-pa', 7);
  if char_length(code1) < 24 or code1 !~ '^[A-Za-z0-9_-]+$' then
    raise exception 'FAIL t_link_join: code is short or not url-safe (length=%)', char_length(code1);
  end if;
  perform pg_temp.must_fail('t_link_join (기간은 1 · 7 · 30 만)',
    $q$select public.create_invite_link('test-pa', 3)$q$);
  select count(*) into n from public.invite_links where project_id = pa and revoked_at is null;
  if n <> 1 then raise exception 'FAIL t_link_join: admin sees live links=%', n; end if;

  perform pg_temp.as_user(uc);
  j := public.peek_invite_link(code1);
  if not (j->>'valid')::boolean or j->>'slug' <> 'test-pa' or j->>'project_name' <> '프로젝트 A'
     or (j->>'member_count')::int <> 1 or (j->>'already_member')::boolean or (j->>'blocked')::boolean then
    raise exception 'FAIL t_link_join: peek=%', j;
  end if;
  v := public.join_by_link(code1, null);
  if v <> 'test-pa' then raise exception 'FAIL t_link_join: returned %', v; end if;
  perform pg_temp.as_owner();
  select count(*) into n from public.project_members
   where project_id = pa and member = 'test-c' and not is_admin and left_at is null and role = 'PO';
  if n <> 1 then raise exception 'FAIL t_link_join: member rows=%', n; end if;
  select uses into n from public.invite_links where code = code1;
  if n <> 1 then raise exception 'FAIL t_link_join: uses=%', n; end if;

  -- ------------------------------------------------------------
  -- t_join_twice_is_idempotent
  -- ------------------------------------------------------------
  perform pg_temp.as_user(uc);
  v := public.join_by_link(code1, '개발');
  if v <> 'test-pa' then raise exception 'FAIL t_join_twice_is_idempotent: returned %', v; end if;
  j := public.peek_invite_link(code1);
  if not (j->>'already_member')::boolean then raise exception 'FAIL t_join_twice_is_idempotent: peek=%', j; end if;
  perform pg_temp.as_owner();
  select count(*) into n from public.project_members where project_id = pa and member = 'test-c';
  if n <> 1 then raise exception 'FAIL t_join_twice_is_idempotent: member rows=%', n; end if;
  select uses into n from public.invite_links where code = code1;
  if n <> 1 then raise exception 'FAIL t_join_twice_is_idempotent: uses=%', n; end if;

  -- ------------------------------------------------------------
  -- t_member_cannot_invite : 일반 팀원 C
  -- ------------------------------------------------------------
  perform pg_temp.as_user(uc);
  perform pg_temp.must_fail('t_member_cannot_invite (create_invite_link)',
    $q$select public.create_invite_link('test-pa', 7)$q$, msg_admin);
  perform pg_temp.must_fail('t_member_cannot_invite (revoke_invite_link)',
    $q$select public.revoke_invite_link('test-pa')$q$, msg_admin);
  perform pg_temp.must_fail('t_member_cannot_invite (invite_member)',
    $q$select public.invite_member('test-pa', 'test-d')$q$, msg_admin);
  perform pg_temp.must_fail('t_member_cannot_invite (remove_member)',
    $q$select public.remove_member('test-pa', 'test-a', false)$q$, msg_admin);
  perform pg_temp.must_fail('t_member_cannot_invite (remove_member_preview)',
    $q$select public.remove_member_preview('test-pa', 'test-a')$q$, msg_admin);
  perform pg_temp.must_fail('t_member_cannot_invite (set_member_admin)',
    $q$select public.set_member_admin('test-pa', 'test-c', true)$q$, msg_admin);
  perform pg_temp.must_fail('t_member_cannot_invite (delete_project)',
    $q$select public.delete_project('test-pa')$q$, msg_admin);
  select count(*) into n from public.invite_links;
  if n <> 0 then raise exception 'FAIL t_member_cannot_invite: invite_links visible=%', n; end if;
  perform pg_temp.must_touch_nothing('t_member_cannot_invite (project update)',
    format('update public.projects set name = %L where id = %s', '가로채기', pa));
  perform pg_temp.must_touch_nothing('t_member_cannot_invite (others task update)',
    format('update public.tasks set title = %L where id = %s', '가로채기', a1));
  perform pg_temp.must_fail('t_member_cannot_invite (direct project_members write)',
    format('update public.project_members set is_admin = true where project_id = %s', pa));

  -- ------------------------------------------------------------
  -- t_new_link_revokes_old
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ua);
  code2 := public.create_invite_link('test-pa', 1);
  if code2 = code1 then raise exception 'FAIL t_new_link_revokes_old: same code issued twice'; end if;
  perform pg_temp.as_user(ud);
  perform pg_temp.must_fail('t_new_link_revokes_old',
    format('select public.join_by_link(%L, null)', code1), msg_link);
  perform pg_temp.as_owner();
  select count(*) into n from public.project_members where project_id = pa and member = 'test-d';
  if n <> 0 then raise exception 'FAIL t_new_link_revokes_old: D joined'; end if;
  select count(*) into n from public.invite_links where project_id = pa and revoked_at is null;
  if n <> 1 then raise exception 'FAIL t_new_link_revokes_old: live links=%', n; end if;

  -- ------------------------------------------------------------
  -- t_link_expired_or_revoked : 폐기 · 없는 코드 · 만료
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ud);
  j := public.peek_invite_link(code1);                       -- 폐기된 코드
  if (j->>'valid')::boolean or j->>'slug' is not null or j->>'project_name' is not null then
    raise exception 'FAIL t_link_expired_or_revoked: revoked peek=%', j;
  end if;
  j := public.peek_invite_link('test-no-such-code');         -- 없는 코드
  if (j->>'valid')::boolean then raise exception 'FAIL t_link_expired_or_revoked: unknown peek=%', j; end if;
  perform pg_temp.must_fail('t_link_expired_or_revoked (없는 코드)',
    $q$select public.join_by_link('test-no-such-code', null)$q$, msg_link);
  perform pg_temp.as_owner();
  update public.invite_links set expires_at = now() - interval '1 minute' where code = code2;
  perform pg_temp.as_user(ud);
  j := public.peek_invite_link(code2);                       -- 만료된 코드
  if (j->>'valid')::boolean then raise exception 'FAIL t_link_expired_or_revoked: expired peek=%', j; end if;
  perform pg_temp.must_fail('t_link_expired_or_revoked (만료)',
    format('select public.join_by_link(%L, null)', code2), msg_link);
  perform pg_temp.as_user(ua);
  code3 := public.create_invite_link('test-pa', 30);
  perform public.revoke_invite_link('test-pa');
  perform pg_temp.as_user(ud);
  j := public.peek_invite_link(code3);                       -- 방금 폐기한 코드
  if (j->>'valid')::boolean then raise exception 'FAIL t_link_expired_or_revoked: revoked peek=%', j; end if;
  perform pg_temp.must_fail('t_link_expired_or_revoked (폐기)',
    format('select public.join_by_link(%L, null)', code3), msg_link);
  perform pg_temp.as_owner();
  select count(*) into n from public.project_members where project_id = pa and member = 'test-d';
  if n <> 0 then raise exception 'FAIL t_link_expired_or_revoked: D joined'; end if;
  -- 뒤 테스트가 쓸 살아 있는 링크
  perform pg_temp.as_user(ua);
  code4 := public.create_invite_link('test-pa', 7);

  -- ------------------------------------------------------------
  -- t_github_invite_binds_account : 초대는 아이디가 아니라 계정에 붙는다
  -- ------------------------------------------------------------
  perform public.invite_member('test-pa', ' Test-D ');
  perform pg_temp.as_owner();
  select id into inv_d from public.invitations
   where project_id = pa and invitee = 'test-d' and invitee_kind = 'github'
     and invitee_user = ud and status = '대기' and invited_by = 'test-a';
  if inv_d is null then raise exception 'FAIL t_github_invite_binds_account: invitation row not bound to D'; end if;
  -- 관리자는 초대가 어느 계정에 묶였는지(= 그 아이디가 가입한 계정인지) 읽지 못한다. 다른 칸은 읽는다
  perform pg_temp.as_user(ua);
  begin
    perform i.invitee_user from public.invitations i where i.id = inv_d;
    raise exception 'FAIL t_github_invite_binds_account: admin can read invitations.invitee_user';
  exception when insufficient_privilege then null;
  end;
  begin
    perform i.* from public.invitations i where i.id = inv_d;
    raise exception 'FAIL t_github_invite_binds_account: admin can read invitations.* (invitee_user 포함)';
  exception when insufficient_privilege then null;
  end;
  select count(*) into n from public.invitations i
   where i.id = inv_d and i.project_id = pa and i.invitee = 'test-d' and i.invitee_kind = 'github'
     and i.invited_by = 'test-a' and i.status = '대기' and i.created_at is not null and i.answered_at is null;
  if n <> 1 then raise exception 'FAIL t_github_invite_binds_account: admin cannot read the other columns, rows=%', n; end if;
  perform pg_temp.as_user(ud);
  j := public.my_invitations();
  if jsonb_array_length(j) <> 1 or (j->0->>'id')::bigint <> inv_d or j->0->>'project_name' <> '프로젝트 A'
     or j->0->>'invited_by_name' <> 'A' or j->0->>'created_at' is null then
    raise exception 'FAIL t_github_invite_binds_account: my_invitations=%', j;
  end if;
  update public.members set github_id = 'test-d2' where github_id = 'test-d';   -- D 가 아이디를 바꾼다
  perform pg_temp.as_user(ub);
  update public.members set github_id = 'test-d' where github_id = 'test-b';    -- B 가 그 아이디를 가져간다
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL t_github_invite_binds_account: B rename rows=%', n; end if;
  if jsonb_array_length(public.my_invitations()) <> 0 then
    raise exception 'FAIL t_github_invite_binds_account: B (now test-d) sees the invitation';
  end if;
  perform pg_temp.as_user(ud);
  if jsonb_array_length(public.my_invitations()) <> 1 then
    raise exception 'FAIL t_github_invite_binds_account: D (now test-d2) lost the invitation';
  end if;
  perform pg_temp.as_user(ub);
  update public.members set github_id = 'test-b' where github_id = 'test-d';    -- 뒤 테스트를 위해 되돌린다
  perform pg_temp.as_owner();
  select count(*) into n from public.tasks where id = b1 and assignee = 'test-b';
  if n <> 1 then raise exception 'FAIL t_github_invite_binds_account: B task lost its assignee on rename'; end if;

  -- ------------------------------------------------------------
  -- t_github_invite_unknown_same_response : 없는 아이디도 오류 없이, 받을 사람 없는 줄만 남는다
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ua);
  perform public.invite_member('test-pa', 'test-nobody-zz');
  perform public.invite_member('test-pa', 'test-nobody-zz');   -- 다시 보내도 오류 없이 한 줄
  perform pg_temp.as_owner();                                  -- invitee_user 칸은 관리자도 읽지 못한다
  select count(*), max(id) into n, inv_n from public.invitations
   where project_id = pa and invitee = 'test-nobody-zz' and invitee_kind = 'github'
     and invitee_user is null and status = '대기';
  if n <> 1 then raise exception 'FAIL t_github_invite_unknown_same_response: rows=%', n; end if;
  perform pg_temp.as_user(ud);
  update public.members set github_id = 'test-nobody-zz' where github_id = 'test-d2';   -- D 가 그 아이디를 쓰기 시작
  if jsonb_array_length(public.my_invitations()) <> 1 then
    raise exception 'FAIL t_github_invite_unknown_same_response: taking the id alone delivered the invitation';
  end if;
  perform pg_temp.as_user(ua);
  perform public.invite_member('test-pa', 'Test-Nobody-ZZ');                           -- 다시 보낸다
  perform pg_temp.as_owner();
  select count(*) into n from public.invitations where project_id = pa and invitee = 'test-nobody-zz';
  if n <> 1 then raise exception 'FAIL t_github_invite_unknown_same_response: rows after re-invite=%', n; end if;
  select count(*) into n from public.invitations where id = inv_n and status = '대기' and invitee_user = ud;
  if n <> 1 then raise exception 'FAIL t_github_invite_unknown_same_response: re-invite did not bind the account'; end if;
  perform pg_temp.as_user(ud);
  if jsonb_array_length(public.my_invitations()) <> 2 then
    raise exception 'FAIL t_github_invite_unknown_same_response: D does not see the rebound invitation';
  end if;
  update public.members set github_id = 'test-d2' where github_id = 'test-nobody-zz';   -- 뒤 테스트를 위해 되돌린다

  -- ------------------------------------------------------------
  -- t_cannot_answer_others_invitation
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ub);
  perform pg_temp.must_fail('t_cannot_answer_others_invitation (accept)',
    format('select public.answer_invitation(%s, true, null)', inv_d));
  perform pg_temp.must_fail('t_cannot_answer_others_invitation (decline)',
    format('select public.answer_invitation(%s, false, null)', inv_d));
  perform pg_temp.must_fail('t_cannot_answer_others_invitation (cancel)',
    format('select public.cancel_invitation(%s)', inv_d), msg_not_mine);
  select count(*) into n from public.invitations where id = inv_d;
  if n <> 0 then raise exception 'FAIL t_cannot_answer_others_invitation: B can read it'; end if;
  perform pg_temp.as_user(ud);
  select count(*) into n from public.invitations where id = inv_d;
  if n <> 1 then raise exception 'FAIL t_cannot_answer_others_invitation: invitee cannot read own invitation'; end if;
  perform pg_temp.as_owner();
  select count(*) into n from public.invitations where id = inv_d and status = '대기' and answered_at is null;
  if n <> 1 then raise exception 'FAIL t_cannot_answer_others_invitation: invitation changed'; end if;
  select count(*) into n from public.project_members where project_id = pa and member = 'test-b';
  if n <> 0 then raise exception 'FAIL t_cannot_answer_others_invitation: B joined'; end if;

  -- ------------------------------------------------------------
  -- t_email_invite_matches_verified_email : 확인된 이메일만
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ua);
  perform public.invite_member('test-pa', 'Test-B@Example.invalid');
  perform pg_temp.as_owner();
  select id into inv_b from public.invitations
   where project_id = pa and invitee = 'test-b@example.invalid' and invitee_kind = 'email'
     and invitee_user is null and status = '대기';
  if inv_b is null then raise exception 'FAIL t_email_invite_matches_verified_email: invitation row'; end if;
  perform pg_temp.as_user(ub);
  if jsonb_array_length(public.my_invitations()) <> 0 then
    raise exception 'FAIL t_email_invite_matches_verified_email: unverified email sees the invitation';
  end if;
  perform pg_temp.must_fail('t_email_invite_matches_verified_email (unverified accept)',
    format('select public.answer_invitation(%s, true, null)', inv_b));
  perform pg_temp.as_owner();
  update auth.users set email_confirmed_at = now() where id = ub;   -- 테스트 계정만. 끝에서 되돌려진다
  perform pg_temp.as_user(ub);
  j := public.my_invitations();
  if jsonb_array_length(j) <> 1 or (j->0->>'id')::bigint <> inv_b then
    raise exception 'FAIL t_email_invite_matches_verified_email: verified email my_invitations=%', j;
  end if;
  perform pg_temp.as_user(uc);
  if jsonb_array_length(public.my_invitations()) <> 0 then
    raise exception 'FAIL t_email_invite_matches_verified_email: another account sees it';
  end if;

  -- ------------------------------------------------------------
  -- t_profile_visible_only_to_teammates (앞 절반) : 아직 같은 프로젝트가 아니다
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ua);
  select count(*) into n from public.members where github_id = 'test-b';
  if n <> 0 then raise exception 'FAIL t_profile_visible_only_to_teammates: B visible before joining'; end if;
  select count(*) into n from public.members where github_id in ('test-a', 'test-c');
  if n <> 2 then raise exception 'FAIL t_profile_visible_only_to_teammates: self + teammate rows=%', n; end if;

  -- ------------------------------------------------------------
  -- t_accept_joins_decline_does_not
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ud);
  v := public.answer_invitation(inv_d, false, null);
  if v is not null then raise exception 'FAIL t_accept_joins_decline_does_not: decline returned %', v; end if;
  perform pg_temp.as_user(ub);
  v := public.answer_invitation(inv_b, true, null);
  if v is distinct from 'test-pa' then raise exception 'FAIL t_accept_joins_decline_does_not: accept returned %', v; end if;
  perform pg_temp.must_fail('t_accept_joins_decline_does_not (answer twice)',
    format('select public.answer_invitation(%s, true, null)', inv_b));
  perform pg_temp.as_owner();
  select count(*) into n from public.invitations where id = inv_d and status = '거절' and answered_at is not null;
  if n <> 1 then raise exception 'FAIL t_accept_joins_decline_does_not: declined row'; end if;
  select count(*) into n from public.project_members where project_id = pa and member in ('test-d', 'test-d2');
  if n <> 0 then raise exception 'FAIL t_accept_joins_decline_does_not: D joined after declining'; end if;
  select count(*) into n from public.invitations where id = inv_b and status = '수락' and answered_at is not null;
  if n <> 1 then raise exception 'FAIL t_accept_joins_decline_does_not: accepted row'; end if;
  select count(*) into n from public.project_members
   where project_id = pa and member = 'test-b' and not is_admin and left_at is null and role = '디자인';
  if n <> 1 then raise exception 'FAIL t_accept_joins_decline_does_not: B member rows=%', n; end if;

  -- t_my_projects_log_times : last_log_at 은 팀 전체, my_last_log_at 은 내 것. 내가 기록한 프로젝트가 먼저
  --   B 는 test-pb 에만 기록했고, test-pa 에는 A 의 기록만 있다
  perform pg_temp.as_user(ub);
  j := public.my_projects();
  if jsonb_array_length(j) <> 2
     or j->0->>'slug' <> 'test-pb' or j->0->>'my_last_log_at' is null or j->0->>'last_log_at' is null
     or j->1->>'slug' <> 'test-pa' or j->1->>'my_last_log_at' is not null or j->1->>'last_log_at' is null then
    raise exception 'FAIL t_my_projects_log_times: my_projects=%', j;
  end if;

  -- t_profile_visible_only_to_teammates (뒤 절반) : B 가 들어오자 보인다. D 는 여전히 안 보인다
  perform pg_temp.as_user(ua);
  select count(*) into n from public.members where github_id = 'test-b';
  if n <> 1 then raise exception 'FAIL t_profile_visible_only_to_teammates: B not visible after joining'; end if;
  select count(*) into n from public.members where github_id = 'test-d2';
  if n <> 0 then raise exception 'FAIL t_profile_visible_only_to_teammates: D visible'; end if;

  -- 초대 취소: 일반 팀원은 못 하고 관리자는 한다
  perform pg_temp.as_user(uc);
  perform pg_temp.must_fail('t_member_cannot_invite (cancel_invitation)',
    format('select public.cancel_invitation(%s)', inv_n), msg_admin);
  perform pg_temp.as_user(ua);
  perform public.cancel_invitation(inv_n);
  perform pg_temp.as_owner();
  select count(*) into n from public.invitations where id = inv_n and status = '취소';
  if n <> 1 then raise exception 'FAIL cancel_invitation: status not 취소'; end if;

  -- ------------------------------------------------------------
  -- t_leave_keeps_data_and_hides_project
  -- ------------------------------------------------------------
  perform pg_temp.as_user(uc);
  insert into public.tasks (project_id, title, assignee) values (pa, 'C1', 'test-c') returning id, no into c1, n;
  if n <> 6 then raise exception 'FAIL t_task_no_sequential: no after two deleted numbers=%', n; end if;
  insert into public.work_logs (project_id, task_id, member, note) values (pa, c1, 'test-c', 'C 기록')
  returning id into lc;
  perform public.leave_project('test-pa');
  perform pg_temp.as_owner();
  select count(*) into n from public.tasks where id = c1 and assignee = 'test-c';
  if n <> 1 then raise exception 'FAIL t_leave_keeps_data_and_hides_project: task gone'; end if;
  select count(*) into n from public.work_logs where id = lc and member = 'test-c';
  if n <> 1 then raise exception 'FAIL t_leave_keeps_data_and_hides_project: log gone'; end if;
  select count(*) into n from public.project_members
   where project_id = pa and member = 'test-c' and left_at is not null and not removed;
  if n <> 1 then raise exception 'FAIL t_leave_keeps_data_and_hides_project: member row'; end if;
  perform pg_temp.as_user(uc);
  if jsonb_array_length(public.my_projects()) <> 0 then
    raise exception 'FAIL t_leave_keeps_data_and_hides_project: my_projects still lists it';
  end if;
  select (select count(*) from public.projects) + (select count(*) from public.project_members)
       + (select count(*) from public.tasks) + (select count(*) from public.work_logs) into n;
  if n <> 0 then raise exception 'FAIL t_leave_keeps_data_and_hides_project: visible rows after leaving=%', n; end if;
  perform pg_temp.must_fail('t_leave_keeps_data_and_hides_project (insert after leaving)',
    format('insert into public.tasks (project_id, title, assignee) values (%s, %L, %L)', pa, '나간 뒤', 'test-c'));
  perform pg_temp.must_touch_nothing('t_leave_keeps_data_and_hides_project (update after leaving)',
    format('update public.tasks set title = %L where id = %s', '나간 뒤', c1));
  perform pg_temp.must_fail('t_leave_keeps_data_and_hides_project (function after leaving)',
    $q$select public.set_my_role('test-pa', '개발')$q$, msg_not_mine);
  -- 스스로 나간 사람은 링크로 다시 들어오고, 이전 것이 다시 보인다
  j := public.peek_invite_link(code4);
  if not (j->>'valid')::boolean or (j->>'already_member')::boolean or (j->>'blocked')::boolean then
    raise exception 'FAIL t_leave_keeps_data_and_hides_project: peek after leaving=%', j;
  end if;
  v := public.join_by_link(code4, null);
  if v <> 'test-pa' then raise exception 'FAIL t_leave_keeps_data_and_hides_project: rejoin returned %', v; end if;
  select count(*) into n from public.tasks where id = c1 and assignee = 'test-c';
  if n <> 1 then raise exception 'FAIL t_leave_keeps_data_and_hides_project: task not visible after rejoin'; end if;
  select count(*) into n from public.work_logs where id = lc;
  if n <> 1 then raise exception 'FAIL t_leave_keeps_data_and_hides_project: log not visible after rejoin'; end if;
  perform pg_temp.as_owner();
  select uses into n from public.invite_links where code = code4;
  if n <> 1 then raise exception 'FAIL t_leave_keeps_data_and_hides_project: uses after rejoin=%', n; end if;
  select count(*) into n from public.project_members where project_id = pa and member = 'test-c' and left_at is null;
  if n <> 1 then raise exception 'FAIL t_leave_keeps_data_and_hides_project: member row after rejoin'; end if;

  -- ------------------------------------------------------------
  -- t_admin_sets_member_role : 관리자는 남의 직군을 바꾸고, 일반 팀원은 못 바꾼다. 할 일 직군이 따라간다
  -- ------------------------------------------------------------
  perform pg_temp.as_user(uc);
  perform pg_temp.must_fail('t_admin_sets_member_role (plain member)',
    $q$select public.set_member_role('test-pa', 'test-a', 'PO')$q$, msg_admin);
  perform pg_temp.must_fail('t_admin_sets_member_role (plain member, own row)',
    $q$select public.set_member_role('test-pa', 'test-c', '개발')$q$, msg_admin);
  perform pg_temp.as_user(ua);
  perform pg_temp.must_fail('t_admin_sets_member_role (없는 직군)',
    $q$select public.set_member_role('test-pa', 'test-c', '영업')$q$);
  perform pg_temp.must_fail('t_admin_sets_member_role (팀원이 아닌 사람)',
    $q$select public.set_member_role('test-pa', 'test-d2', '개발')$q$);
  perform pg_temp.must_fail('t_admin_sets_member_role (남의 프로젝트)',
    $q$select public.set_member_role('test-pb', 'test-b', '개발')$q$, msg_not_mine);
  select role into v from public.tasks where id = c1;
  if v <> 'PO' then raise exception 'FAIL t_admin_sets_member_role: task role before=%', v; end if;
  perform public.set_member_role('test-pa', 'test-c', '마케팅');
  perform pg_temp.as_owner();
  select role into v from public.project_members where project_id = pa and member = 'test-c';
  if v <> '마케팅' then raise exception 'FAIL t_admin_sets_member_role: member role=%', v; end if;
  select role into v from public.tasks where id = c1;
  if v <> '마케팅' then raise exception 'FAIL t_admin_sets_member_role: task role=%', v; end if;
  select role into v from public.members where github_id = 'test-c';
  if v <> 'PO' then raise exception 'FAIL t_admin_sets_member_role: default role changed to %', v; end if;

  -- ------------------------------------------------------------
  -- t_last_admin_cannot_leave
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ua);
  perform pg_temp.must_fail('t_last_admin_cannot_leave (leave)',
    $q$select public.leave_project('test-pa')$q$, msg_lastadmin);
  perform pg_temp.must_fail('t_last_admin_cannot_leave (step down)',
    $q$select public.set_member_admin('test-pa', 'test-a', false)$q$, msg_lastadmin);
  perform public.set_member_admin('test-pa', 'test-b', true);
  perform public.set_member_admin('test-pa', 'test-a', false);       -- 다른 관리자가 있으면 내려놓을 수 있다
  perform pg_temp.must_fail('t_last_admin_cannot_leave (stepped down admin has no admin rights)',
    $q$select public.create_invite_link('test-pa', 7)$q$, msg_admin);
  perform pg_temp.as_user(ub);
  perform pg_temp.must_fail('t_last_admin_cannot_leave (B is now the last admin)',
    $q$select public.leave_project('test-pa')$q$, msg_lastadmin);
  perform public.set_member_admin('test-pa', 'test-a', true);
  perform public.leave_project('test-pa');                           -- 다른 관리자가 있으면 나갈 수 있다
  perform pg_temp.as_owner();
  select count(*) into n from public.project_members
   where project_id = pa and member = 'test-b' and left_at is not null and not is_admin;
  if n <> 1 then raise exception 'FAIL t_last_admin_cannot_leave: B row after leaving'; end if;
  select count(*) into n from public.project_members
   where project_id = pa and is_admin and left_at is null and member = 'test-a';
  if n <> 1 then raise exception 'FAIL t_last_admin_cannot_leave: A is not the remaining admin'; end if;
  -- 위에서 링크를 다시 만들지 않았으므로 code4 는 그대로 살아 있어야 한다
  select count(*) into n from public.invite_links where code = code4 and revoked_at is null;
  if n <> 1 then raise exception 'FAIL t_last_admin_cannot_leave: live link was revoked by a failed call'; end if;

  -- ------------------------------------------------------------
  -- t_removed_cannot_rejoin_by_link : 내보낸 사람은 링크로 못 돌아온다
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ua);
  perform pg_temp.must_fail('t_removed_cannot_rejoin_by_link (remove myself)',
    $q$select public.remove_member('test-pa', 'test-a', false)$q$);
  -- 내보내기 전에 C 에게 가 있던 대기 중 초대(이메일). C 의 이메일은 확인된 상태로 만든다
  perform public.invite_member('test-pa', 'test-c@example.invalid');
  perform pg_temp.as_owner();
  update auth.users set email_confirmed_at = now() where id = uc;   -- 테스트 계정만. 끝에서 되돌려진다
  select id into inv_old from public.invitations
   where project_id = pa and invitee = 'test-c@example.invalid' and invitee_kind = 'email' and status = '대기';
  if inv_old is null then raise exception 'FAIL t_removed_cannot_rejoin_by_link: pending invitation row'; end if;
  perform pg_temp.as_user(uc);
  select count(*) into n from jsonb_array_elements(public.my_invitations()) e where (e->>'id')::bigint = inv_old;
  if n <> 1 then raise exception 'FAIL t_removed_cannot_rejoin_by_link: pending invitation not visible before removal'; end if;
  perform pg_temp.as_user(ua);
  j := public.remove_member('test-pa', 'test-c', false);             -- 기록은 남기기
  -- 논의 2 파일(2026-12-03_discussions_2_keys.sql)이 더한 표 · 댓글 칸은 discussions_test 가 본다
  if j - array['deleted_votes', 'deleted_comments'] <> '{"deleted_tasks": 0, "deleted_logs": 0, "unassigned_tasks": 0}'::jsonb then
    raise exception 'FAIL t_removed_cannot_rejoin_by_link: keep-data result=%', j;
  end if;
  perform pg_temp.as_owner();
  select count(*) into n from public.project_members
   where project_id = pa and member = 'test-c' and removed and left_at is not null;
  if n <> 1 then raise exception 'FAIL t_removed_cannot_rejoin_by_link: member row not marked removed'; end if;
  select (select count(*) from public.tasks where id = c1 and assignee = 'test-c')
       + (select count(*) from public.work_logs where id = lc) into n;
  if n <> 2 then raise exception 'FAIL t_removed_cannot_rejoin_by_link: data deleted although kept'; end if;
  perform pg_temp.as_user(uc);
  j := public.peek_invite_link(code4);
  if not (j->>'blocked')::boolean or (j->>'already_member')::boolean then
    raise exception 'FAIL t_removed_cannot_rejoin_by_link: peek=%', j;
  end if;
  perform pg_temp.must_fail('t_removed_cannot_rejoin_by_link',
    format('select public.join_by_link(%L, null)', code4), msg_blocked);
  -- 내보내기 전에 대기 중이던 초대로는 들어올 수 없다
  perform pg_temp.must_fail('t_removed_cannot_rejoin_by_link (old pending invitation)',
    format('select public.answer_invitation(%s, true, null)', inv_old));
  if jsonb_array_length(public.my_invitations()) <> 0 then
    raise exception 'FAIL t_removed_cannot_rejoin_by_link: old invitation still listed=%', public.my_invitations();
  end if;
  perform pg_temp.as_owner();
  select count(*) into n from public.invitations where id = inv_old and status = '취소' and answered_at is not null;
  if n <> 1 then raise exception 'FAIL t_removed_cannot_rejoin_by_link: old pending invitation not cancelled'; end if;
  select count(*) into n from public.project_members where project_id = pa and member = 'test-c' and left_at is null;
  if n <> 0 then raise exception 'FAIL t_removed_cannot_rejoin_by_link: back in through the old invitation'; end if;
  perform pg_temp.as_user(uc);
  select count(*) into n from public.tasks where project_id = pa;
  if n <> 0 then raise exception 'FAIL t_removed_cannot_rejoin_by_link: removed member still reads tasks'; end if;
  -- 관리자가 지정 초대하고 본인이 수락하면 들어온다
  perform pg_temp.as_user(ua);
  perform public.invite_member('test-pa', 'test-c');
  perform pg_temp.as_owner();
  select id into inv_c from public.invitations
   where project_id = pa and invitee = 'test-c' and status = '대기' and invitee_user = uc;
  if inv_c is null then raise exception 'FAIL t_removed_cannot_rejoin_by_link: invitation row'; end if;
  perform pg_temp.as_user(uc);
  v := public.answer_invitation(inv_c, true, null);
  if v is distinct from 'test-pa' then raise exception 'FAIL t_removed_cannot_rejoin_by_link: accept returned %', v; end if;
  perform pg_temp.as_owner();
  select count(*) into n from public.project_members
   where project_id = pa and member = 'test-c' and not removed and left_at is null and not is_admin;
  if n <> 1 then raise exception 'FAIL t_removed_cannot_rejoin_by_link: not back in after accepting'; end if;

  -- ------------------------------------------------------------
  -- t_remove_with_data_spares_others_logs
  --   C 의 할 일: c1(C 의 기록만) · c2(A 의 기록이 붙음). C 는 A 의 할 일 a1 에도 기록을 남겼다
  -- ------------------------------------------------------------
  perform pg_temp.as_user(uc);
  insert into public.tasks (project_id, title, assignee) values (pa, 'C2', 'test-c') returning id into c2;
  insert into public.work_logs (project_id, task_id, member, note) values (pa, a1, 'test-c', 'C 가 A 의 할 일에')
  returning id into lc2;
  perform pg_temp.as_user(ua);
  insert into public.work_logs (project_id, task_id, member, note) values (pa, c2, 'test-a', 'A 가 C 의 할 일에')
  returning id into la2;
  j2 := public.remove_member_preview('test-pa', 'test-c');
  if j2 - array['deleted_votes', 'deleted_comments'] <> '{"deleted_tasks": 1, "deleted_logs": 2, "unassigned_tasks": 1}'::jsonb then
    raise exception 'FAIL t_remove_with_data_spares_others_logs: preview=%', j2;
  end if;
  perform pg_temp.as_owner();
  select count(*) into n from public.tasks where id in (c1, c2) and assignee = 'test-c';
  if n <> 2 then raise exception 'FAIL t_remove_with_data_spares_others_logs: preview changed data'; end if;
  perform pg_temp.as_user(ua);
  j := public.remove_member('test-pa', 'test-c', true);
  if j <> j2 then raise exception 'FAIL t_remove_with_data_spares_others_logs: result=% preview=%', j, j2; end if;
  perform pg_temp.as_owner();
  select count(*) into n from public.work_logs where project_id = pa and member = 'test-c';
  if n <> 0 then raise exception 'FAIL t_remove_with_data_spares_others_logs: C logs left=%', n; end if;
  select count(*) into n from public.tasks where id = c1;
  if n <> 0 then raise exception 'FAIL t_remove_with_data_spares_others_logs: C-only task not deleted'; end if;
  select count(*) into n from public.tasks where id = c2 and assignee is null and project_id = pa;
  if n <> 1 then raise exception 'FAIL t_remove_with_data_spares_others_logs: task with A log not kept unassigned'; end if;
  select count(*) into n from public.work_logs where id in (la, la2) and member = 'test-a';
  if n <> 2 then raise exception 'FAIL t_remove_with_data_spares_others_logs: A logs left=%', n; end if;
  select count(*) into n from public.tasks where id in (a1, a2, a3) and assignee = 'test-a';
  if n <> 3 then raise exception 'FAIL t_remove_with_data_spares_others_logs: A tasks left=%', n; end if;
  select count(*) into n from public.project_members
   where project_id = pa and member = 'test-c' and removed and left_at is not null;
  if n <> 1 then raise exception 'FAIL t_remove_with_data_spares_others_logs: member row'; end if;
  select count(*) into n from public.members where github_id = 'test-c' and user_id = uc;
  if n <> 1 then raise exception 'FAIL t_remove_with_data_spares_others_logs: account profile gone'; end if;

  -- ------------------------------------------------------------
  -- t_invite_github_id_with_at_sign : '@' 가 있는 입력은 "같은 사람"일 때만 깃허브 초대, 아니면 이메일 초대
  --   '@' 가 든 아이디는 이제 정상 경로로 만들 수 없다. 규칙 전에 만든 줄을 흉내 내려고 주인 자리에서 트리거를 잠깐 끄고 바꾼다
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ud);
  if jsonb_array_length(public.my_invitations()) <> 0 then
    raise exception 'FAIL t_invite_github_id_with_at_sign: unexpected invitations before=%', public.my_invitations();
  end if;
  perform pg_temp.as_owner();
  insert into auth.users (id, email, aud, role, email_confirmed_at)
  values (ue, 'test-e@example.invalid', 'authenticated', 'authenticated', now());   -- 가로채기를 당할 사람(프로필 없음)
  -- (1) D 의 아이디가 D 본인의 로그인 이메일이다. 이메일이 확인되기 전에는 이메일 초대로 저장된다
  alter table public.members disable trigger members_check_profile;
  update public.members set github_id = 'Test-D@Example.invalid' where github_id = 'test-d2';
  alter table public.members enable trigger members_check_profile;
  perform pg_temp.as_user(ua);
  perform public.invite_member('test-pa', 'test-d@example.invalid');
  perform pg_temp.as_owner();
  select count(*) into n from public.invitations
   where project_id = pa and invitee = 'test-d@example.invalid' and invitee_kind = 'email'
     and invitee_user is null and status = '대기';
  if n <> 1 then raise exception 'FAIL t_invite_github_id_with_at_sign: unconfirmed own email not stored as email, rows=%', n; end if;
  perform pg_temp.as_user(ud);
  if jsonb_array_length(public.my_invitations()) <> 0 then
    raise exception 'FAIL t_invite_github_id_with_at_sign: unconfirmed email sees the invitation';
  end if;
  perform pg_temp.as_user(ua);
  select id into tmp from public.invitations where project_id = pa and invitee = 'test-d@example.invalid' and status = '대기';
  perform public.cancel_invitation(tmp);
  --     이메일이 확인되면(= 같은 사람) 그 계정에 묶는 깃허브 초대
  perform pg_temp.as_owner();
  update auth.users set email_confirmed_at = now() where id = ud;   -- 테스트 계정만. 끝에서 되돌려진다
  perform pg_temp.as_user(ua);
  perform public.invite_member('test-pa', ' Test-D@Example.invalid ');
  perform public.invite_member('test-pa', 'test-zz@nowhere.invalid');    -- 아무의 아이디도 아니다 → 이메일
  perform pg_temp.as_owner();
  select id into inv_at from public.invitations
   where project_id = pa and invitee = 'test-d@example.invalid' and invitee_kind = 'github'
     and invitee_user = ud and status = '대기';
  if inv_at is null then raise exception 'FAIL t_invite_github_id_with_at_sign: own confirmed email id is not a github invitation bound to D'; end if;
  select count(*) into n from public.invitations
   where project_id = pa and invitee = 'test-zz@nowhere.invalid' and invitee_kind = 'email'
     and invitee_user is null and status = '대기';
  if n <> 1 then raise exception 'FAIL t_invite_github_id_with_at_sign: plain email rows=%', n; end if;
  perform pg_temp.as_user(ud);
  j := public.my_invitations();
  if jsonb_array_length(j) <> 1 or (j->0->>'id')::bigint <> inv_at then
    raise exception 'FAIL t_invite_github_id_with_at_sign: my_invitations=%', j;
  end if;

  -- (2) D 가 아이디를 남(E)의 이메일로 바꿔 둔 상태. E 에게 보낸 이메일 초대는 D 에게 묶이지 않는다
  perform pg_temp.as_owner();
  alter table public.members disable trigger members_check_profile;
  update public.members set github_id = 'Test-E@Example.invalid' where github_id = 'Test-D@Example.invalid';
  alter table public.members enable trigger members_check_profile;
  -- 이 규칙 전에 이미 D 에게 묶여 버린 대기 중 초대(다른 주소)도 하나 둔다
  insert into public.invitations (project_id, invitee, invitee_kind, invitee_user, invited_by)
  values (pa, 'test-old@example.invalid', 'github', ud, 'test-a') returning id into inv_old_at;
  perform pg_temp.as_user(ua);
  perform public.invite_member('test-pa', 'Test-E@Example.invalid');
  perform public.invite_member('test-pa', 'test-e@example.invalid');     -- 다시 보내도 오류 없이 한 줄
  perform pg_temp.as_owner();
  select count(*), max(id) into n, inv_e from public.invitations
   where project_id = pa and invitee = 'test-e@example.invalid' and status = '대기';
  if n <> 1 then raise exception 'FAIL t_invite_github_id_with_at_sign: victim email rows=%', n; end if;
  select count(*) into n from public.invitations
   where id = inv_e and invitee_kind = 'email' and invitee_user is null;
  if n <> 1 then raise exception 'FAIL t_invite_github_id_with_at_sign: invitation to the victim email was bound to the id holder'; end if;
  perform pg_temp.as_user(ud);                 -- 아이디를 바꿔 둔 D: 본인 초대(inv_at, inv_old_at)만 보인다
  j := public.my_invitations();
  if jsonb_array_length(j) <> 2 or exists (select 1 from jsonb_array_elements(j) e where (e->>'id')::bigint = inv_e) then
    raise exception 'FAIL t_invite_github_id_with_at_sign: id holder sees the victim invitation=%', j;
  end if;
  perform pg_temp.must_fail('t_invite_github_id_with_at_sign (id holder accepts)',
    format('select public.answer_invitation(%s, true, null)', inv_e), '없거나 내 초대가 아닙니다');
  perform pg_temp.as_user(ue);                 -- 그 이메일이 확인된 계정에만 보인다
  j := public.my_invitations();
  if jsonb_array_length(j) <> 1 or (j->0->>'id')::bigint <> inv_e then
    raise exception 'FAIL t_invite_github_id_with_at_sign: victim my_invitations=%', j;
  end if;
  perform pg_temp.as_user(ub);                 -- 다른 계정에는 안 보인다
  if exists (select 1 from jsonb_array_elements(public.my_invitations()) e where (e->>'id')::bigint in (inv_e, inv_at)) then
    raise exception 'FAIL t_invite_github_id_with_at_sign: another account sees it';
  end if;
  -- 규칙 전에 D 에게 묶였던 초대: 다시 보내면 이메일 초대로 바뀌고 D 에게서 떨어진다 (줄은 그대로 하나)
  perform pg_temp.as_user(ua);
  perform public.invite_member('test-pa', 'test-old@example.invalid');
  perform pg_temp.as_owner();
  select count(*) into n from public.invitations where project_id = pa and invitee = 'test-old@example.invalid';
  if n <> 1 then raise exception 'FAIL t_invite_github_id_with_at_sign: old bound invitation rows=%', n; end if;
  select count(*) into n from public.invitations
   where id = inv_old_at and invitee_kind = 'email' and invitee_user is null and status = '대기';
  if n <> 1 then raise exception 'FAIL t_invite_github_id_with_at_sign: old bound invitation not turned into an email invitation'; end if;
  perform pg_temp.as_user(ud);
  j := public.my_invitations();
  if jsonb_array_length(j) <> 1 or (j->0->>'id')::bigint <> inv_at then
    raise exception 'FAIL t_invite_github_id_with_at_sign: after re-invite D sees=%', j;
  end if;

  -- ------------------------------------------------------------
  -- t_github_id_rules : 새 아이디 · 바꾸는 아이디만 검사한다. 예전 줄('@' 가 든 아이디)은 다른 칸을 그대로 고칠 수 있다
  --   지금 D 의 아이디는 'Test-E@Example.invalid' (규칙 전에 만든 줄 흉내)
  -- ------------------------------------------------------------
  update public.members set name = 'D 새 이름', role = '개발' where user_id = ud;      -- 이름 · 직군만
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL t_github_id_rules: legacy row name/role update rows=%', n; end if;
  -- 웹의 내 정보 저장처럼 아이디를 같은 값으로 함께 보내도 된다
  update public.members set github_id = 'Test-E@Example.invalid', name = 'D', role = '마케팅' where user_id = ud;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL t_github_id_rules: legacy row update with the same id rows=%', n; end if;
  perform pg_temp.must_fail('t_github_id_rules (legacy row to another @ id)',
    $q$update public.members set github_id = 'test-d@other.invalid' where github_id = 'Test-E@Example.invalid'$q$, msg_id_chars);
  perform pg_temp.must_fail('t_github_id_rules (legacy row, case only)',
    $q$update public.members set github_id = 'test-e@example.invalid' where github_id = 'Test-E@Example.invalid'$q$, msg_id_chars);
  update public.members set github_id = 'test-d2' where github_id = 'Test-E@Example.invalid';   -- 규칙에 맞는 아이디로는 바꿀 수 있다
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL t_github_id_rules: legacy row to a valid id rows=%', n; end if;
  if jsonb_array_length(public.my_invitations()) <> 1 then
    raise exception 'FAIL t_github_id_rules: invitation lost after renaming back';
  end if;
  -- 바꾸는 아이디
  perform pg_temp.must_fail('t_github_id_rules (update @)',
    $q$update public.members set github_id = 'd@id' where github_id = 'test-d2'$q$, msg_id_chars);
  perform pg_temp.must_fail('t_github_id_rules (update space)',
    $q$update public.members set github_id = 'test d' where github_id = 'test-d2'$q$, msg_id_chars);
  perform pg_temp.must_fail('t_github_id_rules (update tab)',
    format('update public.members set github_id = %L where github_id = %L', 'test' || chr(9) || 'd', 'test-d2'), msg_id_chars);
  perform pg_temp.must_fail('t_github_id_rules (update trailing space)',
    $q$update public.members set github_id = 'test-d3 ' where github_id = 'test-d2'$q$, msg_id_chars);
  perform pg_temp.must_fail('t_github_id_rules (update empty)',
    $q$update public.members set github_id = '' where github_id = 'test-d2'$q$, '깃허브 아이디를 적어 주세요');
  perform pg_temp.must_fail('t_github_id_rules (update 40 chars)',
    format('update public.members set github_id = %L where github_id = %L', repeat('d', 40), 'test-d2'), msg_id_long);
  perform pg_temp.must_fail('t_github_id_rules (update case-only duplicate)',
    $q$update public.members set github_id = 'TEST-A' where github_id = 'test-d2'$q$, msg_id_taken);
  perform pg_temp.must_fail('t_github_id_rules (update exact duplicate)',
    $q$update public.members set github_id = 'test-a' where github_id = 'test-d2'$q$, msg_id_taken);
  update public.members set github_id = repeat('d', 39) where github_id = 'test-d2';            -- 39자는 된다
  update public.members set github_id = 'Test-D2' where github_id = repeat('d', 39);            -- 내 아이디의 대소문자만 바꾸는 것도 된다
  update public.members set github_id = 'test-d2' where github_id = 'Test-D2';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL t_github_id_rules: valid renames rows=%', n; end if;
  -- 새 아이디 (프로필 등록)
  perform pg_temp.as_user(ue);
  perform pg_temp.must_fail('t_github_id_rules (register @)',
    $q$select public.register_member('test-e@example.invalid', 'E', '개발')$q$, msg_id_chars);
  perform pg_temp.must_fail('t_github_id_rules (register space)',
    $q$select public.register_member('test e', 'E', '개발')$q$, msg_id_chars);
  perform pg_temp.must_fail('t_github_id_rules (register 40 chars)',
    format('select public.register_member(%L, %L, %L)', repeat('e', 40), 'E', '개발'), msg_id_long);
  perform pg_temp.must_fail('t_github_id_rules (register case-only duplicate)',
    $q$select public.register_member('Test-A', 'E', '개발')$q$, msg_id_taken);
  perform pg_temp.as_owner();
  select count(*) into n from public.members where user_id = ue;
  if n <> 0 then raise exception 'FAIL t_github_id_rules: a rejected profile was registered'; end if;
  select count(*) into n from public.members where user_id = ud and github_id = 'test-d2' and name = 'D' and role = '마케팅';
  if n <> 1 then raise exception 'FAIL t_github_id_rules: D profile not back to the start'; end if;
  -- 트리거 함수는 직접 부를 수 없고, 초대 함수의 실행 권한은 그대로다
  if has_function_privilege('authenticated', 'public._members_check_profile()', 'execute')
     or has_function_privilege('anon', 'public._members_check_profile()', 'execute')
     or not has_function_privilege('authenticated', 'public.invite_member(text, text)', 'execute')
     or has_function_privilege('anon', 'public.invite_member(text, text)', 'execute') then
    raise exception 'FAIL t_github_id_rules: function privileges changed';
  end if;

  -- ------------------------------------------------------------
  -- t_profile_name_length : 이름은 앞뒤 공백을 뺀 1~40자. 새로 넣거나 바꿀 때만 검사한다
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ud);
  perform pg_temp.must_fail('t_profile_name_length (update 41 chars)',
    format('update public.members set name = %L where github_id = %L', repeat('가', 41), 'test-d2'), msg_name_long);
  perform pg_temp.must_fail('t_profile_name_length (update blank)',
    $q$update public.members set name = '   ' where github_id = 'test-d2'$q$, '이름을 적어 주세요');
  update public.members set name = repeat('가', 40) where github_id = 'test-d2';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL t_profile_name_length: 40 chars rows=%', n; end if;
  -- 규칙 전에 들어간 긴 이름(흉내)은 직군 · 아이디를 바꿀 때 걸리지 않는다
  perform pg_temp.as_owner();
  alter table public.members disable trigger members_check_profile;
  update public.members set name = repeat('가', 41) where github_id = 'test-d2';
  alter table public.members enable trigger members_check_profile;
  perform pg_temp.as_user(ud);
  update public.members set role = '개발' where github_id = 'test-d2';
  update public.members set github_id = 'test-d2', name = repeat('가', 41), role = '마케팅' where github_id = 'test-d2';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL t_profile_name_length: legacy long name blocks other updates, rows=%', n; end if;
  update public.members set name = 'D' where github_id = 'test-d2';   -- 되돌린다
  perform pg_temp.as_user(ue);
  perform pg_temp.must_fail('t_profile_name_length (register 41 chars)',
    format('select public.register_member(%L, %L, %L)', 'test-e', repeat('가', 41), '개발'), msg_name_long);
  perform pg_temp.as_owner();
  select count(*) into n from public.members where user_id = ue;
  if n <> 0 then raise exception 'FAIL t_profile_name_length: a rejected profile was registered'; end if;
  update auth.users set email_confirmed_at = null where id = ud;      -- 뒤 테스트를 위해 되돌린다

  -- ============================================================
  -- 키로 부르는 함수 (mylog_* · team_*). 비로그인(anon) 자리에서 키만으로 부른다.
  --   지금 상태: test-pa = A(관리자) · B(나감) · C(내보내짐), test-pb = B(관리자)
  --   여기서만 쓰는 프로젝트: test-ka = A(관리자) · C, test-kb = B(관리자). 끝에서 지운다
  -- ============================================================
  perform pg_temp.as_owner();
  insert into public.api_keys (member, key_hash, label) values
    ('test-a', encode(extensions.digest(key_a, 'sha256'), 'hex'), 'test-key'),
    ('test-b', encode(extensions.digest(key_b, 'sha256'), 'hex'), 'test-key'),
    ('test-c', encode(extensions.digest(key_c, 'sha256'), 'hex'), 'test-key');
  perform pg_temp.as_user(ua);
  perform public.create_project('test-ka', '키 프로젝트 A', null, null);
  code_k := public.create_invite_link('test-ka', 7);
  perform pg_temp.as_user(uc);
  perform public.join_by_link(code_k, null);
  perform pg_temp.as_user(ub);
  perform public.create_project('test-kb', '키 프로젝트 B', null, null);
  perform pg_temp.as_owner();
  select id into ka from public.projects where slug = 'test-ka';
  select id into kb from public.projects where slug = 'test-kb';

  -- ------------------------------------------------------------
  -- t_team_functions_are_stable : 읽기 전용 4개는 STABLE, 실행 권한은 표대로, 옛 서명은 없다
  -- ------------------------------------------------------------
  select count(*) into n from pg_catalog.pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.provolatile = 's'
     and p.proname in ('team_tasks', 'team_members', 'team_logs', 'mylog_projects');
  if n <> 4 then raise exception 'FAIL t_team_functions_are_stable: stable functions=%', n; end if;
  -- 논의 키 함수 10개(2026-12-03_discussions_2_keys.sql)는 discussions_test 가 본다
  select count(*) into n from pg_catalog.pg_proc p
   where p.pronamespace = 'public'::regnamespace and (p.proname like 'mylog\_%' or p.proname like 'team\_%')
     and p.proname not like '%discussion%' and p.proname not in ('mylog_vote', 'mylog_comment', 'mylog_update_comment', 'mylog_delete_comment');
  if n <> 13 then
    raise exception 'FAIL t_team_functions_are_stable: mylog_/team_ functions=% (옛 서명이 남았거나 빠진 것이 있다)', n;
  end if;
  select count(*) into n from pg_catalog.pg_proc p
   where p.pronamespace = 'public'::regnamespace and (p.proname like 'mylog\_%' or p.proname like 'team\_%')
     and p.proname not like '%discussion%' and p.proname not in ('mylog_vote', 'mylog_comment', 'mylog_update_comment', 'mylog_delete_comment')
     and p.prosecdef
     and has_function_privilege('anon', p.oid, 'execute')
     and has_function_privilege('authenticated', p.oid, 'execute')
     and p.proacl is not null
     and not exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0);
  if n <> 13 then raise exception 'FAIL t_team_functions_are_stable: callable by anon+authenticated and not PUBLIC=%', n; end if;
  select count(*) into n from pg_catalog.pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('_member_by_key', '_member_by_key_ro', '_project_by_key')
     and not has_function_privilege('anon', p.oid, 'execute')
     and not has_function_privilege('authenticated', p.oid, 'execute');
  if n <> 3 then raise exception 'FAIL t_team_functions_are_stable: internal helpers not callable=%', n; end if;

  -- ------------------------------------------------------------
  -- t_key_lists_only_my_projects
  -- ------------------------------------------------------------
  perform pg_temp.as_anon();
  j := public.mylog_projects(key_a);
  select string_agg(e->>'slug', ',' order by e->>'slug') into v from jsonb_array_elements(j) e;
  if v is distinct from 'test-ka,test-pa' then raise exception 'FAIL t_key_lists_only_my_projects: A sees %', v; end if;
  select count(*) into n from jsonb_array_elements(j) e
   where (select array_agg(k order by k) from jsonb_object_keys(e) k) = array['is_admin', 'name', 'role', 'slug'];
  if n <> 2 then raise exception 'FAIL t_key_lists_only_my_projects: keys=%', j; end if;
  select count(*) into n from jsonb_array_elements(j) e
   where e->>'slug' = 'test-ka' and e->>'name' = '키 프로젝트 A' and e->>'role' = '개발' and (e->>'is_admin')::boolean;
  if n <> 1 then raise exception 'FAIL t_key_lists_only_my_projects: test-ka row=%', j; end if;
  j := public.mylog_projects(key_b);          -- B 는 test-pa 에서 나갔다
  select string_agg(e->>'slug', ',' order by e->>'slug') into v from jsonb_array_elements(j) e;
  if v is distinct from 'test-kb,test-pb' then raise exception 'FAIL t_key_lists_only_my_projects: B sees %', v; end if;
  j := public.mylog_projects(key_c);          -- C 는 test-pa 에서 내보내졌다. test-ka 에서는 일반 팀원
  if jsonb_array_length(j) <> 1 or j->0->>'slug' <> 'test-ka' or (j->0->>'is_admin')::boolean or j->0->>'role' <> 'PO' then
    raise exception 'FAIL t_key_lists_only_my_projects: C sees %', j;
  end if;
  perform pg_temp.must_fail('t_key_lists_only_my_projects (틀린 키)',
    $q$select public.mylog_projects('test-made-up-wrong-key')$q$, msg_key);
  perform pg_temp.must_fail('t_key_lists_only_my_projects (빈 키)', $q$select public.mylog_projects(null)$q$, msg_key);
  -- 읽기 전용 함수는 "마지막 사용" 시각을 건드리지 않는다
  perform public.team_tasks(key_a, 'test-ka');
  perform public.team_members(key_a, 'test-ka');
  perform public.team_logs(key_a, 'test-ka');
  perform pg_temp.as_owner();
  select count(*) into n from public.api_keys where label = 'test-key' and last_used_at is not null;
  if n <> 0 then raise exception 'FAIL t_team_functions_are_stable: read-only call updated last_used_at, keys=%', n; end if;
  -- whoami 는 계정만 돌려주고, mylog 는 마지막 사용 시각을 남긴다
  perform pg_temp.as_anon();
  j := public.mylog_whoami(key_a);
  if j <> '{"github_id": "test-a", "name": "A"}'::jsonb then raise exception 'FAIL t_key_lists_only_my_projects: whoami=%', j; end if;
  perform pg_temp.must_fail('t_key_lists_only_my_projects (whoami, 틀린 키)',
    $q$select public.mylog_whoami('test-made-up-wrong-key')$q$, msg_key);
  perform pg_temp.as_owner();
  select count(*) into n from public.api_keys where label = 'test-key' and member = 'test-a' and last_used_at is not null;
  if n <> 1 then raise exception 'FAIL t_key_lists_only_my_projects: mylog call did not update last_used_at'; end if;

  -- ------------------------------------------------------------
  -- t_key_cannot_touch_other_project · t_key_unknown_project_same_error
  --   A 의 키로 남의 프로젝트(test-pb · test-kb)와 없는 프로젝트 → 11개 함수 모두 같은 문구
  -- ------------------------------------------------------------
  perform pg_temp.as_anon();
  foreach s in array array['test-pb', 'test-kb', 'test-no-such', '', 'TEST-KA'] loop
    foreach q in array key_calls loop
      perform pg_temp.must_fail(
        case when s in ('test-pb', 'test-kb') then 't_key_cannot_touch_other_project'
             else 't_key_unknown_project_same_error' end || ' (' || s || ') ' || q,
        format(q, key_a, s, lb), msg_not_mine);
    end loop;
  end loop;
  perform pg_temp.must_fail('t_key_unknown_project_same_error (null)',
    format('select public.mylog_tasks(%L, null)', key_a), msg_not_mine);
  -- 키가 틀리면 프로젝트가 맞아도 키 오류
  foreach q in array key_calls loop
    perform pg_temp.must_fail('t_key_cannot_touch_other_project (틀린 키) ' || q,
      format(q, 'test-made-up-wrong-key', 'test-ka', lb), msg_key);
  end loop;
  perform pg_temp.as_owner();
  select count(*) into n from public.tasks where project_id in (pb, kb);
  if n <> 1 then raise exception 'FAIL t_key_cannot_touch_other_project: tasks in other projects=%', n; end if;
  select count(*) into n from public.tasks where id = b1 and title = 'B1' and status = '할 일';
  if n <> 1 then raise exception 'FAIL t_key_cannot_touch_other_project: B task changed'; end if;
  select count(*) into n from public.work_logs where project_id in (pb, kb);
  if n <> 1 then raise exception 'FAIL t_key_cannot_touch_other_project: logs in other projects=%', n; end if;
  select count(*) into n from public.work_logs where id = lb and note = 'B 기록';
  if n <> 1 then raise exception 'FAIL t_key_cannot_touch_other_project: B log changed'; end if;

  -- ------------------------------------------------------------
  -- t_key_task_by_no : 할 일은 프로젝트 안 번호로 가리킨다. 다른 프로젝트의 같은 번호는 건드리지 않는다
  -- ------------------------------------------------------------
  perform pg_temp.as_anon();
  j := public.mylog_add_task(key_a, 'test-ka', '  키 할 일  ');
  if j <> '{"no": 1, "title": "키 할 일", "status": "할 일", "due_date": null}'::jsonb then
    raise exception 'FAIL t_key_task_by_no: add_task=%', j;
  end if;
  j := public.mylog_add_task(key_a, 'test-ka', '둘째', '2026-12-31');
  if j <> '{"no": 2, "title": "둘째", "status": "할 일", "due_date": "2026-12-31"}'::jsonb then
    raise exception 'FAIL t_key_task_by_no: second add_task=%', j;
  end if;
  -- 다른 프로젝트에도 같은 번호 1 · 2 를 만든다
  j := public.mylog_add_task(key_b, 'test-kb', 'B 의 1번');
  if (j->>'no')::int <> 1 then raise exception 'FAIL t_key_task_by_no: other project first no=%', j; end if;
  j := public.mylog_add_task(key_b, 'test-kb', 'B 의 2번');
  if (j->>'no')::int <> 2 then raise exception 'FAIL t_key_task_by_no: other project second no=%', j; end if;
  perform pg_temp.must_fail('t_key_task_by_no (빈 제목)',
    format('select public.mylog_add_task(%L, %L, %L)', key_a, 'test-ka', '   '));
  perform pg_temp.must_fail('t_key_task_by_no (제목 없음)',
    format('select public.mylog_add_task(%L, %L, null)', key_a, 'test-ka'));

  -- 고치기
  j := public.mylog_update_task(key_a, 'test-ka', 1, p_title => '  고친 제목 ', p_status => '진행 중');
  if j <> '{"no": 1, "title": "고친 제목", "status": "진행 중", "due_date": null}'::jsonb then
    raise exception 'FAIL t_key_task_by_no: update_task=%', j;
  end if;
  j := public.mylog_update_task(key_a, 'test-ka', 1, p_due => '2027-01-15');
  if j <> '{"no": 1, "title": "고친 제목", "status": "진행 중", "due_date": "2027-01-15"}'::jsonb then
    raise exception 'FAIL t_key_task_by_no: update_task due=%', j;
  end if;
  perform pg_temp.must_fail('t_key_task_by_no (없는 상태)',
    format('select public.mylog_update_task(%L, %L, 1, p_status => %L)', key_a, 'test-ka', '보류'));
  perform pg_temp.must_fail('t_key_task_by_no (빈 제목으로 고치기)',
    format('select public.mylog_update_task(%L, %L, 1, p_title => %L)', key_a, 'test-ka', '  '));
  perform pg_temp.must_fail('t_key_task_by_no (없는 번호 고치기)',
    format('select public.mylog_update_task(%L, %L, 99, p_title => %L)', key_a, 'test-ka', 'x'), msg_own);
  perform pg_temp.as_owner();
  select count(*) into n from public.tasks
   where project_id = ka and no = 1 and title = '고친 제목' and status = '진행 중' and due_date = '2027-01-15'
     and assignee = 'test-a' and role = '개발';
  if n <> 1 then raise exception 'FAIL t_key_task_by_no: updated row'; end if;
  select count(*) into n from public.tasks
   where project_id = kb and no = 1 and title = 'B 의 1번' and status = '할 일' and due_date is null and assignee = 'test-b';
  if n <> 1 then raise exception 'FAIL t_key_task_by_no: same no in other project was changed'; end if;

  -- 기록하기: 같은 프로젝트의 아무 할 일에나(C 가 A 의 할 일에)
  perform pg_temp.as_anon();
  j := public.mylog_log_work(key_a, 'test-ka', 1, '  A 가 1번에  ');
  if not (j ?& array['id', 'task_no', 'note', 'logged_at'])
     or (select count(*) from jsonb_object_keys(j)) <> 4
     or (j->>'task_no')::int <> 1 or j->>'note' <> 'A 가 1번에' or j->>'logged_at' is null then
    raise exception 'FAIL t_key_task_by_no: log_work=%', j;
  end if;
  kl := (j->>'id')::bigint;
  j := public.mylog_log_work(key_c, 'test-ka', 1, 'C 가 A 의 1번에');
  klc := (j->>'id')::bigint;
  j := public.mylog_log_work(key_a, 'test-ka', 2, repeat('가', 250));
  if char_length(j->>'note') <> 200 then raise exception 'FAIL t_key_task_by_no: note length=%', char_length(j->>'note'); end if;
  perform public.mylog_delete_log(key_a, 'test-ka', (j->>'id')::bigint);
  j := public.mylog_log_work(key_a, 'test-ka', 2, '   ');
  if j->>'note' is not null then raise exception 'FAIL t_key_task_by_no: blank note=%', j; end if;
  perform public.mylog_delete_log(key_a, 'test-ka', (j->>'id')::bigint);
  perform pg_temp.must_fail('t_key_task_by_no (없는 번호에 기록)',
    format('select public.mylog_log_work(%L, %L, 99, %L)', key_a, 'test-ka', 'x'));
  perform pg_temp.as_owner();
  select count(*) into n from public.work_logs w join public.tasks t on t.id = w.task_id
   where w.id = kl and w.project_id = ka and t.project_id = ka and t.no = 1 and w.member = 'test-a' and w.hours is null;
  if n <> 1 then raise exception 'FAIL t_key_task_by_no: log row is not on test-ka #1'; end if;
  select count(*) into n from public.work_logs where project_id = ka;
  if n <> 2 then raise exception 'FAIL t_key_task_by_no: test-ka logs=%', n; end if;
  select count(*) into n from public.work_logs where project_id = kb;
  if n <> 0 then raise exception 'FAIL t_key_task_by_no: log landed in the other project, rows=%', n; end if;

  -- 내 할 일 · 내 기록만
  perform pg_temp.as_anon();
  j := public.mylog_tasks(key_a, 'test-ka');
  if jsonb_array_length(j) <> 2
     or (select count(*) from jsonb_array_elements(j) e
          where (select array_agg(k order by k) from jsonb_object_keys(e) k)
                = array['due_date', 'no', 'role', 'status', 'title']) <> 2
     or (select string_agg(e->>'no', ',' order by (e->>'no')::int) from jsonb_array_elements(j) e) <> '1,2' then
    raise exception 'FAIL t_key_task_by_no: mylog_tasks=%', j;
  end if;
  if jsonb_array_length(public.mylog_tasks(key_c, 'test-ka')) <> 0 then
    raise exception 'FAIL t_key_task_by_no: C sees tasks that are not C''s';
  end if;
  j := public.mylog_logs(key_a, 'test-ka');
  if jsonb_array_length(j) <> 1 or (j->0->>'id')::bigint <> kl or (j->0->>'task_no')::int <> 1
     or j->0->>'task_title' <> '고친 제목' or j->0->>'note' <> 'A 가 1번에' or j->0->>'logged_at' is null
     or (select count(*) from jsonb_object_keys(j->0)) <> 5 then
    raise exception 'FAIL t_key_task_by_no: mylog_logs=%', j;
  end if;
  -- A 의 다른 프로젝트(test-pa)에는 이 기록 · 할 일이 섞이지 않는다
  j := public.mylog_logs(key_a, 'test-pa', 3650);
  if exists (select 1 from jsonb_array_elements(j) e where (e->>'id')::bigint in (kl, klc)) or jsonb_array_length(j) <> 2 then
    raise exception 'FAIL t_key_task_by_no: test-pa logs=%', j;
  end if;
  j := public.mylog_tasks(key_a, 'test-pa');
  if (select string_agg(e->>'no', ',' order by (e->>'no')::int) from jsonb_array_elements(j) e) is distinct from '1,2,3' then
    raise exception 'FAIL t_key_task_by_no: test-pa tasks=%', j;
  end if;

  -- 기록 고치기: 내 기록만, 그 프로젝트 안에서만. 내 다른 프로젝트 이름으로 id 를 넘겨도 안 된다
  perform pg_temp.must_fail('t_key_task_by_no (update_log, 내 다른 프로젝트로 id 넘기기)',
    format('select public.mylog_update_log(%L, %L, %s, %L)', key_a, 'test-pa', kl, '엇갈림'), msg_own);
  perform pg_temp.must_fail('t_key_task_by_no (delete_log, 내 다른 프로젝트로 id 넘기기)',
    format('select public.mylog_delete_log(%L, %L, %s)', key_a, 'test-pa', kl), msg_own);
  perform pg_temp.must_fail('t_key_task_by_no (update_log, 없는 번호로 옮기기)',
    format('select public.mylog_update_log(%L, %L, %s, p_no => 99)', key_a, 'test-ka', kl));
  j := public.mylog_update_log(key_a, 'test-ka', kl, '  고친 메모  ');
  if (j->>'id')::bigint <> kl or (j->>'task_no')::int <> 1 or j->>'note' <> '고친 메모' or j->>'logged_at' is null
     or (select count(*) from jsonb_object_keys(j)) <> 4 then
    raise exception 'FAIL t_key_task_by_no: update_log=%', j;
  end if;
  j := public.mylog_update_log(key_a, 'test-ka', kl, p_no => 2);      -- 2번 할 일로 옮긴다. 메모는 그대로
  if (j->>'task_no')::int <> 2 or j->>'note' <> '고친 메모' then raise exception 'FAIL t_key_task_by_no: move log=%', j; end if;
  perform pg_temp.as_owner();
  select count(*) into n from public.work_logs w join public.tasks t on t.id = w.task_id
   where w.id = kl and t.project_id = ka and t.no = 2 and w.project_id = ka;
  if n <> 1 then raise exception 'FAIL t_key_task_by_no: moved log is not on test-ka #2'; end if;

  -- 지우기: 남의 기록이 붙은 할 일은 못 지운다(관리자 키여도). 내 기록만 있으면 기록 수와 함께 지워진다
  perform pg_temp.as_anon();
  perform pg_temp.must_fail('t_key_task_by_no (남의 기록이 붙은 할 일 지우기)',
    format('select public.mylog_delete_task(%L, %L, 1)', key_a, 'test-ka'), msg_others);
  perform pg_temp.must_fail('t_key_task_by_no (없는 번호 지우기)',
    format('select public.mylog_delete_task(%L, %L, 99)', key_a, 'test-ka'), msg_own);
  j := public.mylog_delete_task(key_a, 'test-ka', 2);
  if j <> '{"deleted_logs": 1}'::jsonb then raise exception 'FAIL t_key_task_by_no: delete_task=%', j; end if;
  j := public.mylog_add_task(key_a, 'test-ka', '셋째');             -- 지운 번호는 다시 쓰지 않는다
  if (j->>'no')::int <> 3 then raise exception 'FAIL t_key_task_by_no: no after delete=%', j; end if;
  perform pg_temp.as_owner();
  select string_agg(no::text, ',' order by no) into v from public.tasks where project_id = ka;
  if v is distinct from '1,3' then raise exception 'FAIL t_key_task_by_no: test-ka numbers=%', v; end if;
  select string_agg(no::text || ':' || title, ',' order by no) into v from public.tasks where project_id = kb;
  if v is distinct from '1:B 의 1번,2:B 의 2번' then
    raise exception 'FAIL t_key_task_by_no: same no in other project was deleted or changed, tasks=%', v;
  end if;
  select count(*) into n from public.work_logs where id = kl;
  if n <> 0 then raise exception 'FAIL t_key_task_by_no: log of the deleted task is left'; end if;

  -- ------------------------------------------------------------
  -- t_key_admin_still_only_own : 관리자 키로도 mylog 는 본인 것만
  -- ------------------------------------------------------------
  perform pg_temp.as_anon();
  j := public.mylog_add_task(key_c, 'test-ka', 'C 의 할 일');
  kno := (j->>'no')::int;
  if kno <> 4 then raise exception 'FAIL t_key_admin_still_only_own: C task no=%', kno; end if;
  perform pg_temp.must_fail('t_key_admin_still_only_own (update_task)',
    format('select public.mylog_update_task(%L, %L, %s, p_title => %L)', key_a, 'test-ka', kno, '가로채기'), msg_own);
  perform pg_temp.must_fail('t_key_admin_still_only_own (update_task status)',
    format('select public.mylog_update_task(%L, %L, %s, p_status => %L)', key_a, 'test-ka', kno, '완료'), msg_own);
  perform pg_temp.must_fail('t_key_admin_still_only_own (delete_task)',
    format('select public.mylog_delete_task(%L, %L, %s)', key_a, 'test-ka', kno), msg_own);
  perform pg_temp.must_fail('t_key_admin_still_only_own (update_log)',
    format('select public.mylog_update_log(%L, %L, %s, %L)', key_a, 'test-ka', klc, '가로채기'), msg_own);
  perform pg_temp.must_fail('t_key_admin_still_only_own (delete_log)',
    format('select public.mylog_delete_log(%L, %L, %s)', key_a, 'test-ka', klc), msg_own);
  perform pg_temp.as_owner();
  select count(*) into n from public.tasks
   where project_id = ka and no = kno and title = 'C 의 할 일' and status = '할 일' and assignee = 'test-c' and role = 'PO';
  if n <> 1 then raise exception 'FAIL t_key_admin_still_only_own: C task changed'; end if;
  select count(*) into n from public.work_logs where id = klc and note = 'C 가 A 의 1번에' and member = 'test-c';
  if n <> 1 then raise exception 'FAIL t_key_admin_still_only_own: C log changed'; end if;

  -- team_* : 그 프로젝트 전체를 읽는다 (읽기만)
  update public.work_logs set logged_at = now() - interval '30 days' where id = klc;
  perform pg_temp.as_anon();
  j := public.team_tasks(key_c, 'test-ka');
  if jsonb_array_length(j) <> 3
     or (select count(*) from jsonb_array_elements(j) e
          where (select array_agg(k order by k) from jsonb_object_keys(e) k)
                = array['assignee', 'assignee_name', 'due_date', 'no', 'role', 'status', 'title']) <> 3
     or (select count(*) from jsonb_array_elements(j) e
          where (e->>'no')::int = kno and e->>'assignee' = 'test-c' and e->>'assignee_name' = 'C'
            and e->>'role' = 'PO' and e->>'status' = '할 일') <> 1
     or (select count(*) from jsonb_array_elements(j) e
          where (e->>'no')::int = 1 and e->>'assignee' = 'test-a' and e->>'assignee_name' = 'A'
            and e->>'title' = '고친 제목' and e->>'due_date' = '2027-01-15') <> 1 then
    raise exception 'FAIL t_key_admin_still_only_own: team_tasks=%', j;
  end if;
  j := public.team_logs(key_a, 'test-ka');                        -- 0 = 전체
  if jsonb_array_length(j) <> 1 or (j->0->>'id')::bigint <> klc or (j->0->>'task_no')::int <> 1
     or j->0->>'member' <> 'test-c' or j->0->>'note' <> 'C 가 A 의 1번에' or j->0->>'logged_at' is null
     or (select count(*) from jsonb_object_keys(j->0)) <> 5 then
    raise exception 'FAIL t_key_admin_still_only_own: team_logs=%', j;
  end if;
  if jsonb_array_length(public.team_logs(key_a, 'test-ka', 0)) <> 1
     or jsonb_array_length(public.team_logs(key_a, 'test-ka', 60)) <> 1
     or jsonb_array_length(public.team_logs(key_a, 'test-ka', 7)) <> 0 then
    raise exception 'FAIL t_key_admin_still_only_own: team_logs p_days';
  end if;
  if jsonb_array_length(public.mylog_logs(key_c, 'test-ka')) <> 0                -- 기본 7일
     or jsonb_array_length(public.mylog_logs(key_c, 'test-ka', 60)) <> 1 then
    raise exception 'FAIL t_key_admin_still_only_own: mylog_logs p_days';
  end if;
  -- 나간 사람(B) · 내보낸 사람(C)은 left = true 로 목록에 남는다
  j := public.team_members(key_a, 'test-pa');
  if jsonb_array_length(j) <> 3
     or (select count(*) from jsonb_array_elements(j) e
          where (select array_agg(k order by k) from jsonb_object_keys(e) k)
                = array['github_id', 'is_admin', 'left', 'name', 'role']) <> 3
     or (select count(*) from jsonb_array_elements(j) e
          where e->>'github_id' = 'test-a' and e->>'name' = 'A' and e->>'role' = '디자인'
            and (e->>'is_admin')::boolean and not (e->>'left')::boolean) <> 1
     or (select count(*) from jsonb_array_elements(j) e
          where e->>'github_id' in ('test-b', 'test-c') and (e->>'left')::boolean and not (e->>'is_admin')::boolean) <> 2 then
    raise exception 'FAIL t_key_admin_still_only_own: team_members=%', j;
  end if;

  -- ------------------------------------------------------------
  -- t_key_left_member_rejected : 나간 프로젝트에서는 거절, 다른 프로젝트에서는 된다
  -- ------------------------------------------------------------
  foreach q in array key_calls loop                              -- B 는 test-pa 에서 나갔다
    perform pg_temp.must_fail('t_key_left_member_rejected (B, test-pa) ' || q, format(q, key_b, 'test-pa', la), msg_not_mine);
  end loop;
  foreach q in array key_calls loop                              -- C 는 test-pa 에서 내보내졌다
    perform pg_temp.must_fail('t_key_left_member_rejected (C, test-pa) ' || q, format(q, key_c, 'test-pa', la), msg_not_mine);
  end loop;
  j := public.mylog_tasks(key_b, 'test-pb');
  if jsonb_array_length(j) <> 1 or (j->0->>'no')::int <> 1 or j->0->>'title' <> 'B1' then
    raise exception 'FAIL t_key_left_member_rejected: B in own project, mylog_tasks=%', j;
  end if;
  if jsonb_array_length(public.team_tasks(key_b, 'test-pb')) <> 1
     or jsonb_array_length(public.team_logs(key_b, 'test-pb')) <> 1
     or jsonb_array_length(public.team_members(key_b, 'test-pb')) <> 1 then
    raise exception 'FAIL t_key_left_member_rejected: B in own project, team_*';
  end if;
  -- 방금까지 되던 키도 나가는 순간부터 그 프로젝트에서 거절된다
  perform pg_temp.as_user(uc);
  perform public.leave_project('test-ka');
  perform pg_temp.as_anon();
  foreach q in array key_calls loop
    perform pg_temp.must_fail('t_key_left_member_rejected (C, test-ka) ' || q, format(q, key_c, 'test-ka', klc), msg_not_mine);
  end loop;
  if jsonb_array_length(public.mylog_projects(key_c)) <> 0 then
    raise exception 'FAIL t_key_left_member_rejected: C still lists a project';
  end if;
  if public.mylog_whoami(key_c)->>'github_id' <> 'test-c' then      -- 계정 · 키는 그대로다
    raise exception 'FAIL t_key_left_member_rejected: whoami after leaving';
  end if;
  perform pg_temp.as_owner();
  select count(*) into n from public.tasks where project_id = ka and no = kno and title = 'C 의 할 일';
  if n <> 1 then raise exception 'FAIL t_key_left_member_rejected: C task changed after leaving'; end if;
  select count(*) into n from public.work_logs where id = klc and note = 'C 가 A 의 1번에';
  if n <> 1 then raise exception 'FAIL t_key_left_member_rejected: C log changed after leaving'; end if;
  select count(*) into n from public.tasks where project_id = pa;
  if n <> 4 then raise exception 'FAIL t_key_left_member_rejected: test-pa tasks=%', n; end if;
  select count(*) into n from public.work_logs where project_id = pa;
  if n <> 2 then raise exception 'FAIL t_key_left_member_rejected: test-pa logs=%', n; end if;

  -- ------------------------------------------------------------
  -- t_revoked_key_rejected : 폐기한 키는 전부 거절 (틀린 키와 같은 문구)
  -- ------------------------------------------------------------
  update public.api_keys set revoked_at = now()
   where key_hash = encode(extensions.digest(key_a, 'sha256'), 'hex');
  perform pg_temp.as_anon();
  perform pg_temp.must_fail('t_revoked_key_rejected (mylog_projects)',
    format('select public.mylog_projects(%L)', key_a), msg_key);
  perform pg_temp.must_fail('t_revoked_key_rejected (mylog_whoami)',
    format('select public.mylog_whoami(%L)', key_a), msg_key);
  foreach q in array key_calls loop
    perform pg_temp.must_fail('t_revoked_key_rejected ' || q, format(q, key_a, 'test-ka', klc), msg_key);
  end loop;
  if jsonb_array_length(public.mylog_projects(key_b)) <> 2 then     -- 다른 사람의 키는 그대로 된다
    raise exception 'FAIL t_revoked_key_rejected: another key stopped working';
  end if;
  perform pg_temp.as_owner();
  select string_agg(no::text, ',' order by no) into v from public.tasks where project_id = ka;
  if v is distinct from '1,3,4' then raise exception 'FAIL t_revoked_key_rejected: test-ka numbers=%', v; end if;

  -- 키 테스트용 프로젝트 · 키를 치운다 (뒤 테스트는 이것들이 없다고 본다)
  delete from public.projects where id in (ka, kb);
  delete from public.api_keys where label = 'test-key';

  -- ------------------------------------------------------------
  -- t_github_id_rename_follows : A 가 두 프로젝트에 속한 채 아이디를 바꾼다
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ub);
  perform public.invite_member('test-pb', 'test-a');
  perform pg_temp.as_owner();
  select id into inv_a from public.invitations where project_id = pb and invitee = 'test-a' and status = '대기';
  perform pg_temp.as_user(ua);
  v := public.answer_invitation(inv_a, true, null);
  if v is distinct from 'test-pb' then raise exception 'FAIL t_github_id_rename_follows: accept returned %', v; end if;
  if jsonb_array_length(public.my_projects()) <> 2 then
    raise exception 'FAIL t_github_id_rename_follows: my_projects=%', public.my_projects();
  end if;
  insert into public.tasks (project_id, title, assignee) values (pb, 'A 가 B 프로젝트에서', 'test-a')
  returning id, no into ab1, n;
  if n <> 2 then raise exception 'FAIL t_task_no_sequential: second no in other project=%', n; end if;
  insert into public.work_logs (project_id, task_id, member, note) values (pb, ab1, 'test-a', 'A 기록 2');
  perform pg_temp.as_owner();
  -- 키 값이 아니라 가짜 해시를 직접 넣는다
  insert into public.api_keys (member, key_hash, label) values ('test-a', 'test-fake-hash-not-a-key', 'test');
  perform pg_temp.as_user(ua);
  update public.members set github_id = 'test-a2' where github_id = 'test-a';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL t_github_id_rename_follows: rename rows=%', n; end if;
  perform pg_temp.as_owner();
  select count(*) into n from public.project_members where member = 'test-a2' and project_id in (pa, pb);
  if n <> 2 then raise exception 'FAIL t_github_id_rename_follows: project_members=%', n; end if;
  select count(*) into n from public.tasks where assignee = 'test-a2' and project_id in (pa, pb);
  if n <> 4 then raise exception 'FAIL t_github_id_rename_follows: tasks=%', n; end if;
  select count(*) into n from public.work_logs where member = 'test-a2' and project_id in (pa, pb);
  if n <> 3 then raise exception 'FAIL t_github_id_rename_follows: work_logs=%', n; end if;
  select count(*) into n from public.api_keys where member = 'test-a2';
  if n <> 1 then raise exception 'FAIL t_github_id_rename_follows: api_keys=%', n; end if;
  select (select count(*) from public.project_members where member = 'test-a')
       + (select count(*) from public.tasks where assignee = 'test-a')
       + (select count(*) from public.work_logs where member = 'test-a')
       + (select count(*) from public.api_keys where member = 'test-a') into n;
  if n <> 0 then raise exception 'FAIL t_github_id_rename_follows: rows left under the old id=%', n; end if;
  select created_by into v from public.projects where id = pa;
  if v <> 'test-a2' then raise exception 'FAIL t_github_id_rename_follows: projects.created_by=%', v; end if;
  -- 직군은 프로젝트마다 그대로 (test-pa 는 디자인, test-pb 는 기본 직군 개발)
  select role into v from public.tasks where id = a1;
  if v <> '디자인' then raise exception 'FAIL t_github_id_rename_follows: test-pa task role=%', v; end if;
  select role into v from public.tasks where id = ab1;
  if v <> '개발' then raise exception 'FAIL t_github_id_rename_follows: test-pb task role=%', v; end if;
  perform pg_temp.as_user(ua);
  if jsonb_array_length(public.my_projects()) <> 2 then
    raise exception 'FAIL t_github_id_rename_follows: my_projects after rename=%', public.my_projects();
  end if;

  -- ------------------------------------------------------------
  -- t_delete_project_cascades_only_that_project
  -- ------------------------------------------------------------
  perform pg_temp.as_owner();
  select count(*) into n_t from public.tasks where project_id = pb;
  select count(*) into n_l from public.work_logs where project_id = pb;
  select count(*) into n_m from public.project_members where project_id = pb;
  perform pg_temp.as_user(ua);
  perform public.delete_project('test-pa');
  perform pg_temp.as_owner();
  select (select count(*) from public.projects where id = pa)
       + (select count(*) from public.tasks where project_id = pa)
       + (select count(*) from public.work_logs where project_id = pa)
       + (select count(*) from public.project_members where project_id = pa)
       + (select count(*) from public.invitations where project_id = pa)
       + (select count(*) from public.invite_links where project_id = pa) into n;
  if n <> 0 then raise exception 'FAIL t_delete_project_cascades_only_that_project: rows left=%', n; end if;
  select count(*) into n from public.projects where id = pb;
  if n <> 1 then raise exception 'FAIL t_delete_project_cascades_only_that_project: test-pb gone'; end if;
  select count(*) into n from public.tasks where project_id = pb;
  if n <> n_t or n <> 2 then raise exception 'FAIL t_delete_project_cascades_only_that_project: test-pb tasks=%', n; end if;
  select count(*) into n from public.work_logs where project_id = pb;
  if n <> n_l or n <> 2 then raise exception 'FAIL t_delete_project_cascades_only_that_project: test-pb logs=%', n; end if;
  select count(*) into n from public.project_members where project_id = pb;
  if n <> n_m or n <> 2 then raise exception 'FAIL t_delete_project_cascades_only_that_project: test-pb members=%', n; end if;
  select count(*) into n from public.members where github_id in ('test-a2', 'test-b', 'test-c', 'test-d2');
  if n <> 4 then raise exception 'FAIL t_delete_project_cascades_only_that_project: profiles=%', n; end if;
  select count(*) into n from auth.users where id in (ua, ub, uc, ud);
  if n <> 4 then raise exception 'FAIL t_delete_project_cascades_only_that_project: accounts=%', n; end if;
  select count(*) into n from public.api_keys where member = 'test-a2';
  if n <> 1 then raise exception 'FAIL t_delete_project_cascades_only_that_project: api_keys=%', n; end if;

  -- ------------------------------------------------------------
  -- t_migrated_dayline_intact : 옮겨 온 데이터
  -- ------------------------------------------------------------
  select count(*) into n from public.projects where slug = 'dayline' and name = 'dayLine';
  if n <> 1 then raise exception 'FAIL t_migrated_dayline_intact: dayline project rows=%', n; end if;
  select count(*) into n from public.tasks where project_id is null;
  if n <> 0 then raise exception 'FAIL t_migrated_dayline_intact: tasks without project=%', n; end if;
  select count(*) into n from public.work_logs where project_id is null;
  if n <> 0 then raise exception 'FAIL t_migrated_dayline_intact: work_logs without project=%', n; end if;
  select count(*) into n from public.project_members pm join public.projects p on p.id = pm.project_id
   where p.slug = 'dayline' and pm.is_admin and pm.left_at is null;
  if n < 1 then raise exception 'FAIL t_migrated_dayline_intact: dayline has no admin'; end if;
  select count(*) into n from public.work_logs w join public.tasks t on t.id = w.task_id
   where w.project_id <> t.project_id;
  if n <> 0 then raise exception 'FAIL t_migrated_dayline_intact: logs in a different project than their task=%', n; end if;

  raise exception 'ALL_TESTS_PASSED';
end $$;
