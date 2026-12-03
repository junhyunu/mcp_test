// 팀원 · 초대 화면 계산 테스트. 실행: node --test lib/members.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  dateLabel,
  expiryLabel,
  isLinkDays,
  isMemberId,
  isValidInviteCode,
  lastLogByMember,
  manageHref,
  manageTab,
  normalizeInvitee,
  toRemovalCounts,
} from "./members.ts";
import { friendlyError } from "./ui.ts";

test("invite_code_format", () => {
  assert.equal(isValidInviteCode("Ab3_-defghijklmnopqrstuvwxyz012345"), true); // DB 가 만드는 32자 모양
  assert.equal(isValidInviteCode("a".repeat(24)), true);
  assert.equal(isValidInviteCode("a".repeat(64)), true);
  assert.equal(isValidInviteCode("a".repeat(23)), false); // 너무 짧음
  assert.equal(isValidInviteCode("a".repeat(65)), false); // 너무 김
  assert.equal(isValidInviteCode("abc+def/ghi=jklmnopqrstuvwxyz"), false); // url-safe 가 아님
  assert.equal(isValidInviteCode("../../login/aaaaaaaaaaaaaaaaaaaaa"), false);
  assert.equal(isValidInviteCode("한글코드한글코드한글코드한글코드한글코드한글코드"), false);
  assert.equal(isValidInviteCode(undefined), false);
  assert.equal(isValidInviteCode(123), false);
});

test("link_days", () => {
  assert.equal(isLinkDays(1), true);
  assert.equal(isLinkDays(7), true);
  assert.equal(isLinkDays(30), true);
  assert.equal(isLinkDays(2), false);
  assert.equal(isLinkDays("7"), false);
});

test("normalize_invitee", () => {
  assert.deepEqual(normalizeInvitee("  HongGilDong "), { value: "honggildong" });
  assert.deepEqual(normalizeInvitee("Minji@Example.com"), { value: "minji@example.com" });
  assert.ok(normalizeInvitee("").error);
  assert.ok(normalizeInvitee("   ").error);
  assert.ok(normalizeInvitee(null).error);
  assert.ok(normalizeInvitee("hong gildong").error); // 띄어쓰기
  assert.ok(normalizeInvitee("minji@").error); // 이메일 모양이 아님
  assert.ok(normalizeInvitee("@example.com").error);
  assert.ok(normalizeInvitee(`${"a".repeat(250)}@x.co`).error); // 254자 넘음
  assert.equal(normalizeInvitee(`${"a".repeat(240)}@example.com`).error, undefined);
});

test("last_log_by_member", () => {
  const m = lastLogByMember([
    { member: "a", logged_at: "2026-12-01T01:00:00Z" },
    { member: "b", logged_at: "2026-11-01T01:00:00Z" },
    { member: "a", logged_at: "2026-12-02T01:00:00Z" }, // 순서가 섞여 있어도 가장 최근 것
  ]);
  assert.equal(m.get("a"), "2026-12-02T01:00:00Z");
  assert.equal(m.get("b"), "2026-11-01T01:00:00Z");
  assert.equal(m.get("c"), undefined);
});

test("date_label", () => {
  const now = new Date("2026-12-02T03:00:00Z");
  assert.equal(dateLabel("2026-11-17T05:00:00Z", now), "11월 17일");
  assert.equal(dateLabel("2026-11-30T16:00:00Z", now), "12월 1일"); // 한국 시간으로 넘어감
  assert.equal(dateLabel("2025-11-17T05:00:00Z", now), "2025년 11월 17일");
  assert.equal(dateLabel("nope", now), "");
});

test("expiry_label", () => {
  const now = new Date("2026-12-02T03:00:00Z"); // 한국 12/2 12:00
  assert.deepEqual(expiryLabel("2026-12-09T03:00:00Z", now), { text: "12월 9일까지", soon: false });
  const soon = expiryLabel("2026-12-02T06:00:00Z", now); // 3시간 남음
  assert.equal(soon.soon, true);
  assert.match(soon.text, /^12월 2일 오후 3:00까지$/);
  assert.deepEqual(expiryLabel("2026-12-01T03:00:00Z", now), { text: "만료됨", soon: true });
  assert.deepEqual(expiryLabel("2027-01-05T03:00:00Z", now), { text: "2027년 1월 5일까지", soon: false });
});

test("removal_counts", () => {
  assert.deepEqual(toRemovalCounts({ deleted_tasks: 3, deleted_logs: 12, unassigned_tasks: 1 }), {
    deletedTasks: 3,
    deletedLogs: 12,
    unassignedTasks: 1,
    deletedVotes: 0, // 예전 DB: 표 · 댓글 칸이 없으면 0
    deletedComments: 0,
  });
  assert.deepEqual(
    toRemovalCounts({ deleted_tasks: 3, deleted_logs: 12, unassigned_tasks: 1, deleted_votes: 4, deleted_comments: 2 }),
    { deletedTasks: 3, deletedLogs: 12, unassignedTasks: 1, deletedVotes: 4, deletedComments: 2 },
  );
  assert.equal(toRemovalCounts({ deleted_tasks: 0, deleted_logs: 0, unassigned_tasks: 0, deleted_votes: -1 }), null);
  assert.equal(toRemovalCounts({ deleted_tasks: 0, deleted_logs: 0, unassigned_tasks: 0, deleted_comments: "x" }), null);
  assert.deepEqual(toRemovalCounts({ deleted_tasks: "2", deleted_logs: 0, unassigned_tasks: 0 })?.deletedTasks, 2);
  assert.equal(toRemovalCounts(null), null);
  assert.equal(toRemovalCounts({ deleted_tasks: -1, deleted_logs: 0, unassigned_tasks: 0 }), null);
  assert.equal(toRemovalCounts({ deleted_tasks: 1 }), null);
});

test("friendly_error_members", () => {
  assert.equal(
    friendlyError({ message: "이 초대 링크는 더 이상 쓸 수 없습니다" }),
    "이 초대 링크는 더 이상 쓸 수 없어요. 초대한 분께 새 링크를 부탁해 보세요.",
  );
  assert.equal(
    friendlyError({ message: "관리자가 다시 초대해야 참여할 수 있습니다" }),
    "관리자가 다시 초대해야 참여할 수 있어요.",
  );
  assert.equal(friendlyError({ message: "이미 이 프로젝트의 팀원입니다" }), "이미 이 프로젝트의 팀원이에요.");
  assert.equal(friendlyError({ message: "이 프로젝트의 팀원이 아닙니다" }), "이 프로젝트의 팀원이 아니에요. 새로고침해 주세요.");
});

test("member_id_same_rule_as_register_member", () => {
  // register_member: btrim 한 값이 비어 있지 않으면 받는다 (길이 · 글자 제한 없음)
  assert.equal(isMemberId("minji"), true);
  assert.equal(isMemberId("Min-Ji_99"), true);
  assert.equal(isMemberId("a@b.com"), true);
  assert.equal(isMemberId("a".repeat(150)), true);
  assert.equal(isMemberId(""), false);
  assert.equal(isMemberId("   "), false);
  assert.equal(isMemberId(" minji"), false);
  assert.equal(isMemberId("minji "), false);
  assert.equal(isMemberId(42), false);
  assert.equal(isMemberId(null), false);
});

test("manageTab: 관리자만 할 일 · 작업 기록 탭, 나머지는 팀원", () => {
  assert.equal(manageTab(undefined, true), "members");
  assert.equal(manageTab("tasks", true), "tasks");
  assert.equal(manageTab("logs", true), "logs");
  assert.equal(manageTab("members", true), "members");
  assert.equal(manageTab(["logs", "tasks"], true), "logs");
  assert.equal(manageTab("admin", true), "members");
  assert.equal(manageTab("TASKS", true), "members");
  assert.equal(manageTab("tasks", false), "members");
  assert.equal(manageTab("logs", false), "members");
  // 초대 창은 언제나 팀원 탭에서
  assert.equal(manageTab("tasks", true, true), "members");
});

test("manageHref: 팀원 탭은 ?tab 없이", () => {
  assert.equal(manageHref("demo", "members"), "/p/demo/members");
  assert.equal(manageHref("demo", "tasks"), "/p/demo/members?tab=tasks");
  assert.equal(manageHref("demo", "logs"), "/p/demo/members?tab=logs");
});
