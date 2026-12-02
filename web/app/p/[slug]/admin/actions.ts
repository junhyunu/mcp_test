"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, STATUS_LIST } from "@/lib/ui";
import { isValidSlug } from "@/lib/slug";
import type { FormState } from "@/app/actions";
import { BAD_DATE, isRealDate } from "@/lib/admin-input";

// 관리 화면(팀원 화면의 할 일 · 작업 기록 탭, 관리자 전용)의 쓰기. 첫 인자는 항상 slug 이고, 프로젝트 id 는 화면에서 받지 않는다.
// adminClient 가 slug → 프로젝트를 RLS 가 걸린 select 로 찾고 is_project_admin 으로 관리자인지 본 뒤,
// 모든 쿼리에 그 project_id 를 건다. DB 정책도 그 프로젝트 관리자만 남의 할 일 · 기록을 바꾸게 한다.

const DENIED: FormState = { error: "관리자만 할 수 있어요. 새로고침해 주세요." };
const MISSING: FormState = { error: "대상을 찾지 못했어요. 새로고침한 뒤 다시 해 주세요." };
const isId = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n > 0;

async function adminClient(slug: string) {
  if (typeof slug !== "string" || !isValidSlug(slug)) return null;
  const supabase = await createClient();
  const { data: p } = await supabase.from("projects").select("id").eq("slug", slug).maybeSingle();
  if (!p) return null;
  const projectId = p.id as number;
  const { data: admin } = await supabase.rpc("is_project_admin", { p_project: projectId });
  return admin === true ? { supabase, projectId } : null;
}
type Scope = NonNullable<Awaited<ReturnType<typeof adminClient>>>;

/** 그 프로젝트의 나가지 않은 팀원인가 (담당자 · 기록한 사람 선택지 검사) */
async function isActiveMember({ supabase, projectId }: Scope, member: string) {
  const { data } = await supabase
    .from("project_members")
    .select("member")
    .eq("project_id", projectId)
    .eq("member", member)
    .is("left_at", null)
    .maybeSingle();
  return Boolean(data);
}

function done(slug: string, ok: string): FormState {
  revalidatePath(`/p/${slug}/members`);
  revalidatePath(`/p/${slug}`);
  revalidatePath("/projects"); // 카드의 진행률 · 내 할 일 수
  return { ok };
}

// ---------- 할 일 ----------

export type TaskInput = { title: string; assignee: string; status: string; due_date: string };

/**
 * id 가 없으면 새로 추가. 담당자는 그 프로젝트의 나가지 않은 팀원만 새로 고를 수 있다.
 * keepAssignee: 이미 그 할 일의 담당자인 (나간) 사람은 그대로 둘 수 있다
 */
export async function adminSaveTask(slug: string, id: number | null, v: TaskInput): Promise<FormState> {
  const title = String(v?.title ?? "").trim().slice(0, 100);
  const assignee = String(v?.assignee ?? "");
  const status = String(v?.status ?? "");
  const due = String(v?.due_date ?? "");
  if (!title) return { error: "할 일 제목을 적어 주세요." };
  if (!(STATUS_LIST as readonly string[]).includes(status)) return { error: "상태를 골라 주세요." };
  if (due && !isRealDate(due)) return { error: BAD_DATE, field: "due_date" };
  if (id !== null && !isId(id)) return MISSING;
  if (id === null && !assignee) return { error: "담당자를 골라 주세요." };

  const scope = await adminClient(slug);
  if (!scope) return DENIED;
  const { supabase, projectId } = scope;

  const row = { title, assignee: assignee || null, status, due_date: due || null };
  if (assignee) {
    let ok = await isActiveMember(scope, assignee);
    if (!ok && id !== null) {
      const { data: cur } = await supabase.from("tasks").select("assignee").eq("id", id).eq("project_id", projectId).maybeSingle();
      ok = cur?.assignee === assignee;
    }
    if (!ok) return { error: "담당자는 이 프로젝트의 팀원 중에서 골라 주세요." };
  }

  // 번호(no) · 직군은 DB 트리거가 채운다
  const q =
    id === null
      ? supabase.from("tasks").insert({ ...row, project_id: projectId }).select("id")
      : supabase.from("tasks").update(row).eq("id", id).eq("project_id", projectId).select("id");
  const { data, error } = await q;
  if (error) {
    const badDate = error.code === "22008" || error.code === "22007";
    return { error: friendlyError(error), field: badDate ? "due_date" : undefined };
  }
  if (!data?.length) return MISSING;
  return done(slug, id === null ? "할 일을 추가했어요." : "저장했어요.");
}

export async function adminDeleteTask(slug: string, id: number): Promise<FormState> {
  if (!isId(id)) return MISSING;
  const scope = await adminClient(slug);
  if (!scope) return DENIED;
  const { data, error } = await scope.supabase
    .from("tasks")
    .delete()
    .eq("id", id)
    .eq("project_id", scope.projectId)
    .select("id");
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return MISSING;
  return done(slug, "할 일을 삭제했어요.");
}

// ---------- 작업 기록 ----------

export type LogInput = { task_id: number; member: string; note: string };

export async function adminSaveLog(slug: string, id: number | null, v: LogInput): Promise<FormState> {
  const taskId = Number(v?.task_id);
  const member = String(v?.member ?? "");
  if (!isId(taskId)) return { error: "할 일을 골라 주세요." };
  if (!member) return { error: "팀원을 골라 주세요." };
  if (id !== null && !isId(id)) return MISSING;
  const note = String(v?.note ?? "").trim().slice(0, 200) || null;

  const scope = await adminClient(slug);
  if (!scope) return DENIED;
  const { supabase, projectId } = scope;

  // 할 일은 이 프로젝트 것만 (DB 도 프로젝트가 다르면 거절한다)
  const { data: task } = await supabase.from("tasks").select("id").eq("id", taskId).eq("project_id", projectId).maybeSingle();
  if (!task) return { error: "이 프로젝트의 할 일 중에서 골라 주세요." };
  let memberOk = await isActiveMember(scope, member);
  if (!memberOk && id !== null) {
    const { data: cur } = await supabase.from("work_logs").select("member").eq("id", id).eq("project_id", projectId).maybeSingle();
    memberOk = cur?.member === member;
  }
  if (!memberOk) return { error: "기록한 사람은 이 프로젝트의 팀원 중에서 골라 주세요." };

  const row = { task_id: taskId, member, note };
  const q =
    id === null
      ? supabase.from("work_logs").insert({ ...row, project_id: projectId }).select("id")
      : supabase.from("work_logs").update(row).eq("id", id).eq("project_id", projectId).select("id");
  const { data, error } = await q;
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return MISSING;
  return done(slug, id === null ? "기록을 추가했어요." : "저장했어요.");
}

export async function adminDeleteLog(slug: string, id: number): Promise<FormState> {
  if (!isId(id)) return MISSING;
  const scope = await adminClient(slug);
  if (!scope) return DENIED;
  const { data, error } = await scope.supabase
    .from("work_logs")
    .delete()
    .eq("id", id)
    .eq("project_id", scope.projectId)
    .select("id");
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return MISSING;
  return done(slug, "기록을 삭제했어요.");
}
