// 로그인 · 가입 · 비밀번호 재설정 순수 함수 테스트. 실행: node --test lib/auth-form.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  afterPasswordReset,
  callbackFailKind,
  callbackFailNext,
  callbackUrl,
  confirmError,
  CONFIRM_RESENT,
  forgotPath,
  loginErrorKey,
  isRequestRateLimited,
  mailResult,
  passwordError,
  RATE_LIMIT_MESSAGE,
  recoveryCallbackUrl,
  RESET_ERRORS,
  RESET_SENT,
  resetErrorKey,
  resetPasswordPath,
  updatePasswordError,
} from "./auth-form.ts";
import { safeNext } from "./next-path.ts";

test("password_rule_min_6_same_for_signup_and_reset", () => {
  assert.match(passwordError("") ?? "", /6자 이상/);
  assert.match(passwordError("12345") ?? "", /6자 이상/);
  assert.equal(passwordError("123456"), null);
  assert.equal(confirmError("abcdef", "abcdef"), null);
  assert.match(confirmError("abcdef", "abcdeg") ?? "", /달라요/);
});

test("mail_result_never_reveals_whether_email_exists", () => {
  // 없는 메일 · 있는 메일 · 알 수 없는 오류 모두 같은 문구
  assert.deepEqual(mailResult(null, RESET_SENT), { ok: RESET_SENT });
  assert.deepEqual(mailResult({ code: "user_not_found", status: 400 }, RESET_SENT), { ok: RESET_SENT });
  assert.deepEqual(mailResult({ code: "unexpected_failure", status: 500 }, CONFIRM_RESENT), { ok: CONFIRM_RESENT });
  // 같은 사람 1분 제한은 등록된 메일에서만 난다 → 알리면 등록 여부가 드러나므로 보냈다고 한다
  assert.deepEqual(mailResult({ code: "over_email_send_rate_limit", status: 429 }, RESET_SENT), { ok: RESET_SENT });
  assert.deepEqual(mailResult({ code: "over_email_send_rate_limit", status: 429 }, CONFIRM_RESENT), { ok: CONFIRM_RESENT });
  // 등록된 메일에서만 나는 주소 거절도 보냈다고 한다
  assert.deepEqual(mailResult({ code: "email_address_invalid", status: 400 }, RESET_SENT), { ok: RESET_SENT });
  // 주소와 상관없는 요청 제한만 따로
  assert.deepEqual(mailResult({ code: "over_request_rate_limit", status: 429 }, RESET_SENT), { error: RATE_LIMIT_MESSAGE });
  assert.deepEqual(mailResult({ status: 429 }, RESET_SENT), { error: RATE_LIMIT_MESSAGE });
  // 주소를 찾기 전에 걸러지는 형식 오류만 칸 오류
  assert.equal(mailResult({ code: "validation_failed", status: 400 }, RESET_SENT).field, "email");
});

test("request_rate_limit_excludes_per_user_cooldown", () => {
  assert.equal(isRequestRateLimited({ code: "over_email_send_rate_limit", status: 429 }), false);
  assert.equal(isRequestRateLimited({ code: "over_request_rate_limit", status: 429 }), true);
  assert.equal(isRequestRateLimited({ status: 429 }), true);
  assert.equal(isRequestRateLimited(null), false);
});

test("update_password_error_maps_codes", () => {
  assert.equal(updatePasswordError({ code: "same_password" }).field, "password");
  assert.equal(updatePasswordError({ code: "weak_password" }).field, "password");
  assert.equal(updatePasswordError({ code: "reauthentication_needed" }).code, "reauth");
  assert.equal(updatePasswordError({ code: "session_not_found" }).code, "reauth");
  assert.equal(updatePasswordError({ code: "same_password" }).code, undefined);
  assert.equal(updatePasswordError({ status: 429 }).error, RATE_LIMIT_MESSAGE);
  assert.match(updatePasswordError({ code: "boom" }).error, /바꾸지 못했어요/);
});

test("recovery_callback_url_targets_reset_password", () => {
  const u = new URL(recoveryCallbackUrl("http://localhost:3000"));
  assert.equal(u.pathname, "/auth/callback");
  assert.equal(u.searchParams.get("flow"), "recovery");
  assert.equal(u.searchParams.get("next"), "/reset-password");
  // /reset-password 는 막힌 경로가 아니다
  assert.equal(safeNext("/reset-password"), "/reset-password");
  assert.equal(safeNext(u.searchParams.get("next")), "/reset-password");
});

test("recovery_callback_url_carries_original_next", () => {
  const u = new URL(recoveryCallbackUrl("http://localhost:3000", "/join/Ab3"));
  const next = u.searchParams.get("next")!;
  assert.equal(next, "/reset-password?next=%2Fjoin%2FAb3");
  assert.equal(safeNext(next), next); // 콜백의 safeNext 를 그대로 통과
  // 다른 사이트 · 로그인 화면은 버린다
  assert.equal(new URL(recoveryCallbackUrl("http://x", "https://evil.com")).searchParams.get("next"), "/reset-password");
  assert.equal(new URL(recoveryCallbackUrl("http://x", "/login")).searchParams.get("next"), "/reset-password");
});

test("callback_url_signup_and_oauth_unchanged", () => {
  const u = new URL(callbackUrl("http://localhost:3000", "//evil.com", "signup"));
  assert.equal(u.searchParams.get("next"), "/projects");
  assert.equal(u.searchParams.get("flow"), "signup");
  assert.equal(new URL(callbackUrl("http://a", "/p/x", "oauth")).searchParams.get("next"), "/p/x");
});

test("callback_fail_kind", () => {
  assert.equal(callbackFailKind("recovery", null), "recovery");
  assert.equal(callbackFailKind("recovery", "otp_expired"), "recovery"); // 만료된 재설정 링크도 재설정 문구
  assert.equal(callbackFailKind("signup", null), "confirm");
  assert.equal(callbackFailKind(null, "otp_expired"), "confirm");
  assert.equal(callbackFailKind("oauth", null), "oauth");
  assert.equal(callbackFailKind(null, null), "callback");
  assert.equal(callbackFailKind("evil", null), "callback");
});

test("callback_fail_next_drops_reset_password_for_recovery", () => {
  assert.equal(callbackFailNext("recovery", "/reset-password"), null);
  assert.equal(callbackFailNext("recovery", "/reset-password?next=%2Fjoin%2FAb3"), "/join/Ab3");
  assert.equal(callbackFailNext("recovery", "/reset-password?next=%2F%2Fevil.com"), "/projects");
  assert.equal(callbackFailNext("confirm", "/p/x"), "/p/x");
  assert.equal(callbackFailNext("oauth", "/reset-password"), "/reset-password");
});

test("login_error_key_only_known_values", () => {
  assert.equal(loginErrorKey("recovery"), "recovery");
  assert.equal(loginErrorKey("confirm"), "confirm");
  assert.equal(loginErrorKey("<script>"), undefined);
  assert.equal(loginErrorKey(["oauth"]), undefined);
  assert.equal(loginErrorKey(undefined), undefined);
});

test("forgot_path_keeps_safe_next", () => {
  assert.equal(forgotPath(), "/forgot");
  assert.equal(forgotPath("/projects"), "/forgot");
  assert.equal(forgotPath("/join/Ab3"), "/forgot?next=%2Fjoin%2FAb3");
  assert.equal(forgotPath("https://evil.com"), "/forgot");
});

test("after_password_reset", () => {
  assert.equal(afterPasswordReset(null), "/projects?done=password");
  assert.equal(afterPasswordReset("/projects"), "/projects?done=password");
  assert.equal(afterPasswordReset("/join/Ab3"), "/join/Ab3");
  assert.equal(afterPasswordReset("//evil.com"), "/projects?done=password");
});

test("reset_password_path_keeps_safe_next_and_known_error_only", () => {
  assert.equal(resetPasswordPath(null), "/reset-password");
  assert.equal(resetPasswordPath("/projects"), "/reset-password");
  assert.equal(resetPasswordPath("/p/x?due=7"), `/reset-password?${new URLSearchParams({ next: "/p/x?due=7" })}`);
  assert.equal(resetPasswordPath("https://evil.com"), "/reset-password");
  assert.equal(resetPasswordPath("/p/x", "signout"), "/reset-password?next=%2Fp%2Fx&error=signout");
  assert.equal(resetPasswordPath(null, "signout"), "/reset-password?error=signout");
  assert.equal(resetErrorKey("signout"), "signout");
  assert.equal(resetErrorKey("<b>hi</b>"), undefined);
  assert.equal(resetErrorKey(["signout"]), undefined);
  assert.match(RESET_ERRORS.signout, /로그아웃하지 못했어요/);
});
