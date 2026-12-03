# 논의(투표 · 댓글) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 프로젝트마다 논의를 올리고, 4가지 방식으로 투표하고, 댓글을 달고, 결론을 적어 닫는 기능을 웹과 MCP(team · mylog)에 넣는다. 상단 바 순서와 모양도 함께 정리한다.

**Architecture:** 새 테이블 4개(discussions · discussion_options · discussion_votes · discussion_comments)는 RLS 로 "그 프로젝트 팀원만 읽기", 쓰기는 직접 권한 없이 security definer 함수로만 한다. 규칙 검사는 내부 함수 `_disc_*(project_id, member, …)` 한 벌에 두고, 웹용 함수(로그인 사용자)와 MCP 용 함수(`p_key`)는 그것을 감싸기만 한다. 웹 목록 · 상세 · 배지는 jsonb 를 돌려주는 읽기 함수로 한 번에 받는다.

**Tech Stack:** Supabase Postgres(plpgsql), Next.js 16.4 App Router + React 19 + Tailwind 4, Python MCP(`mcp` 2.x MCPServer, httpx), node:test, unittest.

**Spec:** `docs/superpowers/specs/2026-12-03-discussions-design.md` (시안: `docs/superpowers/mockups/2026-12-03-discussions/discussions.html`)

## Global Constraints

- Next.js 16.4: 코드를 쓰기 전에 `web/AGENTS.md` 와 `web/node_modules/next/dist/docs/` 의 해당 문서를 읽는다. `PageProps<"/p/[slug]/discuss/[no]">` 형식.
- 지금 색 토큰만 쓴다(`text-text-2`, `bg-fill`, `text-accent`, `STATUS_TEXT` 의 `--st-doing` · `--st-done`, `text-danger` …). 새 색 금지. WCAG AA(글자 4.5:1). 라이트 · 다크 둘 다.
- 누르는 자리: PC 40px(`sm:h-10`) · 휴대폰 44px(`h-11`). 390px 에서 가로 스크롤 없음.
- 리다이렉트는 `safeNext`, 프로젝트 확인은 `requireProject(slug, next)`. slug 는 `isValidSlug` 로 먼저 거른다.
- 논의 번호 표기: 화면 · MCP 모두 `D4` (할 일 `#03` 과 구분).
- 길이: 제목 1~100, 내용 0~1000, 선택지 2~8개 · 각 1~40자 · 앞뒤 공백 제거 후 대소문자 무시 중복 금지, 댓글 1~1000, 결론 1~200, 슬랙 링크 `^https://[a-z0-9-]+\.slack\.com/` 이고 500자 이하.
- 마감은 날짜(`date`)로 받고 저장은 그날 23:59:59 한국 시간(`(p_due + time '23:59:59') at time zone 'Asia/Seoul'`).
- 투표 방식 값: `의견` · `찬반` · `하나` · `여러개`. 화면 이름: 의견만 · 찬반 · 하나 고르기 · 여러 개 고르기. 찬반 선택지는 `동의` · `비동의` · `보류`(이 순서, 자동 생성).
- 키 · 토큰 값(`dlk_…`)은 화면 · 파일 · 커밋 · 테스트 출력에 쓰지 않는다. 테스트는 지어낸 키 글자만.
- `web/AGENTS.md` 는 커밋하지 않는다. 커밋 끝줄: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **SQL 적용은 사람이 한다**: 이번 함수들에는 delete 가 들어 있어(표 바꾸기 · 댓글 지우기 · 논의 지우기 · 내보내기) CLAUDE.md 규칙 5에 따라 사용자가 SQL Editor 에서 순서대로 실행한다. 구현 에이전트는 DB 에 아무것도 적용하지 않는다. (설계 문서는 1번 파일을 Claude 가 적용한다고 했으나, 1번 파일에도 delete 가 들어가므로 바꾼 결정 — 사용자에게 알림.)
- main 푸시는 사용자의 "올려" 후.

## Review Focus

1. **다른 프로젝트 · 나간 팀원**: 다른 프로젝트 사람, 나간 사람, 로그인 안 한 사람(anon)이 논의 · 선택지 · 표 · 댓글을 읽거나 쓰려 하면 0행/오류여야 한다 → Task 1 테스트.
2. **한 사람 여러 표**: 하나 고르기 · 찬반에서 두 선택지를 동시에 넣거나, 같은 사람이 두 요청을 거의 동시에 보내도 1표만 남아야 한다(논의 행 잠금) → Task 1 테스트.
3. **표가 생긴 뒤 선택지 고치기 · 마감 지난 뒤 투표 · 닫힌 논의에 댓글**: 모두 거절 → Task 1 테스트.
4. **다른 논의의 선택지 id 로 투표**, 다른 프로젝트 할 일 번호로 연결: 거절 → Task 1 테스트.
5. **MCP 에서 프로젝트를 모를 때** 쓰기 요청을 보내지 않고 묻는다(지금 mylog 와 같게), 결과에 키가 찍히지 않는다 → Task 8 테스트.

---

### Task 1: DB — 테이블 · 정책 · 규칙 함수 · 웹용 함수

**Files:**
- Create: `supabase/2026-12-03_discussions_1_schema.sql`
- Create: `supabase/tests/discussions_test.sql`

**Interfaces:**
- Consumes: `public.is_project_member(bigint)`, `public.is_project_admin(bigint)`, `public.current_member()`, `public._project_id(p_slug text, p_need_admin boolean)`, `public._require_me()` (모두 `supabase/2026-12-02_multi_project_1_schema.sql`).
- Produces (웹이 `supabase.rpc` 로 부름, 모두 `security definer set search_path = ''`, `authenticated` 에만 execute):
  - `create_discussion(p_project text, p_title text, p_body text, p_kind text, p_options text[], p_due date, p_task_no int, p_slack_url text) returns int` — 새 논의 번호
  - `update_discussion(p_project text, p_no int, p_patch jsonb) returns void` — 키: `title`, `body`, `due`(`null` = 마감 없앰, 키 없음 = 그대로), `options`(text 배열), `task_no`, `slack_url`
  - `vote_discussion(p_project text, p_no int, p_option_ids bigint[]) returns void` — 빈 배열 = 내 표 취소
  - `comment_discussion(p_project text, p_no int, p_body text) returns bigint`
  - `update_discussion_comment(p_project text, p_id bigint, p_body text) returns void`
  - `delete_discussion_comment(p_project text, p_id bigint) returns void`
  - `close_discussion(p_project text, p_no int, p_conclusion text) returns void`
  - `reopen_discussion(p_project text, p_no int, p_due date, p_no_due boolean) returns void`
  - `delete_discussion(p_project text, p_no int) returns void`
  - `project_discussions(p_project text) returns jsonb` — 목록(아래 모양)
  - `discussion_detail(p_project text, p_no int) returns jsonb` — 상세(아래 모양), 없으면 `null`
  - `my_pending_discussions(p_project text) returns jsonb` — 배지 · 카드용
- 내부 함수(execute 를 public · anon · authenticated 에서 revoke): `_disc_create(p_pid bigint, p_me text, …)`, `_disc_update`, `_disc_vote(p_pid, p_me, p_no, p_option_ids bigint[])`, `_disc_comment`, `_disc_update_comment`, `_disc_delete_comment`, `_disc_close`, `_disc_reopen`, `_disc_list(p_pid, p_me)`, `_disc_detail(p_pid, p_me, p_no)`, `_disc_pending(p_pid, p_me)`. Task 2 가 이것들을 키 함수로 감싼다.

목록 한 줄 jsonb: `{no, title, kind, created_by, created_by_name, created_at, due_at, overdue, closed_at, closed_by_name, conclusion, task_no, comment_count, voter_count, member_count, my_voted, my_commented}` (`voter_count` = 지금 팀원 중 1표 이상, `member_count` = 지금 팀원 수, `overdue` = 안 닫혔고 마감 지남).
상세 jsonb: 목록 칸 + `{body, slack_url, task_title, can_manage, options:[{id, position, label, votes, voters:[{member, name, left}]}], my_option_ids, not_voted:[{member, name}], comments:[{id, member, name, left, body, created_at, edited_at, choice_labels, mine}]}`.
배지 jsonb: `[{no, title, kind, due_at, voter_count, member_count}]` — 안 닫힘 · 마감 전 · kind ≠ 의견 · 내가 표 없음, 마감 가까운 순(마감 없음은 뒤) → 최근 순.

- [ ] **Step 1: 테스트 SQL 을 먼저 쓴다** — `supabase/tests/multi_project_test.sql` 의 틀(`pg_temp.as_user` · `as_anon` · `as_owner` · `must_fail`, 마지막에 `ALL_TESTS_PASSED` 예외로 되돌리기)을 그대로 따른다. 사용자 3명(A 관리자, B 팀원, C 다른 프로젝트) + 나간 팀원 D. 테스트 이름과 확인할 것:
  - `t_create_kinds`: 4 방식 생성, 찬반은 선택지 동의 · 비동의 · 보류 자동, 의견은 0개, 하나는 p_options 2개 미만이면 `선택지는 2~8개입니다`.
  - `t_no_sequence`: 같은 프로젝트에서 1, 2, 3 · 지운 뒤에도 4(재사용 없음), 다른 프로젝트는 1부터.
  - `t_isolation`: C · D · anon 은 논의 · 선택지 · 표 · 댓글 select 0행, 모든 쓰기 함수 실패, `project_discussions` 실패.
  - `t_single_vote`: 하나 · 찬반에 id 2개 → `하나만 고를 수 있습니다`; 다시 투표하면 이전 표 대체, 빈 배열은 취소.
  - `t_multi_vote`: 여러개에 3개 → 표 3행.
  - `t_foreign_option`: 다른 논의의 선택지 id → `선택지가 이 논의의 것이 아닙니다`.
  - `t_locked_options`: 표 1개 생긴 뒤 `update_discussion` 에 options → `표가 있어 선택지를 바꿀 수 없습니다`.
  - `t_due`: 마감 지난(테스트에서 due_at 을 과거로 직접 update, as_owner) 논의에 투표 → `마감이 지나 투표할 수 없습니다`, 댓글은 됨.
  - `t_close_reopen`: B(올린 사람 아님 · 관리자 아님)가 닫기 → 실패; A 가 결론 없이 닫기 → `결론을 적어 주세요`; 닫은 뒤 투표 · 댓글 실패; 마감 지난 논의 다시 열기에 p_due null · p_no_due false → `마감이 지났어요. 새 마감을 정하거나 마감 없음을 고르세요`; 다시 열면 conclusion · closed_at · closed_by null.
  - `t_comment_perm`: 남의 댓글 고치기 실패, 관리자는 남의 댓글 지우기 됨, 올린 사람 아닌 팀원은 못 지움.
  - `t_delete_perm`: 올린 사람은 남의 표 · 댓글이 없을 때만 지움, 있으면 `다른 사람의 표나 댓글이 있어 지울 수 없습니다. 관리자에게 부탁하세요`; 관리자는 지움.
  - `t_task_link`: 다른 프로젝트 할 일 번호 → `이 프로젝트에 없는 할 일입니다`; 할 일을 지우면 task_id null.
  - `t_counts`: 나간 D 의 표는 options.votes 에는 세고 voter_count 에는 안 셈; my_voted · my_commented 맞음; `my_pending_discussions` 에 의견 · 닫힘 · 마감 지남 · 이미 투표한 것은 없음.
  - `t_validation`: 제목 101자 · 선택지 41자 · 중복 선택지(` 화 ` 와 `화`) · 슬랙 링크 `https://evil.com/slack.com/` · 결론 201자 모두 거절.
- [ ] **Step 2: 스키마 파일을 쓴다** — 맨 위 한국어 요약(바뀌는 것 · 지우는 것 없음 · 사람이 SQL Editor 에서 실행), `begin; … commit;`.
  - `alter table public.projects add column next_discussion_no int not null default 1`.
  - 4 테이블(설계 문서 "데이터" 칸 그대로). `discussions(project_id, no)` unique, `discussion_options(discussion_id, position)` unique, `discussion_votes` primary key `(discussion_id, option_id, member)`, 모든 FK `on delete cascade`, `task_id` 는 `on delete set null`, `member` · `created_by` 는 `members(github_id)` 참조(지금 `tasks.assignee` 와 같은 방식). 길이 check 제약도 건다(함수 검사와 이중).
  - RLS enable, select 정책만: `to authenticated using (public.is_project_member(project_id))` (자식 테이블은 discussions 를 거쳐). insert · update · delete 정책 없음, 테이블 권한도 select 만 grant.
  - 번호: `_disc_assign_no()` 트리거(할 일 `_task_assign_no` 와 같은 방식, projects 행 잠금 후 next_discussion_no 증가).
  - `_disc_*` 내부 함수: 모든 쓰기는 먼저 `select … from discussions where project_id = p_pid and no = p_no for update` 로 논의 행을 잠근다(Review Focus 2). 권한: 올린 사람 = `created_by = p_me`, 관리자 = `public.project_members` 의 `is_admin and left_at is null`.
  - 웹용 함수: `v_pid := public._project_id(p_project, false); v_me := public._require_me();` 다음 `_disc_*` 호출.
  - 오류 문구는 Step 1 의 문구 그대로(웹 · MCP 가 그대로 보여 준다).
- [ ] **Step 3: 확인** — 구현 에이전트는 DB 에 적용하지 않는다. 파일을 두 번 읽어 `begin/commit` 짝, 모든 함수의 `set search_path = ''`, revoke/grant 목록을 점검하고 보고서에 "사용자가 1번 파일 → 테스트 순으로 SQL Editor 에서 실행" 이라고 적는다.
- [ ] **Step 4: Commit** — `git add supabase/2026-12-03_discussions_1_schema.sql supabase/tests/discussions_test.sql` → `DB: 논의 · 투표 · 댓글 테이블과 함수`

### Task 2: DB — MCP 키 함수 · 내보내기 변경

**Files:**
- Create: `supabase/2026-12-03_discussions_2_keys.sql`
- Modify: `supabase/tests/discussions_test.sql` (테스트 추가)

**Interfaces:**
- Consumes: Task 1 의 `_disc_*`; `public._member_by_key(text)`(쓰기용), `public._member_by_key_ro(text)`(읽기용), `public._project_by_key(text, text)`; 지금 `remove_member` · `remove_member_preview` · `_remove_counts`(`2026-12-02_multi_project_1_schema.sql:366,752,766`).
- Produces (`anon` 에 execute, 지금 `mylog_*` 와 같게):
  - 읽기(`stable`, `_member_by_key_ro`): `team_discussions(p_key text, p_project text, p_status text) returns jsonb` (`진행 중` · `결정됨` · `전체`, 그 밖은 `상태는 진행 중 · 결정됨 · 전체 중 하나입니다`), `team_discussion(p_key text, p_project text, p_no int) returns jsonb` (없으면 `없는 논의입니다`). 모양은 Task 1 목록 · 상세와 같되 `my_*` 는 키 주인 기준.
  - 쓰기(`_member_by_key`): `mylog_open_discussion(p_key, p_project, p_title, p_kind, p_options text[], p_body, p_due date, p_task_no int, p_slack_url) returns jsonb` (`{no, title}`), `mylog_update_discussion(p_key, p_project, p_no, p_patch jsonb) returns void`, `mylog_vote(p_key, p_project, p_no, p_choices text[]) returns jsonb` (선택지 **이름**으로; 대소문자 · 앞뒤 공백 무시로 찾고 없으면 `없는 선택지입니다: <이름>`; 돌려줌 = 선택지별 표 수), `mylog_comment(p_key, p_project, p_no, p_body) returns jsonb` (`{id}`), `mylog_update_comment(p_key, p_project, p_id bigint, p_body)`, `mylog_delete_comment(p_key, p_project, p_id bigint)`, `mylog_close_discussion(p_key, p_project, p_no, p_conclusion)`, `mylog_reopen_discussion(p_key, p_project, p_no, p_due date, p_no_due boolean)`.
  - `_remove_counts` 결과에 `deleted_votes`, `deleted_comments` 추가. `remove_member(..., p_delete_data=true)` 가 그 사람의 그 프로젝트 표 · 댓글도 지운다(그 사람이 올린 논의는 남김).
- [ ] **Step 1: 테스트 추가** — `t_key_isolation`(남의 프로젝트 slug → `없거나 내 프로젝트가 아닙니다`, 폐기한 키 → `키가 올바르지 않습니다`), `t_key_vote_by_label`(`' 목요일 '` 로 투표됨, 없는 이름 오류), `t_key_readonly`(team_* 가 `stable` 이라 쓰기 없음: 호출 전후 행 수 같음), `t_remove_member_votes`(지우기 선택 시 그 사람 표 · 댓글 0, 올린 논의는 남음, preview 숫자 맞음).
- [ ] **Step 2: 파일 쓰기** — 맨 위 요약에 "remove_member 를 바꾸며 함수 안에 delete 가 있어 사람이 실행"을 적는다. `create or replace` 로 `_remove_counts` · `remove_member` 를 지금 내용 + 표 · 댓글 처리만 더해 다시 쓴다(나머지 줄은 그대로 옮긴다).
- [ ] **Step 3: 확인** — Task 1 Step 3 과 같이 점검만.
- [ ] **Step 4: Commit** — `DB: 논의 MCP 키 함수 · 내보내기에 표 · 댓글 포함`

### Task 3: 웹 — 순수 도우미

**Files:**
- Create: `web/lib/discussions.ts`, `web/lib/discussions.test.ts`
- Modify: `web/lib/members.ts` (`toRemovalCounts`), `web/lib/members.test.ts`

**Interfaces:**
- Produces:
  - `type DiscussionKind = "의견" | "찬반" | "하나" | "여러개"`, `KIND_LABEL: Record<DiscussionKind, string>` (의견만 · 찬반 · 하나 고르기 · 여러 개 고르기)
  - `type DiscussionRow`, `type DiscussionDetail` (Task 1 jsonb 모양 그대로, camelCase 로 바꾸지 않는다)
  - `parseDiscussionForm(form: FormData): { ok: true; value: { title; body; kind; options: string[]; due: string | null; taskNo: number | null; slackUrl: string | null } } | { ok: false; error: string; values: Record<string, string> }` — Global Constraints 의 길이 · 중복 · 링크 규칙, 의견 · 찬반이면 options 를 `[]` 로.
  - `dueChoice(choice: "none" | "today" | "tomorrow" | "3d" | "7d" | "date", today: string, date?: string): string | null` — 한국 날짜 `YYYY-MM-DD`.
  - `dueLabel(dueAt: string | null, now: Date): { text: string; tone: "urgent" | "calm" | "over" | "none" }` — 오늘 마감 → `오늘 마감`/urgent, 1~ → `D-3`/calm, 지남 → `마감 지남`/over, 없음 → `마감 없음`/none.
  - `myState(row): "투표함" | "댓글 남김" | "투표 안 함" | "-" | "결정됨"`
  - `sortOpen(rows): DiscussionRow[]` — 마감 지남(안 닫힘) → 내가 투표 안 함 → 마감 가까운 순(없음 뒤) → 최근 올린 순.
  - `toRemovalCounts` 는 `deleted_votes` · `deleted_comments` 가 없으면 0 으로(예전 DB 호환), 음수 · 숫자 아님이면 지금처럼 null.
- [ ] **Step 1: 실패하는 테스트** — `discussions.test.ts`: 각 함수당 정상 1 + 경계 2 이상(제목 100/101자, 선택지 1개 · 9개 · 중복 ` 화 `/`화`, 슬랙 `https://team.slack.com/archives/C1` 통과 · `https://evil.com/slack.com/` 거절, 23:59 경계에서 `오늘 마감`, `sortOpen` 의 4단계 순서). `members.test.ts` 에 새 키 없는 입력 → 0, 있는 입력 → 그 값.
- [ ] **Step 2: 실패 확인** — `cd web && node --test lib/discussions.test.ts lib/members.test.ts` → FAIL
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** — `cd web && node --test lib/*.test.ts` → 모두 pass
- [ ] **Step 5: Commit** — `웹: 논의 입력 검사 · 마감 표시 · 정렬 도우미`

### Task 4: 웹 — 데이터 읽기 · 서버 액션

**Files:**
- Modify: `web/lib/data.ts` (읽기 함수 추가)
- Create: `web/app/p/[slug]/discuss/actions.ts`

**Interfaces:**
- Consumes: Task 1 RPC, Task 3 `parseDiscussionForm` · 타입, `FormState`(`@/app/actions`), `friendlyError`(`@/lib/ui`), `isValidSlug`.
- Produces:
  - `loadDiscussions(slug: string): Promise<DiscussionRow[]>` (`project_discussions`)
  - `loadDiscussion(slug: string, no: number): Promise<DiscussionDetail | null>`
  - `loadPendingDiscussions = cache(async (slug: string) => Pending[])` (`my_pending_discussions`, 실패하면 `[]` — 배지 때문에 화면 전체가 깨지지 않게)
  - 액션(첫 인자 slug, 모두 slug 검사 · 숫자 검사 후 RPC, 끝나면 `revalidatePath('/p/${slug}', 'layout')`): `createDiscussion(slug, _: FormState, form) → FormState`(성공 시 `redirect` 로 상세), `updateDiscussion(slug, no, patch)`, `voteDiscussion(slug, no, optionIds: number[])`, `addComment(slug, no, _: FormState, form)`, `editComment(slug, id, body)`, `removeComment(slug, id)`, `closeDiscussion(slug, no, _: FormState, form)`, `reopenDiscussion(slug, no, due: string | null, noDue: boolean)`, `removeDiscussion(slug, no)`(성공 시 목록으로 redirect).
- [ ] **Step 1:** 액션 · 로더 작성(지금 `web/app/p/[slug]/actions.ts` 의 `projectScope` · `NO_PROJECT` 문구 방식을 따른다. RPC 오류 메시지는 `friendlyError` 를 거친다).
- [ ] **Step 2:** `cd web && npm run lint && npm run build` → 오류 없음
- [ ] **Step 3: Commit** — `웹: 논의 데이터 읽기와 쓰기 액션`

### Task 5: 웹 — 상단 바 정리 · 배지 · 대시보드 카드

**Files:**
- Modify: `web/components/top-bar.tsx`, `web/components/theme-toggle.tsx`, `web/components/user-menu.tsx`(필요할 때만)
- Modify: 상단 바를 쓰는 프로젝트 안 페이지들(`web/app/p/[slug]/page.tsx`, `members/page.tsx`, `settings/page.tsx`, 그리고 Task 6 의 discuss 페이지) — `pending` 넘기기
- Create: `web/components/dash/pending-discussions.tsx`
- Modify: `web/app/p/[slug]/page.tsx` (카드 넣기)

**Interfaces:**
- Consumes: `loadPendingDiscussions`, `dueLabel`, `KIND_LABEL`.
- Produces: `TopBar` 에 `pendingCount?: number`, `Section` 에 `"discuss"` 추가.
- 상단 바(PC, 프로젝트 안): **논의 · 설정 · 관리(또는 팀원) · 이름 메뉴 · 모드 버튼** 순서. "관리" 의 `btn-ghost` 테두리를 없애고 다른 링크와 같은 글자 링크(지금 화면이면 `font-semibold text-text` + `bg-panel-hover`). 모드 버튼(`ThemeToggle`)의 테두리도 없앤다(글자 · 아이콘과 hover 배경만). 프로젝트 밖 화면에서는 이름 메뉴 · 모드 버튼 순서(또는 로그인 버튼 · 모드 버튼).
- "논의" 배지: `pendingCount > 0` 일 때 숫자(`bg-accent-bg text-white`, 18px 높이, `num`), 링크 `aria-label` = `논의, 투표 기다림 ${n}개`. 휴대폰에서도 "논의" 는 상단 바에 보인다(설정 · 관리는 지금처럼 이름 메뉴 안).
- 카드 "투표 기다리는 논의 N": pending 이 0 이면 렌더하지 않음, 최대 3줄, 한 줄 = 제목(한 줄 자르기) · `KIND_LABEL · voter/member명` · `dueLabel`(urgent = `text-st-doing font-semibold`), 줄 전체가 상세 링크(44/40px 이상), 머리글 오른쪽 `전체 보기 →`. 자리: 대시보드 그리드에서 `InviteNudge` · `KpiProgress` 가 든 칸의 맨 위(그 칸이 없는 레이아웃이면 `KpiProgress` 바로 앞).
- [ ] **Step 1:** 구현. 스킬 `emil-design-eng`, `contrast-check` 사용.
- [ ] **Step 2:** `cd web && node --test lib/*.test.ts && npm run lint && npm run build`
- [ ] **Step 3:** 스크린샷(사용자의 dev 서버 :3000 — 멈추지 않는다. 로그인이 필요하면 임시 하네스 라우트로 컴포넌트만 띄우고 끝나면 지운다): 상단 바 1280 · 390, 라이트 · 다크, 배지 0 · 2, 카드 → `.superpowers/screens/discussions/`
- [ ] **Step 4: Commit** — `상단 바: 논의 · 설정 · 관리 · 이름 · 모드 순서, 테두리 정리, 투표 배지 · 대시보드 카드`

### Task 6: 웹 — 논의 목록 · 올리기 · 자세히 보기

**Files:**
- Create: `web/app/p/[slug]/discuss/page.tsx`, `loading.tsx`, `error.tsx`
- Create: `web/app/p/[slug]/discuss/new/page.tsx`
- Create: `web/app/p/[slug]/discuss/[no]/page.tsx`, `not-found.tsx`
- Create: `web/components/discuss/` 안에 `discussion-list.tsx`, `discussion-form.tsx`, `vote-box.tsx`, `comments.tsx`, `close-panel.tsx` (나누는 방식은 구현자가 정해도 됨)

**Interfaces:**
- Consumes: Task 3 · 4 · 5 전부, `requireProject`, `RequiredMark`(`components/field-label.tsx`), `ConfirmButton`, `TaskRowActions` 의 확인 창 패턴.
- 화면은 설계 문서 "화면" 과 시안을 따른다. 정해진 것:
  - 목록 탭은 `?tab=open|done|all` (기본 open), 진행 중은 `sortOpen`, 결정됨은 닫힌 때 최근 순. 마감 지남 줄은 `마감 지남 · 결론 필요`(`text-danger`).
  - 상세 `[no]` 는 정수 1 이상만, 아니면 `notFound()`. 페이지 제목 `D4 배포 요일 정하기 — <프로젝트 이름>`.
  - 투표: 라디오/체크박스는 진짜 `input` (fieldset + legend = 논의 제목). 누르면 바로 `voteDiscussion`(낙관적 표시 + 실패 시 되돌리기 + `role="alert"` 오류). 여러 개 고르기는 체크할 때마다 저장. "내 표 취소" 글자 버튼. 마감 지남 · 닫힘이면 입력 대신 결과만.
  - 막대 폭은 `votes / max(1, 전체 표)`. 이름 목록: PC 는 선택지 줄 오른쪽, 휴대폰은 `<details>` "누가 골랐는지 보기".
  - 댓글 입력: `useActionState`, 1000자 카운터, 보내면 비우기. 휴대폰은 아래 고정(`sticky bottom-0`), 안전 영역 여백.
  - 결론 닫기 · 다시 열기 · 지우기 · 고치기는 `can_manage` 일 때만 보이고, 지우기는 확인 창.
  - 올리기 폼: 방식 4칸은 라디오 그룹(겉모양 세그먼트), 선택지 줄 추가 · 빼기(최소 2 · 최대 8, 의견 · 찬반이면 숨김), 마감 고르기는 `dueChoice` 값, 관련 할 일은 그 프로젝트 할 일(`#03 제목`) 목록 select. 실패하면 입력값 유지.
- [ ] **Step 1:** 페이지 · 컴포넌트 구현 (스킬 `emil-design-eng`, `contrast-check`).
- [ ] **Step 2:** `cd web && node --test lib/*.test.ts && npm run lint && npm run build`
- [ ] **Step 3:** 스크린샷 1280 · 390, 라이트 · 다크: 목록(3 탭), 상세(하나 · 찬반 · 여러개 · 의견 · 닫힘 · 마감 지남), 올리기 폼(오류 상태 포함) → `.superpowers/screens/discussions/`. 320px 에서 가로 스크롤 없는지도 한 장.
- [ ] **Step 4: Commit** — `웹: 논의 목록 · 올리기 · 자세히 보기(투표 · 댓글 · 결론)`

### Task 7: 웹 — 팀원 내보내기 확인 창에 표 · 댓글 수

**Files:**
- Modify: `web/components/members/remove-member-dialog.tsx`

**Interfaces:**
- Consumes: Task 3 의 `toRemovalCounts`(이제 `deletedVotes` · `deletedComments` 포함).
- [ ] **Step 1:** "기록도 지우기" 설명 줄에 `표 N · 댓글 N` 을 더한다(0 이면 그 항목은 빼기).
- [ ] **Step 2:** `cd web && npm run lint && npm run build`
- [ ] **Step 3: Commit** — `팀원 내보내기: 지워지는 표 · 댓글 수 보여 주기`

### Task 8: MCP — team 읽기 · mylog 쓰기 도구

**Files:**
- Modify: `mcp/team_server.py`, `mcp/test_team_server.py`
- Modify: `mcp/mylog_server.py`, `mcp/test_mylog_server.py`

**Interfaces:**
- Consumes: Task 2 키 함수.
- Produces:
  - team (`READ_ONLY`, `READ_RPCS` 에 `team_discussions` · `team_discussion` 추가): `list_discussions(status: str = "진행 중", project: str = "") -> dict`, `get_discussion(no: int, project: str = "") -> dict`. 결과의 각 논의에 `"id": "D4"` 처럼 번호 글자를 붙이고, 시간은 한국 시간 `YYYY-MM-DD HH:MM`.
  - mylog: `open_discussion(title: str, kind: str = "하나", options: list[str] = [], body: str = "", due_date: str = "", task_no: int = 0, slack_url: str = "", project: str = "")`(WRITE), `update_discussion(no: int, title: str = "", body: str = "", due_date: str = "", clear_due: bool = False, options: list[str] = [], project: str = "")`(WRITE, 빈 값 = 안 바꿈), `vote(no: int, choices: list[str], project: str = "")`(WRITE, 빈 목록 = 취소), `comment(no: int, body: str, project: str = "")`(WRITE), `update_comment(comment_id: int, body: str, project: str = "")`(WRITE), `delete_comment(comment_id: int, project: str = "")`(DELETE), `close_discussion(no: int, conclusion: str, project: str = "")`(WRITE), `reopen_discussion(no: int, due_date: str = "", no_due: bool = False, project: str = "")`(WRITE).
  - `kind` 는 `의견` · `찬반` · `하나` · `여러개` 만(그 밖은 DB 호출 전에 오류). mylog instructions 에 "논의 쓰기도 초안을 보여 주고 '만들어' 승인 후, 논의는 D4 로 가리킨다" 한 줄 추가.
  - 논의 지우기 도구는 만들지 않는다.
- [ ] **Step 1: 실패하는 테스트** — team: 두 도구가 맞는 RPC 이름 · `p_project` · `p_status` 를 보내는지, `D4` 붙는지, 프로젝트를 모르면 요청 0건. mylog: `vote` 가 `p_choices` 를 목록 그대로 보내는지, `update_discussion` 이 빈 값은 patch 에서 빼는지(`clear_due=True` → `{"due": null}`), 잘못된 kind 는 요청 0건, 프로젝트 모를 때 쓰기 요청 0건, 오류 메시지 · 결과에 `dlk_` 가 없는지.
- [ ] **Step 2: 실패 확인** — `python -W error -m unittest discover -s mcp -p "test_*.py" -v` → 새 테스트 FAIL
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** — 같은 명령 → 모두 OK
- [ ] **Step 5: Commit** — `MCP: 논의 보기(team) · 올리기 · 투표 · 댓글 · 닫기(mylog)`

### Task 9: 문서

**Files:**
- Modify: `CLAUDE.md`, `README.md`

- [ ] **Step 1:** `CLAUDE.md` 도구 설명에 team 의 논의 보기 · mylog 의 논의 쓰기를 더하고, 규칙 3 에 "논의 올리기 · 투표 · 댓글 · 닫기도 초안 후 '만들어'. 논의는 `D4` 로 가리킨다. 슬랙 대화를 옮길 때는 요약 · 선택지 초안을 먼저 보여 준다" 를 더한다.
- [ ] **Step 2:** `README.md` 기능 목록에 논의 한 단락, SQL 적용 순서(1 → 2 → 테스트)와 "사람이 SQL Editor 에서 실행" 을 적는다.
- [ ] **Step 3: Commit** — `문서: 논의 기능과 MCP 규칙`

---

## 끝난 뒤 (사람 차례)
1. 사용자가 SQL Editor 에서 `2026-12-03_discussions_1_schema.sql` → `2026-12-03_discussions_2_keys.sql` → `tests/discussions_test.sql`(`ALL_TESTS_PASSED`) 순서로 실행.
2. 로컬 dev 서버에서 실제 데이터로 화면 확인(스크린샷 공유).
3. 사용자 "올려" → main 으로 합치고 푸시 → 배포 확인. MCP 쓰는 팀원은 pull 후 VS Code 다시 시작.
