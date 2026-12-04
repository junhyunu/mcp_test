"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { requestPasswordReset, type FormState } from "@/app/actions";
import { loginPath } from "@/lib/next-path";
import { FieldLabel } from "@/components/field-label";

const textLink =
  "inline-flex h-11 shrink-0 items-center rounded text-[13px] font-medium text-text-2 underline decoration-text-3 underline-offset-[3px] hover:text-text hover:decoration-text sm:h-10";

// 재설정 링크 보내기. 메일이 등록돼 있든 없든 보낸 뒤 화면은 같다
export function ForgotForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(requestPasswordReset, undefined);
  // 보낸 뒤 "다른 이메일로 다시 보내기"를 누르면 폼으로 돌아간다 (몇 번째 보낸 결과까지 봤는지)
  const [dismissed, setDismissed] = useState<FormState>(undefined);
  const sent = state?.ok && state !== dismissed ? state : undefined;
  const emailError = state?.field === "email" ? state.error : undefined;
  const generalError = state?.error && !state.field ? state.error : undefined;
  const back = loginPath(next === "/projects" ? null : next);

  if (sent) {
    return (
      <div className="flex flex-col gap-3 px-5 pb-5 pt-6">
        <div role="status" className="flex gap-2 rounded bg-fill px-3 py-2.5 text-[13px]">
          <svg aria-hidden viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" className="mt-0.5 shrink-0 text-st-done">
            <rect x="1.75" y="3.25" width="12.5" height="9.5" rx="1.5" />
            <path d="M2.5 4.5 8 8.75l5.5-4.25" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div className="min-w-0">
            <p className="whitespace-pre-line font-medium text-text">{sent.ok}</p>
            {sent.values?.email && (
              <p className="mt-0.5 truncate text-text-2" title={sent.values.email}>
                {sent.values.email}
              </p>
            )}
          </div>
        </div>
        <p className="text-[13px] text-text-2">
          메일이 안 보이면 스팸함을 확인해 주세요.
          <br />
          링크는 이 브라우저에서 열어야 해요.
        </p>
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <Link href={back} className={textLink}>
            로그인으로 돌아가기
          </Link>
          <button type="button" onClick={() => setDismissed(state)} className={textLink}>
            다른 이메일로 보내기
          </button>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col px-5 pb-5 pt-6">
      <input type="hidden" name="next" value={next} />
      <div className="flex flex-col gap-1.5">
        <FieldLabel htmlFor="forgot-email" required>
          이메일
        </FieldLabel>
        <input
          id="forgot-email"
          name="email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          autoFocus
          defaultValue={state?.values?.email}
          placeholder="name@example.com"
          aria-invalid={emailError ? true : undefined}
          aria-describedby={emailError ? "forgot-email-error" : undefined}
          className="input h-11 sm:h-10"
        />
        {emailError && (
          <p id="forgot-email-error" className="text-[13px] text-danger" role="alert">
            {emailError}
          </p>
        )}
      </div>
      {/* 알림 자리(live region)는 늘 두되, 비었으면 높이 · 여백 0. 글이 있으면 칸 ↔ 글 32 · 글 ↔ 버튼 10, 없으면 칸 ↔ 버튼 32 */}
      <p className={`text-[13px] ${generalError ? "mt-8" : ""}`} role={generalError ? "alert" : "status"}>
        {generalError && <span className="text-danger">{generalError}</span>}
      </p>
      <button disabled={pending} className={`btn-primary h-11 w-full ${generalError ? "mt-2.5" : "mt-8"}`}>
        {pending ? "보내는 중" : "재설정 링크 보내기"}
      </button>
      <Link href={back} className={`${textLink} mt-3 self-center`}>
        로그인으로 돌아가기
      </Link>
    </form>
  );
}
