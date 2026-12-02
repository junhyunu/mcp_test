# dayLine 여러 프로젝트 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 가입한 사람이 프로젝트를 만들고 팀원을 초대해, 프로젝트마다 분리된 공간에 할 일 · 작업 기록을 남기게 한다(웹 · MCP · 랜딩 · 구글 로그인 포함).

**Architecture:** 한 Supabase DB 에서 모든 업무 테이블에 `project_id` 를 붙이고 RLS 로 "그 프로젝트 팀원만" 을 강제한다. 웹은 `/p/<slug>` 아래로 옮기고, 팀원 · 초대 · 프로젝트 관리는 `security definer` DB 함수로만 바꾼다. MCP 는 사람당 키 하나로 `p_project`(slug)를 받는 DB 함수를 부르고, 프로젝트는 인자 → `.dayline.json` → 환경변수 → 하나뿐인 프로젝트 순으로 정한다.

**Tech Stack:** Supabase Postgres 17(RLS · plpgsql) · Next.js 16.4 / React 19 / Tailwind 4 / `@supabase/ssr` · Python `mcp` 2.x + `httpx` · 테스트: SQL DO 블록, `python -m unittest`, `node --test`

**Spec:** `docs/superpowers/specs/2026-12-02-multi-project-design.md` (실행자는 이 문서를 함께 읽는다. 화면 배치 · 문구 · 권한 표는 스펙이 기준이다)

## Global Constraints

- Supabase 프로젝트 id: `osxehnlmfurjinmqjdos`. 같은 DB 의 `facecheck_photos` 테이블과 그 정책, `auth.users` 의 기존 행은 건드리지 않는다.
- 삭제가 들어간 SQL(`drop` · `delete` · `revoke`)은 **사람이 Supabase SQL Editor 에서 실행**한다. Claude 는 SQL 파일을 만들고 무엇이 바뀌고 지워지는지 한국어 요약을 보여 준 뒤 멈춘다.
- 키 · 토큰 값(`dlk_…`, OAuth 비밀 값)은 화면 · 파일 · 커밋 · 테스트 출력에 쓰지 않는다. 테스트는 `dlk_test` 같은 가짜 값만 쓴다.
- 새 npm · pip 패키지를 넣지 않는다.
- Next.js 코드를 쓰기 전에 `web/node_modules/next/dist/docs/` 의 해당 안내를 읽는다(`web/AGENTS.md`). 이 버전은 `middleware` 대신 `web/proxy.ts`, `PageProps<"/경로">` · `LayoutProps` 타입을 쓴다.
- Supabase 기능(구글 로그인, RLS, 함수 호출)을 쓰기 전에 supabase `search_docs` 로 현재 문서를 확인한다.
- 화면은 `web/app/globals.css` 의 기존 토큰 · `.panel` · `.btn-primary` · `.btn-ghost` · `.input` · `.num` 만 쓴다. 새 색 · 새 글꼴을 만들지 않는다. 라이트 · 다크 모두 WCAG AA.
- 모든 새 화면은 네 상태(불러오는 중 · 비어 있음 · 오류 · 성공)를 갖고, 되돌릴 수 없는 일은 `<dialog>` 확인 창을 거치며 확인 버튼 글자는 하는 일("프로젝트 삭제")이다. 누를 수 있는 것은 40×40px 이상(휴대폰 44px), 포커스 테두리가 보인다.
- 화면 문구는 한국어 `~요` 체. 스펙에 적힌 문구는 그대로 쓴다.
- DB 함수: `language plpgsql security definer set search_path = ''`, 안에서 호출자(`auth.uid()` 또는 키)를 확인한다. 파일 끝에서 `revoke execute … from public, anon, authenticated` 후 필요한 것만 `grant` 한다.
- 팀원이 아닌 프로젝트와 없는 프로젝트는 **같은 응답**을 준다: 웹은 `notFound()`, DB · MCP 는 `없거나 내 프로젝트가 아닙니다`.
- 작업 브랜치 `multi-project`. 커밋은 그 작업의 파일만 담고(작업 시작 전부터 수정돼 있던 `README.md` · `web/AGENTS.md` 는 Task 12 전까지 커밋에 넣지 않는다), 메시지는 한국어, 끝에 `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
- DB 를 옮기는 순간부터 배포된 옛 웹과 옛 MCP 는 동작하지 않는다(Task 2 끝 ~ Task 10 끝). 사용자가 이를 받아들인 뒤 Task 2 의 적용 단계를 진행한다.

## Review Focus

1. **같은 프로젝트에 할 일이 동시에 두 개 추가됨** → `no` 가 겹치지 않고 둘 다 저장된다. (Task 1 `t_task_no_sequential`)
2. **여러 프로젝트에 속한 사람이 깃허브 아이디를 바꿈** → 모든 프로젝트의 팀원 줄 · 할 일 · 기록 · 키가 따라가고 아무것도 안 깨진다. (Task 1 `t_github_id_rename_follows`)
3. **`next` 에 바깥 주소(`//evil.com`, `/\evil.com`, `https://…`)** → 무시하고 `/projects` 로 간다. (Task 5 `next-path.test.ts`)
4. **`.dayline.json` 이 깨졌거나 비었거나 대문자 slug** → 다른 프로젝트로 넘어가지 않고 무엇이 잘못됐는지 말하며 멈춘다. (Task 3 `test_project.py`)
5. **초대 링크를 이미 팀원인 사람 · 방금 참여한 사람이 다시 엶(두 번 누름)** → 오류 없이 그 프로젝트로 가고 팀원 줄 · 참여 수가 늘지 않는다. (Task 1 `t_join_twice_is_idempotent`)

---

## 파일 구조

```
supabase/2026-12-02_multi_project_1_schema.sql   새 테이블 · 칸 · 정책 · 웹용 함수 · 데이터 옮기기
supabase/2026-12-02_multi_project_2_keys.sql     키로 부르는 함수(mylog_* · team_*) 교체
supabase/tests/multi_project_test.sql            격리 · 초대 · 키 테스트
mcp/common.py            키 · HTTP 호출 한 곳 (rpc)
mcp/project.py           프로젝트 정하기 (인자 → .dayline.json → 환경변수 → 하나뿐)
mcp/mylog_server.py · mcp/team_server.py         project 인자
mcp/test_project.py · test_mylog_server.py · test_team_server.py
.dayline.json            {"project":"dayline"}
web/lib/data.ts          loadViewer · loadProjects · loadProject (기존 loadDashboard 대체)
web/lib/guard.ts         requireMember · requireProject
web/lib/next-path.ts     safeNext          web/lib/slug.ts   suggestSlug · isValidSlug
web/lib/sample.ts        랜딩 미리보기용 예시 데이터
web/app/page.tsx                       랜딩 / 로그인 후 이동
web/app/login/*  web/app/auth/callback/route.ts  web/app/welcome/page.tsx
web/app/projects/{page.tsx,actions.ts}
web/app/p/[slug]/{page.tsx,actions.ts,not-found.tsx,loading.tsx}
web/app/p/[slug]/members/{page.tsx,actions.ts}
web/app/p/[slug]/settings/{page.tsx,actions.ts}
web/app/p/[slug]/admin/{page.tsx,actions.ts}     기존 app/admin 을 옮김
web/app/join/[code]/{page.tsx,actions.ts}
web/app/settings/*                     계정 설정 (팀 탈퇴 제거)
web/components/top-bar.tsx  project-switcher.tsx  copy-button.tsx
web/components/projects/{project-card,new-project-dialog,invitations-panel}.tsx
web/components/members/{members-table,invite-dialog,remove-member-dialog}.tsx
web/components/landing/{hero,feature,steps,preview}.tsx
docs/구글_로그인_설정.md
```

---

### Task 1: DB 스키마 · 권한 · 웹용 함수 · 데이터 옮기기

**Files:**
- Create: `supabase/2026-12-02_multi_project_1_schema.sql`
- Create: `supabase/tests/multi_project_test.sql`

**Interfaces:**
- Consumes: 기존 `public.members(github_id pk, name, role, user_id, is_admin, left_at)`, `tasks`, `work_logs`, `api_keys`, `public.current_member() returns text`
- Produces (테이블):
  - `projects(id bigint identity pk, slug text unique, name text, description text, created_by text, created_at timestamptz)` — `slug ~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$'`, `name` 1~40자, `description` 120자 이하
  - `project_members(project_id, member text, role text, is_admin boolean, joined_at, left_at, removed boolean, pk(project_id, member))` — `member → members(github_id) on update cascade on delete cascade`
  - `invite_links(id, project_id, code text unique, created_by text, expires_at, revoked_at, uses int, created_at)`
  - `invitations(id, project_id, invitee text, invitee_kind text, invitee_user uuid, invited_by text, status text, created_at, answered_at)` — `status in ('대기','수락','거절','취소')`, `(project_id, invitee)` 는 `대기` 중 하나만
  - `tasks` + `project_id bigint not null`, `no int not null`, `unique(project_id, no)`, `unique(project_id, id)`; `(project_id, assignee) → project_members on update cascade on delete set null (assignee)`. 옛 `tasks_assignee_fkey` 는 없앤다(아이디 변경은 `members → project_members → tasks` 한 줄로만 흐른다)
  - `work_logs` + `project_id bigint not null`; `(project_id, task_id) → tasks(project_id, id) on delete cascade`; `(project_id, member) → project_members on update cascade on delete cascade`. 옛 `work_logs_member_fkey` 는 없앤다
- Produces (도우미, `authenticated` 에 실행 권한): `is_project_member(p_project bigint) returns boolean` · `is_project_admin(p_project bigint) returns boolean` — 나간 사람(`left_at is not null`)은 거짓
- Produces (웹이 부르는 함수, 모두 slug 로 프로젝트를 받는다):

| 함수 | 반환 |
|---|---|
| `register_member(p_github_id text, p_name text, p_role text)` | `text` 아이디 (기존 이름 유지, "관리자 칸 가로채기" 로직 제거) |
| `my_projects()` | `jsonb` 배열: `slug,name,role,is_admin,member_count,total,done,my_open,my_due7,last_log_at` — 내가 가장 최근에 기록한 순 |
| `my_invitations()` | `jsonb` 배열: `id,project_name,invited_by_name,created_at` (대기 중이고 나에게 온 것) |
| `create_project(p_slug text, p_name text, p_description text, p_role text)` | `text` slug |
| `delete_project(p_project text)` | `void` |
| `create_invite_link(p_project text, p_days int)` | `text` code — `p_days` 는 1 · 7 · 30 만, 살아 있던 링크는 폐기 |
| `revoke_invite_link(p_project text)` | `void` |
| `peek_invite_link(p_code text)` | `jsonb`: `valid,slug,project_name,member_count,already_member,blocked` |
| `join_by_link(p_code text, p_role text)` | `text` slug |
| `invite_member(p_project text, p_invitee text)` | `void` — `@` 있으면 `email`, 없으면 `github` 이고 그 순간 그 아이디를 쓰는 계정의 `user_id` 를 `invitee_user` 에 저장 |
| `answer_invitation(p_id bigint, p_accept boolean, p_role text)` | `text` slug 또는 null |
| `cancel_invitation(p_id bigint)` | `void` |
| `leave_project(p_project text)` | `void` |
| `remove_member_preview(p_project text, p_member text)` | `jsonb`: `deleted_tasks,deleted_logs,unassigned_tasks` |
| `remove_member(p_project text, p_member text, p_delete_data boolean)` | `jsonb` 같은 모양 |
| `set_member_admin(p_project text, p_member text, p_on boolean)` | `void` |
| `set_my_role(p_project text, p_role text)` | `void` |

- Produces (오류 문구, 웹이 그대로 보여 준다): `없거나 내 프로젝트가 아닙니다` · `관리자만 할 수 있습니다` · `이미 쓰는 주소입니다` · `이 초대 링크는 더 이상 쓸 수 없습니다` · `관리자가 다시 초대해야 참여할 수 있습니다` · `마지막 관리자는 나가거나 내려놓을 수 없습니다`

- [ ] **Step 1: 격리 테스트 작성** — `supabase/tests/multi_project_test.sql`. 기존 `supabase/tests/self_service_test.sql` 의 틀(`pg_temp.as_user` · `as_anon` · `as_owner`, DO 블록 하나, 끝에서 `raise exception 'ALL_TESTS_PASSED'`)을 그대로 쓴다. 계정 4개(A · B · C · D)를 `auth.users` 에 넣고 A 가 프로젝트 `test-pa`, B 가 `test-pb` 를 만든 뒤 아래를 검사한다. 실패는 `FAIL t_<이름>: <이유>`.

| 테스트 | 확인하는 것 |
|---|---|
| `t_create_project_makes_admin` | 만든 사람이 `is_admin` 팀원, `my_projects()` 에 1건 |
| `t_slug_rules` | `AB`, `a`, `-ab`, 31자, 이미 있는 slug 는 모두 실패 |
| `t_unregistered_cannot_create` | 프로필 없는 계정은 `create_project` 실패 |
| `t_other_project_invisible` | A 로 `test-pb` 의 `projects` · `project_members` · `tasks` · `work_logs` · `invite_links` · `invitations` 를 select 하면 0행 |
| `t_other_project_unwritable` | A 가 `test-pb` 에 할 일 insert, B 의 할 일 update/delete, B 의 기록 update/delete → 모두 실패 또는 0행 |
| `t_anon_sees_nothing` | anon 은 6개 테이블 + `members` 전부 select 0행 또는 권한 오류 |
| `t_profile_visible_only_to_teammates` | A 는 B 의 `members` 줄을 못 보다가, B 가 `test-pa` 에 들어오면 본다 |
| `t_task_no_sequential` | 한 프로젝트에 할 일 3개 → `no` 가 1 · 2 · 3, 다른 프로젝트는 다시 1 부터. 함수 정의에 `projects` 행 잠금(`for update`)이 있는지 `pg_get_functiondef` 로 확인 |
| `t_task_role_follows_project_role` | 할 일 `role` 이 `project_members.role` 을 따르고 `set_my_role` 뒤에 바뀐다 |
| `t_log_project_must_match_task` | 기록의 `project_id` 가 할 일의 것과 다르면 실패 |
| `t_link_join` | 링크로 C 가 `test-pa` 참여 → 일반 팀원, `uses` 1 |
| `t_join_twice_is_idempotent` | C 가 `join_by_link` 를 다시 불러도 오류 없이 slug 반환, 팀원 줄 1개, `uses` 그대로 1 |
| `t_link_expired_or_revoked` | 만료 · 폐기 · 없는 코드는 `peek` 가 `valid=false`, `join` 실패 |
| `t_new_link_revokes_old` | 링크를 새로 만들면 앞의 코드로 참여 못 함 |
| `t_member_cannot_invite` | 일반 팀원 C 는 `create_invite_link` · `invite_member` · `remove_member` · `set_member_admin` · `delete_project` 실패, `invite_links` select 0행 |
| `t_github_invite_binds_account` | A 가 `test-d` 초대 → D 의 `my_invitations()` 에 1건. D 가 아이디를 `test-d2` 로 바꾸고 B 가 `test-d` 로 바꿔도 초대는 D 에게만 보인다 |
| `t_github_invite_unknown_same_response` | 없는 아이디 초대도 오류 없이 끝나고 `invitations` 에 `invitee_user is null` 줄이 생긴다 |
| `t_email_invite_matches_verified_email` | `email_confirmed_at` 이 있는 계정만 그 이메일 초대를 본다 |
| `t_cannot_answer_others_invitation` | B 가 D 의 초대를 수락하면 실패 |
| `t_accept_joins_decline_does_not` | 수락 → 팀원, 거절 → 팀원 아님, 둘 다 `answered_at` 기록 |
| `t_leave_keeps_data_and_hides_project` | C 가 나가면 C 의 할 일 · 기록은 남고 C 는 그 프로젝트를 못 본다. 링크로 다시 들어오면 이전 것이 다시 보인다 |
| `t_removed_cannot_rejoin_by_link` | 내보낸 C 는 `join_by_link` 실패(`blocked=true`), 지정 초대를 수락하면 들어온다 |
| `t_remove_with_data_spares_others_logs` | C 의 할 일 2개 중 하나에 A 의 기록이 있을 때 `remove_member(…, true)` → C 의 기록 삭제, 남의 기록 없는 할 일 삭제, 나머지 할 일은 `assignee is null` 로 남고 A 의 기록은 그대로. 반환값이 `remove_member_preview` 와 같다 |
| `t_last_admin_cannot_leave` | 관리자가 1명일 때 `leave_project` · `set_member_admin(…, false)` 실패, 다른 사람을 올린 뒤에는 성공 |
| `t_github_id_rename_follows` | A 가 두 프로젝트에 속한 채 아이디를 바꾸면 두 프로젝트의 `project_members` · `tasks.assignee` · `work_logs.member` · `api_keys.member` 가 모두 새 아이디 |
| `t_delete_project_cascades_only_that_project` | `test-pa` 삭제 → 그 할 일 · 기록 · 팀원 · 초대 0행, `test-pb` 와 계정 · 키는 그대로 |
| `t_migrated_dayline_intact` | slug `dayline` 프로젝트가 있고 `tasks` · `work_logs` 중 `project_id is null` 0행 |

- [ ] **Step 2: 스키마 SQL 작성** — `supabase/2026-12-02_multi_project_1_schema.sql`, 전체를 `begin; … commit;` 한 묶음으로. 순서: ① 새 테이블 4개(모두 RLS 켬) ② `tasks` · `work_logs` 에 칸을 null 허용으로 추가 ③ 데이터 옮기기(아래) ④ `not null` · 유일 · 외래 키 걸기, 옛 외래 키 2개 교체 ⑤ 트리거: `tasks.no` 채우기(그 프로젝트 `projects` 행을 `for update` 로 잠근 뒤 `max(no)+1`), 직군 따라가기를 `project_members.role` 기준으로 교체 ⑥ 함수(위 표) ⑦ 옛 정책 전부 `drop` 후 스펙 "권한" 표대로 새 정책 ⑧ 옛 `is_admin()` · `leave_team()` 삭제 ⑨ 권한: `anon` 의 select 회수, 새 테이블은 `authenticated` 에 select 만(쓰기는 함수로), `projects` 는 `update (name, description)` 만, `project_members` 직접 쓰기 없음, `tasks` insert/update 칸에 `project_id` 추가.
  데이터 옮기기: `projects` 에 `('dayline','dayLine')`(만든 사람 = `members.is_admin` 인 줄) → `members` 전 줄을 `project_members` 로(`role` · `is_admin` · `left_at` 그대로, `removed=false`) → `tasks` · `work_logs` 전부 그 `project_id`, `tasks.no = row_number() over (order by id)`.
  `members` select 정책: `user_id = auth.uid()` 이거나 나와 같은 프로젝트에 (나가지 않은 채) 함께 있는 사람. 정책 안의 `project_members` 조회는 `security definer` 도우미로 감싸 재귀를 피한다.
  파일 맨 위 주석에 **바뀌는 것 · 지워지는 것 요약**(지워지는 정책 · 함수 · 외래 키 이름 목록)을 한국어로 적는다.

- [ ] **Step 3: 옮기기 전 줄 수 기록** — supabase `execute_sql` 로 `members` · `tasks` · `work_logs` · `api_keys` 줄 수를 읽어 둔다(2026-12-02 기준 1 · 13 · 14 · 7).

- [ ] **Step 4: 커밋** — 두 파일. 메시지 `여러 프로젝트: DB 스키마 · 권한 · 격리 테스트`. (적용은 Task 2 끝에서 한 번에 한다)

---

### Task 2: 키로 부르는 DB 함수(mylog · team) + DB 적용

**Files:**
- Create: `supabase/2026-12-02_multi_project_2_keys.sql`
- Modify: `supabase/tests/multi_project_test.sql` (키 테스트 추가)

**Interfaces:**
- Consumes: Task 1 의 테이블, 기존 `public._member_by_key(p_key text) returns text`(마지막 사용 시각을 갱신)
- Produces (모두 `anon, authenticated` 에 실행 권한. `p_project` 는 slug):

| 함수 | 반환 | 비고 |
|---|---|---|
| `mylog_projects(p_key text)` | `jsonb` 배열 `slug,name,role,is_admin` | `stable` |
| `mylog_whoami(p_key text)` | `jsonb` `github_id,name` | |
| `mylog_tasks(p_key, p_project)` | `jsonb` 배열 `no,title,role,status,due_date` | 내 할 일만 |
| `mylog_logs(p_key, p_project, p_days int default 7)` | `jsonb` 배열 `id,task_no,task_title,note,logged_at` | |
| `mylog_add_task(p_key, p_project, p_title text, p_due date default null)` | `jsonb` `no,title,status,due_date` | |
| `mylog_update_task(p_key, p_project, p_no int, p_title text default null, p_due date default null, p_status text default null)` | 같은 모양 | |
| `mylog_delete_task(p_key, p_project, p_no int)` | `jsonb` `deleted_logs` | 남의 기록이 붙으면 실패(기존 문구) |
| `mylog_log_work(p_key, p_project, p_no int, p_note text default null)` | `jsonb` `id,task_no,note,logged_at` | 같은 프로젝트의 **아무 할 일**에나 기록 가능(지금과 같다) |
| `mylog_update_log(p_key, p_project, p_id bigint, p_note text default null, p_no int default null)` | 같은 모양 | |
| `mylog_delete_log(p_key, p_project, p_id bigint)` | `void` | |
| `team_tasks(p_key, p_project)` | `jsonb` 배열 `no,title,role,assignee,assignee_name,status,due_date` | `stable` |
| `team_members(p_key, p_project)` | `jsonb` 배열 `github_id,name,role,is_admin,left` | `stable` |
| `team_logs(p_key, p_project, p_days int default 0)` | `jsonb` 배열 `id,task_no,member,note,logged_at` (0 = 전체) | `stable` |

- 모든 결과의 바깥에 프로젝트를 싣지 않는다(서버가 붙인다, Task 3).
- `stable` 함수는 키를 읽기만 하는 `_member_by_key_ro(p_key text) returns text` 를 쓴다. 키 주인이 그 프로젝트의 나가지 않은 팀원이 아니면 `없거나 내 프로젝트가 아닙니다`, 키가 틀리면 기존 `키가 올바르지 않습니다`.

- [ ] **Step 1: 키 테스트 추가** — `multi_project_test.sql` 의 DO 블록에:

| 테스트 | 확인하는 것 |
|---|---|
| `t_key_lists_only_my_projects` | A 의 키로 `mylog_projects` → A 가 속한 프로젝트만 |
| `t_key_cannot_touch_other_project` | A 의 키 + `test-pb` 로 `mylog_tasks` · `mylog_add_task` · `team_tasks` · `team_members` · `team_logs` → 모두 `없거나 내 프로젝트가 아닙니다` |
| `t_key_unknown_project_same_error` | 없는 slug 도 같은 문구 |
| `t_key_task_by_no` | `mylog_add_task` 가 돌려준 `no` 로 `mylog_update_task` · `mylog_log_work` · `mylog_delete_task` 가 그 할 일을 다룬다. 다른 프로젝트의 같은 `no` 는 안 건드린다 |
| `t_key_admin_still_only_own` | 관리자 키로도 남의 할 일 `mylog_update_task` 실패 |
| `t_key_left_member_rejected` | 나간 사람의 키는 그 프로젝트에서 거절, 다른 프로젝트에서는 된다 |
| `t_team_functions_are_stable` | `pg_proc.provolatile = 's'` (team_* 3개 · `mylog_projects`) |
| `t_revoked_key_rejected` | 폐기한 키는 전부 거절 |

- [ ] **Step 2: 키 SQL 작성** — `begin; … commit;`. 옛 서명의 `mylog_*` 9개를 `drop function` 하고 위 표대로 새로 만든 뒤 권한을 다시 준다. 파일 맨 위에 지워지는 함수 목록 요약.

- [ ] **Step 3: 사용자에게 적용 요청 (멈춤)** — 두 SQL 파일의 "바뀌는 것 · 지워지는 것" 요약과 Task 1 Step 3 의 줄 수를 보여 주고, **이 순간부터 배포된 옛 웹 · 옛 MCP 가 멈춘다**는 점을 다시 말한 뒤, 사용자가 SQL Editor 에서 `…_1_schema.sql` → `…_2_keys.sql` 순서로 실행하게 한다. 실행했다는 답을 받기 전에는 다음 단계로 가지 않는다.

- [ ] **Step 4: 옮긴 결과 확인** — `execute_sql`: 줄 수가 Step 3 과 같은지, `select slug from projects` 가 `dayline` 한 줄인지, `tasks`/`work_logs` 의 `project_id is null` 이 0 인지. supabase `get_advisors`(security) 를 돌려 새로 생긴 경고가 없는지 본다.

- [ ] **Step 5: 테스트 실행** — `multi_project_test.sql` 을 `execute_sql` 로 실행. 기대: `ERROR … ALL_TESTS_PASSED`. 도구가 거절하면 사용자에게 SQL Editor 에서 실행해 달라고 하고 결과 문구를 받는다. `FAIL t_…` 이 나오면 고친 SQL 을 **새 파일** `supabase/2026-12-02_multi_project_3_fix.sql` 로 만들어 같은 절차로 적용한다.

- [ ] **Step 6: 커밋** — `여러 프로젝트: 키 함수(mylog · team)에 프로젝트 지정`

---

### Task 3: MCP 공통 모듈 · 프로젝트 정하기 · mylog 서버

**Files:**
- Create: `mcp/common.py`, `mcp/project.py`, `mcp/test_project.py`, `.dayline.json`
- Modify: `mcp/mylog_server.py`, `mcp/test_mylog_server.py`

**Interfaces:**
- Consumes: Task 2 의 `mylog_*` 함수
- Produces:
  - `common.client() -> httpx.Client` · `common.rpc(name: str, **args) -> Any` — 기존 `mylog_server._rpc` 를 옮긴 것(키는 `p_key` 로만, 오류 문구에 키를 넣지 않음). 테스트는 `common.client` 를 갈아 끼운다
  - `project.CONFIG_NAME = ".dayline.json"`
  - `project.find_config(start: Path) -> Path | None` — `start` 에서 위로 올라가며 찾는다
  - `project.resolve(explicit: str, cwd: Path, env: Mapping[str, str], list_projects: Callable[[], list[dict]]) -> str` — slug 반환
  - `project.ProjectUnknown(RuntimeError)` — 문구: `어느 프로젝트인지 알 수 없습니다. project 를 지정하거나 이 폴더에 .dayline.json 을 두세요. 내 프로젝트: <slug> (<이름>), …`
  - `project.ConfigError(RuntimeError)` — 문구에 파일 경로와 이유(`JSON 이 아닙니다` / `"project" 값이 없습니다` / `프로젝트 주소는 영문 소문자 · 숫자 · - 만 씁니다`)
  - 모든 mylog 도구에 `project: str = ""` 인자(맨 뒤). 할 일을 가리키는 인자 이름은 `task_no: int`(기존 `task_id` 대체). 새 도구 `my_projects() -> dict`: `{"projects": [...], "current": <slug 또는 "">, "source": "argument|file|env|only|none"}`
  - 모든 도구 결과는 `{"project": {"slug": …, "name": …}, "result": …}` 모양

- [ ] **Step 1: `mcp/test_project.py` 작성 (실패 확인)** — `python -m unittest mcp/test_project.py -v`

| 테스트 | 단언 |
|---|---|
| `test_explicit_wins` | 인자 `"a"`, 파일 `"b"`, 환경변수 `"c"` → `"a"` |
| `test_file_beats_env` | 파일 `"b"`, 환경변수 `"c"` → `"b"` |
| `test_file_found_in_parent` | `tmp/x/y` 에서 부르고 파일은 `tmp` 에 → 그 slug |
| `test_env_when_no_file` | → `"c"` |
| `test_only_project` | 아무것도 없고 `list_projects` 가 1건 → 그 slug. 파일 · 환경변수가 있으면 `list_projects` 를 **부르지 않는다** |
| `test_unknown_lists_projects` | 2건 → `ProjectUnknown`, 문구에 두 slug 와 이름 |
| `test_no_projects` | 0건 → `ProjectUnknown`, 문구에 `참여한 프로젝트가 없습니다` |
| `test_bad_json_stops` | 파일 내용 `{oops` → `ConfigError`, 환경변수가 있어도 넘어가지 않는다 |
| `test_missing_key_stops` | `{}` · `{"project": ""}` · `{"project": 3}` → `ConfigError` |
| `test_uppercase_slug_stops` | `{"project": "DayLine"}` → `ConfigError` |
| `test_explicit_is_trimmed_lowercase_checked` | 인자 `" dayline "` → `"dayline"`, 인자 `"Day Line"` → `ConfigError` 가 아니라 `ProjectUnknown`(목록을 보여 줘 고르게 한다) |

- [ ] **Step 2: `mcp/project.py` · `mcp/common.py` 구현, 테스트 통과 확인**
- [ ] **Step 3: `mcp/test_mylog_server.py` 고치기 (실패 확인)** — 기존 테스트를 새 서명에 맞추고 추가:

| 테스트 | 단언 |
|---|---|
| `test_sends_project_slug` | `log_work(task_no=3, note="x", project="dayline")` → 요청 본문이 `{"p_key":"dlk_test","p_project":"dayline","p_no":3,"p_note":"x"}` |
| `test_result_carries_project` | 응답에 `project.slug == "dayline"` 과 이름 |
| `test_unknown_project_makes_no_write_call` | 프로젝트가 2개이고 지정이 없을 때 `add_task` → `ProjectUnknown`, 나간 요청은 `mylog_projects` 하나뿐 |
| `test_my_projects_reports_source` | `.dayline.json` 이 있을 때 `source == "file"` |
| `test_key_never_in_error` | 400 응답일 때 예외 문구에 `dlk_test` 가 없다 |

- [ ] **Step 4: `mcp/mylog_server.py` 구현** — `common.rpc` 사용, 프로젝트는 `project.resolve(project, Path.cwd(), os.environ, …)`. 프로젝트 이름은 `mylog_projects` 결과에서 찾는다(한 번 부른 목록은 프로세스 안에서 60초 재사용). 서버 `instructions` 와 각 도구 설명에 "초안 맨 앞에 `[프로젝트 이름]` 을 적어 보여 주세요" 를 넣는다.
- [ ] **Step 5: `.dayline.json` 작성** — `{ "project": "dayline" }`
- [ ] **Step 6: 테스트 전체 통과** — `python -m unittest discover -s mcp -p "test_*.py" -v` → `OK`
- [ ] **Step 7: 커밋** — `mylog MCP: 프로젝트 지정 · .dayline.json`

---

### Task 4: team 서버를 키 방식으로

**Files:**
- Modify: `mcp/team_server.py`, `.mcp.json`
- Create: `mcp/test_team_server.py`

**Interfaces:**
- Consumes: `common.rpc`, `project.resolve`, Task 2 의 `team_tasks` · `team_members` · `team_logs` · `mylog_projects`
- Produces: `list_tasks(assignee="", status="", project="")` · `progress(project="")` · `member_status(days=0, project="")` · `due_soon(days=7, project="")` — 결과는 Task 3 과 같은 `{"project":…, "result":…}` 모양. 할 일 번호 칸 이름은 `no`. `search_docs(keyword)` 는 `project.find_config(Path.cwd())` 가 있으면 그 폴더의 `docs/`, 없으면 기존 `ROOT/docs`

- [ ] **Step 1: `mcp/test_team_server.py` 작성 (실패 확인)** — `common.client` 를 `httpx.MockTransport` 로 갈아 끼운다.

| 테스트 | 단언 |
|---|---|
| `test_uses_key_and_post_rpc` | `progress(project="dayline")` → 요청이 `POST …/rpc/team_tasks`, 본문에 `p_key` · `p_project`, URL 에 키가 없다 |
| `test_progress_math_unchanged` | 할 일 4개(완료 1) → 전체 완료율 `25.0`, 직군별 값은 지금 구현과 같다 |
| `test_no_key_message` | `DAYLINE_KEY` 없음 → 기존 `NO_KEY` 안내 문구 |
| `test_search_docs_uses_config_folder` | 임시 폴더에 `.dayline.json` + `docs/a.md` → 그 파일에서 찾는다 |
| `test_search_docs_falls_back_to_repo` | 설정 파일이 없으면 `ROOT/docs` |

- [ ] **Step 2: 구현** — `_select` 를 `common.rpc` 호출로 바꾸고 계산 로직은 그대로 둔다. 서버 `instructions` 의 "dayLine 팀의" 를 "지금 프로젝트의" 로.
- [ ] **Step 3: `.mcp.json`** — `team` 의 `env` 에 `"DAYLINE_KEY": "${DAYLINE_KEY}"` 추가.
- [ ] **Step 4: 테스트 전체 통과 + 실제 호출 확인** — unittest `OK`. 그리고 이 폴더에서 `python -c "import sys; sys.path.insert(0,'mcp'); import team_server as t; print(t.progress()['project'])"` → `{'slug': 'dayline', 'name': 'dayLine'}` (환경변수의 실제 키 사용, 키 값은 출력하지 않는다).
- [ ] **Step 5: 커밋** — `team MCP: 키로 읽기 · 프로젝트 지정`

---

### Task 5: 웹 기반 — 데이터 계층 · 가드 · 대시보드를 `/p/<slug>` 로

**Files:**
- Create: `web/lib/guard.ts`, `web/lib/next-path.ts`, `web/lib/next-path.test.ts`, `web/lib/slug.ts`, `web/lib/slug.test.ts`, `web/app/p/[slug]/{page.tsx,actions.ts,not-found.tsx,loading.tsx}`
- Modify: `web/lib/data.ts`, `web/lib/ui.ts`, `web/lib/dashboard.ts`(+test), `web/app/page.tsx`, `web/app/actions.ts`, `web/components/top-bar.tsx`, `web/components/user-menu.tsx`, `web/components/dash/*.tsx`, `web/app/layout.tsx`(제목 · 설명)

**Interfaces:**
- Produces (`web/lib/data.ts`):
  ```ts
  export type Viewer =
    | { kind: "guest" }
    | { kind: "unlinked"; email: string; suggestedName: string }
    | { kind: "member"; email: string; member: string; name: string; role: Role };
  export type ProjectRef = { slug: string; name: string; isAdmin: boolean };
  export type ProjectCard = ProjectRef & { role: Role; memberCount: number; total: number; done: number;
    myOpen: number; myDue7: number; lastLogAt: string | null };
  export type Member = { github_id: string; name: string; role: Role; is_admin: boolean; left: boolean; removed: boolean; joined_at: string };
  export type Task = { id: number; no: number; title: string; role: Role; assignee: string | null; status: Status; due_date: string | null; done_at: string | null };
  export type Project = { id: number; slug: string; name: string; description: string | null; me: Member };
  export async function loadViewer(): Promise<Viewer>;
  export async function loadProjects(): Promise<ProjectCard[]>;            // rpc my_projects
  export async function loadProject(slug: string): Promise<{ project: Project; members: Member[]; tasks: Task[]; logs: WorkLog[]; today: string } | null>;
  ```
  `loadDashboard` 는 없앤다. `loadProject` 는 내가 팀원이 아니면 `null`.
- Produces (`web/lib/guard.ts`): `requireMember(next: string): Promise<Extract<Viewer,{kind:"member"}>>` — guest → `/login?next=`, unlinked → `/welcome?next=` 로 `redirect`. `requireProject(slug: string)` — `requireMember` 뒤 `loadProject`, `null` 이면 `notFound()`.
- Produces: `safeNext(raw: string | null | undefined, fallback = "/projects"): string` · `isValidSlug(s: string): boolean` · `suggestSlug(name: string, rand: () => string): string`
- Produces (`web/app/p/[slug]/actions.ts`): 기존 `addTask` · `updateTask` · `deleteTask` · `logWork` · `updateLog` · `deleteLog` 를 옮기고 **첫 인자로 `slug: string`** 을 받는다(폼에서는 `action.bind(null, slug)`). `revalidatePath(\`/p/${slug}\`)`.
- Produces: `TopBar({ viewer, project?: ProjectRef, projects?: ProjectRef[] })` — 이 작업에서는 프로젝트 이름을 글자로만 보여 주고 전환기는 Task 8.
- `taskNo` 는 `task.no` 를 받는다. 화면 어디에도 `tasks.id` 를 `#` 번호로 쓰지 않는다.

- [ ] **Step 1: `next-path.test.ts` · `slug.test.ts` 작성 (실패 확인)** — `node --test lib/next-path.test.ts lib/slug.test.ts`
  - `safeNext`: `"/p/a"`→`"/p/a"`, `"/join/Ab3?x=1"`→그대로, `null`·`""`·`"p/a"`·`"//evil.com"`·`"/\\evil.com"`·`"https://evil.com"`·`"/login"`·`"/auth/callback"` → `"/projects"`
  - `isValidSlug`: `"abc"`·`"my-app-2"` 참, `"ab"`·`"-ab"`·`"ab-"`·`"Abc"`·`"a b"`·31자 거짓
  - `suggestSlug("My App!", r)`→`"my-app"`, `("졸업작품", () => "ab12cd")`→`"p-ab12cd"`, `("a", () => "ab12cd")`→`"p-ab12cd"`, 40자 영문 → 30자 이하이고 `isValidSlug` 참
- [ ] **Step 2: 세 함수 구현, 통과 확인**
- [ ] **Step 3: `data.ts` · `guard.ts` 구현** — `loadProject` 는 slug 로 `projects` 를 읽고(없으면 `null`) 그 `project_id` 로 `project_members`(+`members.name`) · `tasks` · `work_logs` 를 병렬로 읽는다. RLS 가 막아 주지만 쿼리에도 `.eq("project_id", id)` 를 건다.
- [ ] **Step 4: 대시보드 옮기기** — `web/app/page.tsx` 의 내용을 `web/app/p/[slug]/page.tsx` 로 옮기고 `requireProject` 를 쓴다. 제목은 프로젝트 이름. `not-found.tsx` 는 "프로젝트를 찾을 수 없어요" + `[내 프로젝트로]`. `loading.tsx` 는 패널 자리표시. `web/app/page.tsx` 는 임시로 `redirect("/projects")`(Task 11 에서 랜딩으로 바뀐다). 기존 `dash/*` 컴포넌트는 `slug` 를 받아 액션에 묶는다.
- [ ] **Step 5: 기존 계산 테스트 고치기 · 통과** — `node --test lib/*.test.ts` → 전부 pass (`Task.no` 추가 반영).
- [ ] **Step 6: 빌드 · 린트** — `cd web; npm run lint; npm run build` → 오류 0.
- [ ] **Step 7: 실제 화면 확인** — `npm run dev` 후 사용자의 기존 계정으로 로그인해 `/p/dayline` 에서 할 일 13개 · 기록 14개가 보이고, 할 일 추가 · 상태 변경 · 작업 기록 · 삭제가 되는지 확인. `/p/nope` 는 찾을 수 없음 화면. 스크린샷을 남긴다.
- [ ] **Step 8: 커밋** — `웹: 대시보드를 /p/<프로젝트> 로 · 프로젝트 단위 데이터 계층`

---

### Task 6: 화면 시안 (사용자 확인, 코드 없음)

**Files:** 없음 (브라우저 시안은 스크래치패드에만 만든다)

- [ ] **Step 1:** `superpowers:brainstorming` 의 `visual-companion.md` 를 읽고 브라우저 탭을 연다. `frontend-design:frontend-design`, `ui-ux-pro-max:ui-ux-pro-max` 스킬을 불러 쓴다.
- [ ] **Step 2:** 실제 토큰(`web/app/globals.css`)으로 시안을 만든다: ① `/projects`(프로젝트 3개 + 받은 초대 1 / 프로젝트 0개) ② 상단 바 프로젝트 전환기(열린 모습, 좁은 화면) ③ 랜딩 2~3안(구성은 스펙 "랜딩" 그대로, 첫 문구와 미리보기 배치만 다르게). 라이트 · 다크 둘 다.
- [ ] **Step 3 (멈춤):** 사용자에게 보여 주고 고르게 한다. 고른 안과 고친 문구를 스펙의 "남은 확인" 아래에 적고 커밋한다(`설계: 화면 시안에서 고른 것 기록`).

---

### Task 7: 로그인 — 구글 · `next` · 프로필 등록(`/welcome`)

**Files:**
- Modify: `web/app/login/{page.tsx,login-form.tsx}`, `web/app/actions.ts`, `web/app/auth/callback/route.ts`, `web/components/register-form.tsx`, `web/proxy.ts`
- Create: `web/app/welcome/page.tsx`, `docs/구글_로그인_설정.md`

**Interfaces:**
- Consumes: `safeNext`, `loadViewer`, `register_member`
- Produces: `signIn` · `signUp` 이 폼의 숨은 값 `next` 를 받아 성공 시 `redirect(safeNext(next))`. `signUp` 의 `emailRedirectTo` 는 `${origin}/auth/callback?next=<인코딩한 next>`. 새 액션 `signInWithGoogle(form: FormData): Promise<never>` — `supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo } })` 의 `data.url` 로 `redirect`. 콜백은 `code` 교환 뒤 `safeNext(next)` 로, 실패 · `error` 쿼리는 `/login?error=oauth`.
- `/login?mode=signup` 이면 가입 탭이 먼저 열린다. `/login?error=oauth` 문구: `구글 로그인을 마치지 못했어요. 다시 시도해 주세요.`
- `registerMember` 성공 시 `redirect(safeNext(next))`. `/welcome` 은 guest → `/login`, 이미 member → `safeNext(next)`.

- [ ] **Step 1:** supabase `search_docs` 로 "Login with Google", "signInWithOAuth server-side Next.js", "identity linking" 을 찾아 현재 절차와 자동 계정 연결 조건을 확인한다. 다르면 이 작업의 Interfaces 를 그 문서에 맞춘다.
- [ ] **Step 2:** `/login` 을 스펙 배치대로: 위에 `Google로 계속하기`(흰 바탕 · G 로고 SVG · 구글 표기 지침), `또는` 구분선, 기존 탭 · 폼. 이미 로그인한 사람이 `/login` 에 오면 `safeNext(next)` 로 보낸다.
- [ ] **Step 3:** `/welcome`: 가운데 패널 하나, 기존 `RegisterForm`(깃허브 아이디 · 이름 · 기본 직군). 이름은 `viewer.suggestedName`(구글 `user_metadata.full_name`, 없으면 빈칸)으로 미리 채운다. 라벨 "기본 직군" 아래 도움말 "프로젝트마다 다르게 바꿀 수 있어요".
- [ ] **Step 4:** `proxy.ts` — 세션 갱신 뒤, 로그인 안 한 요청이 `/projects` · `/p/` · `/settings` · `/welcome` 으로 오면 `/login?next=<경로+쿼리>` 로 보낸다(페이지의 `requireMember` 와 이중으로 막는다).
- [ ] **Step 5:** `docs/구글_로그인_설정.md` — 사람이 할 일을 화면 순서대로: Google Cloud Console 에서 OAuth 동의 화면 · 클라이언트(웹) 만들기, 승인된 리디렉션 URI 에 `https://osxehnlmfurjinmqjdos.supabase.co/auth/v1/callback`, Supabase 대시보드 Authentication > Providers > Google 에 ID · 비밀 값, URL Configuration 의 Redirect URLs 에 `http://localhost:3000/**` 와 배포 주소. 비밀 값은 어디에도 적지 말라는 주의.
- [ ] **Step 6 (멈춤):** 사용자에게 Step 5 문서대로 설정해 달라고 한다. 아직 안 하겠다고 하면 구글 버튼 시험만 Task 12 로 미루고 계속한다.
- [ ] **Step 7: 확인** — lint · build 0 오류. 실제로: 로그아웃 상태에서 `/p/dayline` → `/login?next=%2Fp%2Fdayline` → 로그인 → `/p/dayline`. 새 이메일 가입 → `/welcome` → 등록 → `/projects`. (구글 설정이 됐으면) 구글로 로그인, 그리고 기존 이메일과 같은 구글 계정이 같은 계정으로 이어지는지.
- [ ] **Step 8: 커밋** — `로그인: 구글 · 돌아갈 곳 기억 · 프로필 등록 화면`

---

### Task 8: `/projects` · 프로젝트 추가 · 받은 초대 · 전환기

**Files:**
- Create: `web/app/projects/{page.tsx,actions.ts,loading.tsx}`, `web/components/projects/{project-card,new-project-dialog,invitations-panel}.tsx`, `web/components/project-switcher.tsx`
- Modify: `web/components/top-bar.tsx`, `web/components/user-menu.tsx`, `web/lib/ui.ts`(`friendlyError`)

**Interfaces:**
- Consumes: `loadProjects`, `requireMember`, `suggestSlug` · `isValidSlug`, rpc `create_project` · `my_invitations` · `answer_invitation`, Task 6 에서 고른 시안
- Produces: 액션 `createProject(_: FormState, form: FormData)` (값 `name` · `slug` · `description` · `role`; 성공 시 `redirect(\`/p/${slug}\`)`), `answerInvitation(id: number, accept: boolean, role: string): Promise<FormState>` (수락 시 그 프로젝트로 `redirect`). `ProjectSwitcher({ current: ProjectRef, projects: ProjectRef[] })`. `friendlyError` 는 Task 1 의 오류 문구를 `~요` 체로 바꿔 준다(예: `이미 쓰는 주소입니다` → `이미 쓰는 주소예요. 다른 주소를 적어 주세요.`).

- [ ] **Step 1:** `/projects` 를 스펙 "내 프로젝트" 대로: 받은 초대 패널(없으면 렌더하지 않음), 카드 격자(1 · 2 · 3열), 마지막 칸 "프로젝트 추가" 카드, 0개일 때 빈 상태. 카드: 이름(말줄임 + `title`), 관리자 표시, 팀원 수, 진행률 막대와 `%`(소수 1자리, 할 일 0개면 `—`), 내 할 일 · 7일 안 마감, 마지막 기록(상대 시간 / "기록 없음"). 카드 전체가 링크 하나.
- [ ] **Step 2:** 프로젝트 추가 창(`<dialog>`): 이름을 적으면 주소 칸이 `suggestSlug` 로 따라 바뀌고, 사용자가 주소를 직접 고친 뒤에는 따라가지 않는다. 주소 칸 앞에 `/p/` 표시, 아래 도움말 "주소는 나중에 바꿀 수 없어요", 형식이 틀리면 칸 바로 아래 오류, 서버가 `이미 쓰는 주소` 를 돌려주면 같은 자리에 표시하고 입력값은 남긴다. 제출 중에는 버튼이 "만드는 중…" 으로 잠긴다.
- [ ] **Step 3:** 받은 초대: 줄마다 프로젝트 이름 · "○○ 님이 초대" · 상대 시간, `[거절]` `[참여하기]`. 참여하기를 누르면 그 줄에서 직군을 고르는 작은 선택(기본 직군이 미리 선택)과 `[참여]` 가 펼쳐진다.
- [ ] **Step 4:** 전환기: 로고 옆 `/` 뒤에 지금 프로젝트 이름 버튼(`aria-haspopup="menu"` · `aria-expanded`). 메뉴: 내 프로젝트(지금 것에 체크), 구분선, `+ 프로젝트 추가`(`/projects?new=1`), `모든 프로젝트 보기`. Enter/Space/↓ 로 열고 ↑↓ · Home/End 로 이동, Esc 와 바깥 클릭으로 닫히며 닫힐 때 버튼으로 포커스가 돌아온다. 프로젝트 안의 상단 바에 `팀원` · `설정` · (관리자) `관리` 링크, 좁은 화면에서는 `UserMenu` 안으로.
- [ ] **Step 5: 품질 확인** — `break-ui` 스킬로 이 화면에 최악 데이터(프로젝트 0 · 1 · 12개, 40자 이름, 띄어쓰기 없는 긴 영문 이름, 할 일 0개, 초대 5건)를 넣어 깨지는 곳을 고친다. `contrast-check` 로 새로 쓴 글자 · 배경 짝을 라이트 · 다크에서 확인한다. `webapp-testing` 으로 1280px · 390px 스크린샷을 남긴다.
- [ ] **Step 6: 확인 · 커밋** — lint · build 0 오류. 실제로 새 프로젝트를 만들어 대시보드로 가고, 전환기로 `dayline` 과 오가는지. 커밋 `웹: 내 프로젝트 · 프로젝트 추가 · 전환기`

---

### Task 9: 팀원 · 초대 · 초대 링크 참여

**Files:**
- Create: `web/app/p/[slug]/members/{page.tsx,actions.ts}`, `web/app/join/[code]/{page.tsx,actions.ts}`, `web/components/members/{members-table,invite-dialog,remove-member-dialog}.tsx`, `web/components/copy-button.tsx`
- Modify: `web/app/p/[slug]/page.tsx`(갓 만든 프로젝트의 초대 안내)

**Interfaces:**
- Consumes: `requireProject`, rpc `create_invite_link` · `revoke_invite_link` · `invite_member` · `cancel_invitation` · `remove_member_preview` · `remove_member` · `set_member_admin` · `peek_invite_link` · `join_by_link`; 관리자는 `invite_links` · `invitations` 테이블을 직접 select
- Produces: 액션(모두 첫 인자 `slug`) `createInviteLink(slug, days: 1|7|30)` · `revokeInviteLink(slug)` · `inviteMember(slug, _: FormState, form)` · `cancelInvitation(slug, id)` · `previewRemoval(slug, member)` · `removeMember(slug, member, deleteData: boolean)` · `setMemberAdmin(slug, member, on)`; `joinByLink(code, _: FormState, form)`. `CopyButton({ text, label })` — 누르면 2초간 `복사했어요`, `aria-live="polite"` 로 알린다.

- [ ] **Step 1:** 팀원 화면을 스펙 "팀원 · 초대" 대로: 팀원 표(이름 · 아이디 · 직군 · 관리자 표시 · 들어온 날 · 마지막 기록), 나간 사람은 접힌 구역, 관리자에게만 `초대하기` 버튼 · 줄의 `⋯` 메뉴 · "보낸 초대" · "초대 링크" 패널. 초대 링크 주소는 `headers()` 의 `origin` 으로 만든다. 마지막 관리자 줄의 "관리자 내려놓기" · "내보내기" 는 비활성 + 이유 `title`.
- [ ] **Step 2:** 초대 창: 탭 `링크` / `아이디 · 이메일`, 문구는 스펙 그대로. 링크 탭은 살아 있는 링크가 있으면 주소 + 복사 + 만료일 + 참여 수 + `폐기`, 없으면 기간 선택(1일 · 7일 · 30일, 기본 7일) + `링크 만들기`.
- [ ] **Step 3:** 내보내기 창: 열릴 때 `previewRemoval` 로 개수를 받아 "기록은 남기기"(기본) / "이 프로젝트의 할 일 · 기록도 지우기 — 할 일 N개 · 기록 N개를 지우고, 할 일 N개는 담당자 없이 남아요" 를 고르게 한다. 확인 버튼 `내보내기`.
- [ ] **Step 4:** `/join/<code>`: `requireMember(\`/join/${code}\`)` 뒤 `peek_invite_link`. `already_member` → 그 프로젝트로 `redirect`. `valid=false` → 스펙의 "더 이상 쓸 수 없어요" 화면. `blocked` → "관리자가 다시 초대해야 참여할 수 있어요". 그 밖에는 확인 패널(프로젝트 이름 · 팀원 수 · 직군 선택 · `참여하기`).
- [ ] **Step 5:** 대시보드: 관리자이고 나가지 않은 팀원이 1명이면 팀 패널 자리에 "팀원을 초대해 보세요" + `초대하기`(→ `/p/<slug>/members?invite=1`).
- [ ] **Step 6: 품질 확인** — `break-ui`(팀원 1 · 30명, 40자 이름, 긴 이메일 초대, 나간 사람 10명, 링크 없음 · 만료 임박), `contrast-check`, `webapp-testing` 스크린샷(1280 · 390).
- [ ] **Step 7: 두 계정으로 흐름 확인** — 사용자에게 시험용 둘째 계정 로그인 정보를 받아(화면 · 파일에 적지 않는다): A 가 링크 생성 → B 가 로그아웃 상태에서 링크를 열어 로그인 후 참여 → A 화면에 B 가 보임 → A 가 B 를 "기록 남기기" 로 내보냄 → B 가 같은 링크를 열면 막힘 → A 가 아이디로 초대 → B 의 `/projects` 에 초대가 뜨고 수락.
- [ ] **Step 8: 커밋** — `웹: 팀원 · 초대(링크 · 지정) · 링크 참여`

---

### Task 10: 프로젝트 설정 · 프로젝트 안 관리 화면 · 계정 설정 정리

**Files:**
- Create: `web/app/p/[slug]/settings/{page.tsx,actions.ts}`
- Move: `web/app/admin/{page.tsx,actions.ts}` → `web/app/p/[slug]/admin/`; `web/components/admin/admin-tables.tsx` 수정
- Modify: `web/app/settings/{page.tsx,actions.ts}`, `web/app/settings/keys/page.tsx`, `web/components/settings/my-info-form.tsx`

**Interfaces:**
- Consumes: `requireProject`, rpc `set_my_role` · `leave_project` · `delete_project`, `projects` update(이름 · 설명)
- Produces: 액션 `updateProject(slug, _: FormState, form)` · `setMyRole(slug, role)` · `leaveProject(slug)`(→ `/projects`) · `deleteProject(slug, _: FormState, form)`(폼의 `confirm` 값이 프로젝트 이름과 같아야 한다, → `/projects`). 관리 화면 액션은 첫 인자 `slug`, `adminClient` 는 `is_project_admin` 으로 확인하고 모든 쿼리에 `.eq("project_id", …)`.

- [ ] **Step 1:** 프로젝트 설정을 스펙대로 네 패널: 프로젝트 정보(관리자만 수정, 주소는 읽기 전용 + 복사), Claude 연결(`.dayline.json` 내용 `{ "project": "<slug>" }` + 복사, "이 파일을 코드 폴더 맨 위에 두면 Claude 가 이 프로젝트에 기록해요", 키가 없으면 `/settings/keys` 링크), 내 직군, 위험 구역(나가기 / 관리자: 삭제 — 이름을 그대로 입력해야 `프로젝트 삭제` 버튼이 켜진다). 마지막 관리자의 나가기는 비활성 + 이유.
- [ ] **Step 2:** 관리 화면 이동: 팀원 탭은 없애고(Task 9 화면이 대신한다) 할 일 · 작업 기록 탭만 남긴다. 담당자 선택지는 그 프로젝트의 나가지 않은 팀원. 관리자가 아니면 `notFound()`.
- [ ] **Step 3:** 계정 설정: "팀 탈퇴" 패널과 `leaveTeam` 액션 삭제. "직군" 라벨을 "기본 직군" 으로. "내 활동" 은 내 프로젝트 수 · 전체 맡은 일(= `loadProjects` 의 합)로. `/admin` 옛 주소는 없앤다.
- [ ] **Step 4: 품질 확인** — `break-ui`(40자 이름, 120자 설명, 프로젝트 이름과 한 글자 다른 삭제 확인 입력), `contrast-check`(위험 구역 포함), 스크린샷.
- [ ] **Step 5: 확인 · 커밋** — lint · build 0 오류, `node --test lib/*.test.ts` pass. 시험용 프로젝트를 만들어 이름 수정 → 나가기 막힘 확인 → 삭제. 커밋 `웹: 프로젝트 설정 · 프로젝트 안 관리 화면 · 계정 설정 정리`

---

### Task 11: 랜딩

**Files:**
- Create: `web/components/landing/{hero,feature,steps,preview}.tsx`, `web/lib/sample.ts`
- Modify: `web/app/page.tsx`, `web/app/layout.tsx`(메타데이터), `web/app/globals.css`(랜딩 전용 간격 · 등장 효과만)

**Interfaces:**
- Consumes: Task 6 에서 고른 안과 문구, 기존 `components/dash/*`, `loadViewer`
- Produces: `/` — guest 는 랜딩, 로그인한 사람은 `redirect("/projects")`. `sample.ts`: `SAMPLE: { members: Member[]; tasks: Task[]; logs: WorkLog[]; today: string }`(팀원 4 · 할 일 9 · 기록 8, 실제 사람 이름 · 실제 프로젝트 이름을 쓰지 않는다).

- [ ] **Step 1:** `frontend-design:frontend-design` 스킬을 불러 고른 시안대로 구현: 상단(로고 · `로그인` · `시작하기`), 히어로(제목 · 설명 · `무료로 시작하기` → `/login?mode=signup` · `로그인`), 미리보기, 기능 3개, 시작 순서 4단계, 닫는 버튼, 푸터. 가짜 숫자 · 후기 · 로고 벽은 넣지 않는다.
- [ ] **Step 2:** 미리보기는 `SAMPLE` 로 실제 대시보드 패널을 그린다. 감싸는 요소에 `inert` 와 `aria-hidden`, 바로 앞에 스크린리더용 설명 한 줄. 버튼 · 폼이 눌리거나 포커스를 받지 않아야 한다.
- [ ] **Step 3:** 등장 효과: 섹션이 화면에 들어올 때 한 번, 200ms 안팎, `opacity` · `transform` 만. `prefers-reduced-motion: reduce` 면 효과 없이 바로 보인다. 자바스크립트가 꺼져도 내용은 보인다.
- [ ] **Step 4: 품질 확인** — `emil-design-eng` 스킬로 간격 · 호버 · 전환을 다듬고, `contrast-check`, `design:accessibility-review`(제목 순서 `h1` 하나, 키보드로 두 버튼에 닿는지, 미리보기가 탭 순서에서 빠지는지), `webapp-testing` 으로 1440 · 1280 · 768 · 390px 라이트/다크 스크린샷. 가로 스크롤이 없어야 한다.
- [ ] **Step 5 (멈춤):** 스크린샷을 사용자에게 보여 주고 고칠 곳을 받는다.
- [ ] **Step 6: 커밋** — `웹: 랜딩 페이지`

---

### Task 12: 전체 점검 · 문서

**Files:**
- Modify: `README.md`, `CLAUDE.md`, `docs/기획서_dayLine.md`(한 줄: 여러 프로젝트 지원), `supabase/tests/self_service_test.sql`(옛 테스트: 맨 위에 "2026-12-02 이후로는 `multi_project_test.sql` 을 쓴다" 주석)

- [ ] **Step 1: 처음부터 끝까지 한 번** — `webapp-testing` 으로: 랜딩 → 가입 → `/welcome` → 프로젝트 만들기 → 할 일 · 기록 → 링크 초대 → 둘째 계정 참여 → 둘째 계정이 첫째 계정의 다른 프로젝트 주소를 직접 열면 찾을 수 없음 → 나가기 → 프로젝트 삭제. 단계마다 스크린샷.
- [ ] **Step 2: 접근성 점검** — `design:accessibility-review` 를 `/login` · `/projects` · `/p/<slug>` · 팀원 · 설정에 돌려 나온 문제를 고친다(키보드만으로 프로젝트 만들기 → 초대 → 내보내기까지 되는지 포함).
- [ ] **Step 3: MCP 실제 확인** — 이 폴더에서 Claude 에게 "내 프로젝트 보여 줘" → `my_projects` 가 `dayline`, `source: file`. `.dayline.json` 이 없는 다른 폴더에서 프로젝트가 2개일 때 "기록해 줘" → 기록하지 않고 프로젝트를 묻는지.
- [ ] **Step 4: 전체 테스트** — `multi_project_test.sql` → `ALL_TESTS_PASSED` · `python -m unittest discover -s mcp -p "test_*.py"` → `OK` · `cd web; node --test lib/*.test.ts; npm run lint; npm run build` → 오류 0. supabase `get_advisors`(security) 재확인.
- [ ] **Step 5: 문서** — README: 구조(새 테이블 · `.dayline.json`), 웹앱 주소 목록, 권한 표(스펙 "권한" 표), 도구 표(`project` 인자 · `my_projects`), 실행 방법(team 도 `DAYLINE_KEY`, 폴더에 `.dayline.json`), 안전장치("team 은 GET 만" → "team 은 DB 의 읽기 전용 함수만"), 구글 설정 문서 링크. CLAUDE.md: 규칙 2 를 "지금 프로젝트(`.dayline.json` 또는 사용자가 말한 프로젝트) 데이터만 다룬다. 다른 프로젝트는 사용자가 이름을 말했을 때만." 로, 규칙 3 에 "초안 맨 앞에 `[프로젝트 이름]` 을 적는다" 추가. 작업 전부터 있던 `README.md` 의 수정분은 그대로 살린다.
- [ ] **Step 6 (멈춤):** 사용자에게 결과(테스트 출력 · 스크린샷 · 남은 문제)를 보고하고, `main` 에 합치고 배포할지 묻는다. 합치기 · 푸시는 사용자가 말했을 때만 한다.
