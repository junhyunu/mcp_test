-- dayLine: 논의(투표 · 댓글) 2 — MCP 키 함수 · 팀원 내보내기에 표 · 댓글 포함 (2026-12-03)
-- 설계: docs/superpowers/specs/2026-12-03-discussions-design.md ("Claude 연결 (MCP)", "데이터")
-- 테스트: supabase/tests/discussions_test.sql
--
-- remove_member 를 바꾸며 함수 안에 delete 가 있어(내보낼 때 그 사람의 표 · 댓글 지우기) 사람이 실행한다.
-- Supabase SQL Editor 에서 한 번만 실행한다. 1(2026-12-03_discussions_1_schema.sql) 바로 뒤에 이어서 실행한다.
-- 전체가 begin … commit 한 묶음이라 중간에 실패하면 아무것도 바뀌지 않는다.
-- 이 파일 자체는 테이블 · 칸 · 정책 · 함수 · 행을 지우지 않는다(함수 안의 delete 는 부를 때만 돈다).
--
-- ■ 새로 생기는 것 — MCP 서버가 키(p_key) + 프로젝트(p_project = slug)로 부르는 함수 10개
--   키 주인이 그 프로젝트의 (나가지 않은) 팀원이 아니면 '없거나 내 프로젝트가 아닙니다',
--   키가 틀리면(폐기한 키 포함) '키가 올바르지 않습니다' (지금 mylog_* · team_* 와 같다).
--   · team (읽기 전용 STABLE — DB 가 쓰기를 막는다. 키의 "마지막 사용" 시각도 건드리지 않는다)
--       team_discussions(p_key, p_project, p_status)   목록. p_status = 진행 중 · 결정됨 · 전체
--       team_discussion(p_key, p_project, p_no)        상세. 없으면 '없는 논의입니다'
--     모양은 웹의 project_discussions · discussion_detail 과 같고 my_* 는 키 주인 기준이다.
--   · mylog (쓰기, 키 주인 이름으로. "마지막 사용" 시각을 남긴다. 규칙은 웹과 같은 _disc_* 가 검사한다)
--       mylog_open_discussion(p_key, p_project, p_title, p_kind, p_options, p_body, p_due, p_task_no, p_slack_url)
--                                                      → {no, title}
--       mylog_update_discussion(p_key, p_project, p_no, p_patch)
--       mylog_vote(p_key, p_project, p_no, p_choices)  선택지를 이름으로(대소문자 · 앞뒤 공백 무시). 빈 목록 = 취소
--                                                      → {no, options: [{label, votes, mine}]}
--       mylog_comment(p_key, p_project, p_no, p_body)  → {id}
--       mylog_update_comment(p_key, p_project, p_id, p_body)
--       mylog_delete_comment(p_key, p_project, p_id)
--       mylog_close_discussion(p_key, p_project, p_no, p_conclusion)
--       mylog_reopen_discussion(p_key, p_project, p_no, p_due, p_no_due)
--     논의 지우기는 MCP 에 넣지 않는다(웹에서 확인 창을 거쳐서만).
--   · 실행 권한: 위 10개만 anon · authenticated 에 준다(키가 곧 인증이다. 지금 mylog_* 와 같다).
--
-- ■ 바뀌는 것 (create or replace — 이름 · 인자 · 실행 권한은 그대로)
--   · _remove_counts          : 돌려주는 값에 deleted_votes(그 사람의 그 프로젝트 표 수) · deleted_comments(댓글 수) 추가
--   · remove_member_preview   : 위 숫자를 그대로 돌려준다(함수 본문은 그대로, 다시 써서 위치만 이 파일에 둔다)
--   · remove_member           : "기록도 지우기"(p_delete_data = 참)이면 그 사람의 그 프로젝트 표 · 댓글도 지운다.
--                               그 사람이 올린 논의는 남긴다. 나머지 줄은 그대로다.
--                               지우기 전에 그 사람의 팀원 줄을 잠근다(동시에 들어오는 표 · 댓글이 남지 않게. 아래 설명)
--
-- ■ 지워지는 것
--   없음. 테이블 · 칸 · 정책 · 함수 · 트리거 · 행을 지우는 문장이 없다.
--
-- ■ 건드리지 않는 것
--   _member_by_key · _member_by_key_ro · _project_by_key · 지금 있는 mylog_* · team_* 함수,
--   api_keys 의 행, auth.users, 다른 앱의 테이블(facecheck_photos 등)

begin;

-- ============================================================
-- 1. team: 읽기 전용 (STABLE, _member_by_key_ro — "마지막 사용" 시각을 남기지 않는다)
-- ============================================================
-- 목록. 진행 중 = 안 닫힘(마감 지난 것 포함), 결정됨 = 닫힘, 전체 = 모두. 순서는 웹 목록과 같다(최근 올린 순)
create function public.team_discussions(p_key text, p_project text, p_status text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v     text := public._member_by_key_ro(p_key);
  v_pid bigint := public._project_by_key(v, p_project);
begin
  if p_status is null or p_status not in ('진행 중', '결정됨', '전체') then
    raise exception '상태는 진행 중 · 결정됨 · 전체 중 하나입니다';
  end if;
  return coalesce((
    select jsonb_agg(x order by i)
      from jsonb_array_elements(public._disc_list(v_pid, v)) with ordinality e(x, i)
     where p_status = '전체'
        or (p_status = '진행 중' and x->>'closed_at' is null)
        or (p_status = '결정됨' and x->>'closed_at' is not null)), '[]'::jsonb);
end $$;

-- 상세. 없으면 오류(웹은 null 을 받아 404 를 보이지만, MCP 는 문구가 낫다)
create function public.team_discussion(p_key text, p_project text, p_no int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v     text := public._member_by_key_ro(p_key);
  v_pid bigint := public._project_by_key(v, p_project);
  j     jsonb;
begin
  j := public._disc_detail(v_pid, v, p_no);
  if j is null then raise exception '없는 논의입니다'; end if;
  return j;
end $$;

-- ============================================================
-- 2. mylog: 쓰기 (VOLATILE, _member_by_key — "마지막 사용" 시각을 남긴다)
--    VOLATILE 이어야 문장마다 새로 읽는다(논의 행 잠금을 기다린 뒤 최신 상태로 검사하려면 필요하다)
-- ============================================================
-- 논의 올리기 → {no, title}. 인자 순서가 웹(create_discussion)과 다르니 이름을 보고 넘긴다
create function public.mylog_open_discussion(p_key text, p_project text, p_title text, p_kind text,
                                             p_options text[], p_body text, p_due date, p_task_no int,
                                             p_slack_url text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v     text := public._member_by_key(p_key);
  v_pid bigint := public._project_by_key(v, p_project);
  v_no  int;
begin
  v_no := public._disc_create(v_pid, v, p_title, p_body, p_kind, p_options, p_due, p_task_no, p_slack_url);
  return (select jsonb_build_object('no', d.no, 'title', d.title)
            from public.discussions d where d.project_id = v_pid and d.no = v_no);
end $$;

-- 논의 고치기. p_patch 는 웹과 같다(title · body · due · options · task_no · slack_url)
create function public.mylog_update_discussion(p_key text, p_project text, p_no int, p_patch jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v     text := public._member_by_key(p_key);
  v_pid bigint := public._project_by_key(v, p_project);
begin
  perform public._disc_update(v_pid, v, p_no, p_patch);
end $$;

-- 투표: 선택지를 이름으로 받는다. 앞뒤 공백(탭 · 줄바꿈 포함)을 빼고 대소문자를 무시해 찾는다.
-- 없는 이름이 하나라도 있으면 아무것도 바꾸지 않고 '없는 선택지입니다: <앞뒤 공백을 뺀 이름>'. null 은 건너뛴다.
-- 빈 목록 = 내 표 취소. 닫힘 · 마감 · 1표 규칙은 _disc_vote 가 (논의 행을 잠근 뒤) 검사한다.
-- 돌려줌: {no, options: [{label, votes, mine}]} — 선택지 순서대로, 투표 뒤의 표 수
create function public.mylog_vote(p_key text, p_project text, p_no int, p_choices text[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v       text := public._member_by_key(p_key);
  v_pid   bigint := public._project_by_key(v, p_project);
  v_id    bigint;
  v_kind  text;
  v_bad   text;
  v_ids   bigint[];
begin
  select d.id, d.kind into v_id, v_kind from public.discussions d where d.project_id = v_pid and d.no = p_no;
  if v_id is null then raise exception '없는 논의입니다'; end if;

  -- 의견만 논의는 선택지가 없다 → 이름을 찾지 않고 _disc_vote 가 '투표가 없는 논의입니다' 를 내게 한다
  if v_kind <> '의견' then
    select public._disc_trim(c) into v_bad
      from unnest(coalesce(p_choices, '{}'::text[])) with ordinality u(c, i)
     where c is not null
       and not exists (select 1 from public.discussion_options o
                        where o.discussion_id = v_id and lower(o.label) = lower(public._disc_trim(c)))
     order by i
     limit 1;
    if found then raise exception '없는 선택지입니다: %', v_bad; end if;
  end if;
  -- 같은 논의 안에서 대소문자 무시 이름은 겹치지 않으므로(discussion_options_label_key) 이름마다 하나다
  v_ids := array(select o.id
                   from unnest(coalesce(p_choices, '{}'::text[])) c
                   join public.discussion_options o
                     on o.discussion_id = v_id and lower(o.label) = lower(public._disc_trim(c)));

  perform public._disc_vote(v_pid, v, p_no, v_ids);

  return jsonb_build_object(
    'no', p_no,
    'options', coalesce((
      select jsonb_agg(jsonb_build_object(
               'label', o.label,
               'votes', (select count(*) from public.discussion_votes x
                          where x.discussion_id = v_id and x.option_id = o.id),
               'mine', exists (select 1 from public.discussion_votes x
                                where x.discussion_id = v_id and x.option_id = o.id and x.member = v))
               order by o.position)
        from public.discussion_options o
       where o.discussion_id = v_id), '[]'::jsonb));
end $$;

-- 댓글 달기 → {id}
create function public.mylog_comment(p_key text, p_project text, p_no int, p_body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v     text := public._member_by_key(p_key);
  v_pid bigint := public._project_by_key(v, p_project);
begin
  return jsonb_build_object('id', public._disc_comment(v_pid, v, p_no, p_body));
end $$;

-- 내 댓글 고치기
create function public.mylog_update_comment(p_key text, p_project text, p_id bigint, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v     text := public._member_by_key(p_key);
  v_pid bigint := public._project_by_key(v, p_project);
begin
  perform public._disc_update_comment(v_pid, v, p_id, p_body);
end $$;

-- 댓글 지우기 (내 댓글, 관리자는 남의 댓글도)
create function public.mylog_delete_comment(p_key text, p_project text, p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v     text := public._member_by_key(p_key);
  v_pid bigint := public._project_by_key(v, p_project);
begin
  perform public._disc_delete_comment(v_pid, v, p_id);
end $$;

-- 결론 적고 닫기 (올린 사람 · 관리자)
create function public.mylog_close_discussion(p_key text, p_project text, p_no int, p_conclusion text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v     text := public._member_by_key(p_key);
  v_pid bigint := public._project_by_key(v, p_project);
begin
  perform public._disc_close(v_pid, v, p_no, p_conclusion);
end $$;

-- 다시 열기 (올린 사람 · 관리자). p_no_due = 참 → 마감 없앰, p_due → 새 마감, 둘 다 없음 → 그대로
create function public.mylog_reopen_discussion(p_key text, p_project text, p_no int, p_due date,
                                               p_no_due boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v     text := public._member_by_key(p_key);
  v_pid bigint := public._project_by_key(v, p_project);
begin
  perform public._disc_reopen(v_pid, v, p_no, p_due, p_no_due);
end $$;

-- ============================================================
-- 3. 팀원 내보내기: 표 · 댓글도 (2026-12-02_multi_project_1_schema.sql 의 함수를 다시 쓴다)
--    지금 줄은 그대로 두고, 표 · 댓글에 관한 줄만 더했다
-- ============================================================
-- 데이터까지 지우며 내보낼 때 무엇이 얼마나 바뀌는지
--   deleted_logs     : 그 사람의 기록
--   deleted_tasks    : 그 사람의 할 일 중 다른 팀원의 기록이 없는 것
--   unassigned_tasks : 다른 팀원의 기록이 붙어 있어 담당자만 비우고 남기는 할 일
--   deleted_votes    : 그 사람이 그 프로젝트 논의에 넣은 표(선택지 하나 = 1. 여러 개 고르기는 고른 만큼)
--   deleted_comments : 그 사람이 그 프로젝트 논의에 단 댓글
create or replace function public._remove_counts(p_pid bigint, p_member text) returns jsonb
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
         and exists (select 1 from public.work_logs w where w.task_id = t.id and w.member <> p_member)),
    'deleted_votes', (
      select count(*) from public.discussion_votes v
        join public.discussions d on d.id = v.discussion_id
       where d.project_id = p_pid and v.member = p_member),
    'deleted_comments', (
      select count(*) from public.discussion_comments c
        join public.discussions d on d.id = c.discussion_id
       where d.project_id = p_pid and c.member = p_member));
end $$;

-- 내보내기 전에 보여 줄 숫자 (데이터까지 지울 때 기준)
create or replace function public.remove_member_preview(p_project text, p_member text) returns jsonb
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
-- p_delete_data 가 참이면 그 사람이 그 프로젝트 논의에 넣은 표 · 단 댓글도 지운다. 그 사람이 올린 논의는 남긴다.
-- 그 사람에게 가 있던 대기 중 초대도 취소한다(내보낸 뒤에는 새로 초대해야 들어온다)
--
-- 잠금 순서: 프로젝트 행(_project_id_locked) → 그 사람의 팀원 줄. 논의 쓰기 함수(_disc_*)는
--   "(올리기만 프로젝트 행 →) 팀원 줄(for share) → 논의 행" 순이라 서로 거꾸로 기다리지 않는다.
--   지우기 전에 팀원 줄을 잠그므로, 그 사람이 쓰던 표 · 댓글이 commit 될 때까지 기다린 뒤 (새로 읽어) 지우고,
--   그 뒤에 온 그 사람의 쓰기는 '없거나 내 프로젝트가 아닙니다' 로 막힌다 → 내보낸 뒤에 표 · 댓글이 남지 않는다.
create or replace function public.remove_member(p_project text, p_member text, p_delete_data boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  -- 프로젝트 행을 잠근 뒤의 상태로 "내가 관리자인지"를 확인한다
  v_pid bigint := public._project_id_locked(p_project, true);
  v_me  text := public.current_member();
  v_uid uuid;
  v_out jsonb := jsonb_build_object('deleted_tasks', 0, 'deleted_logs', 0, 'unassigned_tasks', 0,
                                    'deleted_votes', 0, 'deleted_comments', 0);
begin
  if p_member = v_me then
    raise exception '나 자신은 내보낼 수 없습니다. 프로젝트 나가기를 쓰세요';
  end if;
  if not exists (select 1 from public.project_members pm where pm.project_id = v_pid and pm.member = p_member) then
    raise exception '이 프로젝트의 팀원이 아닙니다';
  end if;
  select m.user_id into v_uid from public.members m where m.github_id = p_member;

  if coalesce(p_delete_data, false) then
    -- 지우기 전에 그 사람의 팀원 줄을 잠근다(위 "잠금 순서"). 아래 update 와 같은 세기의 잠금이다
    perform 1 from public.project_members pm
      where pm.project_id = v_pid and pm.member = p_member
        for no key update;
    v_out := public._remove_counts(v_pid, p_member);
    delete from public.work_logs where project_id = v_pid and member = p_member;
    -- 그 사람의 기록을 지운 뒤에도 기록이 남아 있는 할 일 = 남의 기록이 붙은 할 일
    delete from public.tasks t
     where t.project_id = v_pid and t.assignee = p_member
       and not exists (select 1 from public.work_logs w where w.task_id = t.id);
    update public.tasks set assignee = null where project_id = v_pid and assignee = p_member;
    -- 그 사람의 표 · 댓글 (그 프로젝트 논의의 것만. 논의 자체는 남긴다)
    delete from public.discussion_votes v
     using public.discussions d
     where d.id = v.discussion_id and d.project_id = v_pid and v.member = p_member;
    delete from public.discussion_comments c
     using public.discussions d
     where d.id = c.discussion_id and d.project_id = v_pid and c.member = p_member;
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

-- ============================================================
-- 4. 권한: 새 함수는 모두 회수한 뒤, 키로 부르는 10개만 anon · authenticated 에 준다
--    (create or replace 한 3개는 지금 권한이 그대로 남는다. 안에서만 쓰는 _remove_counts 는 한 번 더 회수)
-- ============================================================
revoke execute on function
  public.team_discussions(text, text, text),
  public.team_discussion(text, text, int),
  public.mylog_open_discussion(text, text, text, text, text[], text, date, int, text),
  public.mylog_update_discussion(text, text, int, jsonb),
  public.mylog_vote(text, text, int, text[]),
  public.mylog_comment(text, text, int, text),
  public.mylog_update_comment(text, text, bigint, text),
  public.mylog_delete_comment(text, text, bigint),
  public.mylog_close_discussion(text, text, int, text),
  public.mylog_reopen_discussion(text, text, int, date, boolean),
  public._remove_counts(bigint, text)
  from public, anon, authenticated;

-- 키가 곧 인증이므로 비로그인(anon) 자리에서 부를 수 있어야 한다
grant execute on function
  public.team_discussions(text, text, text),
  public.team_discussion(text, text, int),
  public.mylog_open_discussion(text, text, text, text, text[], text, date, int, text),
  public.mylog_update_discussion(text, text, int, jsonb),
  public.mylog_vote(text, text, int, text[]),
  public.mylog_comment(text, text, int, text),
  public.mylog_update_comment(text, text, bigint, text),
  public.mylog_delete_comment(text, text, bigint),
  public.mylog_close_discussion(text, text, int, text),
  public.mylog_reopen_discussion(text, text, int, date, boolean)
  to anon, authenticated;

commit;

-- 적용 뒤 확인: 10줄. team_* 2개는 volatile = s, mylog_* 8개는 v. 모두 anon_can_call = true
select p.proname                                       as function,
       pg_get_function_identity_arguments(p.oid)        as arguments,
       p.provolatile                                    as volatile,
       has_function_privilege('anon', p.oid, 'execute') as anon_can_call
  from pg_catalog.pg_proc p
 where p.pronamespace = 'public'::regnamespace
   and p.proname in ('team_discussions', 'team_discussion', 'mylog_open_discussion', 'mylog_update_discussion',
                     'mylog_vote', 'mylog_comment', 'mylog_update_comment', 'mylog_delete_comment',
                     'mylog_close_discussion', 'mylog_reopen_discussion')
 order by p.provolatile, p.proname;
