"use client";

import { useActionState } from "react";
import type { Role } from "@/lib/data";
import { ROLE_LIST } from "@/lib/ui";
import { updateMyInfo } from "@/app/settings/actions";
import type { FormState } from "@/app/actions";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[12px] font-medium text-text-2">{label}</span>
      {children}
      {hint && <span className="text-[12px] text-text-3">{hint}</span>}
    </label>
  );
}

export function MyInfoForm({ me }: { me: { github_id: string; name: string; role: Role } }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateMyInfo, undefined);

  return (
    <form action={action} className="flex flex-col gap-3 p-4">
      <Field label="깃허브 아이디" hint="바꾸면 모든 프로젝트의 내 할 일과 기록에도 함께 반영돼요.">
        <input name="github_id" required maxLength={40} defaultValue={state?.values?.github_id ?? me.github_id} className="input num h-11 min-h-11 sm:h-10 sm:min-h-10" />
      </Field>
      <Field label="이름">
        <input name="name" required maxLength={20} defaultValue={state?.values?.name ?? me.name} className="input h-11 min-h-11 sm:h-10 sm:min-h-10" />
      </Field>
      <Field label="기본 직군" hint="프로젝트마다 다르게 바꿀 수 있어요">
        <select name="role" defaultValue={state?.values?.role ?? me.role} className="input h-11 min-h-11 w-full sm:h-10 sm:min-h-10 sm:w-[200px]">
          {ROLE_LIST.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </Field>
      <div className="flex items-center gap-3 pt-1">
        <button disabled={pending} className="btn-primary h-11 min-h-11 sm:h-10 sm:min-h-10">
          {pending ? "저장하는 중…" : "변경 사항 저장"}
        </button>
        <p className="text-[13px]" role={state?.error ? "alert" : "status"}>
          {state?.error ? <span className="text-danger">{state.error}</span> : state?.ok ? <span className="text-st-done">{state.ok}</span> : null}
        </p>
      </div>
    </form>
  );
}
