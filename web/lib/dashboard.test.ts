// 대시보드 계산 테스트. 실행: node --test lib/dashboard.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Task } from "./data";
import { dueSoon, myToday, shortTime, teamCounts, weekStartKst } from "./dashboard.ts";

const task = (p: Partial<Task> & { id: number }): Task => ({
  no: p.id, // 프로젝트 안 번호 (기본은 id 와 같게)
  title: `할 일 ${p.id}`,
  role: "개발",
  assignee: "me",
  status: "할 일",
  due_date: null,
  done_at: null,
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
