-- dayLine 여러 프로젝트 5 — 이메일 초대 가로채기 막기 · 깃허브 아이디 · 이름 규칙 (2026-12-03)
-- 테스트: supabase/tests/multi_project_test.sql (1 → 2 → 4 → 이 파일 순서로 적용한 뒤 실행)
--
-- 왜: 깃허브 아이디는 본인이 자유롭게 바꾸는 글자다. 지금은 누군가 자기 아이디를 남의 이메일 주소로 바꿔 두면,
--     그 이메일로 보낸 초대가 그 사람 계정에 묶인다(가로채기). 그 주소로는 이메일 초대도 만들 수 없게 된다.
--
-- ■ 바뀌는 것 (지우는 것 없음. 테이블 · 칸 · 정책 · 행 · 권한은 그대로)
--   · invite_member(p_project, p_invitee) — 내용만 교체. 인자 · 응답 · 실행 권한은 그대로
--       - 입력에 '@' 가 있으면 이메일 초대로 저장한다.
--         예외: 그 글자를 깃허브 아이디로 쓰는 계정이 있고, 그 계정의 "확인된" 로그인 이메일도 같은 주소일 때만
--               (= 같은 사람) 지금처럼 그 계정에 묶는 깃허브 초대로 저장한다.
--       - '@' 가 없는 입력은 지금과 같다(초대하는 순간 그 아이디를 쓰는 계정에 묶는 깃허브 초대).
--       - 이미 대기 중인 같은 주소의 깃허브 초대가 있는데 새 규칙으로는 이메일 초대이면,
--         그 줄을 이메일 초대로 바꾼다(묶여 있던 계정을 뗀다). 줄을 지우거나 새로 만들지 않는다.
--       - 어느 경우든 응답은 같다(가입 여부를 캐낼 수 없다).
--   · 새 트리거 함수 _members_check_profile() + 새 트리거 members_check_profile (members 에 추가 · github_id 또는 name 수정 때)
--       - 깃허브 아이디가 "새로 생기거나 실제로 바뀔 때만" 검사한다:
--           비어 있음 · '@' 나 공백이 들어 있음 · 39자 초과 · 다른 사람의 아이디와 대소문자만 다름 → 거절
--       - 이름이 "새로 생기거나 실제로 바뀔 때만" 검사한다: 앞뒤 공백을 뺀 길이가 1~40자가 아니면 거절
--       - 이미 있는 줄은 검사하지 않는다. 아이디에 '@' 가 들어 있는 기존 팀원도 이름 · 직군은 그대로 바꿀 수 있고,
--         아이디를 바꿀 때에만 새 규칙을 따른다.
--       - 프로필 등록(register_member)도 members 에 줄을 넣으므로 같은 검사를 받는다. register_member 는 고치지 않는다.
--   · 새 트리거 함수의 실행 권한은 아무에게도 주지 않는다(다른 트리거 함수와 같게. 트리거는 권한 없이도 돈다).
--
-- ■ 지워지는 것
--   없음. 테이블 · 칸 · 함수 · 트리거 · 행을 지우는 문장이 없다. 기존 행을 막는 제약(check · unique)도 추가하지 않는다.

begin;

-- ============================================================
-- 1. 지정 초대: '@' 가 있는 입력은 "같은 사람"일 때만 깃허브 초대
-- ============================================================
-- 무엇으로 볼지는 이 순서로 정한다. 어느 경우든 응답은 같다(가입 여부를 캐낼 수 없게)
--   (가) '@' 가 없다 → 깃허브 초대. 지금 그 아이디를 쓰는 계정이 있으면(대소문자 무시) 그 계정에 묶는다.
--        없으면 받을 계정이 없다(invitee_user 가 비어 있다)
--   (나) '@' 가 있고, 그 글자를 아이디로 쓰는 계정의 "확인된" 로그인 이메일도 같은 주소다 → 그 계정에 묶는 깃허브 초대
--        (아이디가 본인 이메일인 기존 팀원을 아이디로 초대할 수 있게)
--   (다) 그 밖에 '@' 가 있다 → 이메일 초대. 누가 그 글자를 아이디로 쓰고 있어도 그 계정에 묶지 않는다
-- 받을 계정이 없던 대기 중 초대를 다시 보내면, 지금 그 아이디를 쓰는 계정에 묶는다
create or replace function public.invite_member(p_project text, p_invitee text) returns void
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

  if position('@' in v_inv) > 0 then
    select m.github_id, m.user_id into v_gid, v_user
      from public.members m
      join auth.users u on u.id = m.user_id
     where lower(m.github_id) = v_inv
       and u.email_confirmed_at is not null
       and lower(u.email) = v_inv
     order by (m.github_id = v_raw) desc, m.github_id
     limit 1;
    v_kind := case when v_gid is not null then 'github' else 'email' end;
  else
    select m.github_id, m.user_id into v_gid, v_user
      from public.members m
     where lower(m.github_id) = v_inv
     order by (m.github_id = v_raw) desc, m.github_id
     limit 1;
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
  do update set invitee_kind = excluded.invitee_kind, invitee_user = excluded.invitee_user
   where invitations.invitee_kind = 'github'
     and (   -- 받을 계정이 없던 깃허브 초대를 다시 보냈다 → 지금 그 아이디를 쓰는 계정에 묶는다
             (invitations.invitee_user is null
              and excluded.invitee_kind = 'github' and excluded.invitee_user is not null)
             -- 이 규칙 전에 '@' 주소가 아이디 주인에게 묶였던 초대 → 이메일 초대로 바꾼다
          or excluded.invitee_kind = 'email');
end $$;

-- ============================================================
-- 2. 프로필 규칙: 깃허브 아이디 · 이름 (새로 생기거나 실제로 바뀔 때만)
-- ============================================================
-- security definer: 다른 사람의 아이디와 겹치는지는 RLS 너머(내가 못 보는 프로필)까지 봐야 한다
create or replace function public._members_check_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.github_id is distinct from old.github_id then
    if btrim(coalesce(new.github_id, '')) = '' then
      raise exception '깃허브 아이디를 적어 주세요';
    end if;
    if new.github_id ~ '[@[:space:]]' then
      raise exception '깃허브 아이디에는 @ 나 공백을 쓸 수 없습니다';
    end if;
    if char_length(new.github_id) > 39 then
      raise exception '깃허브 아이디는 39자까지 쓸 수 있습니다';
    end if;
    -- 대소문자만 다른 아이디를 두 사람이 동시에 잡지 못하게, 같은 글자(소문자 기준)끼리는 줄을 세운다
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('members.github_id:' || lower(new.github_id), 0));
    if exists (select 1 from public.members m
                where lower(m.github_id) = lower(new.github_id)
                  and (tg_op = 'INSERT' or m.github_id <> old.github_id)) then
      raise exception '이미 쓰는 아이디입니다';
    end if;
  end if;

  if tg_op = 'INSERT' or new.name is distinct from old.name then
    if btrim(coalesce(new.name, '')) = '' then
      raise exception '이름을 적어 주세요';
    end if;
    if char_length(btrim(new.name)) > 40 then
      raise exception '이름은 40자까지 쓸 수 있습니다';
    end if;
  end if;
  return new;
end $$;

create trigger members_check_profile
  before insert or update of github_id, name on public.members
  for each row execute function public._members_check_profile();

-- 트리거 함수는 직접 부를 일이 없다 (다른 트리거 함수와 같게 실행 권한을 주지 않는다)
revoke execute on function public._members_check_profile() from public, anon, authenticated;

commit;

-- 적용 확인: 트리거 1줄, invite_member 실행 권한은 그대로(authenticated 만)
select
  (select count(*) from pg_catalog.pg_trigger
    where tgrelid = 'public.members'::regclass and tgname = 'members_check_profile')              as members_check_profile_trigger,
  has_function_privilege('authenticated', 'public.invite_member(text, text)', 'execute')          as invite_member_authenticated,
  has_function_privilege('anon', 'public.invite_member(text, text)', 'execute')                   as invite_member_anon,
  has_function_privilege('authenticated', 'public._members_check_profile()', 'execute')           as check_fn_authenticated;
