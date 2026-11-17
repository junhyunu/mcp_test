"use client";

import { useActionState } from "react";
import type { Member } from "@/lib/data";
import { ROLE_LIST } from "@/lib/ui";
import { leaveTeam, updateMyInfo } from "@/app/settings/actions";
import type { FormState } from "@/app/actions";
import { ConfirmButton } from "@/components/confirm-button";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[12px] font-medium text-text-2">{label}</span>
      {children}
      {hint && <span className="text-[12px] text-text-3">{hint}</span>}
    </label>
  );
}

export function MyInfoForm({ me }: { me: Member }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateMyInfo, undefined);

  return (
    <form action={action} className="flex flex-col gap-3 p-4">
      <Field label="깃허브 아이디" hint="바꾸면 내 할 일과 작업 기록에도 함께 반영됩니다.">
        <input name="github_id" required maxLength={40} defaultValue={state?.values?.github_id ?? me.github_id} className="input num" />
      </Field>
      <div className="grid grid-cols-[1fr_140px] gap-3">
        <Field label="이름">
          <input name="name" required maxLength={20} defaultValue={state?.values?.name ?? me.name} className="input" />
        </Field>
        <Field label="직군">
          <select name="role" defaultValue={state?.values?.role ?? me.role} className="input">
            {ROLE_LIST.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="flex items-center gap-3 pt-1">
        <button disabled={pending} className="btn-primary">
          {pending ? "저장하는 중" : "변경 사항 저장"}
        </button>
        <p className="text-[13px]" role={state?.error ? "alert" : "status"}>
          {state?.error ? <span className="text-danger">{state.error}</span> : state?.ok ? <span className="text-st-done">{state.ok}</span> : null}
        </p>
      </div>
    </form>
  );
}

export function LeaveTeam() {
  return (
    <ConfirmButton
      message="팀을 탈퇴할까요? 계정 연결이 끊기고 Claude 연결 키가 폐기됩니다. 할 일과 작업 기록은 남습니다."
      onConfirm={leaveTeam}
      className="btn-ghost text-danger"
    >
      팀 탈퇴
    </ConfirmButton>
  );
}
