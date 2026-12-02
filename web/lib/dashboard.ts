// 대시보드 계산 (순수 함수, 서버 · 클라이언트 · node --test 어디서나 실행)
// 날짜는 모두 한국 시간 기준 YYYY-MM-DD 문자열로 다룬다.
import type { Member, Status, Task, WorkLog } from "./data";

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
 * 팀 할 일 표에 보일 목록.
 * - filter: 상태 · 마감 7일
 * - excludeMe: 이 팀원이 담당인 것을 뺀다 (담당자 없는 할 일은 남는다)
 * - sort: 번호순이면 받은 순서 그대로, 최신순이면 만든 시각 늦은 순(같으면 번호 큰 것 먼저)
 */
export function teamTaskList(
  tasks: Task[],
  { today, filter = "전체", sort = "번호순", excludeMe }: { today: string; filter?: TaskFilter; sort?: TaskSort; excludeMe?: string | null },
): Task[] {
  const list = tasks.filter((t) => matchesTaskFilter(t, filter, today) && !(excludeMe && t.assignee === excludeMe));
  return sort === "최신순" ? list.sort(newest) : list;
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
