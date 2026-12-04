"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { resendConfirmation, signIn, signInWithGoogle, signUp, type FormState } from "@/app/actions";
import { forgotPath, PASSWORD_HINT, type LoginErrorKey } from "@/lib/auth-form";
import { PasswordField } from "@/components/password-field";
import { FieldLabel } from "@/components/field-label";

/** 구글 표기 지침의 G 로고 (색 · 모양을 바꾸지 않는다) */
function GoogleMark() {
  return (
    <svg aria-hidden viewBox="0 0 48 48" width="20" height="20" className="shrink-0">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

// 구글 지침: 라이트는 흰 바탕 · 회색 테두리 · 진한 글자, 다크는 어두운 바탕 · 밝은 테두리 · 밝은 글자. 토큰(panel · text · text-3)이 그 값과 맞는다
function GoogleButton({ describedBy }: { describedBy?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      disabled={pending}
      aria-describedby={describedBy}
      className="flex h-11 w-full items-center justify-center gap-2.5 rounded bg-panel px-3 text-[14px] font-medium text-text shadow-[inset_0_0_0_1px_var(--text-3)] transition-colors duration-150 hover:bg-panel-hover disabled:cursor-default disabled:opacity-60"
    >
      <GoogleMark />
      {pending ? "구글로 이동하는 중" : "Google로 계속하기"}
    </button>
  );
}

type Props = {
  next: string;
  /** /login?mode=signup 이면 가입 탭부터 */
  initialMode?: "in" | "up";
  /** 다른 화면에서 돌아오며 실린 오류: 구글 로그인 실패 · 가입 확인 링크 실패 · 재설정 링크 실패 */
  error?: LoginErrorKey;
};

/** 글자 링크: 보이는 글자는 작아도 누르는 자리는 40px(휴대폰 44px) */
const textLink =
  "inline-flex h-11 shrink-0 items-center rounded text-[13px] font-medium text-text-2 underline decoration-text-3 underline-offset-[3px] hover:text-text hover:decoration-text sm:h-10";

export function LoginForm({ next, initialMode = "in", error }: Props) {
  const [mode, setMode] = useState<"in" | "up">(initialMode);
  const [inState, inAction, inPending] = useActionState<FormState, FormData>(signIn, undefined);
  const [upState, upAction, upPending] = useActionState<FormState, FormData>(signUp, undefined);
  // 적고 있는 이메일: 탭을 바꿔도(폼을 새로 그려도) 그대로 두고, 확인 메일 다시 보내기가 어느 주소에 보이는지 가린다
  const [typed, setTyped] = useState("");

  const state = mode === "in" ? inState : upState;
  const pending = mode === "in" ? inPending : upPending;
  const label = mode === "in" ? "로그인" : "가입하기";
  const fieldError = (f: string) => (state?.field === f ? state.error : undefined);
  const generalError = state?.error && !state.field ? state.error : undefined;
  // 상태 줄에 보일 글이 있는가: 있으면 칸 묶음 ↔ 글 32 · 글 ↔ 버튼 10, 없으면 칸 묶음 ↔ 버튼 32 (빈 줄 자리는 두지 않는다)
  const hasStatus = Boolean(generalError || state?.ok || mode === "up");
  // 가입 확인 전이라 로그인이 안 됐을 때만: 확인 메일 다시 보내기. 그 뒤 이메일을 고치면 감춘다 (다른 주소로 보내지 않게)
  const failedEmail = mode === "in" && inState?.code === "email_not_confirmed" ? inState.values?.email : undefined;
  const unconfirmed = failedEmail && failedEmail === typed.trim() ? failedEmail : undefined;

  return (
    <div className="px-5 pb-5 pt-6">
      <form action={signInWithGoogle}>
        <input type="hidden" name="next" value={next} />
        <GoogleButton describedBy={error === "oauth" ? "oauth-error" : undefined} />
      </form>
      {error === "oauth" && (
        <p id="oauth-error" className="mt-2 text-[13px] text-danger" role="alert">
          구글 로그인을 마치지 못했어요. 다시 시도해 주세요.
        </p>
      )}

      <div className="my-4 flex items-center gap-3 text-[12px] text-text-3" role="separator" aria-label="또는">
        <span aria-hidden className="h-px flex-1 bg-panel-line" />
        <span aria-hidden>또는</span>
        <span aria-hidden className="h-px flex-1 bg-panel-line" />
      </div>

      {error === "confirm" && (
        <p className="mb-3 text-[13px] text-danger" role="alert">
          확인 링크를 열지 못했어요. 이미 확인됐을 수 있으니 먼저 로그인해 보세요. 안 되면 확인 메일을 다시 받아 주세요.
        </p>
      )}
      {error === "recovery" && (
        <div className="mb-3 flex flex-wrap items-center gap-x-2 text-[13px]" role="alert">
          <p className="text-danger">
            재설정 링크가 만료됐거나 다른 브라우저에서 열렸어요. 요청한 브라우저에서 다시 열거나 새로 요청해 주세요.
          </p>
          <Link href={forgotPath(next)} className={textLink}>
            재설정 링크 다시 받기
          </Link>
        </div>
      )}
      {error === "callback" && (
        <p className="mb-3 text-[13px] text-danger" role="alert">
          로그인을 마치지 못했어요. 다시 시도해 주세요.
        </p>
      )}
      <div role="radiogroup" aria-label="로그인 또는 가입" className="grid grid-cols-2 rounded bg-fill p-[3px]">
        {(["in", "up"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            onClick={() => setMode(m)}
            className={`h-11 rounded-[3px] text-[14px] sm:h-10 font-medium transition-colors duration-150 ${
              mode === m ? "bg-panel font-semibold shadow-[0_0_0_1px_var(--panel-line)]" : "text-text-2 hover:text-text"
            }`}
          >
            {m === "in" ? "로그인" : "처음이에요"}
          </button>
        ))}
      </div>

      {/* 탭마다 새 폼: 칸 오류 · 보기 상태가 다른 탭으로 넘어가지 않게 */}
      <form key={mode} action={mode === "in" ? inAction : upAction} className="mt-6 flex flex-col">
        <input type="hidden" name="next" value={next} />
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <FieldLabel htmlFor="login-email" required>
              이메일
            </FieldLabel>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              required
              defaultValue={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="name@example.com"
              aria-invalid={fieldError("email") ? true : undefined}
              aria-describedby={fieldError("email") ? "login-email-error" : undefined}
              className="input h-11 sm:h-10"
            />
            {fieldError("email") && (
              <p id="login-email-error" className="text-[13px] text-danger" role="alert">
                {fieldError("email")}
              </p>
            )}
          </div>
          <PasswordField
            id={mode === "in" ? "login-password" : "signup-password"}
            autoComplete={mode === "in" ? "current-password" : "new-password"}
            hint={mode === "up" ? PASSWORD_HINT : undefined}
            error={fieldError("password")}
            below={
              mode === "in" ? (
                <Link href={forgotPath(next)} className={`${textLink} -mt-1.5 -mb-2`}>
                  비밀번호를 잊었어요
                </Link>
              ) : undefined
            }
          />
        </div>

        {/* 알림 자리(live region)는 늘 두되, 비었으면 높이 · 여백 0 */}
        <p className={`whitespace-pre-line text-[13px] ${hasStatus ? "mt-8" : ""}`} role={generalError ? "alert" : "status"}>
          {generalError ? (
            <span className="text-danger">{generalError}</span>
          ) : state?.ok ? (
            <span className="text-st-done">{state.ok}</span>
          ) : mode === "up" ? (
            <span className="text-text-2">가입 후 메일로 온 확인 링크를 눌러 주세요.</span>
          ) : null}
        </p>

        <button disabled={pending} className={`btn-primary h-11 w-full ${hasStatus ? "mt-2.5" : "mt-8"}`}>
          {pending ? `${label} 중` : label}
        </button>
      </form>

      {/* 주소마다 새로 그린다: 다른 주소 · 탭으로 바뀌면 지난 "보냈어요"가 남지 않는다 */}
      {unconfirmed && <ResendConfirmation key={unconfirmed} email={unconfirmed} next={next} />}
    </div>
  );
}

/**
 * 확인 메일 다시 보내기. 로그인 폼 밖의 따로 된 폼 (폼 안에 폼을 둘 수 없다).
 * 보낸 결과는 메일 등록 여부와 상관없이 같은 문구
 */
function ResendConfirmation({ email, next }: { email: string; next: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(resendConfirmation, undefined);
  return (
    <form action={action} className="mt-3 flex flex-col gap-1 rounded bg-fill px-3 py-2">
      <input type="hidden" name="next" value={next} />
      <input type="hidden" name="email" value={email} />
      <p className="pt-1 text-[13px] text-text-2">확인 메일을 못 찾겠다면 새로 받을 수 있어요.</p>
      <button disabled={pending} className="btn-ghost h-11 min-h-11 self-start px-3 sm:h-10 sm:min-h-10">
        {pending ? "보내는 중" : "확인 메일 다시 보내기"}
      </button>
      <p className="text-[13px]" role={state?.error ? "alert" : "status"}>
        {state?.error ? (
          <span className="text-danger">{state.error}</span>
        ) : state?.ok ? (
          <span className="text-st-done">{state.ok}</span>
        ) : null}
      </p>
    </form>
  );
}
