// 논의 도우미 테스트. 실행: node --test lib/discussions.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { UNKNOWN_ERROR, friendlyError } from "./ui.ts";
import {
  DISCUSSION_MSG,
  KIND_LABEL,
  discussionErrorField,
  dueAtLabel,
  monthDay,
  stampLabel,
  ymdLabel,
  dueChoice,
  dueLabel,
  myState,
  parseDiscussionForm,
  sortOpen,
  type DiscussionRow,
} from "./discussions.ts";

const TODAY = "2026-12-03";

function form(fields: Record<string, string | string[]>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    for (const x of Array.isArray(v) ? v : [v]) f.append(k, x);
  }
  return f;
}

const base = { title: "점심 메뉴", body: "", kind: "하나", option: ["김밥", "라면"], due_choice: "none" };

function row(p: Partial<DiscussionRow> = {}): DiscussionRow {
  return {
    no: 1,
    title: "t",
    kind: "하나",
    created_by: "minji",
    created_by_name: "민지",
    created_at: "2026-12-01T00:00:00Z",
    due_at: null,
    overdue: false,
    closed_at: null,
    closed_by_name: null,
    conclusion: null,
    task_no: null,
    comment_count: 0,
    voter_count: 0,
    member_count: 3,
    my_voted: false,
    my_commented: false,
    ...p,
  };
}

test("kind_label", () => {
  assert.deepEqual(KIND_LABEL, { 의견: "의견만", 찬반: "찬반", 하나: "하나 고르기", 여러개: "여러 개 고르기" });
});

// ---------- parseDiscussionForm ----------

test("parse_ok_basic", () => {
  const r = parseDiscussionForm(
    form({ ...base, title: "  점심 메뉴  ", body: " 골라 주세요 ", option: [" 김밥 ", "", "라면"], task_no: "3", slack_url: "" }),
    TODAY,
  );
  assert.deepEqual(r, {
    ok: true,
    value: {
      title: "점심 메뉴",
      body: "골라 주세요",
      kind: "하나",
      options: ["김밥", "라면"],
      due: null,
      taskNo: 3,
      slackUrl: null,
    },
  });
});

test("parse_title_length", () => {
  const ok = parseDiscussionForm(form({ ...base, title: "가".repeat(100) }), TODAY);
  assert.equal(ok.ok, true);
  const long = parseDiscussionForm(form({ ...base, title: "가".repeat(101) }), TODAY);
  assert.deepEqual(long.ok ? null : long.error, "제목은 1~100자로 적어 주세요.");
  const blank = parseDiscussionForm(form({ ...base, title: " \t " }), TODAY);
  assert.equal(blank.ok ? null : blank.error, "제목은 1~100자로 적어 주세요.");
  // 이모지 하나는 한 글자 (DB char_length 와 같게)
  assert.equal(parseDiscussionForm(form({ ...base, title: "😀".repeat(100) }), TODAY).ok, true);
});

test("parse_body_length", () => {
  assert.equal(parseDiscussionForm(form({ ...base, body: "a".repeat(1000) }), TODAY).ok, true);
  const r = parseDiscussionForm(form({ ...base, body: "a".repeat(1001) }), TODAY);
  assert.equal(r.ok ? null : r.error, "내용은 1000자까지 적을 수 있어요.");
});

test("parse_kind", () => {
  const r = parseDiscussionForm(form({ ...base, kind: "아무거나" }), TODAY);
  assert.equal(r.ok ? null : r.error, "투표 방식을 골라 주세요.");
  const missing = form({ title: "x" });
  assert.equal(parseDiscussionForm(missing, TODAY).ok, false);
});

test("parse_options_count_and_dupes", () => {
  const one = parseDiscussionForm(form({ ...base, option: ["김밥", " "] }), TODAY);
  assert.equal(one.ok ? null : one.error, "선택지는 2~8개로 적어 주세요.");
  const nine = parseDiscussionForm(form({ ...base, option: ["1", "2", "3", "4", "5", "6", "7", "8", "9"] }), TODAY);
  assert.equal(nine.ok ? null : nine.error, "선택지는 2~8개로 적어 주세요.");
  const eight = parseDiscussionForm(form({ ...base, kind: "여러개", option: ["1", "2", "3", "4", "5", "6", "7", "8"] }), TODAY);
  assert.equal(eight.ok && eight.value.options.length, 8);
  const dup = parseDiscussionForm(form({ ...base, option: [" 화 ", "화"] }), TODAY);
  assert.equal(dup.ok ? null : dup.error, "같은 선택지가 있어요. 하나를 지우거나 바꿔 주세요.");
  const dupCase = parseDiscussionForm(form({ ...base, option: ["Yes", "yes"] }), TODAY);
  assert.equal(dupCase.ok ? null : dupCase.error, "같은 선택지가 있어요. 하나를 지우거나 바꿔 주세요.");
  assert.equal(parseDiscussionForm(form({ ...base, option: ["a".repeat(40), "b"] }), TODAY).ok, true);
  const long = parseDiscussionForm(form({ ...base, option: ["a".repeat(41), "b"] }), TODAY);
  assert.equal(long.ok ? null : long.error, "선택지는 하나에 40자까지 적을 수 있어요.");
});

test("parse_options_ignored_for_opinion_and_yesno", () => {
  for (const kind of ["의견", "찬반"]) {
    const r = parseDiscussionForm(form({ ...base, kind, option: ["only one"] }), TODAY);
    assert.equal(r.ok && r.value.options.length, 0, kind);
  }
});

test("parse_slack_url", () => {
  const ok = parseDiscussionForm(form({ ...base, slack_url: " https://team.slack.com/archives/C1 " }), TODAY);
  assert.equal(ok.ok && ok.value.slackUrl, "https://team.slack.com/archives/C1");
  const msg = "슬랙 대화 링크는 https://….slack.com/ 주소만 넣을 수 있어요.";
  for (const bad of [
    "https://evil.com/slack.com/",
    "http://team.slack.com/archives/C1",
    "https://team.slack.com.evil.com/",
    "https://Team.slack.com/x",
    `https://team.slack.com/${"a".repeat(480)}`,
  ]) {
    const r = parseDiscussionForm(form({ ...base, slack_url: bad }), TODAY);
    assert.equal(r.ok ? null : r.error, msg, bad);
  }
  // 500자는 통과
  const u500 = "https://team.slack.com/" + "a".repeat(500 - 23);
  assert.equal(u500.length, 500);
  assert.equal(parseDiscussionForm(form({ ...base, slack_url: u500 }), TODAY).ok, true);
});

test("parse_task_no", () => {
  assert.equal((r => r.ok && r.value.taskNo)(parseDiscussionForm(form({ ...base, task_no: "#03" }), TODAY)), 3);
  assert.equal((r => r.ok && r.value.taskNo)(parseDiscussionForm(form({ ...base, task_no: " " }), TODAY)), null);
  assert.equal((r => r.ok && r.value.taskNo)(parseDiscussionForm(form({ ...base, task_no: "999999999" }), TODAY)), 999999999);
  // DB 고치기 함수가 ^[0-9]{1,9}$ 만 받으므로 10자리부터 거절
  for (const bad of ["0", "-1", "1.5", "abc", "1000000000", "#1234567890", "99999999999"]) {
    const r = parseDiscussionForm(form({ ...base, task_no: bad }), TODAY);
    assert.equal(r.ok ? null : r.error, "관련 할 일을 다시 골라 주세요.", bad);
  }
});

test("parse_due", () => {
  const due = (f: Record<string, string>) => {
    const r = parseDiscussionForm(form({ ...base, ...f }), TODAY);
    return r.ok ? r.value.due : `ERR:${r.error}`;
  };
  assert.equal(due({ due_choice: "tomorrow" }), "2026-12-04");
  assert.equal(due({ due_choice: "date", due_date: "2026-12-03" }), "2026-12-03");
  assert.equal(due({ due_choice: "date", due_date: "2026-12-02" }), "ERR:마감은 오늘이나 그 뒤 날짜로 골라 주세요.");
  assert.equal(due({ due_choice: "date", due_date: "" }), "ERR:마감 날짜를 다시 골라 주세요.");
  assert.equal(due({ due_choice: "date", due_date: "2026-02-30" }), "ERR:마감 날짜를 다시 골라 주세요.");
  assert.equal(due({ due_choice: "someday" }), "ERR:마감 날짜를 다시 골라 주세요.");
  // 칸이 없으면 마감 없음
  const f = form({ title: "x", kind: "의견" });
  const r = parseDiscussionForm(f, TODAY);
  assert.equal(r.ok && r.value.due, null);
});

test("parse_error_echoes_values", () => {
  const r = parseDiscussionForm(form({ ...base, title: "", option: ["김밥", "라면"], slack_url: "x" }), TODAY);
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.values.title, "");
  assert.equal(r.values.kind, "하나");
  assert.equal(r.values.slack_url, "x");
  assert.equal(r.values.option_1, "김밥");
  assert.equal(r.values.option_2, "라면");
});

// ---------- dueChoice ----------

test("due_choice", () => {
  assert.equal(dueChoice("none", TODAY), null);
  assert.equal(dueChoice("today", TODAY), "2026-12-03");
  assert.equal(dueChoice("tomorrow", TODAY), "2026-12-04");
  assert.equal(dueChoice("3d", TODAY), "2026-12-06");
  assert.equal(dueChoice("7d", "2026-12-28"), "2027-01-04"); // 해 넘김
  assert.equal(dueChoice("date", TODAY, "2026-12-25"), "2026-12-25");
  assert.equal(dueChoice("date", TODAY), null);
  assert.equal(dueChoice("date", TODAY, "2026-13-01"), null);
  assert.equal(dueChoice("date", TODAY, "12/25"), null);
});

// ---------- dueLabel ----------

// 마감 2026-12-03 23:59:59 한국 시간 = 14:59:59Z
const DUE_TODAY = "2026-12-03T14:59:59+00:00";

test("due_label", () => {
  assert.deepEqual(dueLabel(null, new Date("2026-12-03T00:00:00Z")), { text: "마감 없음", tone: "none" });
  assert.deepEqual(dueLabel(DUE_TODAY, new Date("2026-12-03T01:00:00Z")), { text: "오늘 마감", tone: "urgent" });
  // 한국 23:59 → 아직 오늘 마감
  assert.deepEqual(dueLabel(DUE_TODAY, new Date("2026-12-03T14:59:00Z")), { text: "오늘 마감", tone: "urgent" });
  // 마감 시각을 지나면 마감 지남
  assert.deepEqual(dueLabel(DUE_TODAY, new Date("2026-12-03T15:00:00Z")), { text: "마감 지남", tone: "over" });
  assert.deepEqual(dueLabel(DUE_TODAY, new Date("2026-12-03T14:59:59Z")), { text: "마감 지남", tone: "over" });
  // 한국 자정 직후(한국 12-03 00:00:01, UTC 날짜로는 아직 12-02): 12-04 마감은 D-1
  assert.deepEqual(dueLabel("2026-12-04T14:59:59Z", new Date("2026-12-02T15:00:01Z")), { text: "D-1", tone: "calm" });
  assert.deepEqual(dueLabel("2026-12-04T14:59:59Z", new Date("2026-12-03T14:59:00Z")), { text: "D-1", tone: "calm" });
  assert.deepEqual(dueLabel("2026-12-06T14:59:59Z", new Date("2026-12-03T01:00:00Z")), { text: "D-3", tone: "calm" });
  assert.deepEqual(dueLabel("not a date", new Date()), { text: "마감 없음", tone: "none" });
});

// ---------- myState ----------

test("my_state", () => {
  assert.equal(myState(row({ my_voted: true, my_commented: true })), "투표함");
  assert.equal(myState(row({ my_commented: true })), "댓글 남김");
  assert.equal(myState(row()), "투표 안 함");
  assert.equal(myState(row({ kind: "의견" })), "-");
  assert.equal(myState(row({ kind: "의견", my_commented: true })), "댓글 남김");
  assert.equal(myState(row({ closed_at: "2026-12-02T00:00:00Z", conclusion: "김밥", my_voted: true })), "결정됨");
});

// ---------- sortOpen ----------

test("sort_open_four_steps", () => {
  const rows = [
    row({ no: 1, my_voted: true, due_at: null, created_at: "2026-12-01T00:00:00Z" }),
    row({ no: 2, my_voted: true, due_at: "2026-12-10T14:59:59Z", created_at: "2026-11-01T00:00:00Z" }),
    row({ no: 3, my_voted: false, due_at: null, created_at: "2026-11-01T00:00:00Z" }),
    row({ no: 4, my_voted: true, overdue: true, due_at: "2026-12-01T14:59:59Z" }),
    row({ no: 5, my_voted: true, due_at: "2026-12-05T14:59:59Z", created_at: "2026-11-01T00:00:00Z" }),
    row({ no: 6, my_voted: false, due_at: "2026-12-20T14:59:59Z", created_at: "2026-11-01T00:00:00Z" }),
    row({ no: 7, my_voted: true, due_at: null, created_at: "2026-12-02T00:00:00Z" }),
    row({ no: 8, closed_at: "2026-12-02T00:00:00Z", conclusion: "끝" }),
    row({ no: 9, kind: "의견", due_at: null, created_at: "2026-11-30T00:00:00Z" }), // 의견만: 투표가 없으니 "투표 안 함" 무리로 앞에 오지 않는다
  ];
  const before = rows.map((r) => r.no);
  const out = sortOpen(rows).map((r) => r.no);
  // 1) 마감 지남 → 2) 내가 투표 안 함(마감 가까운 순, 없음 뒤) → 3) 마감 가까운 순 → 4) 최근 올린 순
  assert.deepEqual(out, [4, 6, 3, 5, 2, 7, 1, 9]);
  assert.deepEqual(rows.map((r) => r.no), before); // 원본은 그대로
});

test("sort_open_ties_and_empty", () => {
  assert.deepEqual(sortOpen([]), []);
  const same = "2026-12-01T00:00:00Z";
  const out = sortOpen([row({ no: 1, created_at: same }), row({ no: 2, created_at: same })]).map((r) => r.no);
  assert.deepEqual(out, [2, 1]); // 같은 시각이면 번호 큰 것(나중 것) 먼저
});

test("db_messages_read_in_app_tone", () => {
  // DB 가 낸 논의 문구(~습니다, 마침표 없음)는 화면에서 ~요 체로 바뀌고, 폼 검사 문구와 같다
  const db = (message: string) => friendlyError({ code: "P0001", message });
  assert.equal(db("제목은 1~100자로 적어 주세요"), DISCUSSION_MSG.title);
  assert.equal(db("같은 선택지가 있습니다"), DISCUSSION_MSG.optionDup);
  assert.equal(db("선택지는 2~8개입니다"), DISCUSSION_MSG.optionCount);
  assert.equal(db("마감은 오늘이나 그 뒤 날짜로 정해 주세요"), DISCUSSION_MSG.duePast);
  assert.equal(db("슬랙 대화 링크(https://….slack.com/)만 넣을 수 있습니다"), DISCUSSION_MSG.slack);
  assert.equal(db("마감이 지나 투표할 수 없습니다"), "마감이 지나 투표할 수 없어요.");
  assert.equal(
    db("다른 사람의 표나 댓글이 있어 지울 수 없습니다. 관리자에게 부탁하세요"),
    "다른 사람의 표나 댓글이 있어 지울 수 없어요. 관리자에게 부탁해 주세요.",
  );
  // 값이 뒤에 붙는 문구
  assert.equal(db("없는 선택지입니다: 42"), "선택지가 바뀌었어요. 새로고침한 뒤 다시 골라 주세요.");
  // 모든 논의 문구는 ~요. 로 끝난다
  for (const m of [
    "닫힌 논의입니다", "없는 논의입니다", "하나만 고를 수 있습니다", "내 댓글만 고칠 수 있습니다",
    "결론을 적어 주세요", "결론은 200자까지 적을 수 있습니다", "이 프로젝트에 없는 할 일입니다",
    "마감이 지났어요. 새 마감을 정하거나 마감 없음을 고르세요",
  ]) {
    assert.match(db(m), /(요|세요)\.$/, m);
  }
});

test("discussion_error_field", () => {
  assert.equal(discussionErrorField(DISCUSSION_MSG.title), "title");
  assert.equal(discussionErrorField(DISCUSSION_MSG.optionDup), "option");
  assert.equal(discussionErrorField(DISCUSSION_MSG.duePast), "due");
  assert.equal(discussionErrorField(friendlyError({ message: "이 프로젝트에 없는 할 일입니다" })), "task_no");
  assert.equal(discussionErrorField(DISCUSSION_MSG.slack), "slack_url");
  assert.equal(discussionErrorField("권한이 없어요."), null);
  assert.equal(discussionErrorField(undefined), null);
});

test("date_labels", () => {
  const now = new Date("2026-12-03T05:00:00Z"); // 한국 14:00
  assert.equal(stampLabel("2026-12-03T00:41:00Z", now), "오늘 09:41");
  assert.equal(stampLabel("2026-12-02T07:20:00Z", now), "어제 16:20");
  assert.equal(stampLabel("2026-11-30T15:30:00Z", now), "12/1 00:30"); // 한국 날짜로 12/1
  assert.equal(stampLabel("2025-12-01T01:02:00Z", now), "2025/12/1 10:02");
  assert.equal(stampLabel("nope", now), "");
  assert.equal(monthDay("2026-12-01T16:00:00Z"), "12/2");
  assert.equal(ymdLabel("2026-12-05"), "12/5(토)");
  assert.equal(dueAtLabel("2026-12-06T14:59:59Z"), "12/6(일) 23:59");
  assert.equal(dueAtLabel(null), "마감 없음");
});

test("unknown_errors_are_generic", () => {
  // 함수가 없을 때(PostgREST) · 영어 원문은 일반 문구로
  assert.equal(
    friendlyError({ code: "PGRST202", message: "Could not find the function public.vote_discussion(p_no) in the schema cache" }),
    UNKNOWN_ERROR,
  );
  assert.equal(friendlyError({ code: "XX000", message: "internal error" }), UNKNOWN_ERROR);
  // 모르는 한국어 DB 문구는 그대로
  assert.equal(friendlyError({ code: "P0001", message: "새로 생긴 규칙입니다" }), "새로 생긴 규칙입니다");
});
