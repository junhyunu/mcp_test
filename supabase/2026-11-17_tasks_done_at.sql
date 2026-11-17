-- 할 일 "완료한 시각" (2026-11-17, Claude 가 supabase 도구로 적용함)
-- 대시보드 "내 오늘 > 이번 주 완료 N개" 를 정확히 세기 위해.
-- 상태가 '완료'로 바뀌는 순간 DB 가 시각을 적고, 완료가 풀리면 비운다. 사용자는 직접 못 바꾼다(컬럼 권한 없음).

alter table public.tasks add column if not exists done_at timestamptz;

create or replace function public._task_done_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = '완료' and (tg_op = 'INSERT' or old.status is distinct from '완료') then
    new.done_at := now();
  elsif new.status <> '완료' then
    new.done_at := null;
  end if;
  return new;
end $$;

create trigger tasks_done_at
  before insert or update of status on public.tasks
  for each row execute function public._task_done_at();

revoke execute on function public._task_done_at() from public, anon, authenticated;
