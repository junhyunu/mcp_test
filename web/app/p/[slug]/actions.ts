"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, STATUS_LIST } from "@/lib/ui";
import { isValidSlug } from "@/lib/slug";
import type { FormState } from "@/app/actions";

// 프로젝트 대시보드의 쓰기. 첫 인자는 항상 slug 이고, 프로젝트 id 는 화면에서 받지 않는다.
// slug → id 는 RLS 가 걸린 select 로 찾으므로 내 프로젝트가 아니면 여기서 멈추고,
// 모든 쓰기에 그 project_id 를 한 번 더 건다.

// RLS: 내 것이거나 그 프로젝트의 관리자일 때만 바뀐다 (0줄이 바뀌면 둘 다 아님 · 이미 지워짐)
const NOT_MINE = "바꿀 수 없는 항목이에요. 내 것이거나 관리자일 때만 바꿀 수 있어요.";
const NO_PROJECT: FormState = { error: "프로젝트가 없거나 내 프로젝트가 아닙니다. 새로고침해 주세요." };
const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const isId = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n > 0;

async function projectScope(slug: string) {
  if (typeof slug !== "string" || !isValidSlug(slug)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").select("id").eq("slug", slug).maybeSingle();
  if (error || !data) return null;
  return { supabase, projectId: data.id as number };
}

const refresh = (slug: string) => revalidatePath(`/p/${slug}`);

// ---------- 할 일 ----------

export async function addTask(slug: string, _: FormState, form: FormData): Promise<FormState> {
  const title = str(form, "title").slice(0, 100);
  const due_date = str(form, "due_date") || null;
  const values = { title, due_date: due_date ?? "" };
  if (!title) return { error: "할 일 제목을 적어 주세요.", values };

  const scope = await projectScope(slug);
  if (!scope) return { ...NO_PROJECT, values };
  const { supabase, projectId } = scope;
  const { data: me } = await supabase.rpc("current_member");
  if (!me) return { error: "프로필을 등록한 뒤 할 일을 추가할 수 있습니다.", values };

  // 번호(no) · 직군은 DB 트리거가 채운다
  const { error } = await supabase.from("tasks").insert({ project_id: projectId, title, due_date, assignee: me });
  if (error) return { error: friendlyError(error), values };
  refresh(slug);
  return { ok: "추가했습니다." };
}

export async function updateTask(
  slug: string,
  id: number,
  patch: { title?: string; due_date?: string | null; status?: string },
): Promise<FormState> {
  if (!isId(id)) return { error: "할 일을 찾지 못했습니다." };
  const clean: Record<string, string | null> = {};
  if (patch.title !== undefined) {
    const t = String(patch.title).trim().slice(0, 100);
    if (!t) return { error: "할 일 제목을 적어 주세요." };
    clean.title = t;
  }
  if (patch.due_date !== undefined) clean.due_date = patch.due_date || null;
  if (patch.status !== undefined) {
    if (!(STATUS_LIST as readonly string[]).includes(patch.status)) return { error: "알 수 없는 상태입니다." };
    clean.status = patch.status;
  }
  if (Object.keys(clean).length === 0) return { ok: "바뀐 내용이 없습니다." };

  const scope = await projectScope(slug);
  if (!scope) return NO_PROJECT;
  const { data, error } = await scope.supabase
    .from("tasks")
    .update(clean)
    .eq("id", id)
    .eq("project_id", scope.projectId)
    .select("id");
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return { error: NOT_MINE };
  refresh(slug);
  return { ok: "바꿨습니다." };
}

export async function deleteTask(slug: string, id: number): Promise<FormState> {
  if (!isId(id)) return { error: "할 일을 찾지 못했습니다." };
  const scope = await projectScope(slug);
  if (!scope) return NO_PROJECT;
  const { data, error } = await scope.supabase
    .from("tasks")
    .delete()
    .eq("id", id)
    .eq("project_id", scope.projectId)
    .select("id");
  if (error) return { error: friendlyError(error) };
  if (!data?.length) {
    return { error: "내 할 일만 지울 수 있습니다. 다른 팀원의 기록이 붙은 할 일은 관리자만 지울 수 있어요." };
  }
  refresh(slug);
  return { ok: "지웠습니다." };
}

// ---------- 작업 기록 ----------

export async function logWork(slug: string, _: FormState, form: FormData): Promise<FormState> {
  const taskId = Number(form.get("task_id"));
  if (!isId(taskId)) return { error: "할 일을 골라 주세요." };
  const note = str(form, "note").slice(0, 200) || null;

  const scope = await projectScope(slug);
  if (!scope) return NO_PROJECT;
  const { supabase, projectId } = scope;
  const { data: me } = await supabase.rpc("current_member");
  if (!me) return { error: "프로필을 등록한 뒤 기록할 수 있습니다." };

  // 할 일이 이 프로젝트 것이 아니면 DB 가 거절한다 (project_id, task_id 외래 키)
  const { error } = await supabase.from("work_logs").insert({ project_id: projectId, task_id: taskId, member: me, note });
  if (error) return { error: `기록하지 못했습니다: ${friendlyError(error)}` };

  // 내 할 일이면 상태도 맞춘다: 체크하면 완료, 아니면 '할 일' → '진행 중'
  const mine = supabase.from("tasks");
  if (form.get("done") === "on") {
    const { data, error: doneError } = await mine
      .update({ status: "완료" })
      .eq("id", taskId)
      .eq("project_id", projectId)
      .eq("assignee", me)
      .select("id");
    refresh(slug);
    if (doneError || !data?.length) {
      return { error: "기록은 남겼지만 완료로 바꾸지 못했습니다. 할 일 표에서 상태를 바꿔 주세요." };
    }
    return { ok: "기록하고 완료로 바꿨습니다." };
  }
  await mine
    .update({ status: "진행 중" })
    .eq("id", taskId)
    .eq("project_id", projectId)
    .eq("assignee", me)
    .eq("status", "할 일");

  refresh(slug);
  return { ok: "기록했습니다." };
}

export async function updateLog(
  slug: string,
  id: number,
  patch: { note?: string | null; task_id?: number },
): Promise<FormState> {
  if (!isId(id)) return { error: "기록을 찾지 못했습니다." };
  const clean: Record<string, number | string | null> = {};
  if (patch.note !== undefined) clean.note = (patch.note == null ? "" : String(patch.note)).trim().slice(0, 200) || null;
  if (patch.task_id !== undefined) {
    if (!isId(patch.task_id)) return { error: "할 일을 골라 주세요." };
    clean.task_id = patch.task_id;
  }
  if (Object.keys(clean).length === 0) return { ok: "바뀐 내용이 없습니다." };

  const scope = await projectScope(slug);
  if (!scope) return NO_PROJECT;
  const { data, error } = await scope.supabase
    .from("work_logs")
    .update(clean)
    .eq("id", id)
    .eq("project_id", scope.projectId)
    .select("id");
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return { error: NOT_MINE };
  refresh(slug);
  return { ok: "바꿨습니다." };
}

export async function deleteLog(slug: string, id: number): Promise<FormState> {
  if (!isId(id)) return { error: "기록을 찾지 못했습니다." };
  const scope = await projectScope(slug);
  if (!scope) return NO_PROJECT;
  const { data, error } = await scope.supabase
    .from("work_logs")
    .delete()
    .eq("id", id)
    .eq("project_id", scope.projectId)
    .select("id");
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return { error: NOT_MINE };
  refresh(slug);
  return { ok: "지웠습니다." };
}
