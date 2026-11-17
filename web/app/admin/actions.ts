"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, ROLE_LIST, STATUS_LIST } from "@/lib/ui";
import type { FormState } from "@/app/actions";

// 관리자 전용. 화면에서 한 번 막고, DB 권한 규칙(is_admin)이 다시 막는다

async function adminClient() {
  const supabase = await createClient();
  const { data: admin } = await supabase.rpc("is_admin");
  return admin ? supabase : null;
}

const DENIED: FormState = { error: "관리자만 할 수 있습니다." };
const MISSING: FormState = { error: "대상을 찾지 못했습니다. 새로고침 후 다시 해 주세요." };

function done(): FormState {
  revalidatePath("/", "layout");
  return { ok: "저장했습니다." };
}

// ---------- 팀원 ----------

export async function adminSaveMember(
  original: string | null,
  v: { github_id: string; name: string; role: string },
): Promise<FormState> {
  const row = { github_id: v.github_id.trim(), name: v.name.trim(), role: v.role };
  if (!row.github_id || !row.name) return { error: "깃허브 아이디와 이름을 적어 주세요." };
  if (!(ROLE_LIST as readonly string[]).includes(row.role)) return { error: "직군을 골라 주세요." };
  const supabase = await adminClient();
  if (!supabase) return DENIED;

  const q = original
    ? supabase.from("members").update(row).eq("github_id", original).select("github_id")
    : supabase.from("members").insert(row).select("github_id");
  const { data, error } = await q;
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return MISSING;
  return done();
}

export async function adminDeleteMember(github_id: string): Promise<FormState> {
  const supabase = await adminClient();
  if (!supabase) return DENIED;
  const { data, error } = await supabase.from("members").delete().eq("github_id", github_id).select("github_id");
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return MISSING;
  return done();
}

// ---------- 할 일 ----------

export async function adminSaveTask(
  id: number | null,
  v: { title: string; assignee: string; status: string; due_date: string },
): Promise<FormState> {
  const row = { title: v.title.trim(), assignee: v.assignee, status: v.status, due_date: v.due_date || null };
  if (!row.title) return { error: "할 일 제목을 적어 주세요." };
  if (!row.assignee) return { error: "담당자를 골라 주세요." };
  if (!(STATUS_LIST as readonly string[]).includes(row.status)) return { error: "상태를 골라 주세요." };
  const supabase = await adminClient();
  if (!supabase) return DENIED;

  const q = id
    ? supabase.from("tasks").update(row).eq("id", id).select("id")
    : supabase.from("tasks").insert(row).select("id");
  const { data, error } = await q;
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return MISSING;
  return done();
}

export async function adminDeleteTask(id: number): Promise<FormState> {
  const supabase = await adminClient();
  if (!supabase) return DENIED;
  const { data, error } = await supabase.from("tasks").delete().eq("id", id).select("id");
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return MISSING;
  return done();
}

// ---------- 작업 기록 ----------

export async function adminSaveLog(
  id: number | null,
  v: { task_id: number; member: string; hours: number; note: string },
): Promise<FormState> {
  if (!Number.isInteger(v.task_id) || v.task_id <= 0) return { error: "할 일을 골라 주세요." };
  if (!v.member) return { error: "팀원을 골라 주세요." };
  if (!(v.hours > 0 && v.hours <= 24)) return { error: "작업 시간은 0보다 크고 24 이하로 적어 주세요." };
  const row = {
    task_id: v.task_id,
    member: v.member,
    hours: Math.round(v.hours * 10) / 10,
    note: v.note.trim().slice(0, 200) || null,
  };
  const supabase = await adminClient();
  if (!supabase) return DENIED;

  const q = id
    ? supabase.from("work_logs").update(row).eq("id", id).select("id")
    : supabase.from("work_logs").insert(row).select("id");
  const { data, error } = await q;
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return MISSING;
  return done();
}

export async function adminDeleteLog(id: number): Promise<FormState> {
  const supabase = await adminClient();
  if (!supabase) return DENIED;
  const { data, error } = await supabase.from("work_logs").delete().eq("id", id).select("id");
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return MISSING;
  return done();
}
