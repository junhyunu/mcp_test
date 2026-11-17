import "server-only";
import { createClient } from "@/lib/supabase/server";

export type Role = "개발" | "디자인" | "PO" | "마케팅";
export type Status = "할 일" | "진행 중" | "완료";

export const ROLES: Role[] = ["개발", "디자인", "PO", "마케팅"];
export const STATUSES: Status[] = ["할 일", "진행 중", "완료"];

export type Member = {
  github_id: string;
  name: string;
  role: Role;
  claimed: boolean;
  is_admin: boolean;
  /** 팀을 떠난 사람 (데이터는 남음) */
  left: boolean;
};
export type Task = {
  id: number;
  title: string;
  role: Role;
  assignee: string | null;
  status: Status;
  due_date: string | null;
};
export type WorkLog = {
  id: number;
  task_id: number;
  member: string;
  hours: number;
  note: string | null;
  logged_at: string;
};

export type Viewer =
  | { kind: "guest" }
  | { kind: "unlinked"; email: string }
  | { kind: "member"; email: string; member: string; admin: boolean };

const TZ = "Asia/Seoul";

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
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export async function loadDashboard() {
  const supabase = await createClient();

  const [membersRes, tasksRes, logsRes, userRes] = await Promise.all([
    supabase.from("members").select("github_id,name,role,user_id,is_admin,left_at").order("role"),
    supabase.from("tasks").select("id,title,role,assignee,status,due_date").order("id"),
    supabase.from("work_logs").select("id,task_id,member,hours,note,logged_at").order("logged_at", { ascending: false }),
    supabase.auth.getUser(),
  ]);

  const error = membersRes.error ?? tasksRes.error ?? logsRes.error;
  if (error) throw new Error(`데이터를 불러오지 못했습니다: ${error.message}`);

  const user = userRes.data.user;
  const rawMembers = membersRes.data ?? [];
  const mine = user ? rawMembers.find((m) => m.user_id === user.id) : undefined;

  const viewer: Viewer = !user
    ? { kind: "guest" }
    : mine
      ? { kind: "member", email: user.email ?? "", member: mine.github_id, admin: Boolean(mine.is_admin) }
      : { kind: "unlinked", email: user.email ?? "" };

  // user_id 는 화면에 내보내지 않고, 연결 여부만 남긴다
  const members: Member[] = rawMembers.map((m) => ({
    github_id: m.github_id,
    name: m.name,
    role: m.role as Role,
    claimed: m.user_id !== null,
    is_admin: Boolean(m.is_admin),
    left: m.left_at !== null,
  }));

  return {
    members,
    tasks: (tasksRes.data ?? []) as Task[],
    logs: ((logsRes.data ?? []) as WorkLog[]).map((l) => ({ ...l, hours: Number(l.hours) })),
    viewer,
    today: kstDate(new Date()),
  };
}

export type ApiKey = {
  id: number;
  label: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
};

/** 내 Claude 연결 키 목록 (RLS 로 본인 것만 보임). 원문은 DB 에 없다 */
export async function loadKeys(): Promise<ApiKey[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("api_keys")
    .select("id,label,created_at,last_used_at,revoked_at")
    .order("created_at", { ascending: false });
  if (error) throw new Error(`키 목록을 불러오지 못했습니다: ${error.message}`);
  return (data ?? []) as ApiKey[];
}

