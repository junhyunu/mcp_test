"use client";

import { useActionState, useState } from "react";
import { signIn, signUp, type FormState } from "@/app/actions";

export function LoginForm() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [inState, inAction, inPending] = useActionState<FormState, FormData>(signIn, undefined);
  const [upState, upAction, upPending] = useActionState<FormState, FormData>(signUp, undefined);

  const state = mode === "in" ? inState : upState;
  const pending = mode === "in" ? inPending : upPending;
  const label = mode === "in" ? "로그인" : "가입하기";

  return (
    <div className="mt-8">
      <div role="radiogroup" aria-label="로그인 또는 가입" className="flex rounded-full bg-fill p-[3px]">
        {(["in", "up"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            onClick={() => setMode(m)}
            className={`t-subhead flex-1 rounded-full py-1.5 font-medium transition-[background,box-shadow] duration-200 ${
              mode === m ? "bg-segment-thumb font-semibold shadow-[0_3px_8px_rgba(0,0,0,0.12),0_1px_1px_rgba(0,0,0,0.04)]" : ""
            }`}
          >
            {m === "in" ? "로그인" : "처음이에요"}
          </button>
        ))}
      </div>

      <form action={mode === "in" ? inAction : upAction} className="mt-6">
        <div className="group">
          <label className="cell flex items-center gap-3 px-5 py-3.5">
            <span className="w-16 shrink-0">이메일</span>
            <input
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder="name@example.com"
              className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-label-3"
            />
          </label>
          <label className="cell flex items-center gap-3 px-5 py-3.5">
            <span className="w-16 shrink-0">비밀번호</span>
            <input
              name="password"
              type="password"
              autoComplete={mode === "in" ? "current-password" : "new-password"}
              required
              minLength={6}
              placeholder={mode === "up" ? "6자 이상" : ""}
              className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-label-3"
            />
          </label>
        </div>

        <p className="t-footnote min-h-5 px-5 pt-2" role={state?.error ? "alert" : "status"}>
          {state?.error ? (
            <span className="text-red">{state.error}</span>
          ) : state?.ok ? (
            <span className="text-green">{state.ok}</span>
          ) : mode === "up" ? (
            <span className="text-label-2">가입 후 메일로 온 확인 링크를 눌러 주세요.</span>
          ) : null}
        </p>

        <button
          disabled={pending}
          className="pressable t-headline mt-4 w-full rounded-full bg-blue py-3.5 text-white disabled:opacity-50"
        >
          {pending ? `${label} 중` : label}
        </button>
      </form>
    </div>
  );
}
