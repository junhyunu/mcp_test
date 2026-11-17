// 대시보드 계산 테스트. 실행: node --test lib/dashboard.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Member, Task, WorkLog } from "./data";
import { dueSoon, heatLevel, hoursInWeek, memberRows, myToday, teamCounts, weekStartKst } from "./dashboard.ts";

const task = (p: Partial<Task> & { id: number }): Task => ({
  title: `할 일 ${p.id}`,
  role: "개발",
  assignee: "me",
  status: "할 일",
  due_date: null,
  done_at: null,
  ...p,
});
const log = (member: string, logged_at: string, hours: number, id = 1): WorkLog => ({
  id,
  task_id: 1,
  member,
  hours,
  note: null,
  logged_at,
});
const member = (github_id: string): Member => ({
  github_id,
  name: github_id,
  role: "개발",
  claimed: true,
  is_admin: false,
  left: false,
});

test("week_boundary_kst", () => {
  assert.equal(weekStartKst("2026-11-22"), "2026-11-16"); // 일요일 → 그 주 월요일
  assert.equal(weekStartKst("2026-11-16"), "2026-11-16"); // 월요일은 자기 자신
  const logs = [
    log("me", "2026-11-22T14:30:00Z", 1, 1), // KST 일 23:30 → 이번 주
    log("me", "2026-11-22T15:10:00Z", 2, 2), // KST 월 00:10 → 다음 주
    log("me", "2026-11-15T15:30:00Z", 4, 3), // KST 월 16일 00:30 → 이번 주
    log("me", "2026-11-15T14:30:00Z", 8, 4), // KST 일 15일 23:30 → 지난주
    log("you", "2026-11-20T00:00:00Z", 16, 5), // 남의 것
  ];
  assert.equal(hoursInWeek(logs, "me", "2026-11-22"), 5);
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
  const rows = memberRows([member("me")], [], [], "2026-11-17");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].days.length, 14);
  assert.equal(rows[0].sum14, 0);
  assert.equal(rows[0].totalHours, 0);
  assert.ok(rows[0].days.every((h) => h === 0));
  const d = dueSoon([], "2026-11-17", "me");
  assert.deepEqual([d.items.length, d.more, d.total, d.mine], [0, 0, 0, 0]);
});

test("team_counts_and_member_rows", () => {
  const tasks = [
    task({ id: 1, status: "완료" }),
    task({ id: 2, status: "진행 중" }),
    task({ id: 3, status: "할 일", assignee: "you" }),
  ];
  assert.deepEqual(teamCounts(tasks), { total: 3, done: 1, doing: 1, todo: 1, pct: 33.3 });

  const logs = [
    log("me", "2026-11-17T01:00:00Z", 2, 1), // 오늘
    log("me", "2026-11-04T01:00:00Z", 3, 2), // 13일 전 → 14일 창의 첫날
    log("me", "2026-11-03T01:00:00Z", 5, 3), // 14일 전 → 창 밖, 누적에는 포함
    log("you", "2026-11-16T01:00:00Z", 9, 4),
  ];
  const rows = memberRows([member("me"), member("you")], tasks, logs, "2026-11-17");
  assert.deepEqual(rows.map((r) => r.member.github_id), ["you", "me"]); // 14일 합계 큰 순
  const me = rows[1];
  assert.equal(me.assigned, 2);
  assert.equal(me.done, 1);
  assert.equal(me.totalHours, 10);
  assert.equal(me.sum14, 5);
  assert.equal(me.days[0], 3);
  assert.equal(me.days[13], 2);
});

test("heat_levels", () => {
  assert.deepEqual([0, 0.5, 1, 3, 6, 7].map(heatLevel), [0, 1, 1, 2, 3, 4]);
});
