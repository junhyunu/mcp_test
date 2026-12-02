-- dayLine 데모 프로젝트 넣기 (2026-12-02) — 화면 · 기능 점검용 예시 데이터
--
-- ■ 하는 일 (지우는 것 없음, 행 추가만)
--   · 프로젝트 1개: 주소 'demo', 이름 '데모 프로젝트'. 지금 로그인해 쓰는 계정(프로필이 있는 계정 1개)이 관리자
--   · 가짜 팀원 프로필 5명(members, github_id 가 'demo-' 로 시작, 로그인 계정 없음) → 이 프로젝트에만 들어간다
--     (그중 1명은 '나감' 상태)
--   · 할 일 24개(상태 · 마감 · 만든 날짜를 섞음), 작업 기록 40개(최근 14일에 흩어 놓음)
--   · 다른 프로젝트(dayline) · 다른 앱(facecheck) · 가입 계정(auth.users) · 키는 건드리지 않는다
-- ■ 지우기: supabase/demo/2026-12-02_demo_project_remove.sql (사람이 SQL Editor 에서 실행)
-- 한 번만 실행한다. 이미 'demo' 프로젝트나 'demo-' 팀원이 있으면 아무것도 하지 않고 멈춘다.

do $$
declare
  v_me    text;
  v_pid   bigint;
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_ids   bigint[] := '{}';
  v_id    bigint;
  i int;
  -- 할 일: 제목, 담당자(me 또는 demo-…), 상태, 마감(오늘 기준 일수, null 은 마감 없음), 만든 지 며칠
  t_title  text[] := array[
    '로그인 화면 구현', '회원가입 폼 검증', '프로젝트 카드 디자인', '전환기 메뉴 키보드 조작', '초대 링크 복사 버튼',
    '랜딩 히어로 문구', '랜딩 기능 소개 3단', '대시보드 빈 상태', '다크 모드 대비 점검', '팀원 표 정렬',
    '작업 기록 메모 200자 제한', 'MCP 프로젝트 지정', '구글 로그인 설정 문서', '휴대폰 상단 바', '마감 임박 알림 문구',
    '사용자 인터뷰 5명', '경쟁 서비스 정리', '온보딩 메일 초안', '발표 자료 목차', '데모 영상 대본',
    '접근성 키보드 점검', '프로젝트 삭제 확인 창', '아이콘 세트 정리', '배포 환경변수 정리'];
  t_who    text[] := array[
    'me', 'demo-minji', 'me', 'demo-doyun', 'demo-minji',
    'demo-hayoon', 'me', 'me', 'me', 'demo-doyun',
    'demo-minji', 'demo-doyun', 'demo-seojun', 'me', 'demo-hayoon',
    'demo-seojun', 'demo-seojun', 'demo-hayoon', 'demo-seojun', 'demo-hayoon',
    'me', 'demo-minji', 'demo-jiwoo', 'demo-doyun'];
  t_status text[] := array[
    '완료', '완료', '진행 중', '진행 중', '완료',
    '할 일', '진행 중', '할 일', '완료', '할 일',
    '완료', '진행 중', '완료', '할 일', '할 일',
    '완료', '진행 중', '할 일', '할 일', '할 일',
    '할 일', '진행 중', '완료', '할 일'];
  t_due    int[] := array[
    -3, -1, 2, 1, -5,
    6, 4, 9, -8, null,
    -2, 0, -6, 12, 3,
    -4, 5, 10, 7, 14,
    null, 2, -10, -1];
  t_age    int[] := array[
    20, 19, 18, 17, 16,
    15, 14, 13, 12, 11,
    10, 9, 9, 8, 7,
    7, 6, 5, 4, 3,
    3, 2, 21, 1];
  -- 작업 기록: 할 일 번째(1부터), 누가, 며칠 전, 몇 시, 메모
  l_task int[] := array[
    1, 1, 2, 2, 3, 3, 3, 4, 4, 5,
    5, 6, 7, 7, 7, 9, 9, 10, 11, 12,
    12, 12, 13, 13, 16, 16, 17, 17, 18, 19,
    22, 22, 3, 7, 4, 12, 17, 1, 9, 6];
  l_who  text[] := array[
    'me', 'me', 'demo-minji', 'demo-minji', 'me', 'me', 'demo-hayoon', 'demo-doyun', 'demo-doyun', 'demo-minji',
    'demo-minji', 'demo-hayoon', 'me', 'me', 'demo-seojun', 'me', 'me', 'demo-doyun', 'demo-minji', 'demo-doyun',
    'demo-doyun', 'me', 'demo-seojun', 'demo-seojun', 'demo-seojun', 'demo-seojun', 'demo-seojun', 'demo-hayoon', 'demo-hayoon', 'demo-seojun',
    'demo-minji', 'demo-minji', 'me', 'me', 'demo-doyun', 'demo-doyun', 'demo-seojun', 'demo-minji', 'me', 'demo-hayoon'];
  l_ago  int[] := array[
    13, 12, 13, 11, 10, 6, 5, 9, 2, 12,
    11, 8, 7, 3, 4, 9, 8, 6, 10, 5,
    1, 0, 9, 7, 8, 6, 4, 1, 3, 2,
    1, 0, 0, 0, 0, 0, 0, 14, 7, 2];
  l_hour int[] := array[
    10, 15, 11, 17, 14, 10, 16, 13, 18, 9,
    14, 11, 15, 10, 16, 11, 19, 13, 17, 10,
    15, 9, 14, 12, 10, 16, 11, 18, 13, 15,
    20, 11, 9, 14, 10, 16, 12, 11, 17, 9];
  l_note text[] := array[
    '레이아웃 잡음', '오류 문구 정리하고 완료', '이메일 형식 검사 추가', '비밀번호 규칙 반영', '카드 4장 배치 시안',
    '제목 16px 로 키움', '진행률 막대 색 대비 확인', '방향키 이동 구현', 'Esc · 바깥 클릭 닫기', '클립보드 복사 + 알림',
    '복사 실패 시 글자 선택', '히어로 문구 초안 3개', '3단 레이아웃 잡음', '휴대폰에서 쌓이게', '문구 다듬기 의견',
    '라이트 · 다크 대비표 작성', 'AA 미달 2곳 수정', '이름순 · 최근 기록순', '200자 넘으면 자르기', '.dayline.json 읽기',
    '프로젝트 모를 때 묻기', '테스트 34개 통과', '설정 순서 문서화', 'Site URL 주의 추가', '인터뷰 질문지',
    '3명 진행, 요약 정리', '5개 서비스 비교표', '가격 · 초대 방식 정리', '메일 제목 후보', '목차 8장',
    '이름 입력 확인 로직', '삭제 버튼 켜짐 조건', '전환기 아이콘 정렬', '기능 소개 문구 줄이기', '포커스 돌아오기 수정',
    'mylog 도구 정리', '경쟁 서비스 스크린샷', '첫 기록', '대비 재점검', '히어로 이미지 대신 미리보기'];
begin
  if exists (select 1 from public.projects where slug = 'demo')
     or exists (select 1 from public.members where github_id like 'demo-%') then
    raise exception '이미 데모 데이터가 있습니다. 먼저 지우기 SQL 을 실행하세요.';
  end if;

  select github_id into v_me from public.members where user_id is not null;
  if (select count(*) from public.members where user_id is not null) <> 1 then
    raise exception '프로필이 있는 계정이 정확히 1개가 아닙니다. 데모의 관리자를 정할 수 없어 멈춥니다.';
  end if;

  insert into public.members (github_id, name, role) values
    ('demo-minji',  '김민지', '개발'),
    ('demo-seojun', '이서준', 'PO'),
    ('demo-hayoon', '박하윤', '마케팅'),
    ('demo-doyun',  '최도윤', '개발'),
    ('demo-jiwoo',  '정지우', '디자인');

  insert into public.projects (slug, name, description, created_by)
  values ('demo', '데모 프로젝트', '화면 · 기능 점검용 예시 데이터', v_me)
  returning id into v_pid;

  insert into public.project_members (project_id, member, role, is_admin, joined_at, left_at) values
    (v_pid, v_me,           (select role from public.members where github_id = v_me), true, now() - interval '22 days', null),
    (v_pid, 'demo-minji',  '개발',   false, now() - interval '21 days', null),
    (v_pid, 'demo-seojun', 'PO',     true,  now() - interval '21 days', null),
    (v_pid, 'demo-hayoon', '마케팅', false, now() - interval '20 days', null),
    (v_pid, 'demo-doyun',  '개발',   false, now() - interval '18 days', null),
    (v_pid, 'demo-jiwoo',  '디자인', false, now() - interval '22 days', now() - interval '9 days');

  for i in 1 .. array_length(t_title, 1) loop
    insert into public.tasks (project_id, title, assignee, status, due_date, created_at)
    values (v_pid, t_title[i],
            case when t_who[i] = 'me' then v_me else t_who[i] end,
            t_status[i],
            case when t_due[i] is null then null else v_today + t_due[i] end,
            now() - make_interval(days => t_age[i]))
    returning id into v_id;
    v_ids := v_ids || v_id;
  end loop;

  for i in 1 .. array_length(l_task, 1) loop
    insert into public.work_logs (project_id, task_id, member, note, logged_at)
    values (v_pid, v_ids[l_task[i]],
            case when l_who[i] = 'me' then v_me else l_who[i] end,
            l_note[i],
            ((v_today - l_ago[i])::timestamp + make_interval(hours => l_hour[i])) at time zone 'Asia/Seoul');
  end loop;
end $$;

-- 확인
select p.slug, p.name,
       (select count(*) from public.project_members where project_id = p.id) as members,
       (select count(*) from public.tasks where project_id = p.id) as tasks,
       (select count(*) from public.work_logs where project_id = p.id) as logs
  from public.projects p where p.slug = 'demo';
