// 대시보드 계산 테스트. 실행: node --test lib/dashboard.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Member, Task, WorkLog } from "./data";

const ASSIGNEE_ME: AssigneeFilter = { kind: "me" };
const ASSIGNEE_NOT_ME: AssigneeFilter = { kind: "not-me" };
const ASSIGNEE_NONE: AssigneeFilter = { kind: "none" };
const who = (id: string): AssigneeFilter => ({ kind: "member", id });
import {
  ASSIGNEE_ALL,
  assigneeOptions,
  assigneeValue,
  parseAssignee,
  type AssigneeFilter,
  dueSoon,
  FEED_ALL,
  feedLogs,
  feedMemberOptions,
  logAuthors,
  resolveFeedMember,
  myToday,
  resolveAssignee,
  shortTime,
  teamCounts,
  teamTaskList,
  teamTasksEmpty,
  weekStartKst,
} from "./dashboard.ts";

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

test("team_tasks_assignee_all_me_not_me_none_member", () => {
  const tasks = [
    task({ id: 1, assignee: "me" }),
    task({ id: 2, assignee: "you" }),
    task({ id: 3, assignee: null }), // 담당자 없음
    task({ id: 4, assignee: "gone" }), // 나간 사람
  ];
  const t = (assignee: AssigneeFilter) => ids(teamTaskList(tasks, { today: "2026-11-17", assignee, me: "me" }));
  assert.deepEqual(t(ASSIGNEE_ALL), [1, 2, 3, 4]);
  assert.deepEqual(t(ASSIGNEE_ME), [1]);
  assert.deepEqual(t(ASSIGNEE_NOT_ME), [2, 3, 4]); // 담당자 없는 할 일은 남는다
  assert.deepEqual(t(ASSIGNEE_NONE), [3]);
  assert.deepEqual(t(who("you")), [2]);
  assert.deepEqual(t(who("gone")), [4]);
  assert.deepEqual(t(who("nobody")), []);
  // 기본은 전체
  assert.deepEqual(ids(teamTaskList(tasks, { today: "2026-11-17" })), [1, 2, 3, 4]);
  // 내가 누군지 모르면 나 · 나 제외는 거르지 않는다
  assert.deepEqual(ids(teamTaskList(tasks, { today: "2026-11-17", assignee: ASSIGNEE_NOT_ME })), [1, 2, 3, 4]);
});

test("team_tasks_combine_status_due_sort_assignee", () => {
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
  const me = "me";
  assert.deepEqual(ids(teamTaskList(tasks, { today, filter: "진행 중", sort: "최신순", assignee: ASSIGNEE_NOT_ME, me })), [3, 2]);
  assert.deepEqual(ids(teamTaskList(tasks, { today, filter: "마감 7일", sort: "최신순" })), [4, 5]);
  assert.deepEqual(ids(teamTaskList(tasks, { today, filter: "마감 7일", assignee: ASSIGNEE_NOT_ME, me })), [4]);
  assert.deepEqual(ids(teamTaskList(tasks, { today, filter: "마감 7일", assignee: ASSIGNEE_ME, me })), [5]);
  assert.deepEqual(ids(teamTaskList(tasks, { today, filter: "할 일", sort: "최신순", assignee: who("you"), me })), [7, 4]);
  assert.deepEqual(ids(teamTaskList(tasks, { today, filter: "진행 중", assignee: ASSIGNEE_NONE, me })), [3]);
  // 칩 숫자: 같은 담당으로 거른 개수
  const count = (filter: "전체" | "할 일" | "진행 중" | "완료" | "마감 7일") =>
    teamTaskList(tasks, { today, filter, assignee: who("you"), me }).length;
  assert.deepEqual([count("전체"), count("할 일"), count("진행 중"), count("완료"), count("마감 7일")], [4, 2, 1, 1, 1]);
});

test("team_tasks_empty_results", () => {
  const tasks = [task({ id: 1, assignee: "me", status: "진행 중" })];
  assert.deepEqual(teamTaskList(tasks, { today: "2026-11-17", assignee: ASSIGNEE_NOT_ME, me: "me" }), []);
  assert.deepEqual(teamTaskList(tasks, { today: "2026-11-17", filter: "완료", sort: "최신순" }), []);
  assert.deepEqual(teamTaskList([], { today: "2026-11-17", sort: "최신순", assignee: ASSIGNEE_ME, me: "me" }), []);
});

test("assignee_options_order_and_conditions", () => {
  const members = [
    member("me", { name: "전현우" }),
    member("minji", { name: "김민지" }),
    member("hayoon", { name: "하윤" }),
    member("gone", { name: "가람", left: true }),
    member("kicked", { name: "나래", removed: true }),
    member("idle", { name: "나비" }), // 맡은 할 일이 없음 → 빠진다
  ];
  const tasks = [
    task({ id: 1, assignee: "me" }),
    task({ id: 2, assignee: "hayoon" }),
    task({ id: 3, assignee: "minji" }),
    task({ id: 4, assignee: "gone" }),
    task({ id: 5, assignee: "kicked" }),
    task({ id: 6, assignee: "minji" }),
    task({ id: 7, assignee: "ghost" }), // 팀원 목록에 없는 아이디 → 아이디가 이름
  ];
  const o = assigneeOptions(tasks, members, "me");
  assert.deepEqual(o.special.map((x) => x.label), ["전체", "나", "나 제외"]); // 담당자 없는 할 일이 없으면 그 항목도 없다
  assert.deepEqual(
    o.people.map((x) => x.label),
    ["가람 (나감)", "김민지", "나래 (내보냄)", "하윤", "ghost"], // 한국어 정렬: 한글 뒤 영문
  );
  assert.ok(!o.people.some((x) => x.value === "m:me")); // 나는 "나"로 고른다
  assert.deepEqual(o.people.map((x) => x.value), ["m:gone", "m:minji", "m:kicked", "m:hayoon", "m:ghost"]);

  // 담당자 없는 할 일이 있으면 담당자 없음, 내가 팀원이 아니면 나 · 나 제외 없음
  const o2 = assigneeOptions([...tasks, task({ id: 8, assignee: null })], members, undefined);
  assert.deepEqual(o2.special.map((x) => x.label), ["전체", "담당자 없음"]);
  assert.ok(o2.people.some((x) => x.value === "m:me"));
  assert.deepEqual(assigneeOptions([], members, "me").people, []);
});

test("assignee_falls_back_to_all_when_gone", () => {
  const members = [member("me"), member("minji", { name: "김민지" })];
  const before = assigneeOptions([task({ id: 1, assignee: "minji" }), task({ id: 2, assignee: null })], members, "me");
  assert.deepEqual(resolveAssignee("m:minji", before), who("minji"));
  assert.deepEqual(resolveAssignee("none", before), ASSIGNEE_NONE);
  // 새로 불러온 뒤 김민지의 할 일 · 담당자 없는 할 일이 모두 사라짐
  const after = assigneeOptions([task({ id: 3, assignee: "me" })], members, "me");
  assert.deepEqual(resolveAssignee("m:minji", after), ASSIGNEE_ALL);
  assert.deepEqual(resolveAssignee("none", after), ASSIGNEE_ALL);
  assert.deepEqual(resolveAssignee("me", after), ASSIGNEE_ME);
  assert.deepEqual(resolveAssignee("엉뚱한 값", after), ASSIGNEE_ALL);
});

test("assignee_member_ids_never_collide_with_special_values", () => {
  // 깃허브 아이디는 자유 글자라 예전 특별한 값(@me · @not-me · @none)이나 me · none 같은 아이디도 있을 수 있다
  const odd = ["@me", "@not-me", "@none", "me", "not-me", "none", "all", "m:x"];
  const members = [member("viewer"), ...odd.map((id) => member(id, { name: `이름 ${id}` }))];
  const tasks = [
    task({ id: 1, assignee: "viewer" }),
    ...odd.map((id, i) => task({ id: i + 2, assignee: id })),
    task({ id: 99, assignee: null }),
  ];
  const o = assigneeOptions(tasks, members, "viewer");
  const values = [...o.special, ...o.people].map((x) => x.value);
  assert.equal(new Set(values).size, values.length); // 드롭다운 값이 겹치지 않는다
  for (const id of odd) {
    const f = resolveAssignee(assigneeValue(who(id)), o);
    assert.deepEqual(f, who(id), id);
    assert.deepEqual(ids(teamTaskList(tasks, { today: "2026-11-17", assignee: f, me: "viewer" })), [odd.indexOf(id) + 2], id);
  }
  // 특별한 값은 여전히 특별한 값으로
  assert.deepEqual(parseAssignee("me"), ASSIGNEE_ME);
  assert.deepEqual(ids(teamTaskList(tasks, { today: "2026-11-17", assignee: parseAssignee("me"), me: "viewer" })), [1]);
  assert.deepEqual(ids(teamTaskList(tasks, { today: "2026-11-17", assignee: parseAssignee("none"), me: "viewer" })), [99]);
});

test("team_tasks_empty_copy_reflects_assignee", () => {
  const members = [member("minji", { name: "김민지" }), member("gone", { name: "가람", left: true })];
  assert.match(teamTasksEmpty(0, "전체", ASSIGNEE_ALL, members), /아직 할 일이 없어요/);
  assert.equal(teamTasksEmpty(3, "완료", ASSIGNEE_ALL, members), "‘완료’에 해당하는 할 일이 없어요.");
  assert.equal(teamTasksEmpty(3, "전체", who("minji"), members), "김민지 님에게 맡겨진 할 일이 없어요.");
  assert.equal(teamTasksEmpty(3, "진행 중", who("minji"), members), "김민지 님에게 맡겨진 ‘진행 중’ 할 일이 없어요.");
  assert.equal(teamTasksEmpty(3, "전체", who("gone"), members), "가람 님에게 맡겨진 할 일이 없어요."); // 문장 안에서는 (나감) 없이
  assert.equal(teamTasksEmpty(3, "마감 7일", ASSIGNEE_ME, members), "나에게 맡겨진 ‘마감 7일’ 할 일이 없어요.");
  assert.equal(teamTasksEmpty(3, "할 일", ASSIGNEE_NOT_ME, members), "‘할 일’ 중 내 것을 빼면 남는 할 일이 없어요.");
  assert.equal(teamTasksEmpty(3, "완료", ASSIGNEE_NONE, members), "담당자 없는 ‘완료’ 할 일이 없어요.");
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

test("feed_member_options_viewer_first_then_people_sorted_ko", () => {
  const members = [
    member("me", { name: "전현우" }),
    member("minji", { name: "김민지" }),
    member("hayoon", { name: "박하윤" }),
    member("gone", { name: "가람", left: true }),
    member("kicked", { name: "최도윤", removed: true }),
    member("idle", { name: "나비" }), // 기록 없음 → 빠진다
  ];
  const logs = [
    log(1, "hayoon", "2026-11-17T05:00:00Z"),
    log(2, "me", "2026-11-17T04:00:00Z"),
    log(3, "kicked", "2026-11-16T04:00:00Z"),
    log(4, "minji", "2026-11-15T04:00:00Z"),
    log(5, "gone", "2026-11-14T04:00:00Z"),
    log(6, "ghost", "2026-11-13T04:00:00Z"), // 팀원 목록에 없는 작성자 → 아이디가 이름
  ];
  const o = feedMemberOptions(logs, members, "me");
  // 나는 맨 위 "나" 로만 (예전 "이름 · 나" 는 없다)
  assert.deepEqual(o.special, [
    { value: FEED_ALL, label: "전체" },
    { value: "me", label: "나" },
  ]);
  assert.ok(!o.people.some((x) => x.value === "me" || x.label.includes("· 나")));
  // 한국어 정렬 + 나간 · 내보낸 표시, 한글 뒤 라틴
  assert.deepEqual(
    o.people.map((x) => x.label),
    ["가람 (나감)", "김민지", "박하윤", "최도윤 (내보냄)", "ghost"],
  );
  assert.deepEqual(o.people.map((x) => x.value), ["gone", "minji", "hayoon", "kicked", "ghost"]);

  // 내 기록이 없으면 "나" 도 없다
  const noMine = feedMemberOptions(logs.filter((l) => l.member !== "me"), members, "me");
  assert.deepEqual(noMine.special.map((x) => x.label), ["전체"]);
  // 보는 사람을 모르면 나도 팀원 목록에 이름으로
  const anon = feedMemberOptions(logs, members, undefined);
  assert.deepEqual(anon.special.map((x) => x.label), ["전체"]);
  assert.ok(anon.people.some((x) => x.value === "me" && x.label === "전현우"));
  // 기록이 없으면 전체만
  assert.deepEqual(feedMemberOptions([], members, "me"), { special: [{ value: FEED_ALL, label: "전체" }], people: [] });
});

test("feed_member_falls_back_to_all_when_gone", () => {
  const members = [member("me"), member("minji", { name: "김민지" })];
  const before = feedMemberOptions([log(1, "minji", "2026-11-17T00:00:00Z"), log(2, "me", "2026-11-17T00:00:00Z")], members, "me");
  assert.equal(resolveFeedMember("minji", before), "minji");
  assert.equal(resolveFeedMember("me", before), "me");
  const after = feedMemberOptions([log(3, "me", "2026-11-17T00:00:00Z")], members, "me");
  assert.equal(resolveFeedMember("minji", after), FEED_ALL);
  assert.equal(resolveFeedMember("엉뚱한 값", after), FEED_ALL);
});
