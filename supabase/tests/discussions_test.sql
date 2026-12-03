-- dayLine 논의(투표 · 댓글) 테스트
-- (여러 프로젝트 1 → 2 → 4 → 5, 그리고 supabase/2026-12-03_discussions_1_schema.sql 적용 후 실행)
--
-- 전체가 DO 블록 하나라서, 성공해도 마지막에 일부러 예외를 던져 모든 변경을 되돌린다.
--   성공: ERROR  ALL_TESTS_PASSED
--   실패: ERROR  FAIL t_<테스트 이름>: <이유>
-- 테스트 계정 · 행은 남지 않는다. 초대 코드 값은 어디에도 찍지 않는다.
--
-- 사람: A(test-da) = 프로젝트 test-dpa 의 관리자, B(test-db) = test-dpa 팀원,
--       C(test-dc) = 다른 프로젝트 test-dpc 의 관리자, D(test-dd) = test-dpa 에 들어와 투표 · 댓글을 남긴 뒤 나감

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

-- select count(*) 를 실행한 결과. 테이블 권한이 없으면(비로그인) 0
create or replace function pg_temp.visible(q text) returns bigint
language plpgsql as $$
declare n bigint;
begin
  execute q into n;
  return n;
exception when insufficient_privilege then
  return 0;
end $$;

do $$
declare
  ua constant uuid := '00000000-0000-4000-8000-0000000d15a1';
  ub constant uuid := '00000000-0000-4000-8000-0000000d15b1';
  uc constant uuid := '00000000-0000-4000-8000-0000000d15c1';
  ud constant uuid := '00000000-0000-4000-8000-0000000d15d1';
  -- 함수가 내는 오류 문구 (웹 · MCP 가 그대로 보여 준다)
  msg_not_mine    constant text := '없거나 내 프로젝트가 아닙니다';
  msg_opt_count   constant text := '선택지는 2~8개입니다';
  msg_opt_long    constant text := '선택지는 40자까지 적을 수 있습니다';
  msg_opt_dup     constant text := '같은 선택지가 있습니다';
  msg_one         constant text := '하나만 고를 수 있습니다';
  msg_foreign     constant text := '선택지가 이 논의의 것이 아닙니다';
  msg_locked      constant text := '표가 있어 선택지를 바꿀 수 없습니다';
  msg_due         constant text := '마감이 지나 투표할 수 없습니다';
  msg_due_past    constant text := '마감은 오늘이나 그 뒤 날짜로 정해 주세요';
  msg_conclusion  constant text := '결론을 적어 주세요';
  msg_concl_long  constant text := '결론은 200자까지 적을 수 있습니다';
  msg_reopen_due  constant text := '마감이 지났어요. 새 마감을 정하거나 마감 없음을 고르세요';
  msg_others      constant text := '다른 사람의 표나 댓글이 있어 지울 수 없습니다. 관리자에게 부탁하세요';
  msg_task        constant text := '이 프로젝트에 없는 할 일입니다';
  msg_manager     constant text := '올린 사람이나 관리자만 할 수 있습니다';
  msg_closed      constant text := '닫힌 논의입니다';
  msg_no_vote     constant text := '투표가 없는 논의입니다';
  msg_own_comment constant text := '내 댓글만 고칠 수 있습니다';
  msg_del_comment constant text := '내 댓글이나 관리자만 지울 수 있습니다';
  msg_title       constant text := '제목은 1~100자로 적어 주세요';
  msg_body        constant text := '내용은 1000자까지 적을 수 있습니다';
  msg_comment     constant text := '댓글은 1~1000자로 적어 주세요';
  msg_slack       constant text := '슬랙 대화 링크(https://….slack.com/)만 넣을 수 있습니다';
  msg_due_fmt     constant text := '마감 날짜 형식이 올바르지 않습니다';
  msg_task_no     constant text := '할 일 번호가 올바르지 않습니다';
  -- 쓰기 · 읽기 웹 함수 12개. %1$L = slug, %2$s = 논의 번호, %3$s = 선택지 id, %4$s = 댓글 id
  web_calls constant text[] := array[
    $f$select public.create_discussion(%1$L, '침입', null, '의견', null, null, null, null)$f$,
    $f$select public.update_discussion(%1$L, %2$s, '{"title": "침입"}'::jsonb)$f$,
    $f$select public.vote_discussion(%1$L, %2$s, array[%3$s]::bigint[])$f$,
    $f$select public.comment_discussion(%1$L, %2$s, '침입')$f$,
    $f$select public.update_discussion_comment(%1$L, %4$s, '침입')$f$,
    $f$select public.delete_discussion_comment(%1$L, %4$s)$f$,
    $f$select public.close_discussion(%1$L, %2$s, '침입')$f$,
    $f$select public.reopen_discussion(%1$L, %2$s, null, true)$f$,
    $f$select public.delete_discussion(%1$L, %2$s)$f$,
    $f$select public.project_discussions(%1$L)$f$,
    $f$select public.discussion_detail(%1$L, %2$s)$f$,
    $f$select public.my_pending_discussions(%1$L)$f$];
  web_funcs constant text[] := array[
    'create_discussion', 'update_discussion', 'vote_discussion', 'comment_discussion',
    'update_discussion_comment', 'delete_discussion_comment', 'close_discussion', 'reopen_discussion',
    'delete_discussion', 'project_discussions', 'discussion_detail', 'my_pending_discussions'];
  list_keys constant text[] := array[
    'no', 'title', 'kind', 'created_by', 'created_by_name', 'created_at', 'due_at', 'overdue',
    'closed_at', 'closed_by_name', 'conclusion', 'task_no', 'comment_count', 'voter_count',
    'member_count', 'my_voted', 'my_commented'];
  detail_keys constant text[] := array[
    'body', 'slack_url', 'task_title', 'can_manage', 'options', 'my_option_ids', 'not_voted', 'comments'];
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  pa bigint; pc bigint; ta1 bigint; code text;
  n int; n2 int; cnt bigint;
  d_op int; d_yn int; d_one int; d_multi int; d_edit int; d_due int; d_task int;
  d_b1 int; d_b2 int; d_b3 int; d_closed int; d_over int; d_voted int; d_soon int;
  id_one bigint; id_multi bigint; id_due bigint; id_b1 bigint; id_task bigint; id_edit bigint;
  o1 bigint; o2 bigint; o3 bigint; y1 bigint; y2 bigint; m1 bigint; m2 bigint; m3 bigint; q1 bigint;
  c_d bigint; c_a bigint; c_b bigint; c_due bigint; tmp bigint; dd date;
  ids_pa bigint[];
  q text; v text; j jsonb; r jsonb; i int;
begin
  perform pg_temp.as_owner();
  insert into auth.users (id, email, aud, role) values
    (ua, 'test-disc-a@example.invalid', 'authenticated', 'authenticated'),
    (ub, 'test-disc-b@example.invalid', 'authenticated', 'authenticated'),
    (uc, 'test-disc-c@example.invalid', 'authenticated', 'authenticated'),
    (ud, 'test-disc-d@example.invalid', 'authenticated', 'authenticated');

  -- ------------------------------------------------------------
  -- 준비: 프로필 · 프로젝트 · 팀원 · 할 일
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ua); perform public.register_member('test-da', 'A', '개발');
  perform pg_temp.as_user(ub); perform public.register_member('test-db', 'B', '디자인');
  perform pg_temp.as_user(uc); perform public.register_member('test-dc', 'C', 'PO');
  perform pg_temp.as_user(ud); perform public.register_member('test-dd', 'D', '마케팅');

  perform pg_temp.as_user(ua);
  perform public.create_project('test-dpa', '논의 A', null, '개발');
  code := public.create_invite_link('test-dpa', 7);
  perform pg_temp.as_user(ub); perform public.join_by_link(code, null);
  perform pg_temp.as_user(ud); perform public.join_by_link(code, null);
  perform pg_temp.as_user(uc); perform public.create_project('test-dpc', '논의 C', null, 'PO');

  perform pg_temp.as_owner();
  select id into pa from public.projects where slug = 'test-dpa';
  select id into pc from public.projects where slug = 'test-dpc';

  -- test-dpa 에는 할 일 1번만, test-dpc 에는 1 · 2번
  perform pg_temp.as_user(ua);
  insert into public.tasks (project_id, title, assignee) values (pa, 'A 할 일', 'test-da') returning id, no into ta1, n;
  if n <> 1 then raise exception 'FAIL setup: A task no=%', n; end if;
  perform pg_temp.as_user(uc);
  insert into public.tasks (project_id, title, assignee) values (pc, 'C1', 'test-dc');
  insert into public.tasks (project_id, title, assignee) values (pc, 'C2', 'test-dc') returning no into n;
  if n <> 2 then raise exception 'FAIL setup: C task no=%', n; end if;

  -- ------------------------------------------------------------
  -- t_no_sequence : 프로젝트마다 1부터, 지운 번호는 다시 쓰지 않는다
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ua);
  n := public.create_discussion('test-dpa', '번호 1', null, '의견', null, null, null, null);
  if n <> 1 then raise exception 'FAIL t_no_sequence: first no=%', n; end if;
  n := public.create_discussion('test-dpa', '번호 2', null, '의견', null, null, null, null);
  if n <> 2 then raise exception 'FAIL t_no_sequence: second no=%', n; end if;
  n := public.create_discussion('test-dpa', '번호 3', null, '의견', null, null, null, null);
  if n <> 3 then raise exception 'FAIL t_no_sequence: third no=%', n; end if;
  perform public.delete_discussion('test-dpa', 3);
  n := public.create_discussion('test-dpa', '번호 4', null, '의견', null, null, null, null);
  if n <> 4 then raise exception 'FAIL t_no_sequence: number reused after delete, no=%', n; end if;
  perform pg_temp.as_user(uc);
  n := public.create_discussion('test-dpc', 'C 논의', null, '의견', null, null, null, null);
  if n <> 1 then raise exception 'FAIL t_no_sequence: other project no=%', n; end if;
  perform pg_temp.as_owner();
  select count(*) into n from public.discussions where project_id = pa and no = 3;
  if n <> 0 then raise exception 'FAIL t_no_sequence: deleted discussion still there'; end if;
  select next_discussion_no into n from public.projects where id = pa;
  if n <> 5 then raise exception 'FAIL t_no_sequence: next_discussion_no=%', n; end if;
  -- 번호 트리거는 프로젝트 행을, 쓰기 함수는 논의 행을 잠근다 (Review Focus 2)
  select count(*) into n from pg_catalog.pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname = '_disc_assign_no'
     and pg_get_functiondef(p.oid) ilike '%public.projects%for update%';
  if n <> 1 then raise exception 'FAIL t_no_sequence: no "for update" lock on projects'; end if;
  select count(*) into n from pg_catalog.pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname = '_disc_lock'
     and pg_get_functiondef(p.oid) ilike '%public.discussions%for update%';
  if n <> 1 then raise exception 'FAIL t_no_sequence: _disc_lock has no "for update"'; end if;
  select count(*) into n from pg_catalog.pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('_disc_update', '_disc_vote', '_disc_comment', '_disc_update_comment',
                       '_disc_delete_comment', '_disc_close', '_disc_reopen', '_disc_delete')
     and pg_get_functiondef(p.oid) ilike '%public._disc_lock(%';
  if n <> 8 then raise exception 'FAIL t_no_sequence: writers using _disc_lock=% (기대: 8)', n; end if;

  -- ------------------------------------------------------------
  -- t_create_kinds : 4 방식. 찬반은 동의 · 비동의 · 보류 자동, 의견은 0개, 하나는 2~8개
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ua);
  d_op    := public.create_discussion('test-dpa', '의견만', '내용', '의견', array['무시됨'], null, null, null);
  d_yn    := public.create_discussion('test-dpa', '찬반 논의', null, '찬반', null, null, null, null);
  d_one   := public.create_discussion('test-dpa', '하나 고르기', null, '하나', array['월', '화', '수'], null, null, null);
  d_multi := public.create_discussion('test-dpa', '여러 개', null, '여러개', array['가', '나', '다', '라'], null, null, null);
  perform pg_temp.must_fail('t_create_kinds (하나, 선택지 1개)',
    $q$select public.create_discussion('test-dpa', 'x', null, '하나', array['월'], null, null, null)$q$, msg_opt_count);
  perform pg_temp.must_fail('t_create_kinds (하나, 선택지 없음)',
    $q$select public.create_discussion('test-dpa', 'x', null, '하나', null, null, null, null)$q$, msg_opt_count);
  perform pg_temp.must_fail('t_create_kinds (여러개, 빈 칸을 빼면 1개)',
    $q$select public.create_discussion('test-dpa', 'x', null, '여러개', array['월', '  '], null, null, null)$q$, msg_opt_count);
  perform pg_temp.must_fail('t_create_kinds (여러개, 선택지 9개)',
    $q$select public.create_discussion('test-dpa', 'x', null, '여러개',
         array['1','2','3','4','5','6','7','8','9'], null, null, null)$q$, msg_opt_count);
  perform pg_temp.must_fail('t_create_kinds (없는 방식)',
    $q$select public.create_discussion('test-dpa', 'x', null, '투표', array['a', 'b'], null, null, null)$q$);
  perform pg_temp.must_fail('t_create_kinds (지난 마감)',
    format('select public.create_discussion(%L, %L, null, %L, null, %L::date, null, null)',
           'test-dpa', 'x', '찬반', v_today - 1), msg_due_past);

  perform pg_temp.as_owner();
  select count(*) into n from public.discussion_options o join public.discussions d on d.id = o.discussion_id
   where d.project_id = pa and d.no = d_op;
  if n <> 0 then raise exception 'FAIL t_create_kinds: 의견 options=%', n; end if;
  select array_agg(o.label order by o.position)::text into v
    from public.discussion_options o join public.discussions d on d.id = o.discussion_id
   where d.project_id = pa and d.no = d_yn;
  if v is distinct from '{동의,비동의,보류}' then raise exception 'FAIL t_create_kinds: 찬반 options=%', v; end if;
  select array_agg(o.label order by o.position)::text into v
    from public.discussion_options o join public.discussions d on d.id = o.discussion_id
   where d.project_id = pa and d.no = d_one;
  if v is distinct from '{월,화,수}' then raise exception 'FAIL t_create_kinds: 하나 options=%', v; end if;
  select count(*) into n from public.discussion_options o join public.discussions d on d.id = o.discussion_id
   where d.project_id = pa and d.no = d_multi;
  if n <> 4 then raise exception 'FAIL t_create_kinds: 여러개 options=%', n; end if;
  select count(*) into n from public.discussions
   where project_id = pa and no in (d_op, d_yn, d_one, d_multi) and created_by = 'test-da';
  if n <> 4 then raise exception 'FAIL t_create_kinds: created_by rows=%', n; end if;

  select id into id_one from public.discussions where project_id = pa and no = d_one;
  select id into id_multi from public.discussions where project_id = pa and no = d_multi;
  select id into o1 from public.discussion_options where discussion_id = id_one and position = 1;
  select id into o2 from public.discussion_options where discussion_id = id_one and position = 2;
  select id into o3 from public.discussion_options where discussion_id = id_one and position = 3;
  select o.id into y1 from public.discussion_options o join public.discussions d on d.id = o.discussion_id
   where d.project_id = pa and d.no = d_yn and o.position = 1;
  select o.id into y2 from public.discussion_options o join public.discussions d on d.id = o.discussion_id
   where d.project_id = pa and d.no = d_yn and o.position = 2;
  select id into m1 from public.discussion_options where discussion_id = id_multi and position = 1;
  select id into m2 from public.discussion_options where discussion_id = id_multi and position = 2;
  select id into m3 from public.discussion_options where discussion_id = id_multi and position = 3;

  -- 준비: D 가 d_one 에 '월'로 투표하고 댓글을 남긴 뒤 프로젝트를 나간다 (t_isolation · t_counts 에서 쓴다)
  perform pg_temp.as_user(ud);
  perform public.vote_discussion('test-dpa', d_one, array[o1]);
  c_d := public.comment_discussion('test-dpa', d_one, 'D 의견');
  perform public.leave_project('test-dpa');

  -- ------------------------------------------------------------
  -- t_isolation : 다른 프로젝트(C) · 나간 팀원(D) · 비로그인은 못 읽고 못 쓴다
  -- ------------------------------------------------------------
  perform pg_temp.as_owner();
  ids_pa := array(select id from public.discussions where project_id = pa);
  -- 팀원(B)에게는 보인다(테스트가 "전부 0행"으로 통과하지 않게)
  perform pg_temp.as_user(ub);
  select count(*) into n from public.discussions where project_id = pa;
  if n <> cardinality(ids_pa) then raise exception 'FAIL t_isolation: member sees discussions=%', n; end if;
  select count(*) into n from public.discussion_votes where discussion_id = id_one;
  if n <> 1 then raise exception 'FAIL t_isolation: member sees votes=%', n; end if;
  select count(*) into n from public.discussion_comments where discussion_id = id_one;
  if n <> 1 then raise exception 'FAIL t_isolation: member sees comments=%', n; end if;
  select count(*) into n from public.discussion_options where discussion_id = id_one;
  if n <> 3 then raise exception 'FAIL t_isolation: member sees options=%', n; end if;

  for i in 1..3 loop
    if i = 1 then perform pg_temp.as_user(uc); v := 'C';
    elsif i = 2 then perform pg_temp.as_user(ud); v := 'D(나감)';
    else perform pg_temp.as_anon(); v := 'anon';
    end if;
    cnt := pg_temp.visible(format('select count(*) from public.discussions where project_id = %s', pa));
    if cnt <> 0 then raise exception 'FAIL t_isolation (%): discussions=%', v, cnt; end if;
    cnt := pg_temp.visible(format('select count(*) from public.discussion_options where discussion_id = any(%L::bigint[])', ids_pa));
    if cnt <> 0 then raise exception 'FAIL t_isolation (%): options=%', v, cnt; end if;
    cnt := pg_temp.visible(format('select count(*) from public.discussion_votes where discussion_id = any(%L::bigint[])', ids_pa));
    if cnt <> 0 then raise exception 'FAIL t_isolation (%): votes=%', v, cnt; end if;
    cnt := pg_temp.visible(format('select count(*) from public.discussion_comments where discussion_id = any(%L::bigint[])', ids_pa));
    if cnt <> 0 then raise exception 'FAIL t_isolation (%): comments=%', v, cnt; end if;
    foreach q in array web_calls loop
      perform pg_temp.must_fail('t_isolation (' || v || ') ' || split_part(q, '(', 1),
        format(q, 'test-dpa', d_one, o1, c_d),
        case when i < 3 then msg_not_mine end);   -- 비로그인은 실행 권한 오류
    end loop;
    -- 테이블에 직접 쓰기
    perform pg_temp.must_fail('t_isolation (' || v || ') direct insert',
      format('insert into public.discussions (project_id, title, kind, created_by) values (%s, %L, %L, %L)',
             pa, '침입', '의견', 'test-dc'));
    perform pg_temp.must_touch_nothing('t_isolation (' || v || ') direct update',
      format('update public.discussions set title = %L where project_id = %s', '침입', pa));
    perform pg_temp.must_touch_nothing('t_isolation (' || v || ') direct delete',
      format('delete from public.discussion_comments where discussion_id = %s', id_one));
  end loop;

  -- 팀원도 테이블에 직접은 못 쓴다
  perform pg_temp.as_user(ua);
  perform pg_temp.must_fail('t_isolation (A) direct insert discussion',
    format('insert into public.discussions (project_id, title, kind, created_by) values (%s, %L, %L, %L)',
           pa, '직접', '의견', 'test-da'));
  perform pg_temp.must_fail('t_isolation (A) direct insert vote',
    format('insert into public.discussion_votes (discussion_id, option_id, member) values (%s, %s, %L)',
           id_one, o3, 'test-da'));
  perform pg_temp.must_touch_nothing('t_isolation (A) direct update',
    format('update public.discussions set title = %L where id = %s', '직접', id_one));
  perform pg_temp.must_touch_nothing('t_isolation (A) direct delete votes',
    format('delete from public.discussion_votes where discussion_id = %s', id_one));
  perform pg_temp.must_touch_nothing('t_isolation (A) direct update projects counter',
    format('update public.projects set next_discussion_no = 1 where id = %s', pa));
  -- 안에서만 쓰는 함수는 로그인한 사람도 못 부른다
  perform pg_temp.must_fail('t_isolation (A) internal _disc_list',
    format('select public._disc_list(%s, %L)', pa, 'test-da'));
  perform pg_temp.must_fail('t_isolation (A) internal _disc_vote',
    format('select public._disc_vote(%s, %L, %s, array[%s]::bigint[])', pa, 'test-da', d_one, o3));

  perform pg_temp.as_owner();
  select count(*) into n from pg_catalog.pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname like '\_disc\_%'
     and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'));
  if n <> 0 then raise exception 'FAIL t_isolation: callable internal _disc_* functions=%', n; end if;
  select count(*) into n from pg_catalog.pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname = any(web_funcs)
     and has_function_privilege('authenticated', p.oid, 'execute')
     and not has_function_privilege('anon', p.oid, 'execute');
  if n <> 12 then raise exception 'FAIL t_isolation: web functions with authenticated-only execute=% (기대: 12)', n; end if;
  select count(*) into n from public.discussion_votes where member = 'test-dd';
  if n <> 1 then raise exception 'FAIL t_isolation: D vote should stay after leaving, rows=%', n; end if;

  -- ------------------------------------------------------------
  -- t_single_vote : 하나 · 찬반은 1표. 다시 투표하면 대체, 빈 배열은 취소
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ub);
  perform pg_temp.must_fail('t_single_vote (하나 2개)',
    format('select public.vote_discussion(%L, %s, array[%s, %s]::bigint[])', 'test-dpa', d_one, o1, o2), msg_one);
  perform pg_temp.must_fail('t_single_vote (찬반 2개)',
    format('select public.vote_discussion(%L, %s, array[%s, %s]::bigint[])', 'test-dpa', d_yn, y1, y2), msg_one);
  perform pg_temp.must_fail('t_single_vote (의견만)',
    format('select public.vote_discussion(%L, %s, array[%s]::bigint[])', 'test-dpa', d_op, o1), msg_no_vote);
  perform public.vote_discussion('test-dpa', d_one, array[o1]);
  perform pg_temp.as_owner();
  select array_agg(option_id)::text into v from public.discussion_votes where discussion_id = id_one and member = 'test-db';
  if v is distinct from format('{%s}', o1) then raise exception 'FAIL t_single_vote: first vote=%', v; end if;
  perform pg_temp.as_user(ub);
  perform public.vote_discussion('test-dpa', d_one, array[o2]);
  perform pg_temp.as_owner();
  select array_agg(option_id)::text into v from public.discussion_votes where discussion_id = id_one and member = 'test-db';
  if v is distinct from format('{%s}', o2) then raise exception 'FAIL t_single_vote: replaced vote=%', v; end if;
  perform pg_temp.as_user(ub);
  perform public.vote_discussion('test-dpa', d_one, '{}'::bigint[]);
  perform pg_temp.as_owner();
  select count(*) into n from public.discussion_votes where discussion_id = id_one and member = 'test-db';
  if n <> 0 then raise exception 'FAIL t_single_vote: cancel left rows=%', n; end if;
  perform pg_temp.as_user(ub);
  perform public.vote_discussion('test-dpa', d_one, array[o2, o2]);      -- 같은 id 두 번은 1표
  perform public.vote_discussion('test-dpa', d_yn, array[y1]);
  perform pg_temp.as_owner();
  select count(*) into n from public.discussion_votes where discussion_id = id_one and member = 'test-db';
  if n <> 1 then raise exception 'FAIL t_single_vote: duplicate id rows=%', n; end if;

  -- ------------------------------------------------------------
  -- t_multi_vote : 여러개에 3개 → 표 3행
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ub);
  perform public.vote_discussion('test-dpa', d_multi, array[m1, m2, m3]);
  perform pg_temp.as_owner();
  select count(*) into n from public.discussion_votes where discussion_id = id_multi and member = 'test-db';
  if n <> 3 then raise exception 'FAIL t_multi_vote: rows=%', n; end if;

  -- ------------------------------------------------------------
  -- t_foreign_option : 다른 논의의 선택지 id · 없는 id → 거절, 내 표는 그대로
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ub);
  perform pg_temp.must_fail('t_foreign_option (다른 논의)',
    format('select public.vote_discussion(%L, %s, array[%s]::bigint[])', 'test-dpa', d_one, m1), msg_foreign);
  perform pg_temp.must_fail('t_foreign_option (섞음)',
    format('select public.vote_discussion(%L, %s, array[%s, %s]::bigint[])', 'test-dpa', d_one, o1, m1), msg_foreign);
  perform pg_temp.must_fail('t_foreign_option (없는 id)',
    format('select public.vote_discussion(%L, %s, array[-1]::bigint[])', 'test-dpa', d_one), msg_foreign);
  perform pg_temp.as_owner();
  select array_agg(option_id)::text into v from public.discussion_votes where discussion_id = id_one and member = 'test-db';
  if v is distinct from format('{%s}', o2) then raise exception 'FAIL t_foreign_option: vote changed to %', v; end if;
  -- 함수를 거치지 않아도(소유자 권한) 복합 외래 키가 다른 논의의 선택지를 막는다
  perform pg_temp.must_fail('t_foreign_option (owner direct insert)',
    format('insert into public.discussion_votes (discussion_id, option_id, member) values (%s, %s, %L)',
           id_one, m1, 'test-da'));

  -- ------------------------------------------------------------
  -- t_locked_options : 표가 생긴 뒤에는 선택지를 못 바꾼다. 표가 없으면 바꾼다
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ua);
  perform pg_temp.must_fail('t_locked_options',
    format('select public.update_discussion(%L, %s, %L::jsonb)', 'test-dpa', d_one, '{"options": ["a", "b"]}'), msg_locked);
  perform pg_temp.must_fail('t_locked_options (의견은 선택지가 없다)',
    format('select public.update_discussion(%L, %s, %L::jsonb)', 'test-dpa', d_op, '{"options": ["a", "b"]}'));
  d_edit := public.create_discussion('test-dpa', '고칠 논의', null, '하나', array['a', 'b'], null, null, null);
  perform public.update_discussion('test-dpa', d_edit,
    jsonb_build_object('title', '고친 제목', 'options', jsonb_build_array('x', 'y', 'z'), 'due', v_today + 3));
  perform pg_temp.as_owner();
  select id into id_edit from public.discussions where project_id = pa and no = d_edit;
  select array_agg(label order by position)::text into v from public.discussion_options where discussion_id = id_edit;
  if v is distinct from '{x,y,z}' then raise exception 'FAIL t_locked_options: options=%', v; end if;
  select count(*) into n from public.discussions
   where id = id_edit and title = '고친 제목'
     and due_at = ((v_today + 3) + time '23:59:59') at time zone 'Asia/Seoul';
  if n <> 1 then raise exception 'FAIL t_locked_options: title or due not updated'; end if;
  perform pg_temp.as_user(ua);
  perform public.update_discussion('test-dpa', d_edit, '{"due": null}'::jsonb);    -- 마감 없앰
  perform public.update_discussion('test-dpa', d_edit, '{"body": "내용만"}'::jsonb);  -- due 키 없음 = 그대로
  perform pg_temp.as_owner();
  select count(*) into n from public.discussions where id = id_edit and due_at is null and body = '내용만' and title = '고친 제목';
  if n <> 1 then raise exception 'FAIL t_locked_options: due null / body patch'; end if;
  perform pg_temp.as_user(ua);
  perform pg_temp.must_fail('t_locked_options (모르는 키)',
    format('select public.update_discussion(%L, %s, %L::jsonb)', 'test-dpa', d_edit, '{"kind": "의견"}'));
  perform pg_temp.as_user(ub);
  perform pg_temp.must_fail('t_locked_options (B 는 남의 논의를 못 고친다)',
    format('select public.update_discussion(%L, %s, %L::jsonb)', 'test-dpa', d_edit, '{"title": "B"}'), msg_manager);

  -- ------------------------------------------------------------
  -- t_due : 마감이 지난 논의에는 투표 불가, 댓글은 된다
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ua);
  d_due := public.create_discussion('test-dpa', '마감 논의', null, '하나', array['p', 'q'], v_today + 1, null, null);
  perform pg_temp.as_owner();
  select id into id_due from public.discussions where project_id = pa and no = d_due;
  select id into q1 from public.discussion_options where discussion_id = id_due and position = 1;
  update public.discussions set due_at = now() - interval '2 days' where id = id_due;
  perform pg_temp.as_user(ub);
  perform pg_temp.must_fail('t_due (vote)',
    format('select public.vote_discussion(%L, %s, array[%s]::bigint[])', 'test-dpa', d_due, q1), msg_due);
  c_due := public.comment_discussion('test-dpa', d_due, '마감 뒤 댓글');
  if c_due is null then raise exception 'FAIL t_due: comment after due returned null'; end if;
  -- 지난 마감을 그대로 다시 보내며 제목만 고치면 된다. 다른 지난 날짜는 거절
  perform pg_temp.as_owner();
  select (due_at at time zone 'Asia/Seoul')::date into dd from public.discussions where id = id_due;
  perform pg_temp.as_user(ua);
  perform public.update_discussion('test-dpa', d_due, jsonb_build_object('title', '마감 논의 고침', 'due', dd));
  perform pg_temp.as_owner();
  select count(*) into n from public.discussions
   where id = id_due and title = '마감 논의 고침' and due_at < now() and (due_at at time zone 'Asia/Seoul')::date = dd;
  if n <> 1 then raise exception 'FAIL t_due: unchanged past due with title edit'; end if;
  perform pg_temp.as_user(ua);
  perform pg_temp.must_fail('t_due (다른 지난 날짜)',
    format('select public.update_discussion(%L, %s, %L::jsonb)', 'test-dpa', d_due,
           jsonb_build_object('due', v_today - 5)), msg_due_past);

  -- ------------------------------------------------------------
  -- t_close_reopen
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ub);
  perform pg_temp.must_fail('t_close_reopen (B 닫기)',
    format('select public.close_discussion(%L, %s, %L)', 'test-dpa', d_due, '결론'), msg_manager);
  perform pg_temp.as_user(ua);
  perform pg_temp.must_fail('t_close_reopen (결론 null)',
    format('select public.close_discussion(%L, %s, null)', 'test-dpa', d_due), msg_conclusion);
  perform pg_temp.must_fail('t_close_reopen (결론 공백)',
    format('select public.close_discussion(%L, %s, %L)', 'test-dpa', d_due, '   '), msg_conclusion);
  perform public.close_discussion('test-dpa', d_due, '  이렇게 정함  ');
  perform pg_temp.as_owner();
  select count(*) into n from public.discussions
   where id = id_due and closed_at is not null and closed_by = 'test-da' and conclusion = '이렇게 정함';
  if n <> 1 then raise exception 'FAIL t_close_reopen: not closed'; end if;
  perform pg_temp.as_user(ua);
  perform pg_temp.must_fail('t_close_reopen (두 번 닫기)',
    format('select public.close_discussion(%L, %s, %L)', 'test-dpa', d_due, '또'));
  perform pg_temp.as_user(ub);
  perform pg_temp.must_fail('t_close_reopen (닫힌 뒤 투표)',
    format('select public.vote_discussion(%L, %s, array[%s]::bigint[])', 'test-dpa', d_due, q1), msg_closed);
  perform pg_temp.must_fail('t_close_reopen (닫힌 뒤 댓글)',
    format('select public.comment_discussion(%L, %s, %L)', 'test-dpa', d_due, '늦은 댓글'), msg_closed);
  perform pg_temp.must_fail('t_close_reopen (닫힌 뒤 내 댓글 지우기)',
    format('select public.delete_discussion_comment(%L, %s)', 'test-dpa', c_due), msg_closed);
  perform pg_temp.must_fail('t_close_reopen (B 다시 열기)',
    format('select public.reopen_discussion(%L, %s, null, true)', 'test-dpa', d_due), msg_manager);
  perform pg_temp.as_user(ua);
  perform public.delete_discussion_comment('test-dpa', c_due);       -- 관리자는 닫힌 뒤에도 지운다
  perform pg_temp.as_owner();
  select count(*) into n from public.discussion_comments where id = c_due;
  if n <> 0 then raise exception 'FAIL t_close_reopen: admin delete on closed discussion'; end if;
  perform pg_temp.as_user(ua);
  perform pg_temp.must_fail('t_close_reopen (닫힌 뒤 고치기)',
    format('select public.update_discussion(%L, %s, %L::jsonb)', 'test-dpa', d_due, '{"title": "x"}'), msg_closed);
  perform pg_temp.must_fail('t_close_reopen (지난 마감 그대로 열기)',
    format('select public.reopen_discussion(%L, %s, null, false)', 'test-dpa', d_due), msg_reopen_due);
  perform public.reopen_discussion('test-dpa', d_due, null, true);
  perform pg_temp.as_owner();
  select count(*) into n from public.discussions
   where id = id_due and closed_at is null and closed_by is null and conclusion is null and due_at is null;
  if n <> 1 then raise exception 'FAIL t_close_reopen: reopen (no due) did not clear'; end if;
  perform pg_temp.as_user(ua);
  perform pg_temp.must_fail('t_close_reopen (열린 것 다시 열기)',
    format('select public.reopen_discussion(%L, %s, null, true)', 'test-dpa', d_due));
  perform public.close_discussion('test-dpa', d_due, '다시 정함');
  perform public.reopen_discussion('test-dpa', d_due, v_today + 5, false);
  perform pg_temp.as_owner();
  select count(*) into n from public.discussions
   where id = id_due and closed_at is null and conclusion is null
     and due_at = ((v_today + 5) + time '23:59:59') at time zone 'Asia/Seoul';
  if n <> 1 then raise exception 'FAIL t_close_reopen: reopen with new due'; end if;
  perform pg_temp.as_user(ub);
  perform public.vote_discussion('test-dpa', d_due, array[q1]);     -- 새 마감이면 다시 투표된다

  -- ------------------------------------------------------------
  -- t_comment_perm : 남의 댓글은 못 고친다. 관리자는 남의 댓글을 지운다. 일반 팀원은 못 지운다
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ub);
  c_b := public.comment_discussion('test-dpa', d_one, 'B 의견');
  perform pg_temp.as_user(ua);
  c_a := public.comment_discussion('test-dpa', d_one, 'A 의견');
  perform pg_temp.must_fail('t_comment_perm (A 가 B 댓글 고치기)',
    format('select public.update_discussion_comment(%L, %s, %L)', 'test-dpa', c_b, '고침'), msg_own_comment);
  perform pg_temp.as_user(ub);
  perform public.update_discussion_comment('test-dpa', c_b, 'B 고침');
  perform pg_temp.as_owner();
  select count(*) into n from public.discussion_comments where id = c_b and body = 'B 고침' and edited_at is not null;
  if n <> 1 then raise exception 'FAIL t_comment_perm: own edit'; end if;
  perform pg_temp.as_user(ub);
  perform pg_temp.must_fail('t_comment_perm (B 가 A 댓글 지우기)',
    format('select public.delete_discussion_comment(%L, %s)', 'test-dpa', c_a), msg_del_comment);
  perform pg_temp.must_fail('t_comment_perm (다른 프로젝트의 댓글 id)',
    format('select public.delete_discussion_comment(%L, %s)', 'test-dpc', c_a), msg_not_mine);
  perform pg_temp.as_user(ua);
  perform public.delete_discussion_comment('test-dpa', c_b);           -- 관리자는 남의 댓글을 지운다
  perform pg_temp.as_owner();
  select count(*) into n from public.discussion_comments where id in (c_a, c_b);
  if n <> 1 then raise exception 'FAIL t_comment_perm: after admin delete rows=%', n; end if;

  -- ------------------------------------------------------------
  -- t_delete_perm : 올린 사람은 남의 표 · 댓글이 없을 때만 지운다. 관리자는 지운다
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ub);
  perform pg_temp.must_fail('t_delete_perm (B 가 A 의 논의)',
    format('select public.delete_discussion(%L, %s)', 'test-dpa', d_multi), msg_manager);
  d_b1 := public.create_discussion('test-dpa', 'B 혼자', null, '하나', array['x', 'y'], null, null, null);
  perform pg_temp.as_owner();
  select id into id_b1 from public.discussions where project_id = pa and no = d_b1;
  select id into tmp from public.discussion_options where discussion_id = id_b1 and position = 1;
  perform pg_temp.as_user(ub);
  perform public.vote_discussion('test-dpa', d_b1, array[tmp]);
  perform public.comment_discussion('test-dpa', d_b1, '내 댓글');
  perform public.delete_discussion('test-dpa', d_b1);                  -- 내 표 · 댓글만 있으면 지운다
  perform pg_temp.as_owner();
  select (select count(*) from public.discussions where id = id_b1)
       + (select count(*) from public.discussion_options where discussion_id = id_b1)
       + (select count(*) from public.discussion_votes where discussion_id = id_b1)
       + (select count(*) from public.discussion_comments where discussion_id = id_b1) into n;
  if n <> 0 then raise exception 'FAIL t_delete_perm: own delete left rows=%', n; end if;

  perform pg_temp.as_user(ub);
  d_b2 := public.create_discussion('test-dpa', 'B 댓글 붙음', null, '의견', null, null, null, null);
  d_b3 := public.create_discussion('test-dpa', 'B 표 붙음', null, '찬반', null, null, null, null);
  perform pg_temp.as_owner();
  select o.id into tmp from public.discussion_options o join public.discussions d on d.id = o.discussion_id
   where d.project_id = pa and d.no = d_b3 and o.position = 1;
  perform pg_temp.as_user(ua);
  perform public.comment_discussion('test-dpa', d_b2, 'A 의 댓글');
  perform public.vote_discussion('test-dpa', d_b3, array[tmp]);
  perform pg_temp.as_user(ub);
  perform pg_temp.must_fail('t_delete_perm (남의 댓글)',
    format('select public.delete_discussion(%L, %s)', 'test-dpa', d_b2), msg_others);
  perform pg_temp.must_fail('t_delete_perm (남의 표)',
    format('select public.delete_discussion(%L, %s)', 'test-dpa', d_b3), msg_others);
  perform pg_temp.as_user(ua);
  perform public.delete_discussion('test-dpa', d_b2);
  perform public.delete_discussion('test-dpa', d_b3);
  perform pg_temp.as_owner();
  select count(*) into n from public.discussions where project_id = pa and no in (d_b2, d_b3);
  if n <> 0 then raise exception 'FAIL t_delete_perm: admin delete left rows=%', n; end if;

  -- ------------------------------------------------------------
  -- t_task_link : 다른 프로젝트 할 일 번호 거절. 할 일을 지우면 연결만 비운다
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ua);
  perform pg_temp.must_fail('t_task_link (create)',
    $q$select public.create_discussion('test-dpa', 'x', null, '의견', null, null, 2, null)$q$, msg_task);
  d_task := public.create_discussion('test-dpa', '할 일 연결', null, '의견', null, null, 1, null);
  perform pg_temp.must_fail('t_task_link (update)',
    format('select public.update_discussion(%L, %s, %L::jsonb)', 'test-dpa', d_task, '{"task_no": 2}'), msg_task);
  j := public.discussion_detail('test-dpa', d_task);
  if (j->>'task_no')::int is distinct from 1 or j->>'task_title' is distinct from 'A 할 일' then
    raise exception 'FAIL t_task_link: detail task=% %', j->>'task_no', j->>'task_title';
  end if;
  delete from public.tasks where id = ta1;
  perform pg_temp.as_owner();
  select id into id_task from public.discussions where project_id = pa and no = d_task;
  select count(*) into n from public.discussions where id = id_task and task_id is null;
  if n <> 1 then raise exception 'FAIL t_task_link: task_id not cleared on task delete'; end if;
  perform pg_temp.as_user(ua);
  j := public.discussion_detail('test-dpa', d_task);
  if j->'task_no' <> 'null'::jsonb then raise exception 'FAIL t_task_link: detail task_no after delete=%', j->'task_no'; end if;

  -- ------------------------------------------------------------
  -- t_validation : 제목 101자 · 선택지 41자 · 중복 선택지 · 슬랙 링크 · 결론 201자 · 내용 · 댓글
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ua);
  perform pg_temp.must_fail('t_validation (제목 101자)',
    format('select public.create_discussion(%L, %L, null, %L, null, null, null, null)', 'test-dpa', repeat('가', 101), '의견'),
    msg_title);
  perform pg_temp.must_fail('t_validation (제목 공백)',
    format('select public.create_discussion(%L, %L, null, %L, null, null, null, null)', 'test-dpa', '   ', '의견'),
    msg_title);
  perform pg_temp.must_fail('t_validation (선택지 41자)',
    format('select public.create_discussion(%L, %L, null, %L, %L::text[], null, null, null)',
           'test-dpa', 'x', '하나', array['짧음', repeat('나', 41)]), msg_opt_long);
  perform pg_temp.must_fail('t_validation (중복 선택지 공백)',
    format('select public.create_discussion(%L, %L, null, %L, %L::text[], null, null, null)',
           'test-dpa', 'x', '하나', array[' 화 ', '화']), msg_opt_dup);
  perform pg_temp.must_fail('t_validation (중복 선택지 대소문자)',
    format('select public.create_discussion(%L, %L, null, %L, %L::text[], null, null, null)',
           'test-dpa', 'x', '여러개', array['A', 'b', 'a']), msg_opt_dup);
  perform pg_temp.must_fail('t_validation (슬랙 아닌 링크)',
    format('select public.create_discussion(%L, %L, null, %L, null, null, null, %L)',
           'test-dpa', 'x', '의견', 'https://evil.com/slack.com/'), msg_slack);
  perform pg_temp.must_fail('t_validation (http 슬랙)',
    format('select public.create_discussion(%L, %L, null, %L, null, null, null, %L)',
           'test-dpa', 'x', '의견', 'http://team.slack.com/archives/C1'), msg_slack);
  perform pg_temp.must_fail('t_validation (슬랙 501자)',
    format('select public.create_discussion(%L, %L, null, %L, null, null, null, %L)',
           'test-dpa', 'x', '의견', 'https://team.slack.com/' || repeat('a', 478)), msg_slack);
  n := public.create_discussion('test-dpa', '슬랙 링크', null, '의견', null, null, null,
                                'https://team-x.slack.com/archives/C1/p1');
  j := public.discussion_detail('test-dpa', n);
  if j->>'slack_url' is distinct from 'https://team-x.slack.com/archives/C1/p1' then
    raise exception 'FAIL t_validation: slack_url=%', j->>'slack_url';
  end if;
  perform pg_temp.must_fail('t_validation (내용 1001자)',
    format('select public.create_discussion(%L, %L, %L, %L, null, null, null, null)',
           'test-dpa', 'x', repeat('다', 1001), '의견'), msg_body);
  perform pg_temp.must_fail('t_validation (결론 201자)',
    format('select public.close_discussion(%L, %s, %L)', 'test-dpa', d_edit, repeat('결', 201)), msg_concl_long);
  perform pg_temp.must_fail('t_validation (빈 댓글)',
    format('select public.comment_discussion(%L, %s, %L)', 'test-dpa', d_edit, '  '), msg_comment);
  perform pg_temp.must_fail('t_validation (댓글 1001자)',
    format('select public.comment_discussion(%L, %s, %L)', 'test-dpa', d_edit, repeat('라', 1001)), msg_comment);
  perform pg_temp.must_fail('t_validation (고치기 제목 101자)',
    format('select public.update_discussion(%L, %s, %L::jsonb)', 'test-dpa', d_edit,
           jsonb_build_object('title', repeat('가', 101))), msg_title);
  -- 고치기의 마감 · 할 일 번호는 형식이 틀리면 알아보기 쉬운 문구로 거절한다
  foreach q in array array['{"due": ""}', '{"due": "abc"}', '{"due": "2026-02-30"}', '{"due": 5}',
                           '{"due": "2026-1-5"}'] loop
    perform pg_temp.must_fail('t_validation (마감 형식 ' || q || ')',
      format('select public.update_discussion(%L, %s, %L::jsonb)', 'test-dpa', d_edit, q), msg_due_fmt);
  end loop;
  foreach q in array array['{"task_no": ""}', '{"task_no": "abc"}', '{"task_no": 1.5}', '{"task_no": -1}',
                           '{"task_no": true}', '{"task_no": 99999999999}'] loop
    perform pg_temp.must_fail('t_validation (할 일 번호 형식 ' || q || ')',
      format('select public.update_discussion(%L, %s, %L::jsonb)', 'test-dpa', d_edit, q), msg_task_no);
  end loop;
  -- 탭 · 줄바꿈만 있는 글은 빈 글이다
  perform pg_temp.must_fail('t_validation (제목 탭 · 줄바꿈)',
    format('select public.create_discussion(%L, %L, null, %L, null, null, null, null)',
           'test-dpa', E'\t\n \r', '의견'), msg_title);
  perform pg_temp.must_fail('t_validation (선택지 탭 · 줄바꿈은 빈 칸)',
    format('select public.create_discussion(%L, %L, null, %L, %L::text[], null, null, null)',
           'test-dpa', 'x', '하나', array['가', E'\t\n']), msg_opt_count);
  perform pg_temp.must_fail('t_validation (댓글 탭 · 줄바꿈)',
    format('select public.comment_discussion(%L, %s, %L)', 'test-dpa', d_edit, E' \n\t'), msg_comment);
  perform pg_temp.must_fail('t_validation (결론 탭 · 줄바꿈)',
    format('select public.close_discussion(%L, %s, %L)', 'test-dpa', d_edit, E'\n\t '), msg_conclusion);
  n := public.create_discussion('test-dpa', E'\t앞뒤 공백\n', null, '여러개', array[E'\n가\t', ' 나 '], null, null, null);
  perform pg_temp.as_owner();
  select d.title || '|' || array_agg(o.label order by o.position)::text into v
    from public.discussions d join public.discussion_options o on o.discussion_id = d.id
   where d.project_id = pa and d.no = n group by d.title;
  if v is distinct from '앞뒤 공백|{가,나}' then raise exception 'FAIL t_validation: trimmed=%', v; end if;
  perform pg_temp.as_user(ua);
  -- 테이블 제약도 같은 규칙을 지킨다(함수 검사와 이중)
  perform pg_temp.as_owner();
  perform pg_temp.must_fail('t_validation (테이블: 제목 101자)',
    format('insert into public.discussions (project_id, title, kind, created_by) values (%s, %L, %L, %L)',
           pa, repeat('가', 101), '의견', 'test-da'));
  perform pg_temp.must_fail('t_validation (테이블: 슬랙)',
    format('insert into public.discussions (project_id, title, kind, created_by, slack_url) values (%s, %L, %L, %L, %L)',
           pa, 'x', '의견', 'test-da', 'https://evil.com/slack.com/'));
  perform pg_temp.must_fail('t_validation (테이블: 탭 · 줄바꿈 제목)',
    format('insert into public.discussions (project_id, title, kind, created_by) values (%s, %L, %L, %L)',
           pa, E'\t\n', '의견', 'test-da'));
  perform pg_temp.must_fail('t_validation (테이블: 결론 없이 닫힘)',
    format('update public.discussions set closed_at = now() where id = %s', id_edit));

  -- ------------------------------------------------------------
  -- t_counts : 나간 D 의 표는 선택지 표 수에는 세고 참여 수에는 안 센다. 내 상태 · 배지
  --   d_one 상태: D(나감) = 월, B = 화, A = 표 없음. 댓글: D 것, A 것
  -- ------------------------------------------------------------
  perform pg_temp.as_user(ua);
  j := public.discussion_detail('test-dpa', d_one);
  if not (j ?& (list_keys || detail_keys)) then raise exception 'FAIL t_counts: detail keys=%', j; end if;
  if (j->>'voter_count')::int <> 1 or (j->>'member_count')::int <> 2 then
    raise exception 'FAIL t_counts: voter_count=% member_count=%', j->>'voter_count', j->>'member_count';
  end if;
  if (j->'options'->0->>'votes')::int <> 1 or (j->'options'->1->>'votes')::int <> 1
     or (j->'options'->2->>'votes')::int <> 0 then
    raise exception 'FAIL t_counts: option votes=%', j->'options';
  end if;
  if j->'options'->0->'voters'->0->>'member' <> 'test-dd'
     or not (j->'options'->0->'voters'->0->>'left')::boolean
     or (j->'options'->1->'voters'->0->>'left')::boolean then
    raise exception 'FAIL t_counts: voters=%', j->'options';
  end if;
  if (j->>'my_voted')::boolean or not (j->>'my_commented')::boolean or j->'my_option_ids' <> '[]'::jsonb
     or not (j->>'can_manage')::boolean then
    raise exception 'FAIL t_counts: A state voted=% commented=% mine=% manage=%',
      j->>'my_voted', j->>'my_commented', j->'my_option_ids', j->>'can_manage';
  end if;
  if jsonb_array_length(j->'not_voted') <> 1 or j->'not_voted'->0->>'member' <> 'test-da' then
    raise exception 'FAIL t_counts: not_voted=%', j->'not_voted';
  end if;
  if (j->>'comment_count')::int <> 2 or jsonb_array_length(j->'comments') <> 2 then
    raise exception 'FAIL t_counts: comments=%', j->'comments';
  end if;
  select c into r from jsonb_array_elements(j->'comments') c where c->>'member' = 'test-dd';
  if r is null or not (r->>'left')::boolean or r->'choice_labels' <> '["월"]'::jsonb or (r->>'mine')::boolean then
    raise exception 'FAIL t_counts: D comment=%', r;
  end if;
  select c into r from jsonb_array_elements(j->'comments') c where c->>'member' = 'test-da';
  if r is null or (r->>'left')::boolean or not (r->>'mine')::boolean or r->'choice_labels' <> '[]'::jsonb then
    raise exception 'FAIL t_counts: A comment=%', r;
  end if;
  if public.discussion_detail('test-dpa', 999) is not null then
    raise exception 'FAIL t_counts: missing discussion should be null';
  end if;

  perform pg_temp.as_user(ub);
  j := public.discussion_detail('test-dpa', d_one);
  if not (j->>'my_voted')::boolean or (j->>'my_commented')::boolean
     or j->'my_option_ids' <> jsonb_build_array(o2) or (j->>'can_manage')::boolean then
    raise exception 'FAIL t_counts: B state voted=% commented=% mine=% manage=%',
      j->>'my_voted', j->>'my_commented', j->'my_option_ids', j->>'can_manage';
  end if;

  -- 목록
  perform pg_temp.as_user(ua);
  j := public.project_discussions('test-dpa');
  select x into r from jsonb_array_elements(j) x where (x->>'no')::int = d_one;
  if r is null or not (r ?& list_keys) then raise exception 'FAIL t_counts: list row=%', r; end if;
  if (r->>'voter_count')::int <> 1 or (r->>'member_count')::int <> 2 or (r->>'comment_count')::int <> 2
     or (r->>'my_voted')::boolean or not (r->>'my_commented')::boolean or (r->>'overdue')::boolean then
    raise exception 'FAIL t_counts: list row=%', r;
  end if;

  -- 배지: 의견 · 닫힘 · 마감 지남 · 이미 투표한 것은 빠진다. 마감 가까운 순
  d_closed := public.create_discussion('test-dpa', '닫힌 것', null, '하나', array['a', 'b'], null, null, null);
  perform public.close_discussion('test-dpa', d_closed, '끝');
  d_over := public.create_discussion('test-dpa', '마감 지난 것', null, '하나', array['a', 'b'], v_today + 1, null, null);
  d_voted := public.create_discussion('test-dpa', '투표한 것', null, '찬반', null, null, null, null);
  d_soon := public.create_discussion('test-dpa', '곧 마감', null, '찬반', null, v_today + 1, null, null);
  perform pg_temp.as_owner();
  update public.discussions set due_at = now() - interval '1 minute' where project_id = pa and no = d_over;
  select o.id into tmp from public.discussion_options o join public.discussions d on d.id = o.discussion_id
   where d.project_id = pa and d.no = d_voted and o.position = 1;
  perform pg_temp.as_user(ua);
  perform public.vote_discussion('test-dpa', d_voted, array[tmp]);
  j := public.my_pending_discussions('test-dpa');
  if jsonb_array_length(j) = 0 or (j->0->>'no')::int <> d_soon then
    raise exception 'FAIL t_counts: pending first should be D%, got %', d_soon, j;
  end if;
  if not (j->0 ?& array['no', 'title', 'kind', 'due_at', 'voter_count', 'member_count']) then
    raise exception 'FAIL t_counts: pending keys=%', j->0;
  end if;
  select count(*) into n from jsonb_array_elements(j) x
   where (x->>'no')::int in (d_op, d_closed, d_over, d_voted);
  if n <> 0 then raise exception 'FAIL t_counts: pending has excluded rows=%', j; end if;
  select x into r from jsonb_array_elements(j) x where (x->>'no')::int = d_one;
  if r is null or (r->>'voter_count')::int <> 1 or (r->>'member_count')::int <> 2 then
    raise exception 'FAIL t_counts: pending d_one=%', r;
  end if;
  j := public.project_discussions('test-dpa');
  select x into r from jsonb_array_elements(j) x where (x->>'no')::int = d_over;
  if not (r->>'overdue')::boolean then raise exception 'FAIL t_counts: overdue flag=%', r; end if;
  select x into r from jsonb_array_elements(j) x where (x->>'no')::int = d_closed;
  if (r->>'overdue')::boolean or r->>'conclusion' <> '끝' or r->>'closed_by_name' <> 'A' then
    raise exception 'FAIL t_counts: closed row=%', r;
  end if;
  -- B 는 d_one · d_multi 에 투표했으므로 B 의 배지에는 없다
  perform pg_temp.as_user(ub);
  j := public.my_pending_discussions('test-dpa');
  select count(*) into n from jsonb_array_elements(j) x where (x->>'no')::int in (d_one, d_multi, d_op);
  if n <> 0 then raise exception 'FAIL t_counts: B pending=%', j; end if;

  -- ------------------------------------------------------------
  -- t_project_delete_cascades : 프로젝트를 지우면 그 논의 · 선택지 · 표 · 댓글이 함께 지워진다
  --   (할 일에 연결된 논의도: projects → tasks 와 projects → discussions 두 길로 함께 지워진다)
  -- ------------------------------------------------------------
  perform pg_temp.as_user(uc);
  n := public.create_discussion('test-dpc', 'C 할 일 연결', null, '찬반', null, null, 2, null);
  perform public.comment_discussion('test-dpc', n, 'C 댓글');
  j := public.discussion_detail('test-dpc', n);
  perform public.vote_discussion('test-dpc', n, array[(j->'options'->0->>'id')::bigint]);
  perform public.delete_project('test-dpc');
  perform pg_temp.as_owner();
  select count(*) into n from public.discussions where project_id = pc;
  if n <> 0 then raise exception 'FAIL t_project_delete_cascades: discussions=%', n; end if;
  select (select count(*) from public.discussion_votes where member = 'test-dc')
       + (select count(*) from public.discussion_comments where member = 'test-dc') into n;
  if n <> 0 then raise exception 'FAIL t_project_delete_cascades: votes+comments=%', n; end if;
  select count(*) into n from public.discussions where project_id = pa;
  if n = 0 then raise exception 'FAIL t_project_delete_cascades: other project discussions gone'; end if;

  raise exception 'ALL_TESTS_PASSED';
end $$;
