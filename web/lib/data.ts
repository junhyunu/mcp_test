import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { isValidSlug } from "@/lib/slug";
import type { DiscussionDetail, DiscussionRow, PendingDiscussion } from "@/lib/discussions";

export type Role = "개발" | "디자인" | "PO" | "마케팅";
export type Status = "할 일" | "진행 중" | "완료";

export const ROLES: Role[] = ["개발", "디자인", "PO", "마케팅"];
export const STATUSES: Status[] = ["할 일", "진행 중", "완료"];

/** 프로젝트 팀원 한 사람 (project_members + 계정 이름) */
export type Member = {
  github_id: string;
  name: string;
  /** 이 프로젝트에서의 직군 */
  role: Role;
  is_admin: boolean;
  /** 프로젝트를 나간 사람 (데이터는 남음) */
  left: boolean;
  /** 관리자가 내보낸 사람 */
  removed: boolean;
  joined_at: string;
};
export type Task = {
  /** 내부 키. 화면에 번호로 쓰지 않는다 */
  id: number;
  /** 프로젝트 안 번호 (#04) */
  no: number;
  title: string;
  role: Role;
  assignee: string | null;
  status: Status;
  due_date: string | null;
  /** 완료로 바뀐 시각 (DB 트리거가 기록) */
  done_at: string | null;
  /** 만든 시각 (최신순 정렬) */
  created_at: string;
};
export type WorkLog = {
  id: number;
  task_id: number;
  member: string;
  note: string | null;
  logged_at: string;
};

export type Viewer =
  | { kind: "guest" }
  | { kind: "unlinked"; email: string; suggestedName: string }
  | { kind: "member"; email: string; member: string; name: string; role: Role };

export type ProjectRef = { slug: string; name: string; isAdmin: boolean };
export type ProjectCard = ProjectRef & {
  role: Role;
  memberCount: number;
  total: number;
  done: number;
  /** 진행 중 할 일 수 */
  doing: number;
  myOpen: number;
  myDue7: number;
  lastLogAt: string | null;
};
export type Project = { id: number; slug: string; name: string; description: string | null; me: Member };

export { kstDate, addDays, daysBetween } from "./dashboard";
import { kstDate } from "./dashboard";

/** 지금 보는 사람: 로그인 안 함 · 로그인했지만 프로필 없음 · 프로필 있음. 한 요청 안에서는 한 번만 읽는다 */
export const loadViewer = cache(async (): Promise<Viewer> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { kind: "guest" };

  const { data, error } = await supabase
    .from("members")
    .select("github_id,name,role")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) throw new Error(`내 정보를 불러오지 못했습니다: ${error.message}`);

  const email = user.email ?? "";
  if (!data) {
    // 등록 폼 이름 칸에 미리 채울 값일 뿐 (구글 계정 이름). user_metadata 는 본인이 바꿀 수 있으므로 권한 판단에 쓰지 않는다
    const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
    const fromMeta = [meta.full_name, meta.name].find((v): v is string => typeof v === "string" && v.trim() !== "");
    return { kind: "unlinked", email, suggestedName: (fromMeta ?? "").trim().slice(0, 20) };
  }
  return { kind: "member", email, member: data.github_id, name: data.name, role: data.role as Role };
});

type ProjectRow = {
  slug: string;
  name: string;
  role: string;
  is_admin: boolean;
  member_count: number;
  total: number;
  done: number;
  doing: number;
  my_open: number;
  my_due7: number;
  last_log_at: string | null;
};

/** 내 프로젝트 목록 (내가 가장 최근에 기록한 순). 팀원이 아니면 빈 목록 */
export const loadProjects = cache(async (): Promise<ProjectCard[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_projects");
  if (error) throw new Error(`프로젝트 목록을 불러오지 못했습니다: ${error.message}`);
  return ((data ?? []) as ProjectRow[]).map((p) => ({
    slug: p.slug,
    name: p.name,
    isAdmin: Boolean(p.is_admin),
    role: p.role as Role,
    memberCount: Number(p.member_count ?? 0),
    total: Number(p.total ?? 0),
    done: Number(p.done ?? 0),
    doing: Number(p.doing ?? 0),
    myOpen: Number(p.my_open ?? 0),
    myDue7: Number(p.my_due7 ?? 0),
    lastLogAt: p.last_log_at ?? null,
  }));
});

/** 나에게 온 대기 중인 초대 (최근 것부터) */
/** memberCount: 그 프로젝트의 팀원 수. 옛 my_invitations() 처럼 칸이 없으면 null (화면은 숫자를 숨긴다) */
export type Invitation = { id: number; projectName: string; invitedBy: string; createdAt: string; memberCount: number | null };

type InvitationRow = { id: number; project_name: string; invited_by_name: string; created_at: string; member_count?: number | null };

/** 받은 초대. invitations 표는 칸 단위 권한이라 직접 읽지 않고 my_invitations() 로만 */
export const loadInvitations = cache(async (): Promise<Invitation[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_invitations");
  if (error) throw new Error(`받은 초대를 불러오지 못했습니다: ${error.message}`);
  return ((data ?? []) as InvitationRow[]).map((i) => ({
    id: Number(i.id),
    projectName: i.project_name,
    invitedBy: i.invited_by_name,
    createdAt: i.created_at,
    memberCount: i.member_count == null ? null : Number(i.member_count),
  }));
});

type MemberRow = {
  member: string;
  role: string;
  is_admin: boolean;
  joined_at: string;
  left_at: string | null;
  removed: boolean;
  members: { name: string } | { name: string }[] | null;
};

/**
 * 한 프로젝트의 대시보드 데이터. 내가 그 프로젝트의 (나가지 않은) 팀원이 아니면 null.
 * 없는 프로젝트와 내 프로젝트가 아닌 것을 구분하지 않는다 (RLS 가 둘 다 안 보이게 한다).
 */
export const loadProject = cache(async (slug: string) => {
  if (!isValidSlug(slug)) return null;
  const viewer = await loadViewer();
  if (viewer.kind !== "member") return null;

  const supabase = await createClient();
  const { data: p, error: pError } = await supabase
    .from("projects")
    .select("id,slug,name,description")
    .eq("slug", slug)
    .maybeSingle();
  if (pError) throw new Error(`프로젝트를 불러오지 못했습니다: ${pError.message}`);
  if (!p) return null;

  // RLS 가 막아 주지만, 쿼리에도 프로젝트를 건다
  const [membersRes, tasksRes, logsRes] = await Promise.all([
    supabase
      .from("project_members")
      .select("member,role,is_admin,joined_at,left_at,removed,members(name)")
      .eq("project_id", p.id)
      .order("joined_at"),
    supabase
      .from("tasks")
      .select("id,no,title,role,assignee,status,due_date,done_at,created_at")
      .eq("project_id", p.id)
      .order("no"),
    supabase
      .from("work_logs")
      .select("id,task_id,member,note,logged_at")
      .eq("project_id", p.id)
      .order("logged_at", { ascending: false }),
  ]);
  const error = membersRes.error ?? tasksRes.error ?? logsRes.error;
  if (error) throw new Error(`데이터를 불러오지 못했습니다: ${error.message}`);

  const members: Member[] = ((membersRes.data ?? []) as unknown as MemberRow[]).map((m) => {
    const account = Array.isArray(m.members) ? m.members[0] : m.members;
    return {
      github_id: m.member,
      name: account?.name ?? m.member,
      role: m.role as Role,
      is_admin: Boolean(m.is_admin),
      left: m.left_at !== null,
      removed: Boolean(m.removed),
      joined_at: m.joined_at,
    };
  });

  const me = members.find((m) => m.github_id === viewer.member && !m.left);
  if (!me) return null;

  const project: Project = { id: p.id as number, slug: p.slug, name: p.name, description: p.description ?? null, me };
  return {
    project,
    members,
    tasks: (tasksRes.data ?? []) as Task[],
    logs: (logsRes.data ?? []) as WorkLog[],
    today: kstDate(new Date()),
  };
});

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

/** 관리자 화면용: 지금 살아 있는 초대 링크 · 대기 중인 지정 초대 */
export type AdminInvites = {
  link: { code: string; expiresAt: string; uses: number } | null;
  invitations: { id: number; invitee: string; kind: "github" | "email"; createdAt: string }[];
};

/**
 * 관리자만 부른다 (RLS 도 관리자에게만 보여 준다).
 * invitations 는 칸 단위 권한이라 허락된 칸만 고른다 (invitee_user 는 읽지 않는다 — select('*') 금지)
 */
export async function loadAdminInvites(projectId: number): Promise<AdminInvites> {
  const supabase = await createClient();
  const [linkRes, invRes] = await Promise.all([
    supabase
      .from("invite_links")
      .select("code,expires_at,uses")
      .eq("project_id", projectId)
      .is("revoked_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("invitations")
      .select("id,invitee,invitee_kind,created_at")
      .eq("project_id", projectId)
      .eq("status", "대기")
      .order("created_at", { ascending: false }),
  ]);
  const error = linkRes.error ?? invRes.error;
  if (error) throw new Error(`초대 정보를 불러오지 못했습니다: ${error.message}`);
  const l = linkRes.data;
  return {
    link: l ? { code: l.code as string, expiresAt: l.expires_at as string, uses: Number(l.uses ?? 0) } : null,
    invitations: (invRes.data ?? []).map((i) => ({
      id: Number(i.id),
      invitee: String(i.invitee),
      kind: i.invitee_kind === "email" ? "email" : "github",
      createdAt: String(i.created_at),
    })),
  };
}

// ---------- 논의 ----------
// 모두 slug 를 받는 DB 함수가 팀원인지 확인한다 (팀원이 아니면 오류). 화면은 requireProject 로 먼저 거른다

/** 프로젝트의 논의 목록 (최근 올린 순. 진행 중 · 결정됨 나누기와 정렬은 화면이 한다) */
export const loadDiscussions = cache(async (slug: string): Promise<DiscussionRow[]> => {
  if (!isValidSlug(slug)) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("project_discussions", { p_project: slug });
  if (error) throw new Error(`논의 목록을 불러오지 못했습니다: ${error.message}`);
  return (data ?? []) as DiscussionRow[];
});

/** 논의 하나 (선택지 · 표 · 댓글 포함). 없는 번호면 null */
export const loadDiscussion = cache(async (slug: string, no: number): Promise<DiscussionDetail | null> => {
  if (!isValidSlug(slug) || !Number.isInteger(no) || no < 1 || no > 2_147_483_647) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("discussion_detail", { p_project: slug, p_no: no });
  if (error) throw new Error(`논의를 불러오지 못했습니다: ${error.message}`);
  return (data ?? null) as DiscussionDetail | null;
});

/**
 * 내가 아직 투표하지 않은 진행 중 논의 (상단 배지 · 대시보드 카드).
 * 실패하면 빈 목록 — 배지 때문에 화면 전체가 깨지지 않게
 */
export const loadPendingDiscussions = cache(async (slug: string): Promise<PendingDiscussion[]> => {
  if (!isValidSlug(slug)) return [];
  // createClient(cookies) 는 try 로 감싸지 않는다 (Next 의 동적 렌더링 신호를 삼키지 않게). rpc 는 오류를 던지지 않고 돌려준다
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_pending_discussions", { p_project: slug });
  if (error) {
    console.error("my_pending_discussions 실패", error.code);
    return [];
  }
  return Array.isArray(data) ? (data as PendingDiscussion[]) : [];
});
