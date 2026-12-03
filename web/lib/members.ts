// 팀원 · 초대 · 관리 탭 화면 계산 (순수 함수, 서버 · 클라이언트 · node --test 어디서나 실행)
import { kstDate } from "./dashboard.ts";

/**
 * 초대 링크 코드 모양: 주소에 그대로 쓸 수 있는 글자(영문 · 숫자 · - · _)만, 24~64자.
 * DB 가 만드는 코드는 24바이트를 url-safe base64 로 바꾼 32자다. 모양이 틀리면 DB 에 묻지 않는다
 */
export function isValidInviteCode(code: unknown): code is string {
  return typeof code === "string" && /^[A-Za-z0-9_-]{24,64}$/.test(code);
}

/**
 * 팀원 아이디(members.github_id) 모양. 등록(register_member)과 같은 규칙: 비어 있지 않고 앞뒤 공백이 없다
 * (DB 는 btrim 한 값을 저장하고 빈 값을 막는다 — 그보다 엄격하게 거르지 않는다)
 */
export function isMemberId(s: unknown): s is string {
  return typeof s === "string" && s.length > 0 && s === s.replace(/^ +| +$/g, "");
}

/** 초대 링크 유효 기간(일) */
export const LINK_DAYS = [1, 7, 30] as const;
export type LinkDays = (typeof LINK_DAYS)[number];
export const isLinkDays = (n: unknown): n is LinkDays => (LINK_DAYS as readonly unknown[]).includes(n);

/** 초대 받을 사람 칸의 최대 길이 (이메일 최대 254자) */
export const INVITEE_MAX = 254;

/**
 * 초대 칸 입력 → 보낼 값. 앞뒤 공백을 지우고 소문자로. 문제가 있으면 error 에 화면 문구
 * (`@` 가 있으면 이메일로 보지만, 그 판단은 DB 가 한다 — 여기서는 모양만 본다)
 */
export function normalizeInvitee(raw: unknown): { value: string; error?: string } {
  const value = String(raw ?? "").trim().toLowerCase();
  if (!value) return { value, error: "초대할 깃허브 아이디나 이메일을 적어 주세요." };
  if (value.length > INVITEE_MAX) return { value, error: `${INVITEE_MAX}자까지 적을 수 있어요.` };
  if (/\s/.test(value)) return { value, error: "띄어쓰기 없이 적어 주세요." };
  if (value.includes("@") && !/^[^@]+@[^@]+\.[^@]+$/.test(value)) {
    return { value, error: "이메일 주소를 다시 확인해 주세요. 예: minji@example.com" };
  }
  return { value };
}

/** 팀원별 마지막 기록 시각 (가장 최근 것) */
export function lastLogByMember(logs: { member: string; logged_at: string }[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const l of logs) {
    const prev = out.get(l.member);
    if (!prev || Date.parse(l.logged_at) > Date.parse(prev)) out.set(l.member, l.logged_at);
  }
  return out;
}

/** 날짜 한 줄: 올해면 "11월 17일", 다른 해면 "2025년 11월 17일" (한국 시간) */
export function dateLabel(iso: string, now: Date = new Date()): string {
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return "";
  const d = kstDate(t);
  const md = `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`;
  return d.slice(0, 4) === kstDate(now).slice(0, 4) ? md : `${d.slice(0, 4)}년 ${md}`;
}

/**
 * 초대 링크 만료 문구. 하루 안에 끝나면 시각까지("12월 3일 오후 3:00까지") 보여 주고 soon=true
 */
export function expiryLabel(expiresAt: string, now: Date = new Date()): { text: string; soon: boolean } {
  const t = new Date(expiresAt);
  if (Number.isNaN(t.getTime())) return { text: "", soon: false };
  const left = t.getTime() - now.getTime();
  if (left <= 0) return { text: "만료됨", soon: true };
  const soon = left < 24 * 60 * 60 * 1000;
  if (!soon) return { text: `${dateLabel(expiresAt, now)}까지`, soon };
  const time = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    hour: "numeric",
    minute: "2-digit",
  }).format(t);
  return { text: `${dateLabel(expiresAt, now)} ${time}까지`, soon };
}

/**
 * 내보내기 미리 보기 숫자 (DB 함수 결과를 그대로 믿지 않고 0 이상의 정수로).
 * deleted_votes · deleted_comments(논의 표 · 댓글)는 논의 SQL 적용 전 DB 에는 없으므로 없으면 0
 */
export type RemovalCounts = {
  deletedTasks: number;
  deletedLogs: number;
  unassignedTasks: number;
  deletedVotes: number;
  deletedComments: number;
};
export function toRemovalCounts(raw: unknown): RemovalCounts | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const n = (v: unknown) => {
    const x = Number(v);
    return Number.isFinite(x) && x >= 0 ? Math.floor(x) : null;
  };
  const optional = (k: string) => (k in r ? n(r[k]) : 0);
  const deletedTasks = n(r.deleted_tasks);
  const deletedLogs = n(r.deleted_logs);
  const unassignedTasks = n(r.unassigned_tasks);
  const deletedVotes = optional("deleted_votes");
  const deletedComments = optional("deleted_comments");
  if (
    deletedTasks === null ||
    deletedLogs === null ||
    unassignedTasks === null ||
    deletedVotes === null ||
    deletedComments === null
  ) {
    return null;
  }
  return { deletedTasks, deletedLogs, unassignedTasks, deletedVotes, deletedComments };
}

/** 팀원(관리) 화면 탭. 관리자만 할 일 · 작업 기록 탭이 있다 */
export const MANAGE_TABS = ["members", "tasks", "logs"] as const;
export type ManageTab = (typeof MANAGE_TABS)[number];

/**
 * 주소의 ?tab= → 보여 줄 탭. 모르는 값 · 관리자가 아닌 사람의 tasks/logs 는 members.
 * ?invite=1 (초대 창 열기)은 언제나 팀원 탭에서 열린다
 */
export function manageTab(raw: unknown, isAdmin: boolean, invite = false): ManageTab {
  if (!isAdmin || invite) return "members";
  const v = Array.isArray(raw) ? raw[0] : raw;
  return (MANAGE_TABS as readonly unknown[]).includes(v) ? (v as ManageTab) : "members";
}

/** 탭 → 주소. 팀원 탭은 ?tab 없이 (기본) */
export function manageHref(slug: string, tab: ManageTab): string {
  return tab === "members" ? `/p/${slug}/members` : `/p/${slug}/members?tab=${tab}`;
}
