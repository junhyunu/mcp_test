"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, ROLE_LIST } from "@/lib/ui";
import { safeNext } from "@/lib/next-path";

/** values: 실패했을 때 입력값을 돌려줘서, React 가 폼을 비워도 그 값으로 다시 채운다 */
export type FormState = { error?: string; ok?: string; values?: Record<string, string> } | undefined;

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
  // 로그인 전에 가려던 곳(next=)으로 돌아간다. 우리 사이트 안 경로만
  redirect(safeNext(String(form.get("next") ?? "")));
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
  if (data.session) redirect(safeNext(String(form.get("next") ?? "")));
  return { ok: "확인 메일을 보냈습니다. 메일의 링크를 누르면 로그인됩니다." };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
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

