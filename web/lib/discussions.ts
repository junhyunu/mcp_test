// 논의(투표 · 댓글) 화면 계산 (순수 함수, 서버 · 클라이언트 · node --test 어디서나 실행)
// 날짜는 한국 시간 기준 YYYY-MM-DD 문자열로 다룬다. 규칙은 supabase/2026-12-03_discussions_1_schema.sql 과 같게 맞춘다.
import { addDays, daysBetween, kstDate } from "./dashboard.ts";

export type DiscussionKind = "의견" | "찬반" | "하나" | "여러개";
export const DISCUSSION_KINDS: DiscussionKind[] = ["의견", "찬반", "하나", "여러개"];
export const KIND_LABEL: Record<DiscussionKind, string> = {
  의견: "의견만",
  찬반: "찬반",
  하나: "하나 고르기",
  여러개: "여러 개 고르기",
};
const isKind = (v: unknown): v is DiscussionKind => (DISCUSSION_KINDS as unknown[]).includes(v);

// ---------- DB 가 돌려주는 jsonb 모양 (키 이름 그대로) ----------

/** 목록 한 줄 (_disc_summary). project_discussions 가 이것의 배열을 돌려준다 */
export type DiscussionRow = {
  no: number;
  title: string;
  kind: DiscussionKind;
  created_by: string;
  created_by_name: string;
  created_at: string;
  due_at: string | null;
  /** 안 닫혔고 마감이 지남 */
  overdue: boolean;
  closed_at: string | null;
  closed_by_name: string | null;
  conclusion: string | null;
  task_no: number | null;
  comment_count: number;
  /** 지금 팀원 중 1표 이상 넣은 사람 수 */
  voter_count: number;
  /** 지금 팀원 수 */
  member_count: number;
  my_voted: boolean;
  my_commented: boolean;
};

export type DiscussionVoter = { member: string; name: string; /** 지금 이 프로젝트 팀원이 아님 */ left: boolean };

export type DiscussionOption = {
  id: number;
  position: number;
  label: string;
  votes: number;
  voters: DiscussionVoter[];
};

export type DiscussionComment = {
  id: number;
  member: string;
  name: string;
  left: boolean;
  body: string;
  created_at: string;
  edited_at: string | null;
  /** 그 댓글을 쓴 사람이 지금 고른 선택지 */
  choice_labels: string[];
  mine: boolean;
};

/** 상세 (_disc_detail = 목록 칸 + 아래 칸). 없으면 DB 가 null 을 돌려준다 */
export type DiscussionDetail = DiscussionRow & {
  body: string;
  slack_url: string | null;
  task_title: string | null;
  can_manage: boolean;
  options: DiscussionOption[];
  my_option_ids: number[];
  /** 지금 팀원 중 표가 없는 사람 (의견만 논의는 빈 배열) */
  not_voted: { member: string; name: string }[];
  comments: DiscussionComment[];
};

/** 배지 · 대시보드 카드 한 줄 (_disc_pending): 안 닫힘 · 마감 전 · 의견만 아님 · 내 표 없음 */
export type PendingDiscussion = {
  no: number;
  title: string;
  kind: DiscussionKind;
  due_at: string | null;
  voter_count: number;
  member_count: number;
};

// ---------- 올리기 폼 ----------

export type DueChoice = "none" | "today" | "tomorrow" | "3d" | "7d" | "date";
export const DUE_CHOICES: DueChoice[] = ["none", "today", "tomorrow", "3d", "7d", "date"];

/** 실제 있는 날짜인 YYYY-MM-DD 인가 */
function isYmd(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** 마감 고르기 → 마감 날짜(한국 날짜 YYYY-MM-DD). 없음 · 날짜 형식이 틀리면 null */
export function dueChoice(choice: DueChoice, today: string, date?: string): string | null {
  switch (choice) {
    case "none":
      return null;
    case "today":
      return today;
    case "tomorrow":
      return addDays(today, 1);
    case "3d":
      return addDays(today, 3);
    case "7d":
      return addDays(today, 7);
    case "date":
      return isYmd(date) ? date : null;
  }
}

/** 폼 오류 문구 (~요 체, 무엇을 하면 되는지까지). DB 가 낸 같은 뜻의 문구도 friendlyError(lib/ui.ts)가 이것으로 바꾼다 */
export const DISCUSSION_MSG = {
  title: "제목은 1~100자로 적어 주세요.",
  body: "내용은 1000자까지 적을 수 있어요.",
  kind: "투표 방식을 골라 주세요.",
  optionCount: "선택지는 2~8개로 적어 주세요.",
  optionLength: "선택지는 하나에 40자까지 적을 수 있어요.",
  optionDup: "같은 선택지가 있어요. 하나를 지우거나 바꿔 주세요.",
  dueFormat: "마감 날짜를 다시 골라 주세요.",
  duePast: "마감은 오늘이나 그 뒤 날짜로 골라 주세요.",
  taskNo: "관련 할 일을 다시 골라 주세요.",
  slack: "슬랙 대화 링크는 https://….slack.com/ 주소만 넣을 수 있어요.",
} as const;
const MSG = DISCUSSION_MSG;

/** 올리기 폼 오류가 어느 칸 때문인가 (그 칸 아래에 보여 주고 포커스를 옮긴다). 모르는 문구는 null */
export function discussionErrorField(
  error: string | undefined,
): "title" | "body" | "kind" | "option" | "due" | "task_no" | "slack_url" | null {
  switch (error) {
    case MSG.title:
      return "title";
    case MSG.body:
      return "body";
    case MSG.kind:
      return "kind";
    case MSG.optionCount:
    case MSG.optionLength:
    case MSG.optionDup:
      return "option";
    case MSG.dueFormat:
    case MSG.duePast:
      return "due";
    case MSG.taskNo:
    case "이 프로젝트에 없는 할 일이에요. 다시 골라 주세요.":
      return "task_no";
    case MSG.slack:
      return "slack_url";
    default:
      return null;
  }
}

/** 글자 수: DB char_length 처럼 코드 포인트로 센다 (이모지 하나 = 1) */
const len = (s: string) => [...s].length;
const SLACK_RE = /^https:\/\/[a-z0-9-]+\.slack\.com\//;
/** 할 일 번호는 9자리까지 (DB 고치기 함수가 ^[0-9]{1,9}$ 만 받는다) */
export const TASK_NO_MAX = 999_999_999;

export type DiscussionInput = {
  title: string;
  body: string;
  kind: DiscussionKind;
  /** 하나 · 여러개만. 의견 · 찬반은 [] (찬반 선택지는 DB 가 만든다) */
  options: string[];
  /** 마감 날짜 YYYY-MM-DD(한국) 또는 null */
  due: string | null;
  taskNo: number | null;
  slackUrl: string | null;
};

/** 올리기 폼에서 받은 값 그대로 (폼 다시 채우기용). 선택지는 option_1, option_2 … (1부터, 받은 순서 · 빈 칸 포함) */
export function discussionFormValues(form: FormData): Record<string, string> {
  const str = (k: string) => {
    const v = form.get(k);
    return typeof v === "string" ? v : "";
  };
  const values: Record<string, string> = {};
  for (const k of ["title", "body", "kind", "due_choice", "due_date", "task_no", "slack_url"]) values[k] = str(k);
  form.getAll("option").forEach((v, i) => (values[`option_${i + 1}`] = typeof v === "string" ? v : ""));
  return values;
}

/**
 * 논의 올리기 폼 → 보낼 값. 규칙 · 문구는 DB(_disc_create)와 같다.
 *
 * 폼 칸 이름:
 *   title       제목
 *   body        내용
 *   kind        의견 | 찬반 | 하나 | 여러개
 *   option      선택지 (같은 이름 여러 칸, FormData.getAll. 빈 칸은 버린다)
 *   due_choice  none | today | tomorrow | 3d | 7d | date (없으면 none)
 *   due_date    due_choice=date 일 때 YYYY-MM-DD
 *   task_no     관련 할 일 번호 (비우면 없음, "#03" · "3" 모두 받는다)
 *   slack_url   슬랙 대화 링크 (비우면 없음)
 *
 * 실패하면 error 와 함께 values 에 받은 값을 그대로 돌려준다(폼 다시 채우기용).
 * 선택지는 values.option_1, option_2 … (1부터, 받은 순서 · 빈 칸 포함)
 *
 * today 는 한국 날짜(테스트용으로 바꿀 수 있다)
 */
export function parseDiscussionForm(
  form: FormData,
  today: string = kstDate(new Date()),
):
  | { ok: true; value: DiscussionInput }
  | { ok: false; error: string; values: Record<string, string> } {
  const rawOptions = form.getAll("option").map((v) => (typeof v === "string" ? v : ""));
  const values = discussionFormValues(form);
  const fail = (error: string) => ({ ok: false as const, error, values });

  const title = values.title.trim();
  if (len(title) < 1 || len(title) > 100) return fail(MSG.title);

  const body = values.body.trim();
  if (len(body) > 1000) return fail(MSG.body);

  const kind = values.kind;
  if (!isKind(kind)) return fail(MSG.kind);

  let options: string[] = [];
  if (kind === "하나" || kind === "여러개") {
    options = rawOptions.map((o) => o.trim()).filter((o) => o !== "");
    if (options.length < 2 || options.length > 8) return fail(MSG.optionCount);
    if (options.some((o) => len(o) > 40)) return fail(MSG.optionLength);
    if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) return fail(MSG.optionDup);
  }

  const choice = values.due_choice || "none";
  if (!(DUE_CHOICES as string[]).includes(choice)) return fail(MSG.dueFormat);
  const due = dueChoice(choice as DueChoice, today, values.due_date.trim());
  if (choice === "date" && due === null) return fail(MSG.dueFormat);
  if (due !== null && due < today) return fail(MSG.duePast);

  let taskNo: number | null = null;
  const t = values.task_no.trim();
  if (t !== "") {
    const m = /^#?(\d{1,9})$/.exec(t);
    const n = m ? Number(m[1]) : NaN;
    if (!Number.isInteger(n) || n < 1 || n > TASK_NO_MAX) return fail(MSG.taskNo);
    taskNo = n;
  }

  const s = values.slack_url.trim();
  const slackUrl = s === "" ? null : s;
  if (slackUrl !== null && (slackUrl.length > 500 || !SLACK_RE.test(slackUrl))) return fail(MSG.slack);

  return { ok: true, value: { title, body, kind, options, due, taskNo, slackUrl } };
}

// ---------- 목록 표시 ----------

export type DueTone = "urgent" | "calm" | "over" | "none";

/**
 * 마감 표시. 마감 시각(그날 23:59:59 한국 시간)이 지났으면 마감 지남,
 * 한국 날짜로 오늘이면 오늘 마감, 그 뒤면 D-n, 없으면 마감 없음
 */
export function dueLabel(dueAt: string | null, now: Date): { text: string; tone: DueTone } {
  const t = dueAt ? Date.parse(dueAt) : NaN;
  if (Number.isNaN(t)) return { text: "마감 없음", tone: "none" };
  if (t <= now.getTime()) return { text: "마감 지남", tone: "over" };
  const days = daysBetween(kstDate(now), kstDate(new Date(t)));
  if (days <= 0) return { text: "오늘 마감", tone: "urgent" };
  return { text: `D-${days}`, tone: "calm" };
}

export type MyState = "투표함" | "댓글 남김" | "투표 안 함" | "-" | "결정됨";

/** 내 상태: 결정됨 > 투표함 > 댓글 남김 > 투표 안 함(투표가 있는 논의) / -(의견만에서 댓글 없음) */
export function myState(
  row: Pick<DiscussionRow, "kind" | "closed_at" | "my_voted" | "my_commented">,
): MyState {
  if (row.closed_at) return "결정됨";
  if (row.my_voted) return "투표함";
  if (row.my_commented) return "댓글 남김";
  return row.kind === "의견" ? "-" : "투표 안 함";
}

const dueMs = (r: DiscussionRow) => {
  const t = r.due_at ? Date.parse(r.due_at) : NaN;
  return Number.isNaN(t) ? Infinity : t;
};

/**
 * 진행 중 탭 목록: 안 닫힌 것만, 이 순서로
 *   1) 마감 지남(결론 필요) 먼저
 *   2) 내가 투표 안 한 것 (의견만은 투표가 없으므로 여기 들지 않는다)
 *   3) 마감 가까운 순 (마감 없음은 뒤)
 *   4) 최근 올린 순 (같으면 번호 큰 것)
 * 받은 배열은 바꾸지 않는다
 */
export function sortOpen(rows: DiscussionRow[]): DiscussionRow[] {
  const needsVote = (r: DiscussionRow) => r.kind !== "의견" && !r.my_voted;
  return rows
    .filter((r) => !r.closed_at)
    .sort(
      (a, b) =>
        Number(b.overdue) - Number(a.overdue) ||
        Number(needsVote(b)) - Number(needsVote(a)) ||
        (dueMs(a) === dueMs(b) ? 0 : dueMs(a) < dueMs(b) ? -1 : 1) ||
        (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0) ||
        b.no - a.no,
    );
}

// ---------- 날짜 · 시각 표시 (한국 시간) ----------

const WEEKDAY = ["일", "월", "화", "수", "목", "금", "토"];
const hm = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** 2026-12-02T… → 12/2 (한국 날짜) */
export function monthDay(iso: string): string {
  const d = kstDate(new Date(iso));
  return `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
}

/** 댓글 · 기록 시각: 오늘 09:41 · 어제 16:20 · 12/1 10:02 · 올해가 아니면 2025/12/1 */
export function stampLabel(iso: string, now: Date): string {
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return "";
  const day = kstDate(t);
  const today = kstDate(now);
  const time = hm.format(t);
  if (day === today) return `오늘 ${time}`;
  if (day === addDays(today, -1)) return `어제 ${time}`;
  const md = `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`;
  return `${day.slice(0, 4) === today.slice(0, 4) ? md : `${day.slice(0, 4)}/${md}`} ${time}`;
}

/** 마감 날짜 YYYY-MM-DD → "12/6(토)" */
export function ymdLabel(ymd: string): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WEEKDAY[d.getUTCDay()]})`;
}

/** 상세의 마감 칸: "12/6(토) 23:59", 없으면 "마감 없음" */
export function dueAtLabel(dueAt: string | null): string {
  if (!dueAt || Number.isNaN(Date.parse(dueAt))) return "마감 없음";
  return `${ymdLabel(kstDate(new Date(dueAt)))} ${hm.format(new Date(dueAt))}`;
}
