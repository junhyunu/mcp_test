# 대시보드 화면 개편 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 메인을 "나 중심" 대시보드로 바꾸고, 모든 화면을 팔란티어식 촘촘한 패널 + 애플 시스템 기반 라이트/다크 체계로 통일한다.

**Architecture:** 색 · 간격은 `globals.css` 토큰 하나로 관리하고 `<html data-theme>` 로 모드를 바꾼다. 계산(내 오늘 · 주간 시간 · 히트맵 · 마감)은 순수 함수 `lib/dashboard.ts` 로 빼서 Node 내장 테스트로 검증하고, 화면 컴포넌트는 그 결과만 그린다. 서버 액션 · 권한 · 데이터 불러오기는 바꾸지 않는다.

**Tech Stack:** Next.js 16 · React 19 · Tailwind 4 · Node 24 (`node --test`, TS 타입 제거 내장) · 기존 서버 액션

**Spec:** `docs/superpowers/specs/2026-11-17-dashboard-redesign-design.md`

## Global Constraints
- 구현 시작 전에 **frontend-design**, **ui-ux-pro-max** 스킬을 불러 그 지침(디자인 방향 · 접근성 · 간격 체계)을 따른다 (사용자 요청).
- 토큰 값은 spec 표 그대로. 라이트 주황 · 초록은 흰 바탕 · `#eef0f3` 바탕 모두 4.5:1 이상이 되게 조정.
- 상태 표기 한글 `할 일` / `진행 중` / `완료`. 숫자 · 번호(`#04`) · 시간은 `ui-monospace` + `tabular-nums`.
- 본문 13px 이상, 라벨 11px 대문자 간격 0.08em, 패널 모서리 6px · 버튼 4px, 패널 간격 8px · 안 여백 12px.
- 모드: 자동(기본) / 라이트 / 다크, `localStorage` 키 `spacelog-theme`, `<html data-theme>`; 그리기 전 인라인 스크립트로 번쩍임 방지.
- 서버 액션 시그니처(`app/actions.ts`, `app/settings/actions.ts`, `app/admin/actions.ts`)는 바꾸지 않는다.
- 새 npm 의존성 없음. 커밋은 `main` 에 바로 (사용자 결정), push · 배포는 승인 후.

## Review Focus
1. **데이터가 거의 없을 때**(팀원 1 · 할 일 0 · 기록 0): 모든 패널이 빈 상태 문구로 자연스럽게 보이고 0 나누기 · NaN 이 없다 → Task 2 `test_empty_team`.
2. **주 경계**: 일요일 23:30(KST) 기록은 그 주, 월요일 00:10 기록은 다음 주로 센다 → Task 2 `test_week_boundary_kst`.
3. **마감 지난 미완료 할 일**: 마감 임박 맨 위에 `지남` 으로 → Task 2 `test_overdue_first`.
4. **다크 모드에서 새로고침**: 흰 화면이 번쩍이지 않는다 → Task 1 수동 확인(프로덕션 빌드 `next start` 에서 다크 고정 후 새로고침).
5. **작은 창(dialog) 키보드 사용**: 열면 첫 칸에 포커스, Esc 로 닫힘, 저장 성공 시 닫히고 목록 갱신 → Task 3 수동 확인.

---

## 파일 구조
| 파일 | 역할 |
|---|---|
| Modify `web/app/globals.css` | 새 토큰(라이트/다크/`data-theme`), 패널 · 라벨 · 숫자 · 버튼 유틸 |
| Create `web/scripts/contrast.test.mjs` | 토큰 대비 검사 (node --test) |
| Create `web/components/theme-toggle.tsx`, `web/components/top-bar.tsx` · Modify `web/app/layout.tsx` | 모드 전환 · 공통 상단 바 · 번쩍임 방지 스크립트 |
| Create `web/lib/dashboard.ts`, `web/lib/dashboard.test.ts` | 대시보드 계산 순수 함수 + 테스트 |
| Create `web/components/dash/*.tsx` · Rewrite `web/app/page.tsx` | 패널(내 오늘 · 진행률 · 마감 · 누가 얼마나 · 팀 할 일 · 최근 기록) + 작은 창 |
| Delete `progress-ribbon.tsx`, `member-board.tsx`, `due-soon.tsx`, `recent-logs.tsx`, `add-task-form.tsx`, `log-work-form.tsx` (대체된 뒤) | 정리 |
| Modify `web/app/login/*`, `web/app/settings/**`, `web/components/settings/*`, `web/app/admin/page.tsx`, `web/components/admin/admin-tables.tsx`, `web/components/section.tsx` | 다른 화면 개편 |

---

### Task 1: 토큰 · 모드 전환 · 공통 상단 바

**Interfaces — Produces:**
- CSS 변수: `--bg --panel --panel-line --text --text-2 --accent --st-doing --st-done --danger --fill` (+ Tailwind `bg-panel text-text-2 border-panel-line` 등 `@theme inline` 별칭). 기존 iOS 토큰 이름(`--label`, `--bg-cell` …)은 새 값으로 **별칭 유지**해 아직 안 바꾼 화면이 깨지지 않게 한다.
- 유틸 클래스: `.panel`(배경 + 1px inset 테두리 + 6px), `.label`(11px 대문자 라벨), `.num`(고정폭 숫자), `.btn-primary`, `.btn-ghost`, `.input`.
- `ThemeToggle()` (client): 자동 → 라이트 → 다크 순환, `aria-label="화면 모드: 자동"` 식.
- `TopBar({ viewer, me }: { viewer: Viewer; me?: Member })` (server): 로고 · (관리자면) 관리자 · ThemeToggle · 이름 링크(`/settings`) 또는 로그인 버튼 · 로그아웃.

- [ ] **Step 0:** `frontend-design`, `ui-ux-pro-max` 스킬 불러오기.
- [ ] **Step 1: 실패하는 대비 테스트** `web/scripts/contrast.test.mjs` — `globals.css` 에서 라이트(`:root`) · 다크(`[data-theme="dark"]`) 토큰을 읽어 `test_text_on_panel_light/dark`(`--text`,`--text-2`,`--st-doing`,`--st-done`,`--danger`,`--accent` 를 `--panel` 과 `--bg` 위에서 각각 ≥ 4.5), WCAG 상대 휘도 공식 사용.
- [ ] **Step 2:** `cd web && node --test scripts/contrast.test.mjs` → FAIL (토큰 없음)
- [ ] **Step 3:** 토큰 · 유틸 작성 (자동 = `@media (prefers-color-scheme: dark)` 안에서 `:root:not([data-theme="light"])`, 수동 = `[data-theme="dark"]`).
- [ ] **Step 4:** 같은 명령 → PASS. 실패한 색은 같은 계열로 진하게(라이트) / 밝게(다크) 조정.
- [ ] **Step 5:** `ThemeToggle`, `TopBar`, `layout.tsx` 의 `<head>` 인라인 스크립트(`localStorage` 읽어 `data-theme` 설정, try/catch), `viewport.themeColor` 를 새 바탕색으로.
- [ ] **Step 6:** `npx tsc --noEmit && npm run lint` → 에러 0.
- [ ] **Step 7:** 커밋 `디자인: 토큰 · 라이트/다크/자동 모드 · 공통 상단 바`.

### Task 2: 대시보드 계산 함수

**Interfaces — Produces** (`web/lib/dashboard.ts`, `@/` 별칭 없이 상대 경로 · `import type` 만):
- `weekStartKst(today: string): string` — 그 주 월요일 `YYYY-MM-DD` (KST)
- `myToday(tasks: Task[], me: string, today: string): { open: Task[]; doneThisWeek: Task[] }` — open = 내 미완료(진행 중 먼저, 마감 빠른 순, 마감 없음은 뒤), doneThisWeek = 내 완료 중 `done_at`(KST) 이 이번 주인 것 (`done_at` 없으면 제외). `Task` 타입과 `loadDashboard` select 에 `done_at` 추가
- `hoursInWeek(logs: WorkLog[], member: string, today: string): number`
- `heatLevel(hours: number): 0|1|2|3|4` — 0, ≤1, ≤3, ≤6, >6
- `dueSoon(tasks: Task[], today: string, me?: string, limit = 5): { items: (Task & { left: number })[]; more: number; total: number; mine: number }` — 7일 안 미완료 + 지난 것, 지난 것 먼저
- `teamCounts(tasks: Task[]): { total: number; done: number; doing: number; todo: number; pct: number }` (pct 소수 1자리, total 0 이면 0)
- `memberRows(members, tasks, logs, today): { member: Member; assigned: number; done: number; totalHours: number; days: number[]; sum14: number }[]` — days 길이 14(오래된 날 → 오늘), 14일 합계 내림차순

- [ ] **Step 1: 실패하는 테스트** `web/lib/dashboard.test.ts` (`node:test` + `node:assert/strict`):
  - `test_week_boundary_kst`: today `2026-11-22`(일) → weekStart `2026-11-16`; 로그 `2026-11-22T14:30:00Z`(= KST 일 23:30) 포함, `2026-11-22T15:10:00Z`(= KST 월 00:10, 다음 주) 제외, `2026-11-15T15:30:00Z`(= KST 월 16일 00:30) 포함
  - `test_my_today_order`: 진행 중(마감 20일) · 할 일(마감 18일) · 할 일(마감 없음) · 완료(done_at 이번 주) · 완료(done_at 지난주) · 완료(done_at null) → open 순서 [진행 중, 할 일 18일, 할 일 없음], doneThisWeek 1개
  - `test_overdue_first`: 마감 지난 미완료 1 + 3일 남은 1 + 10일 남은 1 → items 2개, 첫째 `left < 0`
  - `test_due_soon_limit`: 7개 → items 5, more 2
  - `test_empty_team`: 빈 배열들 → teamCounts `{total:0,…,pct:0}`, memberRows 길이 = 팀원 수, sum14 0, NaN 없음
  - `test_heat_levels`: 0→0, 0.5→1, 3→2, 6→3, 7→4
- [ ] **Step 2:** `cd web && node --test lib/dashboard.test.ts` → FAIL (모듈 없음)
- [ ] **Step 3:** `lib/dashboard.ts` 구현 (`kstDate` 는 `data.ts` 가 server-only 라 같은 로직을 여기로 옮기고 `data.ts` 는 이걸 재사용).
- [ ] **Step 4:** 같은 명령 → 6 PASS.
- [ ] **Step 5:** 커밋 `대시보드 계산 함수 + 테스트`.

### Task 3: 메인 대시보드

**Interfaces — Consumes:** Task 1 유틸 · `TopBar`, Task 2 함수, 기존 `addTask`, `logWork`, `updateTask`, `deleteTask`, `updateLog`, `deleteLog`, `RegisterForm`, `ConfirmButton`, `LogActions`.
**Produces:** `Panel({ label, aside?, className?, children })` (server-safe), `Dialog({ title, trigger, children })` (client, `<dialog>` + `showModal`, 성공 시 닫힘 콜백 `onDone`) — Task 4 · 5 도 사용.

- [ ] **Step 1:** `components/dash/panel.tsx`, `dialog.tsx`.
- [ ] **Step 2:** `my-today.tsx`(open 목록 + 상태 select + 수정 · 삭제, 이번 주 시간, `이번 주 완료 N개 ▸` 접기, 내 최근 기록 3개, [+ 할 일][+ 작업 기록] 버튼 → Dialog 안에 기존 폼 로직), 비로그인 · 미등록 상태 분기.
- [ ] **Step 3:** `kpi-progress.tsx`, `kpi-due.tsx`, `heatmap.tsx`(memberRows, `완료 a/b · 누적 Nh` 둘째 줄, 탈퇴 흐리게), `team-tasks.tsx`(기존 task-list 기능 · 표 형태, `?due=7` 필터 지원), `recent-feed.tsx`.
- [ ] **Step 4:** `app/page.tsx` 12칸 격자(spec 배치, `<1024px` 2열, `<640px` 1열), 대체된 옛 컴포넌트 삭제.
- [ ] **Step 5:** `npx tsc --noEmit && npm run lint && npm run build` → 성공.
- [ ] **Step 6: 수동 확인** (`npm run dev`, 1280×800, 라이트/다크): 첫 화면에 4패널, 빈 상태 문구, Review Focus 5(작은 창 키보드), 할 일 추가 → 목록 갱신.
- [ ] **Step 7:** 커밋 `메인 대시보드 (나 중심 · 패널 격자)`.

### Task 4: 로그인 · 내 정보 · 키 화면

**Interfaces — Consumes:** Task 1 · 3 (`TopBar`, `Panel`). 서버 액션 그대로.
- [ ] **Step 1:** `/login`: 가운데 `Panel`, 로그인/가입 탭, 라벨 위 입력칸.
- [ ] **Step 2:** `/settings`: 2열 — 내 정보 폼 · (키 바로가기 + 내 활동 요약 `맡은 일 · 완료 · 누적 시간` + 위험 구역 탈퇴).
- [ ] **Step 3:** `/settings/keys`: 새 키 만들기 · 내 키 표, 새 키 강조 패널.
- [ ] **Step 4:** `npx tsc --noEmit && npm run lint && npm run build` → 성공. 수동 확인(라이트/다크).
- [ ] **Step 5:** 커밋 `로그인 · 내 정보 · 키 화면 개편`.

### Task 5: 관리자 화면

- [ ] **Step 1:** `/admin` 위 KPI 줄(팀원 · 할 일 · 기록 · 탈퇴 수, `.num`), 탭.
- [ ] **Step 2:** `admin-tables.tsx` 를 머리글 있는 표로(열: 팀원 = 아이디 · 이름 · 직군 · 상태 · 동작 / 할 일 = 번호 · 제목 · 담당자 · 상태 · 마감 · 동작 / 기록 = 팀원 · 할 일 · 시간 · 메모 · 동작), 새로 추가 줄 맨 위 고정, 좁은 화면에서 가로 스크롤(표 안에서만).
- [ ] **Step 3:** `npx tsc --noEmit && npm run lint && npm run build` → 성공. 수동 확인.
- [ ] **Step 4:** 남은 iOS 전용 클래스(`.group`, `.cell`, `.t-large-title` …) 사용처가 0 이면 `globals.css` 에서 정리, `section.tsx` 삭제 여부 판단.
- [ ] **Step 5:** 커밋 `관리자 화면 개편 · 옛 스타일 정리`.

### Task 6: 마무리

- [ ] **Step 1:** 전체 `node --test scripts/contrast.test.mjs lib/dashboard.test.ts` · `tsc` · `lint` · `build` 통과.
- [ ] **Step 2:** 최종 검토(새 검토자) → 고칠 것 반영.
- [ ] **Step 3:** 사용자 승인 후 push · Vercel 배포(레포 최상위에서 `npx vercel --prod`) · 배포 주소 확인.
