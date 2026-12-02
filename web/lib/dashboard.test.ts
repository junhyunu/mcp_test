// 대시보드 계산 테스트. 실행: node --test lib/dashboard.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Member, Task, WorkLog } from "./data";
import { dueSoon, feedLogs, logAuthors, myToday, shortTime, teamCounts, teamTaskList, weekStartKst } from "./dashboard.ts";

const task = (p: Partial<Task> & { id: number }): Task => ({
  no: p.id, // 프로젝트 안 번호 (기본은 id 와 같게)
  title: `할 일 ${p.id}`,
  role: "개발",
  assignee: "me",
  status: "할 일",
  due_date: null,
  done_at: null,
  created_at: "2026-11-01T00:00:00Z",
  ...p,
});
test("week_boundary_kst", () => {
  assert.equal(weekStartKst("2026-11-22"), "2026-11-16"); // 일요일 → 그 주 월요일
  assert.equal(weekStartKst("2026-11-16"), "2026-11-16"); // 월요일은 자기 자신
});

test("my_today_order", () => {
  const tasks = [
    task({ id: 1, status: "할 일", due_date: null }),
    task({ id: 2, status: "할 일", due_date: "2026-11-18" }),
    task({ id: 3, status: "진행 중", due_date: "2026-11-20" }),
    task({ id: 4, status: "완료", done_at: "2026-11-17T03:00:00Z" }), // 이번 주
    task({ id: 5, status: "완료", done_at: "2026-11-10T03:00:00Z" }), // 지난주
    task({ id: 6, status: "완료", done_at: null }), // 시각 없음
    task({ id: 7, status: "할 일", assignee: "you" }), // 남의 것
  ];
  const r = myToday(tasks, "me", "2026-11-17");
  assert.deepEqual(r.open.map((t) => t.id), [3, 2, 1]);
  assert.deepEqual(r.doneThisWeek.map((t) => t.id), [4]);
});

test("overdue_first", () => {
  const tasks = [
    task({ id: 1, due_date: "2026-11-27" }), // 10일 남음 → 제외
    task({ id: 2, due_date: "2026-11-20" }), // 3일
    task({ id: 3, due_date: "2026-11-15" }), // 지남
    task({ id: 4, due_date: "2026-11-16", status: "완료" }), // 완료 → 제외
  ];
  const r = dueSoon(tasks, "2026-11-17", "me");
  assert.deepEqual(r.items.map((t) => t.id), [3, 2]);
  assert.ok(r.items[0].left < 0);
  assert.equal(r.items[1].left, 3);
  assert.equal(r.total, 2);
  assert.equal(r.mine, 2);
});

test("due_soon_limit", () => {
  const tasks = Array.from({ length: 7 }, (_, i) => task({ id: i + 1, due_date: "2026-11-18", assignee: i < 2 ? "me" : "you" }));
  const r = dueSoon(tasks, "2026-11-17", "me");
  assert.equal(r.items.length, 5);
  assert.equal(r.more, 2);
  assert.equal(r.total, 7);
  assert.equal(r.mine, 2);
});

test("empty_team", () => {
  assert.deepEqual(teamCounts([]), { total: 0, done: 0, doing: 0, todo: 0, pct: 0 });
  const d = dueSoon([], "2026-11-17", "me");
  assert.deepEqual([d.items.length, d.more, d.total, d.mine], [0, 0, 0, 0]);
});

test("team_counts", () => {
  const tasks = [
    task({ id: 1, status: "완료" }),
    task({ id: 2, status: "진행 중" }),
    task({ id: 3, status: "할 일", assignee: "you" }),
  ];
  assert.deepEqual(teamCounts(tasks), { total: 3, done: 1, doing: 1, todo: 1, pct: 33.3 });
});

test("short_time_kst", () => {
  const today = "2026-11-18";
  assert.match(shortTime("2026-11-18T05:41:00Z", today), /^오후 2:41$/); // KST 오늘 14:41
  assert.equal(shortTime("2026-11-17T14:59:00Z", today), "어제"); // KST 17일 23:59
  assert.equal(shortTime("2026-11-17T15:01:00Z", today).includes("오전"), true); // KST 18일 00:01 → 오늘
  assert.equal(shortTime("2026-11-06T03:00:00Z", today), "11/6");
});

test("due_tie_uses_project_no", () => {
  // 마감이 같으면 프로젝트 안 번호(no) 순. 내부 키(id) 순서와 달라도 no 를 따른다
  const tasks = [task({ id: 5, no: 3, due_date: "2026-11-18" }), task({ id: 10, no: 2, due_date: "2026-11-18" })];
  assert.deepEqual(dueSoon(tasks, "2026-11-17").items.map((t) => t.no), [2, 3]);
});

// ---------- 팀 할 일: 정렬 · 나 제외 ----------

const ids = (ts: { id: number }[]) => ts.map((t) => t.id);

test("team_tasks_default_order_unchanged", () => {
  // 번호순(기본)은 받은 순서 그대로 (DB 가 no 순으로 준다). 만든 시각은 보지 않는다
  const tasks = [
    task({ id: 1, created_at: "2026-11-20T00:00:00Z" }),
    task({ id: 2, created_at: "2026-11-01T00:00:00Z" }),
    task({ id: 3, created_at: "2026-11-10T00:00:00Z" }),
  ];
  assert.deepEqual(ids(teamTaskList(tasks, { today: "2026-11-17" })), [1, 2, 3]);
  assert.deepEqual(ids(teamTaskList(tasks, { today: "2026-11-17", sort: "번호순" })), [1, 2, 3]);
  assert.deepEqual(ids(tasks), [1, 2, 3]); // 원본 배열은 건드리지 않는다
});

test("team_tasks_newest_first_tie_by_no", () => {
  const tasks = [
    task({ id: 1, no: 1, created_at: "2026-11-10T00:00:00Z" }),
    task({ id: 2, no: 2, created_at: "2026-11-20T00:00:00Z" }),
    task({ id: 3, no: 3, created_at: "2026-11-10T00:00:00Z" }), // 1 과 같은 시각 → 번호 큰 3 이 먼저
    task({ id: 4, no: 4, created_at: "2026-11-10T09:00:00+09:00" }), // = 11-10T00:00Z, 표기만 다름
  ];
  const r = teamTaskList(tasks, { today: "2026-11-17", sort: "최신순" });
  assert.deepEqual(ids(r), [2, 4, 3, 1]);
  assert.deepEqual(ids(tasks), [1, 2, 3, 4]);
});

test("team_tasks_exclude_me_keeps_unassigned", () => {
  const tasks = [
    task({ id: 1, assignee: "me" }),
    task({ id: 2, assignee: "you" }),
    task({ id: 3, assignee: null }), // 담당자 없음 → 남는다
  ];
  assert.deepEqual(ids(teamTaskList(tasks, { today: "2026-11-17", excludeMe: "me" })), [2, 3]);
  // 끄면(또는 내가 누군지 모르면) 그대로
  assert.deepEqual(ids(teamTaskList(tasks, { today: "2026-11-17", excludeMe: null })), [1, 2, 3]);
});

test("team_tasks_combine_status_due_sort_exclude", () => {
  const today = "2026-11-17";
  const tasks = [
    task({ id: 1, no: 1, status: "진행 중", assignee: "me", created_at: "2026-11-15T00:00:00Z" }),
    task({ id: 2, no: 2, status: "진행 중", assignee: "you", created_at: "2026-11-05T00:00:00Z" }),
    task({ id: 3, no: 3, status: "진행 중", assignee: null, created_at: "2026-11-12T00:00:00Z" }),
    task({ id: 4, no: 4, status: "할 일", assignee: "you", due_date: "2026-11-19", created_at: "2026-11-16T00:00:00Z" }),
    task({ id: 5, no: 5, status: "할 일", assignee: "me", due_date: "2026-11-18", created_at: "2026-11-14T00:00:00Z" }),
    task({ id: 6, no: 6, status: "완료", assignee: "you", due_date: "2026-11-18", created_at: "2026-11-17T00:00:00Z" }), // 완료 → 마감 7일 아님
    task({ id: 7, no: 7, status: "할 일", assignee: "you", due_date: "2026-12-30", created_at: "2026-11-17T00:00:00Z" }), // 먼 마감
  ];
  const status = teamTaskList(tasks, { today, filter: "진행 중", sort: "최신순", excludeMe: "me" });
  assert.deepEqual(ids(status), [3, 2]);
  const due = teamTaskList(tasks, { today, filter: "마감 7일", sort: "최신순" });
  assert.deepEqual(ids(due), [4, 5]);
  assert.deepEqual(ids(teamTaskList(tasks, { today, filter: "마감 7일", excludeMe: "me" })), [4]);
});

test("team_tasks_empty_results", () => {
  const tasks = [task({ id: 1, assignee: "me", status: "진행 중" })];
  assert.deepEqual(teamTaskList(tasks, { today: "2026-11-17", excludeMe: "me" }), []);
  assert.deepEqual(teamTaskList(tasks, { today: "2026-11-17", filter: "완료", sort: "최신순" }), []);
  assert.deepEqual(teamTaskList([], { today: "2026-11-17", sort: "최신순", excludeMe: "me" }), []);
});

// ---------- 최근 기록: 팀원별 보기 ----------

const log = (id: number, member: string, logged_at: string): WorkLog => ({ id, task_id: 1, member, note: null, logged_at });
const member = (github_id: string, p: Partial<Member> = {}): Member => ({
  github_id,
  name: github_id,
  role: "개발",
  is_admin: false,
  left: false,
  removed: false,
  joined_at: "2026-11-01T00:00:00Z",
  ...p,
});

test("feed_member_filter", () => {
  const logs = [log(3, "you", "2026-11-17T05:00:00Z"), log(2, "me", "2026-11-17T04:00:00Z"), log(1, "you", "2026-11-10T04:00:00Z")];
  const today = "2026-11-17";
  assert.deepEqual(ids(feedLogs(logs, { today })), [3, 2, 1]);
  assert.deepEqual(ids(feedLogs(logs, { today, member: null })), [3, 2, 1]);
  assert.deepEqual(ids(feedLogs(logs, { today, member: "you" })), [3, 1]); // 최근 것부터 순서 유지
  // 기간과 함께: 오늘 · 이번 주 · 직접 설정
  assert.deepEqual(ids(feedLogs(logs, { today, member: "you", period: "오늘" })), [3]);
  assert.deepEqual(ids(feedLogs(logs, { today, member: "you", period: "직접 설정", from: "2026-11-09", to: "2026-11-11" })), [1]);
  // 빈 결과: 그 기간에 그 사람 기록이 없음 · 기록 없는 사람
  assert.deepEqual(feedLogs(logs, { today, member: "me", period: "직접 설정", from: "2026-11-01", to: "2026-11-12" }), []);
  assert.deepEqual(feedLogs(logs, { today, member: "nobody" }), []);
  assert.deepEqual(feedLogs([], { today, member: "me" }), []);
});

test("feed_period_kst_boundary", () => {
  // KST 17일 00:30 = UTC 16일 15:30 → 한국 날짜로 '오늘'
  const logs = [log(1, "me", "2026-11-16T15:30:00Z"), log(2, "me", "2026-11-16T14:30:00Z")];
  assert.deepEqual(ids(feedLogs(logs, { today: "2026-11-17", period: "오늘" })), [1]);
  // 이번 달: 11/30 KST 는 11월, 12/1 KST(= UTC 11/30 15:00) 는 아님
  const m = [log(1, "me", "2026-11-30T14:00:00Z"), log(2, "me", "2026-11-30T15:00:00Z")];
  assert.deepEqual(ids(feedLogs(m, { today: "2026-11-17", period: "이번 달" })), [1]);
});

test("log_authors_only_people_with_logs_sorted_ko", () => {
  const members = [
    member("me", { name: "하윤" }),
    member("idle", { name: "가람" }), // 기록 없음 → 목록에 없음
    member("gone", { name: "민지", left: true }),
    member("kicked", { name: "서준", removed: true }),
    member("en", { name: "Alex" }),
  ];
  const logs = [
    log(1, "kicked", "2026-11-17T00:00:00Z"),
    log(2, "me", "2026-11-16T00:00:00Z"),
    log(3, "gone", "2026-11-15T00:00:00Z"),
    log(4, "en", "2026-11-14T00:00:00Z"),
    log(5, "me", "2026-11-13T00:00:00Z"), // 같은 사람은 한 번만
  ];
  // 한국어 정렬: 한글 가나다(민지 < 서준 < 하윤) 다음 라틴
  const r = logAuthors(logs, members);
  assert.deepEqual(r.map((a) => a.id), ["gone", "kicked", "me", "en"]);
  assert.equal(r[0].member?.left, true);
  // 팀원 목록에 없는 작성자는 아이디로 정렬에 낀다
  const ghost = logAuthors([...logs, log(6, "zz-ghost", "2026-11-12T00:00:00Z")], members);
  assert.equal(ghost.find((a) => a.id === "zz-ghost")?.member, undefined);
  assert.deepEqual(logAuthors([], members), []);
});
