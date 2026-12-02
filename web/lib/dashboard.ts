// 대시보드 계산 (순수 함수, 서버 · 클라이언트 · node --test 어디서나 실행)
// 날짜는 모두 한국 시간 기준 YYYY-MM-DD 문자열로 다룬다.
import type { Member, Status, Task, WorkLog } from "./data";
import { displayName } from "./ui.ts";

const TZ = "Asia/Seoul";
const DAY = 86_400_000;

/** 한국 시간 기준 YYYY-MM-DD */
export function kstDate(d: Date | string): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: TZ }).format(new Date(d));
}

export function addDays(ymd: string, days: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);
}

const clock = new Intl.DateTimeFormat("ko-KR", { timeZone: TZ, hour: "numeric", minute: "2-digit" });

/** 기록 시각을 짧게: 오늘 "오후 2:41" · 어제 "어제" · 그 전 "11/16" (한국 시간) */
export function shortTime(iso: string, today: string): string {
  const ymd = kstDate(iso);
  if (ymd === today) return clock.format(new Date(iso));
  if (ymd === addDays(today, -1)) return "어제";
  return `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))}`;
}

/** 그 주 월요일 (한국 달력 기준) */
export function weekStartKst(today: string): string {
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay(); // 0=일
  return addDays(today, -((dow + 6) % 7));
}

const inWeek = (ymd: string, today: string) => {
  const start = weekStartKst(today);
  return ymd >= start && ymd <= addDays(start, 6);
};

const byDue = (a: Task, b: Task) =>
  (a.due_date ?? "9999-12-31").localeCompare(b.due_date ?? "9999-12-31") || a.no - b.no;

/** 내 오늘: 미완료(진행 중 → 할 일, 각각 마감 빠른 순) + 이번 주에 완료한 것 */
export function myToday(tasks: Task[], me: string, today: string): { open: Task[]; doneThisWeek: Task[] } {
  const mine = tasks.filter((t) => t.assignee === me);
  const open = mine
    .filter((t) => t.status !== "완료")
    .sort((a, b) => Number(a.status !== "진행 중") - Number(b.status !== "진행 중") || byDue(a, b));
  const doneThisWeek = mine.filter((t) => t.status === "완료" && t.done_at && inWeek(kstDate(t.done_at), today));
  return { open, doneThisWeek };
}

/** 7일 안 마감인 미완료 할 일 (지난 것 포함, 급한 순) */
export function dueSoon(
  tasks: Task[],
  today: string,
  me?: string,
  limit = 5,
): { items: (Task & { left: number })[]; more: number; total: number; mine: number } {
  const all = tasks
    .filter((t) => t.status !== "완료" && t.due_date && daysBetween(today, t.due_date) <= 7)
    .sort(byDue)
    .map((t) => ({ ...t, left: daysBetween(today, t.due_date!) }));
  return {
    items: all.slice(0, limit),
    more: Math.max(0, all.length - limit),
    total: all.length,
    mine: me ? all.filter((t) => t.assignee === me).length : 0,
  };
}

/** 팀 전체 상태별 개수 · 완료율(소수 1자리) */
export function teamCounts(tasks: Task[]): { total: number; done: number; doing: number; todo: number; pct: number } {
  const total = tasks.length;
  const done = tasks.filter((t) => t.status === "완료").length;
  const doing = tasks.filter((t) => t.status === "진행 중").length;
  return { total, done, doing, todo: total - done - doing, pct: total ? Math.round((done / total) * 1000) / 10 : 0 };
}

// ---------- 팀 할 일: 거르기 · 정렬 ----------

export type TaskFilter = "전체" | Status | "마감 7일";
/** 번호순 = 원래 순서(프로젝트 안 번호 순), 최신순 = 만든 시각 늦은 순 */
export type TaskSort = "번호순" | "최신순";
export const TASK_SORTS: TaskSort[] = ["번호순", "최신순"];

export function matchesTaskFilter(t: Task, f: TaskFilter, today: string): boolean {
  if (f === "전체") return true;
  if (f === "마감 7일") return t.status !== "완료" && !!t.due_date && daysBetween(today, t.due_date) <= 7;
  return t.status === f;
}

const newest = (a: Task, b: Task) =>
  (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0) || b.no - a.no;

/**
 * 담당 거르기. 팀원 아이디는 자유 글자라(@me 같은 아이디도 등록할 수 있다) 아이디 문자열에 특별한 값을 섞지 않고 종류로 나눈다.
 * 드롭다운 값으로는 assigneeValue / parseAssignee 로 바꾼다 (팀원은 "m:<아이디>", 나머지는 "m:" 로 시작하지 않는 고정 값)
 */
export type AssigneeFilter =
  | { kind: "all" }
  | { kind: "me" }
  | { kind: "not-me" }
  | { kind: "none" }
  | { kind: "member"; id: string };
export const ASSIGNEE_ALL: AssigneeFilter = { kind: "all" };

const MEMBER_PREFIX = "m:";

/** 담당 거르기 → 드롭다운 값 */
export function assigneeValue(a: AssigneeFilter): string {
  return a.kind === "member" ? `${MEMBER_PREFIX}${a.id}` : a.kind;
}

/** 드롭다운 값 → 담당 거르기. 모르는 값은 전체 */
export function parseAssignee(v: string): AssigneeFilter {
  if (v.startsWith(MEMBER_PREFIX)) return { kind: "member", id: v.slice(MEMBER_PREFIX.length) };
  if (v === "me" || v === "not-me" || v === "none") return { kind: v };
  return ASSIGNEE_ALL;
}

/** 이 할 일이 담당 거르기에 맞는가. me 를 모르면 나 · 나 제외는 거르지 않는다 */
export function matchesAssignee(t: Task, a: AssigneeFilter, me?: string | null): boolean {
  switch (a.kind) {
    case "all":
      return true;
    case "me":
      return !me || t.assignee === me;
    case "not-me":
      // 나 제외: 담당자 없는 할 일은 남는다
      return !me || t.assignee !== me;
    case "none":
      return !t.assignee;
    case "member":
      return t.assignee === a.id;
  }
}

/**
 * 팀 할 일 표에 보일 목록.
 * - filter: 상태 · 마감 7일
 * - assignee: 담당 (전체 · 나 · 나 제외 · 담당자 없음 · 팀원). me 는 나 · 나 제외를 가릴 때 쓴다
 * - sort: 번호순이면 받은 순서 그대로, 최신순이면 만든 시각 늦은 순(같으면 번호 큰 것 먼저)
 */
export function teamTaskList(
  tasks: Task[],
  {
    today,
    filter = "전체",
    sort = "번호순",
    assignee = ASSIGNEE_ALL,
    me,
  }: { today: string; filter?: TaskFilter; sort?: TaskSort; assignee?: AssigneeFilter; me?: string | null },
): Task[] {
  const list = tasks.filter((t) => matchesTaskFilter(t, filter, today) && matchesAssignee(t, assignee, me));
  return sort === "최신순" ? list.sort(newest) : list;
}

/** 거르기 메뉴 한 줄: 값 + 보이는 이름 */
export type FilterOption = { value: string; label: string };
/** 담당 메뉴 항목. value 는 메뉴 값(assigneeValue) */
export type AssigneeOption = FilterOption;

/**
 * 담당 드롭다운 항목.
 * - special: 전체 · (내가 팀원이면) 나 · 나 제외 · (담당자 없는 할 일이 있으면) 담당자 없음
 * - people: 이 프로젝트에서 할 일을 하나라도 맡은 사람 (나간 · 내보낸 사람 포함, 이름 뒤에 표시). 나는 "나"로 고르므로 뺀다.
 *   이름 가나다순(한국어 정렬), 팀원 목록에 없는 아이디는 아이디를 이름으로 본다
 */
export function assigneeOptions(
  tasks: Task[],
  members: Member[],
  me?: string | null,
): { special: AssigneeOption[]; people: AssigneeOption[] } {
  const opt = (a: AssigneeFilter, label: string): AssigneeOption => ({ value: assigneeValue(a), label });
  const special: AssigneeOption[] = [opt(ASSIGNEE_ALL, "전체")];
  if (me && members.some((m) => m.github_id === me)) {
    special.push(opt({ kind: "me" }, "나"), opt({ kind: "not-me" }, "나 제외"));
  }
  if (tasks.some((t) => !t.assignee)) special.push(opt({ kind: "none" }, "담당자 없음"));

  const ids = new Set(tasks.map((t) => t.assignee).filter((id): id is string => !!id && id !== me));
  const people = [...ids]
    .map((id) => {
      const m = members.find((x) => x.github_id === id);
      return { id, sortName: m?.name ?? id, label: displayName(m, id) };
    })
    .sort((a, b) => a.sortName.localeCompare(b.sortName, "ko") || a.id.localeCompare(b.id))
    .map(({ id, label }) => opt({ kind: "member", id }, label));
  return { special, people };
}

/** 고른 드롭다운 값이 목록에서 사라졌으면(새로 불러온 뒤 그 사람의 할 일이 모두 지워짐 등) 전체로 */
export function resolveAssignee(value: string, options: { special: AssigneeOption[]; people: AssigneeOption[] }): AssigneeFilter {
  return [...options.special, ...options.people].some((o) => o.value === value) ? parseAssignee(value) : ASSIGNEE_ALL;
}

/** 팀 할 일 표가 비었을 때 문구: 거르기(상태 · 마감 7일)와 담당을 함께 말한다 */
export function teamTasksEmpty(
  total: number,
  filter: TaskFilter,
  assignee: AssigneeFilter,
  members: Member[],
): string {
  if (total === 0) return "아직 할 일이 없어요. 내 오늘에서 할 일을 추가해 주세요.";
  const what = filter === "전체" ? "할 일" : `‘${filter}’ 할 일`;
  if (assignee.kind === "all") return `‘${filter}’에 해당하는 할 일이 없어요.`;
  if (assignee.kind === "me") return `나에게 맡겨진 ${what}이 없어요.`;
  if (assignee.kind === "not-me") {
    return filter === "전체" ? "내 것을 빼면 남는 할 일이 없어요." : `‘${filter}’ 중 내 것을 빼면 남는 할 일이 없어요.`;
  }
  if (assignee.kind === "none") return `담당자 없는 ${what}이 없어요.`;
  const id = assignee.id;
  const name = members.find((m) => m.github_id === id)?.name ?? id;
  return `${name} 님에게 맡겨진 ${what}이 없어요.`;
}

// ---------- 최근 기록: 기간 · 팀원 ----------

export type LogPeriod = "전체" | "오늘" | "이번 주" | "이번 달" | "직접 설정";

/** 기록 시각이 기간 안인지 (한국 달력 기준). 직접 설정은 from ~ to (빈 쪽은 열림) */
export function inLogPeriod(loggedAt: string, period: LogPeriod, today: string, from = "", to = ""): boolean {
  if (period === "전체") return true;
  const ymd = kstDate(loggedAt);
  if (period === "오늘") return ymd === today;
  if (period === "이번 주") return ymd >= weekStartKst(today);
  if (period === "이번 달") return ymd.slice(0, 7) === today.slice(0, 7);
  return (!from || ymd >= from) && (!to || ymd <= to);
}

/** 최근 기록에 보일 목록: 기간 + 팀원(없으면 전체). 받은 순서(최근 것부터)를 지킨다 */
export function feedLogs(
  logs: WorkLog[],
  { today, period = "전체", from, to, member }: { today: string; period?: LogPeriod; from?: string; to?: string; member?: string | null },
): WorkLog[] {
  return logs.filter((l) => (!member || l.member === member) && inLogPeriod(l.logged_at, period, today, from, to));
}

/**
 * 팀원별 보기 목록: 불러온 기록이 한 건이라도 있는 사람만 (나간 · 내보낸 사람 포함).
 * 이름 가나다순(한국어 정렬). 팀원 목록에 없는 작성자는 아이디를 이름으로 본다.
 */
export function logAuthors(logs: WorkLog[], members: Member[]): { id: string; member?: Member }[] {
  const ids = new Set(logs.map((l) => l.member));
  const label = (a: { id: string; member?: Member }) => a.member?.name ?? a.id;
  return [...ids]
    .map((id) => ({ id, member: members.find((m) => m.github_id === id) }))
    .sort((a, b) => label(a).localeCompare(label(b), "ko") || a.id.localeCompare(b.id));
}

/** 최근 기록 팀원 메뉴의 "전체" 값 */
export const FEED_ALL = "";

/**
 * 최근 기록 팀원 메뉴 항목 (담당 메뉴와 같은 짜임).
 * - special: 전체 · (내 기록이 있으면) 나
 * - people: 기록이 있는 다른 사람 (나간 · 내보낸 사람 포함, 이름 뒤에 표시). 이름 가나다순(한국어 정렬).
 * value 는 깃허브 아이디 (전체는 FEED_ALL). 아이디는 비어 있지 않으므로 전체와 겹치지 않는다
 */
export function feedMemberOptions(
  logs: WorkLog[],
  members: Member[],
  me?: string | null,
): { special: FilterOption[]; people: FilterOption[] } {
  const authors = logAuthors(logs, members);
  const special: FilterOption[] = [{ value: FEED_ALL, label: "전체" }];
  if (me && authors.some((a) => a.id === me)) special.push({ value: me, label: "나" });
  const people = authors.filter((a) => a.id !== me).map((a) => ({ value: a.id, label: displayName(a.member, a.id) }));
  return { special, people };
}

/** 고른 팀원이 목록에서 사라졌으면(그 사람의 기록이 모두 지워짐 등) 전체로 */
export function resolveFeedMember(value: string, options: { special: FilterOption[]; people: FilterOption[] }): string {
  return [...options.special, ...options.people].some((o) => o.value === value) ? value : FEED_ALL;
}
