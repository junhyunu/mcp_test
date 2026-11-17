"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type FormState = { error?: string; ok?: string } | undefined;

const STATUSES = ["할 일", "진행 중", "완료"];

// ---------- 로그인 · 가입 · 로그아웃 ----------

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(form.get("email") ?? "").trim(),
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
    email: String(form.get("email") ?? "").trim(),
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

// ---------- 팀원 연결 ----------

export async function claimMember(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("claim_member", {
    p_github_id: String(form.get("github_id") ?? ""),
  });
  if (error) return { error: error.message };
  revalidatePath("/");
  return { ok: "연결했습니다." };
}

// ---------- 작업 기록 · 상태 변경 ----------

export async function logWork(_: FormState, form: FormData): Promise<FormState> {
  const supabase = await createClient();
  const { data: me } = await supabase.rpc("current_member");
  if (!me) return { error: "팀원과 연결된 계정만 기록할 수 있습니다." };

  const taskId = Number(form.get("task_id"));
  const hours = Number(form.get("hours"));
  if (!Number.isInteger(taskId) || taskId <= 0) return { error: "할 일을 골라 주세요." };
  if (!(hours > 0 && hours <= 24)) return { error: "작업 시간은 0보다 크고 24 이하로 적어 주세요." };

  const note = String(form.get("note") ?? "").trim().slice(0, 200) || null;
  const { error } = await supabase
    .from("work_logs")
    .insert({ task_id: taskId, member: me, hours: Math.round(hours * 10) / 10, note });
  if (error) return { error: `기록하지 못했습니다: ${error.message}` };

  revalidatePath("/");
  return { ok: `${hours}시간을 기록했습니다.` };
}

export async function updateStatus(taskId: number, status: string): Promise<FormState> {
  if (!STATUSES.includes(status)) return { error: "알 수 없는 상태입니다." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("tasks").update({ status }).eq("id", taskId).select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "팀원과 연결된 계정만 상태를 바꿀 수 있습니다." };
  revalidatePath("/");
  return { ok: "바꿨습니다." };
}
