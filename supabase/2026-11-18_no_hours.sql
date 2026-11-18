-- dayLine: 작업 기록에서 시간을 받지 않는다 (2026-11-18)
-- 기존 기록 · 시간 값은 그대로 둔다. hours > 0 조건은 빈 값(null)을 막지 않으므로 남겨 둔다.

-- (1) 사람이 Supabase SQL Editor 에서 실행 — 제약을 지우는 변경
-- alter table public.work_logs alter column hours drop not null;

-- (2) Claude 가 supabase 도구로 실행 — 지우는 것 없음. 시간 없이 부르면 비워서 저장
create or replace function public.mylog_log_work(p_key text, p_task_id bigint, p_hours numeric default null,
                                                 p_note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v text := public._member_by_key(p_key); j jsonb;
begin
  insert into public.work_logs (task_id, member, hours, note)
  values (p_task_id, v, round(p_hours, 1), nullif(btrim(left(p_note, 200)), ''))
  returning to_jsonb(work_logs.*) into j;
  return j;
end $$;
