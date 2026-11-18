"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, ROLE_LIST, STATUS_LIST } from "@/lib/ui";

/** values: 실패했을 때 입력값을 돌려줘서, React 가 폼을 비워도 그 값으로 다시 채운다 */
export type FormState = { error?: string; ok?: string; values?: Record<string, string> } | undefined;

const NOT_MINE = "내 것만 바꿀 수 있습니다.";
const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

// ---------- 로그인 · 가입 · 로그아웃 ----------

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: str(form, "email"),
    password: String(form.get("password") ?? ""),
  });
  if (error) {
    return {
      error:
        error.code === "email_not_confirmed"
          ? "메일함에서 가입 확인 링크를 먼저 눌러 주세요."
          : "이메일 또는 비밀번호가 맞지 않습니다.",
    };
  }
  redirect("/");
}

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const password = String(form.get("password") ?? "");
  if (password.length < 6) return { error: "비밀번호는 6자 이상이어야 합니다." };

  const origin = (await headers()).get("origin") ?? "";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: str(form, "email"),
    password,
    options: { emailRedirectTo: `${origin}/auth/callback` },
  });
  if (error) return { error: `가입하지 못했습니다: ${error.message}` };
  if (data.session) redirect("/");
  return { ok: "확인 메일을 보냈습니다. 메일의 링크를 누르면 로그인됩니다." };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

// ---------- 내 정보 등록 ----------

export async function registerMember(_: FormState, form: FormData): Promise<FormState> {
  const github_id = str(form, "github_id");
  const name = str(form, "name");
  const role = str(form, "role");
  const values = { github_id, name, role };
  if (!github_id || !name) return { error: "깃허브 아이디와 이름을 적어 주세요.", values };
  if (!(ROLE_LIST as readonly string[]).includes(role)) return { error: "직군을 골라 주세요.", values };

  const supabase = await createClient();
  const { error } = await supabase.rpc("register_member", { p_github_id: github_id, p_name: name, p_role: role });
  if (error) return { error: friendlyError(error), values };
  revalidatePath("/", "layout");
  return { ok: "등록했습니다." };
}

// ---------- 할 일 ----------

export async function addTask(_: FormState, form: FormData): Promise<FormState> {
  const title = str(form, "title").slice(0, 100);
  const due_date = str(form, "due_date") || null;
  const values = { title, due_date: due_date ?? "" };
  if (!title) return { error: "할 일 제목을 적어 주세요.", values };

  const supabase = await createClient();
  const { data: me } = await supabase.rpc("current_member");
  if (!me) return { error: "팀원으로 등록한 뒤 할 일을 추가할 수 있습니다.", values };

  // 직군은 DB 트리거가 담당자 직군으로 채운다
  const { error } = await supabase.from("tasks").insert({ title, due_date, assignee: me });
  if (error) return { error: friendlyError(error), values };
  revalidatePath("/");
  return { ok: "추가했습니다." };
}

export async function updateTask(
  id: number,
  patch: { title?: string; due_date?: string | null; status?: string },
): Promise<FormState> {
  const clean: Record<string, string | null> = {};
  if (patch.title !== undefined) {
    const t = patch.title.trim().slice(0, 100);
    if (!t) return { error: "할 일 제목을 적어 주세요." };
    clean.title = t;
  }
  if (patch.due_date !== undefined) clean.due_date = patch.due_date || null;
  if (patch.status !== undefined) {
    if (!(STATUS_LIST as readonly string[]).includes(patch.status)) return { error: "알 수 없는 상태입니다." };
    clean.status = patch.status;
  }
  if (Object.keys(clean).length === 0) return { ok: "바뀐 내용이 없습니다." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("tasks").update(clean).eq("id", id).select("id");
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return { error: NOT_MINE };
  revalidatePath("/");
  return { ok: "바꿨습니다." };
}

export async function deleteTask(id: number): Promise<FormState> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("tasks").delete().eq("id", id).select("id");
  if (error) return { error: friendlyError(error) };
  if (!data?.length) {
    return { error: "내 할 일만 지울 수 있습니다. 다른 팀원의 기록이 붙은 할 일은 관리자만 지울 수 있어요." };
  }
  revalidatePath("/");
  return { ok: "지웠습니다." };
}

// ---------- 작업 기록 ----------

export async function logWork(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await createClient();
  const { data: me } = await supabase.rpc("current_member");
  if (!me) return { error: "팀원으로 등록한 뒤 기록할 수 있습니다." };

  const taskId = Number(form.get("task_id"));
  if (!Number.isInteger(taskId) || taskId <= 0) return { error: "할 일을 골라 주세요." };

  const note = str(form, "note").slice(0, 200) || null;
  const { error } = await supabase
    .from("work_logs")
    .insert({ task_id: taskId, member: me, note });
  if (error) return { error: `기록하지 못했습니다: ${friendlyError(error)}` };

  // 내 할 일이면 상태도 맞춘다: 체크하면 완료, 아니면 '할 일' → '진행 중'
  const markDone = form.get("done") === "on";
  if (markDone) {
    const { data, error: doneError } = await supabase
      .from("tasks")
      .update({ status: "완료" })
      .eq("id", taskId)
      .eq("assignee", me)
      .select("id");
    revalidatePath("/");
    if (doneError || !data?.length) {
      return { error: "기록은 남겼지만 완료로 바꾸지 못했습니다. 할 일 표에서 상태를 바꿔 주세요." };
    }
    return { ok: "기록하고 완료로 바꿨습니다." };
  }
  await supabase.from("tasks").update({ status: "진행 중" }).eq("id", taskId).eq("assignee", me).eq("status", "할 일");

  revalidatePath("/");
  return { ok: "기록했습니다." };
}

export async function updateLog(
  id: number,
  patch: { note?: string | null; task_id?: number },
): Promise<FormState> {
  const clean: Record<string, number | string | null> = {};
  if (patch.note !== undefined) clean.note = patch.note?.trim().slice(0, 200) || null;
  if (patch.task_id !== undefined) clean.task_id = patch.task_id;
  if (Object.keys(clean).length === 0) return { ok: "바뀐 내용이 없습니다." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("work_logs").update(clean).eq("id", id).select("id");
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return { error: NOT_MINE };
  revalidatePath("/");
  return { ok: "바꿨습니다." };
}

export async function deleteLog(id: number): Promise<FormState> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("work_logs").delete().eq("id", id).select("id");
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return { error: NOT_MINE };
  revalidatePath("/");
  return { ok: "지웠습니다." };
}
