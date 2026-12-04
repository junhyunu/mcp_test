"use client";

import { useActionState } from "react";
import { signOutToForgot, updatePassword, type FormState } from "@/app/actions";
import { PASSWORD_HINT } from "@/lib/auth-form";
import { PasswordField } from "@/components/password-field";

// 새 비밀번호 + 한 번 더. 저장하면 서버가 가려던 곳(없으면 내 프로젝트 + 알림)으로 보낸다
export function ResetForm({ next, email, notice }: { next: string; email: string; notice?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updatePassword, undefined);
  const fieldError = (f: string) => (state?.field === f ? state.error : undefined);
  // 저장을 다시 시도하기 전까지는 주소로 받은 오류(로그아웃 실패)를 보인다
  const generalError = state ? (state.error && !state.field ? state.error : undefined) : notice;

  return (
    <div className="px-5 pb-5 pt-6">
      <form action={action} className="flex flex-col">
        <input type="hidden" name="next" value={next} />
        {/* 비밀번호 관리자가 어느 계정의 새 비밀번호인지 알 수 있게 (화면 · 스크린리더에는 보이지 않음) */}
        <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
        <div className="flex flex-col gap-4">
          <PasswordField id="reset-password" autoComplete="new-password" label="새 비밀번호" hint={PASSWORD_HINT} error={fieldError("password")} autoFocus />
          <PasswordField id="reset-confirm" name="confirm" autoComplete="new-password" label="새 비밀번호 확인" error={fieldError("confirm")} />
        </div>
        {/* 알림 자리(live region)는 늘 두되, 비었으면 높이 · 여백 0. 글이 있으면 칸 ↔ 글 32 · 글 ↔ 버튼 10, 없으면 칸 ↔ 버튼 32 */}
        <p className={`whitespace-pre-line text-[13px] ${generalError ? "mt-8" : ""}`} role={generalError ? "alert" : "status"}>
          {generalError && <span className="text-danger">{generalError}</span>}
        </p>
        <button disabled={pending} className={`btn-primary h-11 w-full ${generalError ? "mt-2.5" : "mt-8"}`}>
          {pending ? "저장하는 중" : "새 비밀번호 저장"}
        </button>
      </form>
      {/* 세션이 오래됐을 때: 로그인한 채로는 /forgot 이 이 화면으로 되돌아오므로, 로그아웃과 함께 보낸다 */}
      {state?.code === "reauth" && (
        <form action={signOutToForgot} className="mt-3">
          <input type="hidden" name="next" value={next} />
          <button className="btn-ghost h-11 min-h-11 w-full sm:h-10 sm:min-h-10">로그아웃하고 링크 다시 받기</button>
        </form>
      )}
    </div>
  );
}
