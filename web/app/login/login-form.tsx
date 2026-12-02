"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { signIn, signInWithGoogle, signUp, type FormState } from "@/app/actions";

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
  /** 다른 화면에서 돌아오며 실린 오류: 구글 로그인 실패 · 가입 확인 링크 실패 */
  error?: "oauth" | "confirm" | "callback";
};

export function LoginForm({ next, initialMode = "in", error }: Props) {
  const [mode, setMode] = useState<"in" | "up">(initialMode);
  const [inState, inAction, inPending] = useActionState<FormState, FormData>(signIn, undefined);
  const [upState, upAction, upPending] = useActionState<FormState, FormData>(signUp, undefined);

  const state = mode === "in" ? inState : upState;
  const pending = mode === "in" ? inPending : upPending;
  const label = mode === "in" ? "로그인" : "가입하기";

  return (
    <div className="px-5 pb-5 pt-4">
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
          가입 확인 링크가 만료됐거나 잘못됐습니다. 다시 가입해 주세요.
        </p>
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
            className={`h-10 rounded-[3px] text-[13px] font-medium transition-colors duration-150 ${
              mode === m ? "bg-panel font-semibold shadow-[0_0_0_1px_var(--panel-line)]" : "text-text-2 hover:text-text"
            }`}
          >
            {m === "in" ? "로그인" : "처음이에요"}
          </button>
        ))}
      </div>

      <form action={mode === "in" ? inAction : upAction} className="mt-4 flex flex-col gap-3">
        <input type="hidden" name="next" value={next} />
        <label className="flex flex-col gap-1.5">
          <span className="text-[12px] font-medium text-text-2">이메일</span>
          <input name="email" type="email" autoComplete="email" required placeholder="name@example.com" className="input" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-[12px] font-medium text-text-2">비밀번호</span>
          <input
            name="password"
            type="password"
            autoComplete={mode === "in" ? "current-password" : "new-password"}
            required
            minLength={6}
            placeholder={mode === "up" ? "6자 이상" : ""}
            className="input"
          />
        </label>

        <p className="min-h-5 text-[13px]" role={state?.error ? "alert" : "status"}>
          {state?.error ? (
            <span className="text-danger">{state.error}</span>
          ) : state?.ok ? (
            <span className="text-st-done">{state.ok}</span>
          ) : mode === "up" ? (
            <span className="text-text-2">가입 후 메일로 온 확인 링크를 눌러 주세요.</span>
          ) : null}
        </p>

        <button disabled={pending} className="btn-primary h-11 w-full">
          {pending ? `${label} 중` : label}
        </button>
      </form>
    </div>
  );
}
