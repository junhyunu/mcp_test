-- dayLine 데모 프로젝트 지우기 (2026-12-02)
-- 삭제가 들어 있으므로 사람이 Supabase SQL Editor 에서 실행한다.
-- ■ 지우는 것: 주소 'demo' 프로젝트(그 할 일 · 기록 · 팀원 · 초대가 함께 지워짐)와 'demo-' 로 시작하는 가짜 팀원 프로필.
--   dayline 프로젝트 · 내 계정 · 키 · 다른 앱은 그대로다.

begin;
delete from public.projects where slug = 'demo';
delete from public.members where github_id like 'demo-%' and user_id is null;
commit;

select (select count(*) from public.projects where slug = 'demo') as demo_project,
       (select count(*) from public.members where github_id like 'demo-%') as demo_members;
