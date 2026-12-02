// 대시보드 계산 (순수 함수, 서버 · 클라이언트 · node --test 어디서나 실행)
// 날짜는 모두 한국 시간 기준 YYYY-MM-DD 문자열로 다룬다.
import type { Task } from "./data";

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
