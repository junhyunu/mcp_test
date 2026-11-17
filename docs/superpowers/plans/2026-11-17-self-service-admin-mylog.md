# 직접 입력 · 관리자 · Claude 기록 도구 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 팀원이 로그인해 자기 정보 · 할 일 · 작업 기록을 직접 관리하고, 관리자는 전부 관리하며, Claude 는 개인 키로 본인 기록을 대신 등록한다.

**Architecture:** 권한은 전부 Postgres(RLS + `security definer` 함수 + 트리거)가 검사한다. 웹(Next.js 서버 액션)과 새 MCP 서버 `mylog` 는 그 위의 얇은 층이다. 모든 DB 변경은 SQL 파일 하나로 만들고 사용자가 SQL Editor 에서 실행한다.

**Tech Stack:** Supabase Postgres 17 (pgcrypto 는 `extensions` 스키마에 있음) · Next.js 16 · React 19 · `@supabase/ssr` · Tailwind 4 · Python 3.14 + mcp 2.x + httpx · 테스트는 SQL `do $$ assert $$` 블록(롤백) 과 Python 표준 `unittest` (pytest 없음).

**Spec:** `docs/superpowers/specs/2026-11-17-self-service-admin-mylog-design.md`

## Global Constraints
- Supabase 프로젝트 id `osxehnlmfurjinmqjdos` 하나뿐. 로컬 개발도 운영 DB 를 쓴다 → 테스트 행은 끝나고 지운다.
- 스키마 · RLS 변경과 테이블 비우기는 `supabase/2026-11-17_self_service.sql` 전체를 사용자에게 보여 주고 "만들어" 승인 후 Claude 가 supabase 도구로 실행한다 (CLAUDE.md 규칙 5).
- 직군 값: `개발` `디자인` `PO` `마케팅`. 상태 값: `할 일` `진행 중` `완료`. 시간: `0 < hours ≤ 24`.
- 키 · 토큰 원문은 파일 · 커밋 · 로그 · 화면 출력(발급 직후 1회 제외)에 남기지 않는다.
- 모든 SQL 함수는 `set search_path = ''` 이고 테이블을 `public.` 으로 적는다.
- 화면 문구는 한국어, 기존 컴포넌트 스타일 클래스(`group`, `t-headline`, `t-subhead`, `pressable`, `bg-blue`, `text-label-2`)를 재사용한다.
- 개인 프로젝트라 `main` 에 바로 커밋한다 (사용자 결정). push 와 배포는 사용자 승인 후.

## Review Focus
1. **탈퇴한 사람의 아이디 가로채기**: 탈퇴한 행은 `user_id` 가 비어 있어 "빈 칸 차지" 대상처럼 보인다 → `left_at` 이 있으면 등록으로 차지할 수 없어야 한다 (Task 1 `t_cannot_claim_left_row`).
2. **깃허브 아이디 변경**: 이미 다른 행이 쓰는 아이디로 바꾸면 PK 충돌 → 화면에 "이미 쓰는 아이디입니다" (Task 2 액션 에러 매핑).
3. **빈 칸 · 공백 입력**: 제목 · 이름 · 아이디가 공백뿐이면 DB 가 거부해야 한다 (Task 1 check 제약 `char_length(trim(x)) > 0`, 테스트 `t_blank_title_rejected`).
4. **폐기된 키 · 틀린 키**: mylog 가 같은 에러 문구로 거부하고 어떤 행도 바꾸지 않는다 (Task 1 `t_revoked_key_rejected`, Task 6 `test_bad_key_message`).
5. **관리자 아님 + `/admin` 직접 접근**: 페이지는 `/` 로 보내고, 서버 액션을 직접 불러도 DB 가 거부한다 (Task 1 `t_non_admin_cannot_edit_others`, Task 4 수동 확인).

---

## 파일 구조
| 파일 | 역할 |
|---|---|
| Create `supabase/2026-11-17_self_service.sql` | 비우기 · 스키마 · 함수 · 트리거 · RLS · 권한 (사용자가 실행) |
| Create `supabase/tests/self_service_test.sql` | 롤백되는 권한 테스트 (assert) |
| Modify `web/lib/data.ts` | 타입 · `Viewer` 에 관리자 · `loadDashboard` · `loadAdmin` · `loadKeys` |
| Modify `web/app/actions.ts` | 본인용 서버 액션 (등록 · 수정 · 삭제) |
| Create `web/app/admin/actions.ts`, `web/app/admin/page.tsx`, `web/components/admin/*.tsx` | 관리자 |
| Create `web/app/settings/page.tsx`, `web/app/settings/keys/page.tsx`, `web/app/settings/actions.ts` | 내 정보 · 키 |
| Create `web/components/register-form.tsx`, `add-task-form.tsx`, `confirm-button.tsx` · Modify `task-list.tsx`, `recent-logs.tsx`, `app/page.tsx` · Delete `claim-form.tsx` | 메인 화면 |
| Create `mcp/mylog_server.py`, `mcp/test_mylog_server.py` · Modify `.mcp.json` | Claude 기록 도구 |
| Modify `CLAUDE.md`, `README.md` | 규칙 · 사용법 |

---

### Task 1: DB SQL 파일 + 권한 테스트

**Files:** Create `supabase/2026-11-17_self_service.sql`, `supabase/tests/self_service_test.sql`

**Interfaces — Produces** (웹 · mylog 가 쓰는 이름. 반환은 모두 `jsonb` 또는 명시한 타입)
- 테이블 `members(github_id pk, name, role, user_id unique, is_admin bool default false, left_at timestamptz)`
- `public.leave_team() returns void` — 내 행 `user_id = null, left_at = now()`, 내 키 전부 `revoked_at = now()`. 데이터는 지우지 않음
- 테이블 `api_keys(id bigint identity pk, member text fk, key_hash text unique, label text not null, created_at timestamptz default now(), last_used_at timestamptz, revoked_at timestamptz)`
- `public.is_admin() returns boolean`
- `public.register_member(p_github_id text, p_name text, p_role text) returns text` (github_id)
- `public.create_api_key(p_label text) returns text` (원문 `slk_` + base64url 43자)
- `public.revoke_api_key(p_id bigint) returns void`
- `public.mylog_whoami(p_key text) returns jsonb` `{github_id,name,role}`
- `public.mylog_tasks(p_key text) returns jsonb` 배열 `[{id,title,role,status,due_date}]`
- `public.mylog_logs(p_key text, p_days int default 7) returns jsonb` 배열 `[{id,task_id,task_title,hours,note,logged_at}]`
- `public.mylog_add_task(p_key text, p_title text, p_due date default null) returns jsonb` (새 할 일)
- `public.mylog_update_task(p_key text, p_id bigint, p_title text default null, p_due date default null, p_status text default null) returns jsonb`
- `public.mylog_delete_task(p_key text, p_id bigint) returns jsonb` `{deleted_logs:n}`
- `public.mylog_log_work(p_key text, p_task_id bigint, p_hours numeric, p_note text default null) returns jsonb`
- `public.mylog_update_log(p_key text, p_id bigint, p_hours numeric default null, p_note text default null, p_task_id bigint default null) returns jsonb`
- `public.mylog_delete_log(p_key text, p_id bigint) returns void`
- 키 오류는 모두 `raise exception '키가 올바르지 않습니다'`, 남의 것 · 없는 것은 `'내 것이 아니거나 없는 항목입니다'`.

**SQL 파일 구성 (이 순서, 한 트랜잭션 `begin; … commit;`)**
1. 비우기: `delete from work_logs; delete from tasks; delete from members;` + `alter table … alter column id restart` (tasks, work_logs).
2. 스키마: `is_admin` · `left_at` 추가 · `api_keys` 생성 · FK 교체(`tasks_assignee_fkey`, `work_logs_member_fkey` → `on update cascade on delete cascade`; `api_keys.member` 동일) · 공백 금지 check(`members.github_id`, `members.name`, `tasks.title`).
3. 정리: `drop policy if exists "member updates task status"`, `"member logs own work"` on 해당 테이블; `drop function if exists public.claim_member(text)`.
4. 함수: 위 Interfaces 전부. `mylog_*` 는 내부 헬퍼 `public._member_by_key(p_key text) returns text` (sha256 은 `extensions.digest(p_key,'sha256')` hex, `revoked_at is null`, `last_used_at = now()` 갱신) 를 쓴다. `register_member` 는 spec 규칙 그대로: `is_admin` 이거나 `left_at` 이 있는 행은 차지 불가. `create_api_key` 는 살아 있는 키 5개 초과 시 에러. `mylog_delete_task` 는 남의 기록이 붙어 있으면 에러(관리자여도 mylog 는 본인 규칙).
5. 트리거: `tasks` before insert/update of assignee → `role` 을 담당자 직군으로; `members` after update of role → 그 사람 할 일 `role` 갱신.
6. RLS 정책 (spec 표 그대로) + 삭제 조건:
   - tasks DELETE: `is_admin() or (assignee = current_member() and not exists (select 1 from public.work_logs w where w.task_id = tasks.id and w.member <> current_member()))`
   - members DELETE: `is_admin()` 만 (본인 탈퇴는 `leave_team()`)
   - api_keys: SELECT 만 `member = current_member()`.
7. 권한: `revoke insert, update, delete on members, tasks, work_logs, api_keys from anon, authenticated;` 그 뒤 `grant insert, delete on tasks, work_logs to authenticated; grant update (title, due_date, status, assignee) on tasks to authenticated; grant update (task_id, hours, note, member) on work_logs to authenticated; grant insert, delete on members to authenticated; (정책상 관리자만 통과) grant update (github_id, name, role) on members to authenticated; grant select on api_keys to authenticated;` 함수: `revoke execute on all functions in schema public from public, anon;` 후 `register_member, leave_team, create_api_key, revoke_api_key, is_admin, current_member` → authenticated, `mylog_*` → anon, authenticated.

- [ ] **Step 1: 테스트 파일 작성** — `supabase/tests/self_service_test.sql` 은 `begin;` … `rollback;`. 테스트 사용자 2명 + 관리자 1명을 `auth.users` 에 넣고, `set local role authenticated; select set_config('request.jwt.claims', json_build_object('sub', <uuid>, 'role','authenticated')::text, true);` 로 사용자를 바꿔 가며 `do $$ begin … assert …; end $$;` 로 검사. 테스트 이름은 주석 `-- t_<name>`:
  - `t_register_creates_member`: A 가 `register_member('test-a','A','개발')` → members 1행, user_id = A
  - `t_register_twice_fails`: A 가 다시 등록 → 예외
  - `t_cannot_claim_admin_row`: 관리자 행(user_id null, is_admin true) 을 B 가 등록 시도 → 예외
  - `t_own_task_crud`: A 가 tasks insert(assignee test-a) → role 이 `개발`; update title; delete 성공
  - `t_cannot_insert_task_for_other`: A 가 assignee=test-b insert → 예외(RLS)
  - `t_non_admin_cannot_edit_others`: A 가 B 의 할 일 update → 0행
  - `t_task_delete_blocked_by_others_logs`: B 가 A 의 할 일에 기록 → A 의 delete 0행, 관리자 delete 성공
  - `t_member_self_delete_blocked`: A 가 자기 members delete → 0행
  - `t_leave_keeps_data`: A 가 `leave_team()` → A 행 `user_id` null · `left_at` 있음, 할 일 · 기록 그대로, A 의 키 폐기, 이후 A 가 tasks insert → 예외
  - `t_cannot_claim_left_row`: B(또는 새 사용자 C) 가 `register_member('test-a', …)` → 예외
  - `t_admin_deletes_left_member`: 관리자가 test-a delete → 할 일 · 기록 cascade 삭제
  - `t_role_follows_member`: A 가 role 을 `디자인` 으로 → A 할 일 role `디자인`
  - `t_github_id_cascade`: A 가 github_id 를 `test-a2` 로 → 할 일 · 기록 assignee/member 도 `test-a2`
  - `t_cannot_set_is_admin`: A 가 `update members set is_admin = true` → 권한 에러
  - `t_blank_title_rejected`: 제목 `'  '` insert → 예외
  - `t_key_roundtrip`: A 가 `create_api_key('pc')` → `mylog_whoami(key)` 가 test-a, `mylog_add_task` 담당자 test-a
  - `t_revoked_key_rejected`: `revoke_api_key` 후 `mylog_tasks(key)` → `'키가 올바르지 않습니다'`
  - `t_anon_cannot_write`: `set local role anon;` tasks insert → 권한 에러

- [ ] **Step 2: SQL 파일 작성** (위 구성).

- [ ] **Step 3: 승인 후 실행** — SQL 전체와 한국어 요약(지워지는 것 · 바뀌는 것)을 보여 주고 "만들어" 를 받으면 `mcp__supabase__apply_migration` (name `self_service_2026_11_17`) 으로 실행.

- [ ] **Step 4: 테스트 실행** — 사용자 승인("만들어") 후 `mcp__supabase__execute_sql` 로 테스트 파일 내용을 실행 (끝이 `rollback` 이라 데이터가 남지 않음). Expected: 에러 없이 끝남. 실패하면 SQL 파일 수정분을 다시 사용자에게 실행 요청.

- [ ] **Step 5: 남은 데이터 확인** — `select count(*) from members, tasks, work_logs, api_keys` 각각 0.

### Task 2: 웹 데이터 층 + 본인용 서버 액션

**Files:** Modify `web/lib/data.ts`, `web/app/actions.ts`

**Interfaces — Consumes:** Task 1 함수 · 컬럼. **Produces:**
- `Member` 에 `is_admin: boolean`, `left: boolean`(`left_at` 있음), `claimed` 유지. 화면에서 `left` 인 사람 이름 뒤에 `(탈퇴)`. `Viewer` 에 `{ kind: "member"; email; member; admin: boolean }`.
- `loadDashboard()` 반환은 그대로 + `members` 에 `is_admin`.
- `app/actions.ts` (`"use server"`, 모두 `(_: FormState, form: FormData) => Promise<FormState>` 또는 명시):
  - `registerMember` (github_id, name, role) → rpc `register_member`
  - `addTask` (title, due_date) → `tasks.insert({ title, due_date, assignee: me })` (role 은 트리거)
  - `updateTask(id: number, patch: { title?: string; due_date?: string | null; status?: string }): Promise<FormState>`
  - `deleteTask(id: number): Promise<FormState>`
  - `updateLog(id: number, patch: { hours?: number; note?: string | null; task_id?: number }): Promise<FormState>`
  - `deleteLog(id: number): Promise<FormState>`
  - 기존 `updateStatus` 는 `updateTask(id, { status })` 로 대체(삭제), `claimMember` 삭제, `logWork` 유지.
- 공통 규칙: update/delete 는 `.select("id")` 로 바뀐 행 수를 보고 0 이면 `"내 것만 바꿀 수 있습니다."`. Postgres `23505` → `"이미 쓰는 아이디입니다."`, `23514` → `"빈 칸이나 허용되지 않는 값이 있습니다."`. 성공 시 `revalidatePath("/")`.

- [ ] **Step 1:** `data.ts` 타입 · 쿼리 수정 (`members` select 에 `is_admin`).
- [ ] **Step 2:** `actions.ts` 액션 추가 · 정리.
- [ ] **Step 3:** `cd web && npm run lint && npx tsc --noEmit` → 에러 0 (아직 쓰지 않는 컴포넌트가 `claimMember`/`updateStatus` 를 import 하면 Task 3 에서 고치므로 그 에러만 허용하지 말고 이 단계에서 import 도 함께 갱신).

### Task 3: 메인 화면 (등록 · 할 일 추가 · 내 것 수정/삭제)

**Files:** Create `web/components/register-form.tsx`, `web/components/add-task-form.tsx`, `web/components/confirm-button.tsx`; Modify `web/components/task-list.tsx`, `web/components/recent-logs.tsx`, `web/app/page.tsx`; Delete `web/components/claim-form.tsx`

**Interfaces — Consumes:** Task 2 액션. **Produces:** `ConfirmButton({ message: string, onConfirm: () => Promise<FormState>, children })` — `window.confirm(message)` 후 실행, 에러는 버튼 아래 표시. Task 4 · 5 도 쓴다.

- [ ] **Step 1:** `RegisterForm` (깃허브 아이디 · 이름 · 직군 select) — `viewer.kind === "unlinked"` 일 때 `ClaimForm` 자리에.
- [ ] **Step 2:** `AddTaskForm` (제목 · 마감일) — 팀원일 때 사이드 `LogWorkForm` 위.
- [ ] **Step 3:** `TaskList`: `t.assignee === me` 인 행만 상태 select · 편집(제목 · 마감 인라인 폼) · 삭제(`ConfirmButton`, 메시지 `작업 기록 ${n}개도 함께 지워집니다.` — n 은 그 할 일 기록 수, 0 이면 `이 할 일을 지울까요?`). 남의 행은 지금처럼 읽기만. `logs` prop 추가.
- [ ] **Step 4:** `RecentLogs`: `l.member === me` 인 기록에 수정(시간 · 메모) · 삭제.
- [ ] **Step 5:** `page.tsx`: 상단 이름을 `/settings` 링크로, `viewer.admin` 이면 `관리자` 링크(`/admin`).
- [ ] **Step 6:** `npm run lint && npx tsc --noEmit && npm run build` → 성공.
- [ ] **Step 7: 수동 확인** (`npm run dev`, 테스트 계정 2개): 등록 → 할 일 추가 → 상태 · 제목 변경 → 기록 추가 · 수정 · 삭제 → 할 일 삭제; 다른 계정에선 남의 행에 버튼이 없음. 끝나면 테스트 행 삭제(사용자 승인 후 supabase 도구).

### Task 4: 관리자 페이지 `/admin`

**Files:** Create `web/app/admin/page.tsx`, `web/app/admin/actions.ts`, `web/components/admin/members-table.tsx`, `tasks-table.tsx`, `logs-table.tsx`

**Interfaces — Consumes:** `loadDashboard()`, `ConfirmButton`. **Produces:** `app/admin/actions.ts` 의 `adminSaveMember(original_github_id: string | null, v: {github_id,name,role})`, `adminDeleteMember(github_id)`, `adminSaveTask(id: number | null, v: {title,assignee,status,due_date})`, `adminDeleteTask(id)`, `adminSaveLog(id: number | null, v: {task_id,member,hours,note})`, `adminDeleteLog(id)` — 모두 `Promise<FormState>`, 시작 시 `viewer.admin` 아니면 `{ error: "관리자만 할 수 있습니다." }` (DB 도 다시 검사).

- [ ] **Step 1:** `page.tsx` — 관리자가 아니면 `redirect("/")`. 탭 3개(팀원 · 할 일 · 작업 기록, `?tab=` 쿼리).
- [ ] **Step 2:** 표 3개: 각 행 인라인 수정 · 삭제(`ConfirmButton`, 팀원 삭제 메시지 `할 일 N개 · 작업 기록 M개 · Claude 연결 키도 모두 지워집니다.`), 맨 위 새 행 추가 폼. 팀원 추가는 user_id 없이.
- [ ] **Step 3:** `npm run lint && npx tsc --noEmit && npm run build` → 성공.
- [ ] **Step 4: 수동 확인:** 관리자 계정으로 남의 할 일 · 기록 수정 · 삭제 성공; 일반 계정으로 `/admin` → `/` 로 이동.

### Task 5: 내 정보 `/settings` · Claude 연결 키 `/settings/keys`

**Files:** Create `web/app/settings/page.tsx`, `web/app/settings/keys/page.tsx`, `web/app/settings/actions.ts`; Modify `web/lib/data.ts` (`loadKeys(): Promise<{ id, label, created_at, last_used_at, revoked_at }[]>`)

**Interfaces — Produces:** `updateMyInfo(form)` (github_id · name · role), `leaveTeam()` → rpc `leave_team` (성공 시 `redirect("/")`), `createKey(form)` → `FormState & { key?: string }`, `revokeKey(id: number)`.

- [ ] **Step 1:** `/settings`: 내 정보 수정 폼 + 팀 탈퇴(`ConfirmButton`, 메시지 `계정 연결이 끊기고 Claude 연결 키가 폐기됩니다. 할 일과 작업 기록은 남습니다.`). 팀원 아니면 `/` 로.
- [ ] **Step 2:** `/settings/keys`: 목록 · 발급(라벨 입력) · 폐기. 발급 직후 키 원문을 한 번만 표시 + 복사 버튼 + 안내 `setx SPACELOG_KEY "<키>"` → VS Code 재시작. 키는 서버 로그 · URL 에 넣지 않는다.
- [ ] **Step 3:** `npm run lint && npx tsc --noEmit && npm run build` → 성공.
- [ ] **Step 4: 수동 확인:** 키 발급 → 새로고침하면 원문이 다시 안 보임 → 폐기 표시.

### Task 6: MCP 서버 `mylog`

**Files:** Create `mcp/mylog_server.py`, `mcp/test_mylog_server.py`; Modify `.mcp.json`

**Interfaces — Consumes:** Task 1 `mylog_*` 함수 (`POST {SUPABASE_URL}/rest/v1/rpc/<name>`, 헤더 `apikey`/`Authorization: Bearer` = `SUPABASE_ANON_KEY`, body 는 `p_` 인자 JSON). **Produces:** 도구 `whoami`, `my_tasks`, `my_logs(days=7)`, `add_task(title, due_date="")`, `update_task(task_id, title="", due_date="", status="")`, `delete_task(task_id)`, `log_work(task_id, hours, note="")`, `update_log(log_id, hours=0, note="", task_id=0)`, `delete_log(log_id)`. 빈 값 · 0 은 "안 바꿈" → `null` 로 보냄.
- 내부 `_rpc(name: str, **args) -> Any` — `SPACELOG_KEY` 없으면 `RuntimeError("Claude 연결 키가 없습니다. 팀 현황 페이지 > 내 정보 > Claude 연결 키에서 발급해 SPACELOG_KEY 환경변수에 등록하세요.")`; HTTP 오류면 응답 JSON 의 `message` 를 그대로 `RuntimeError` 로.
- 모든 쓰기 도구 설명 첫 줄: `실행 전에 사용자에게 내용을 보여 주고 "만들어" 승인을 받은 뒤 호출하세요.` annotations: 조회 `readOnlyHint=True`, 삭제 `destructiveHint=True`.

- [ ] **Step 1: 실패하는 테스트** — `unittest` + `httpx.MockTransport` (모듈의 `_client` 팩토리를 패치):
  - `test_missing_key_message`: `SPACELOG_KEY` 없음 → `whoami()` 가 위 문구로 `RuntimeError`
  - `test_log_work_payload`: `log_work(3, 1.5, "메모")` → 요청 경로 `/rest/v1/rpc/mylog_log_work`, body `{"p_key": "<env>", "p_task_id": 3, "p_hours": 1.5, "p_note": "메모"}`
  - `test_update_task_blanks_become_null`: `update_task(5, status="완료")` → body `p_title`·`p_due` 는 `null`, `p_status` 는 `"완료"`
  - `test_bad_key_message`: 응답 400 `{"message":"키가 올바르지 않습니다"}` → `RuntimeError("키가 올바르지 않습니다")`
- [ ] **Step 2:** `python -m unittest mcp/test_mylog_server.py -v` → FAIL (모듈 없음)
- [ ] **Step 3:** `mylog_server.py` 구현 (`team_server.py` 구조 그대로, `MCPServer(name="mylog")`).
- [ ] **Step 4:** 같은 명령 → 4개 PASS
- [ ] **Step 5:** `.mcp.json` 에 `mylog` 추가 (`env`: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SPACELOG_KEY` 모두 `${…}`).
- [ ] **Step 6: 실제 확인** — Task 5 에서 발급한 테스트 키로 `SPACELOG_KEY` 를 그 셸에만 설정하고 `npx @modelcontextprotocol/inspector python mcp/mylog_server.py` 로 `whoami` · `my_tasks` 호출 → 테스트 계정 정보. 키는 출력 · 파일에 남기지 않는다.

### Task 7: 규칙 · 문서

**Files:** Modify `CLAUDE.md`, `README.md`

- [ ] **Step 1:** `CLAUDE.md` 도구 목록에 `mylog: 내 할 일 · 작업 기록 추가 · 수정 · 삭제 (내 Claude 연결 키로, 본인 것만)` 추가, 규칙 3 의 쓰기 작업 목록에 "mylog 기록" 추가. 기록 초안 흐름(spec 3절 4단계)을 한 줄로.
- [ ] **Step 2:** `README.md`: 구조에 `supabase/`, `mylog` · 권한 표를 spec 표로 교체 · mylog 설정법(키 발급 → `setx SPACELOG_KEY` → 재시작) · 관리자 지정법(대시보드에서 `members.is_admin` 체크).
- [ ] **Step 3:** `git diff --stat` 로 키 · URL 원문이 없는지 확인 (`grep -rn "slk_[A-Za-z0-9_-]\{20,\}" .` 결과 없음).

### Task 8: 내보내기

- [ ] **Step 1:** 사용자 본인 계정으로 페이지에서 팀원 등록 → 사용자 승인 후 supabase 도구로 `update members set is_admin = true where github_id = '<사용자 아이디>'` (행 수정이라 규칙 4 로 가능) → `/admin` 접근 확인.
- [ ] **Step 2:** 테스트 계정 · 행 정리 확인 (`members` 에 사용자 본인만).
- [ ] **Step 3:** 사용자 승인 후 Vercel 배포 (`vercel --prod` 또는 GitHub 연결 시 push) → `https://mcp-test-drab.vercel.app` 에서 로그인 · 등록 · 할 일 추가 확인.
