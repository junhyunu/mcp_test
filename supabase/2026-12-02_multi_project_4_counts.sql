-- dayLine 여러 프로젝트 4 — 카드의 "진행 중" 개수 · 받은 초대의 "팀원 수" (2026-12-02)
-- 화면 시안(docs/superpowers/mockups/2026-12-02-multi-project/projects.html)에 맞춘다.
--
-- ■ 바뀌는 것 (지우는 것 없음)
--   · my_projects()    : 돌려주는 값에 'doing'(그 프로젝트의 진행 중 할 일 수) 칸을 더한다
--   · my_invitations() : 돌려주는 값에 'member_count'(그 프로젝트의 나가지 않은 팀원 수) 칸을 더한다
--   두 함수 모두 나머지 칸 · 순서 · 권한 확인은 그대로다. 실행 권한(grant)도 그대로 유지된다(create or replace).

begin;

create or replace function public.my_projects()
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare
  v_me    text := public.current_member();
  v_today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if v_me is null then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(
             jsonb_build_object(
               'slug', x.slug, 'name', x.name, 'role', x.role, 'is_admin', x.is_admin,
               'member_count', x.member_count, 'total', x.total, 'done', x.done, 'doing', x.doing,
               'my_open', x.my_open, 'my_due7', x.my_due7,
               'last_log_at', x.last_log_at, 'my_last_log_at', x.my_last_log_at)
             order by x.my_last_log_at desc nulls last, x.created_at desc, x.slug)
      from (
        select p.slug, p.name, pm.role, pm.is_admin, p.created_at,
               (select count(*) from public.project_members o
                 where o.project_id = p.id and o.left_at is null) as member_count,
               (select count(*) from public.tasks t where t.project_id = p.id) as total,
               (select count(*) from public.tasks t where t.project_id = p.id and t.status = '완료') as done,
               (select count(*) from public.tasks t where t.project_id = p.id and t.status = '진행 중') as doing,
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
end $function$;

create or replace function public.my_invitations()
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
begin
  if auth.uid() is null then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(
             jsonb_build_object(
               'id', i.id, 'project_name', p.name,
               'invited_by_name', coalesce(m.name, i.invited_by), 'created_at', i.created_at,
               'member_count', (select count(*) from public.project_members o
                                 where o.project_id = i.project_id and o.left_at is null))
             order by i.created_at desc, i.id desc)
      from public.invitations i
      join public.projects p on p.id = i.project_id
      left join public.members m on m.github_id = i.invited_by
     where i.status = '대기'
       and public._invitation_is_mine(i.invitee_kind, i.invitee, i.invitee_user)), '[]'::jsonb);
end $function$;

commit;
