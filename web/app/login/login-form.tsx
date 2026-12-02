"use client";

import { useActionState, useState } from "react";
import { signIn, signUp, type FormState } from "@/app/actions";

export function LoginForm({ next }: { next?: string }) {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [inState, inAction, inPending] = useActionState<FormState, FormData>(signIn, undefined);
  const [upState, upAction, upPending] = useActionState<FormState, FormData>(signUp, undefined);

  const state = mode === "in" ? inState : upState;
  const pending = mode === "in" ? inPending : upPending;
  const label = mode === "in" ? "로그인" : "가입하기";

  return (
    <div className="px-5 pb-5 pt-4">
      <div role="radiogroup" aria-label="로그인 또는 가입" className="grid grid-cols-2 rounded bg-fill p-[3px]">
        {(["in", "up"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            onClick={() => setMode(m)}
            className={`h-8 rounded-[3px] text-[13px] font-medium transition-colors duration-150 ${
              mode === m ? "bg-panel font-semibold shadow-[0_0_0_1px_var(--panel-line)]" : "text-text-2 hover:text-text"
            }`}
          >
            {m === "in" ? "로그인" : "처음이에요"}
          </button>
        ))}
      </div>

      <form action={mode === "in" ? inAction : upAction} className="mt-4 flex flex-col gap-3">
        {next && <input type="hidden" name="next" value={next} />}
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

        <button disabled={pending} className="btn-primary h-10 w-full">
          {pending ? `${label} 중` : label}
        </button>
      </form>
    </div>
  );
}
