"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, ROLE_LIST } from "@/lib/ui";
import { loginPath, safeNext } from "@/lib/next-path";

/**
 * values: 실패했을 때 입력값을 돌려줘서, React 가 폼을 비워도 그 값으로 다시 채운다
 * field: 오류가 특정 칸 때문이면 그 칸 이름 (폼이 그 칸 바로 아래에 오류를 보여 준다)
 */
export type FormState = { error?: string; ok?: string; field?: string; values?: Record<string, string> } | undefined;

const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

/** 이 요청이 들어온 사이트 주소 (메일 · 구글 로그인 뒤 돌아올 곳을 만들 때). 서버 액션은 브라우저가 Origin 을 보낸다 */
async function requestOrigin(): Promise<string> {
  const h = await headers();
  const origin = h.get("origin");
  // 일부 브라우저 · 리디렉션은 Origin 을 글자 그대로 "null" 로 보낸다 → 없는 것으로 본다
  if (origin && origin !== "null") return origin;
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const local = /^(localhost|127.0.0.1|[::1])(:d+)?$/.test(host);
  const proto = h.get("x-forwarded-proto") ?? (local ? "http" : "https");
  return `${proto}://${host}`;
}

/** /auth/callback 주소. next 는 safeNext 를 거친 값, flow 는 실패했을 때 어떤 문구를 보일지 */
function callbackUrl(origin: string, next: string, flow: "signup" | "oauth"): string {
  const qs = new URLSearchParams({ next: safeNext(next), flow });
  return `${origin}/auth/callback?${qs}`;
}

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

  // 메일의 확인 링크를 누른 뒤에도 가려던 곳(next)으로 돌아오게 콜백에 실어 보낸다
  const next = safeNext(str(form, "next"));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: str(form, "email"),
    password,
    options: { emailRedirectTo: callbackUrl(await requestOrigin(), next, "signup") },
  });
  if (error) return { error: `가입하지 못했습니다: ${error.message}` };
  if (data.session) redirect(next);
  return { ok: "확인 메일을 보냈습니다. 메일의 링크를 누르면 로그인됩니다." };
}

/** 구글 설정이 켜져 있는가. 꺼져 있으면 Supabase 가 JSON 오류 화면을 보여 주므로 미리 확인한다. 확인 못 하면 일단 보낸다 */
async function googleEnabled(): Promise<boolean> {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! },
      signal: AbortSignal.timeout(3000),
      cache: "no-store",
    });
    if (!res.ok) return true;
    const body = (await res.json()) as { external?: Record<string, boolean> };
    return body.external?.google !== false;
  } catch {
    return true;
  }
}

/**
 * 구글로 계속하기: Supabase 가 만든 구글 로그인 주소로 보낸다 (PKCE — 확인용 값은 쿠키에 저장됨).
 * 구글에서 돌아오면 /auth/callback 이 세션으로 바꾸고 next 로 보낸다. 같은 확인된 이메일 계정이면 Supabase 가 자동으로 이어 준다
 */
export async function signInWithGoogle(form: FormData): Promise<never> {
  const next = safeNext(str(form, "next"));
  const failed = loginPath(next, { error: "oauth" });
  if (!(await googleEnabled())) redirect(failed);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callbackUrl(await requestOrigin(), next, "oauth") },
  });
  if (error || !data.url) redirect(failed);
  redirect(data.url);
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
  if (!github_id) return { error: "깃허브 아이디를 적어 주세요.", field: "github_id", values };
  if (!name) return { error: "이름을 적어 주세요.", field: "name", values };
  if (!(ROLE_LIST as readonly string[]).includes(role)) return { error: "기본 직군을 골라 주세요.", field: "role", values };

  const supabase = await createClient();
  const { error } = await supabase.rpc("register_member", { p_github_id: github_id, p_name: name, p_role: role });
  if (error) {
    const message = friendlyError(error);
    return { error: message, field: message.includes("아이디") ? "github_id" : undefined, values };
  }
  revalidatePath("/", "layout");
  // 등록 전에 가려던 곳(next=)으로. 우리 사이트 안 경로만
  redirect(safeNext(str(form, "next")));
}

