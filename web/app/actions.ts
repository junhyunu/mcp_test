"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { dbMessage, friendlyError, ROLE_LIST } from "@/lib/ui";
import { loginPath, safeNext } from "@/lib/next-path";
import { originFrom } from "@/lib/origin";
import {
  afterPasswordReset,
  callbackUrl,
  confirmError,
  CONFIRM_RESENT,
  forgotPath,
  isRateLimited,
  isRequestRateLimited,
  mailResult,
  passwordError,
  RATE_LIMIT_MESSAGE,
  recoveryCallbackUrl,
  RESET_SENT,
  resetPasswordPath,
  SIGNUP_SENT,
  updatePasswordError,
} from "@/lib/auth-form";

/**
 * values: 실패했을 때 입력값을 돌려줘서, React 가 폼을 비워도 그 값으로 다시 채운다
 * field: 오류가 특정 칸 때문이면 그 칸 이름 (폼이 그 칸 바로 아래에 오류를 보여 준다)
 * code: 화면이 다음 행동을 고를 때 쓰는 오류 종류 (가입 확인 전 → 확인 메일 다시 보내기, reauth → 로그아웃하고 링크 다시 받기)
 */
export type FormState =
  | { error?: string; ok?: string; field?: string; code?: "email_not_confirmed" | "reauth"; values?: Record<string, string> }
  | undefined;

const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

/**
 * 사람에게는 "보냈어요"로 보이는 메일 보내기 실패를 서버 기록에만 남긴다. 메일 주소는 남기지 않는다 (코드 · 상태만)
 */
function logMailFailure(error: { code?: string | null; status?: number | null } | null, shownOk: boolean) {
  if (error && shownOk) console.error("[auth] mail send failed", error.code ?? "no_code", error.status ?? "no_status");
}

/** 이 요청이 들어온 사이트 주소 (메일 · 구글 로그인 뒤 돌아올 곳을 만들 때). 서버 액션은 브라우저가 Origin 을 보낸다 */
async function requestOrigin(): Promise<string> {
  const h = await headers();
  return originFrom({
    origin: h.get("origin"),
    host: h.get("host"),
    forwardedHost: h.get("x-forwarded-host"),
    forwardedProto: h.get("x-forwarded-proto"),
  });
}

// ---------- 로그인 · 가입 · 로그아웃 ----------

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const email = str(form, "email");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password: String(form.get("password") ?? "") });
  if (error) {
    if (error.code === "email_not_confirmed") {
      return { error: "메일함에서 가입 확인 링크를 먼저 눌러 주세요.", code: "email_not_confirmed", values: { email } };
    }
    if (isRateLimited(error)) return { error: RATE_LIMIT_MESSAGE, values: { email } };
    return { error: "이메일 또는 비밀번호가 맞지 않아요.", values: { email } };
  }
  // 로그인 전에 가려던 곳(next=)으로 돌아간다. 우리 사이트 안 경로만
  redirect(safeNext(String(form.get("next") ?? "")));
}

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const email = str(form, "email");
  const password = String(form.get("password") ?? "");
  const values = { email };
  const weak = passwordError(password);
  if (weak) return { error: weak, field: "password", values };

  // 메일의 확인 링크를 누른 뒤에도 가려던 곳(next)으로 돌아오게 콜백에 실어 보낸다
  const next = safeNext(str(form, "next"));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: callbackUrl(await requestOrigin(), next, "signup") },
  });
  const sent = { ok: SIGNUP_SENT, values };
  if (error) {
    // 메일 보내기 제한: 같은 메일에 1분 안에 또 보냄(이미 가입했지만 확인 전인 메일) 또는 프로젝트 전체의 시간당 메일 한도.
    // 어느 쪽인지 알리면 등록 여부가 드러날 수 있어 보냈다고 하고, 메일이 안 오면 다시 가입하라고 문구에서 안내한다
    if (error.code === "over_email_send_rate_limit") {
      logMailFailure(error, true);
      return sent;
    }
    if (isRequestRateLimited(error)) return { error: RATE_LIMIT_MESSAGE, values };
    if (error.code === "weak_password") return { error: "더 길거나 섞인 비밀번호를 적어 주세요.", field: "password", values };
    if (error.code === "validation_failed") return { error: "이메일 주소를 다시 확인해 주세요.", field: "email", values };
    return { error: "가입하지 못했어요. 잠시 뒤 다시 시도해 주세요.", values };
  }
  if (data.session) redirect(next);
  return sent;
}

/**
 * 가입 확인 메일 다시 보내기. 가입 때와 같은 콜백(next · flow=signup)으로.
 * 메일이 등록돼 있는지 · 이미 확인했는지 드러내지 않게, 너무 잦은 요청 말고는 늘 같은 문구
 */
export async function resendConfirmation(_: FormState, form: FormData): Promise<FormState> {
  const email = str(form, "email");
  if (!email) return { error: "이메일을 적어 주세요.", field: "email" };
  const next = safeNext(str(form, "next"));
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: callbackUrl(await requestOrigin(), next, "signup") },
  });
  const result = mailResult(error, CONFIRM_RESENT);
  logMailFailure(error, !!result.ok);
  return { ...result, values: { email } };
}

// ---------- 비밀번호 재설정 ----------

/**
 * 재설정 링크 보내기 (/forgot). 링크는 /auth/callback?flow=recovery 를 거쳐 /reset-password 로 온다.
 * 메일이 등록돼 있든 없든 같은 문구 (너무 잦은 요청만 따로)
 */
export async function requestPasswordReset(_: FormState, form: FormData): Promise<FormState> {
  const email = str(form, "email");
  const values = { email };
  if (!email) return { error: "이메일을 적어 주세요.", field: "email", values };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: recoveryCallbackUrl(await requestOrigin(), str(form, "next")),
  });
  const result = mailResult(error, RESET_SENT);
  logMailFailure(error, !!result.ok);
  return { ...result, values };
}

/** 새 비밀번호 저장 (/reset-password). 재설정 링크로 들어온 세션이 있어야 한다 */
export async function updatePassword(_: FormState, form: FormData): Promise<FormState> {
  const password = String(form.get("password") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  const weak = passwordError(password);
  if (weak) return { error: weak, field: "password" };
  const differ = confirmError(password, confirm);
  if (differ) return { error: differ, field: "confirm" };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // 세션이 없으면(링크 없이 들어옴 · 그사이 로그아웃) 재설정 요청 화면으로, 가려던 곳은 그대로
  if (!user) redirect(forgotPath(str(form, "next")));

  const { error } = await supabase.auth.updateUser({ password });
  if (error) return updatePasswordError(error);
  revalidatePath("/", "layout");
  redirect(afterPasswordReset(str(form, "next")));
}

/**
 * 세션이 오래돼 새 비밀번호를 저장할 수 없을 때: 로그아웃하고 재설정 요청 화면으로.
 * (로그인한 채로 /forgot 에 가면 /reset-password 로 되돌아오므로 로그아웃을 먼저 한다)
 */
export async function signOutToForgot(form: FormData): Promise<never> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  // 로그아웃이 안 되면 /forgot 이 다시 이 화면으로 보내므로, 이 화면에 머물며 알린다
  if (error) redirect(resetPasswordPath(str(form, "next"), "signout"));
  redirect(forgotPath(str(form, "next")));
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

/** register_member 가 내는 오류 문구 → 그 오류를 보일 칸 */
const REGISTER_FIELDS: Record<string, string> = {
  "이미 쓰는 아이디입니다": "github_id",
  "깃허브 아이디를 적어 주세요": "github_id",
  "이름을 적어 주세요": "name",
  "직군은 개발 · 디자인 · PO · 마케팅 중 하나여야 합니다": "role",
};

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
    // 고유 칸 충돌(23505)은 members.github_id 뿐이다
    const field = error.code === "23505" ? "github_id" : REGISTER_FIELDS[dbMessage(error)];
    return { error: friendlyError(error), field, values };
  }
  revalidatePath("/", "layout");
  // 등록 전에 가려던 곳(next=)으로. 우리 사이트 안 경로만
  redirect(safeNext(str(form, "next")));
}

