// 로그인 · 가입 · 비밀번호 재설정에서 쓰는 순수 함수. 서버 · 클라이언트 · node --test 어디서나 실행
import { safeNext } from "./next-path.ts";

// ---------- 비밀번호 규칙 ----------

/** 가입 · 재설정 공통 최소 길이 (Supabase 기본 규칙과 같다) */
export const PASSWORD_MIN = 6;
export const PASSWORD_HINT = `${PASSWORD_MIN}자 이상`;

/** 새 비밀번호 검사. 통과하면 null */
export function passwordError(pw: string): string | null {
  return pw.length < PASSWORD_MIN ? `비밀번호는 ${PASSWORD_MIN}자 이상으로 적어 주세요.` : null;
}

/** 새 비밀번호 확인 칸 검사. 통과하면 null */
export function confirmError(pw: string, confirm: string): string | null {
  return pw === confirm ? null : "두 비밀번호가 달라요. 같은 비밀번호를 한 번 더 적어 주세요.";
}

// ---------- Supabase 오류 → 화면 문구 ----------

type AuthErr = { code?: string | null; status?: number | null } | null | undefined;

/** 메일을 너무 자주 보냈거나 요청이 너무 많은가 (메일을 보내지 않는 로그인 · 비밀번호 저장에서 쓴다) */
export function isRateLimited(e: AuthErr): boolean {
  if (!e) return false;
  return e.status === 429 || e.code === "over_email_send_rate_limit" || e.code === "over_request_rate_limit";
}

/**
 * 메일을 보내는 요청(재설정 · 확인 메일 · 가입)에서 사람에게 알릴 "너무 잦은 요청"인가.
 * over_email_send_rate_limit(같은 메일에 1분 안에 또 보냄 · 프로젝트 전체 메일 한도)은 알리면 등록 여부가 드러날 수 있다.
 * 그래서 그것은 빼고, 메일 주소와 상관없는 요청 제한(over_request_rate_limit · 코드 없는 429)만 알린다
 */
export function isRequestRateLimited(e: AuthErr): boolean {
  if (!e || e.code === "over_email_send_rate_limit") return false;
  return e.code === "over_request_rate_limit" || e.status === 429;
}

export const RATE_LIMIT_MESSAGE = "요청이 너무 잦아요. 1분쯤 뒤에 다시 시도해 주세요.";

/** 메일이 등록돼 있든 없든 똑같이 보이는 문구 (재설정 · 확인 메일 다시 보내기) */
export const RESET_SENT = "메일이 등록돼 있다면 재설정 링크를 보냈어요.\n메일함을 확인해 주세요.";
/** 가입 결과. 메일 보내기 제한(프로젝트 전체 한도 포함)에 걸려도 같은 문구라, 안 오면 다시 가입하라고 함께 안내한다 */
export const SIGNUP_SENT =
  "확인 메일을 보냈어요. 메일의 링크를 누르면 로그인돼요.\n몇 분이 지나도 메일이 오지 않으면 잠시 뒤 다시 가입해 주세요.";
export const CONFIRM_RESENT = "가입 확인이 필요한 메일이라면 확인 메일을 다시 보냈어요. 메일함을 확인해 주세요.";

/**
 * 재설정 메일 · 확인 메일 다시 보내기 결과. 등록 여부를 드러내지 않게:
 * - 메일 주소와 상관없는 요청 제한만 따로 알린다 (같은 사람 1분 제한은 방금 메일이 갔다는 뜻이라 보냈다고 한다)
 * - 주소를 찾아보기 전에 걸러지는 형식 오류(validation_failed)만 칸 오류
 * - 나머지(email_address_invalid 처럼 등록된 메일에서만 나는 오류 포함)는 모두 보냈다고 한다
 */
export function mailResult(e: AuthErr, sent: string): { error?: string; ok?: string; field?: string } {
  if (isRequestRateLimited(e)) return { error: RATE_LIMIT_MESSAGE };
  if (e?.code === "validation_failed") return { error: "이메일 주소를 다시 확인해 주세요.", field: "email" };
  return { ok: sent };
}

/**
 * 새 비밀번호 저장 실패 → 문구 · 칸 · 종류.
 * reauth: 세션이 오래됐거나 없어서 다시 확인해야 함 → 화면이 "로그아웃하고 링크 다시 받기"를 보인다
 * (로그인한 채로 /forgot 에 가면 이 화면으로 되돌아오므로 로그아웃을 함께 해야 한다)
 */
export function updatePasswordError(e: AuthErr): { error: string; field?: string; code?: "reauth" } {
  if (isRateLimited(e)) return { error: RATE_LIMIT_MESSAGE };
  switch (e?.code) {
    case "same_password":
      return { error: "지금 쓰는 비밀번호와 다른 비밀번호를 적어 주세요.", field: "password" };
    case "weak_password":
      return { error: "더 길거나 섞인 비밀번호를 적어 주세요. 너무 쉬운 비밀번호는 쓸 수 없어요.", field: "password" };
    case "reauthentication_needed":
    case "session_not_found":
    case "session_expired":
      return { error: "보안을 위해 재설정 링크를 새로 받아야 해요.\n로그아웃한 뒤 링크를 다시 받아 주세요.", code: "reauth" };
    default:
      return { error: "비밀번호를 바꾸지 못했어요. 잠시 뒤 다시 시도해 주세요." };
  }
}

// ---------- 메일 · 구글에서 돌아오는 /auth/callback ----------

export type CallbackFlow = "signup" | "oauth" | "recovery";
export type LoginErrorKey = "confirm" | "oauth" | "recovery" | "callback";

/** /auth/callback 주소. next 는 safeNext 를 거친다. flow 는 실패했을 때 어떤 문구를 보일지 */
export function callbackUrl(origin: string, next: string, flow: CallbackFlow): string {
  const qs = new URLSearchParams({ next: safeNext(next), flow });
  return `${origin}/auth/callback?${qs}`;
}

/** 비밀번호 재설정 메일의 링크가 돌아올 주소: 새 비밀번호 화면. 로그인 전에 가려던 곳(next)이 있으면 그 뒤에 그리로 */
export function recoveryCallbackUrl(origin: string, next?: string | null): string {
  const after = safeNext(next);
  const target = after === "/projects" ? "/reset-password" : `/reset-password?${new URLSearchParams({ next: after })}`;
  return callbackUrl(origin, target, "recovery");
}

/**
 * 콜백이 실패했을 때 로그인 화면에 실을 오류 종류.
 * 재설정(flow=recovery)은 recovery, 가입 확인(flow=signup · 만료된 메일 링크)은 confirm, 구글은 oauth, 모르면 callback
 */
export function callbackFailKind(flow: string | null, errorCode: string | null): LoginErrorKey {
  if (flow === "recovery") return "recovery";
  if (flow === "signup" || errorCode === "otp_expired") return "confirm";
  if (flow === "oauth") return "oauth";
  return "callback";
}

/**
 * 실패했을 때 로그인 화면에 실을 돌아갈 곳. 재설정이 실패하면 새 비밀번호 화면이 아니라 원래 가려던 곳(안쪽 next)으로
 * (그러지 않으면 로그인한 뒤 엉뚱하게 비밀번호 화면이 열린다)
 */
export function callbackFailNext(kind: LoginErrorKey, next: string): string | null {
  if (kind !== "recovery") return next;
  const url = new URL(next, "http://dayline.local");
  if (url.pathname !== "/reset-password") return next;
  const inner = url.searchParams.get("next");
  return inner ? safeNext(inner) : null;
}

/** /login?error=… 값 → 정해 둔 종류만 (주소로 다른 글자를 띄울 수 없게) */
export function loginErrorKey(raw: string | string[] | undefined): LoginErrorKey | undefined {
  return raw === "confirm" || raw === "oauth" || raw === "recovery" || raw === "callback" ? raw : undefined;
}

// ---------- 화면 주소 ----------

/** 비밀번호 재설정 요청 화면. 돌아갈 곳(next)은 /projects 가 아닐 때만 싣는다 */
export function forgotPath(next?: string | null): string {
  const n = safeNext(next);
  return n === "/projects" ? "/forgot" : `/forgot?${new URLSearchParams({ next: n })}`;
}

/** 새 비밀번호 화면. 돌아갈 곳(next)은 /projects 가 아닐 때만, 오류 종류(error)는 정해 둔 것만 싣는다 */
export function resetPasswordPath(next?: string | null, error?: ResetErrorKey): string {
  const n = safeNext(next);
  const qs = new URLSearchParams();
  if (n !== "/projects") qs.set("next", n);
  if (error) qs.set("error", error);
  const s = qs.toString();
  return s ? `/reset-password?${s}` : "/reset-password";
}

/** /reset-password?error=… → 화면 문구. 주소로 다른 글자를 띄울 수 없게 정해 둔 종류만 */
export type ResetErrorKey = "signout";
export const RESET_ERRORS: Record<ResetErrorKey, string> = {
  signout: "로그아웃하지 못했어요. 잠시 뒤 다시 시도해 주세요.",
};
export function resetErrorKey(raw: string | string[] | undefined): ResetErrorKey | undefined {
  return raw === "signout" ? raw : undefined;
}

/** 새 비밀번호를 저장한 뒤 갈 곳: 가려던 곳이 있으면 그리로, 없으면 내 프로젝트 + 한 번 보이는 알림 */
export function afterPasswordReset(next?: string | null): string {
  const n = safeNext(next);
  return n === "/projects" ? "/projects?done=password" : n;
}
