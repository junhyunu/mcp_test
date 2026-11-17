"use client";

import { useActionState } from "react";
import { registerMember, type FormState } from "@/app/actions";
import { ROLE_LIST } from "@/lib/ui";

// 로그인했지만 아직 팀원이 아닌 계정: 내 정보를 등록한다
export function RegisterForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(registerMember, undefined);

  return (
    <form action={action} className="flex flex-col gap-3">
      <div>
        <p className="text-[18px] font-semibold">팀원으로 등록하세요</p>
        <p className="mt-1 text-[13px] text-text-2">
          등록하면 내 할 일을 추가하고 작업 시간을 기록할 수 있습니다. 나중에 내 정보에서 고칠 수 있어요.
        </p>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-text-2">깃허브 아이디</span>
        <input name="github_id" defaultValue={state?.values?.github_id} required maxLength={40} autoComplete="username" className="input" />
      </label>
      <div className="grid grid-cols-[1fr_120px] gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-[12px] font-medium text-text-2">이름</span>
          <input name="name" defaultValue={state?.values?.name} required maxLength={20} className="input" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-[12px] font-medium text-text-2">직군</span>
          <select name="role" required defaultValue={state?.values?.role ?? ""} className="input">
            <option value="" disabled>
              고르세요
            </option>
            {ROLE_LIST.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
      </div>
      {state?.error && (
        <p className="text-[13px] text-danger" role="alert">
          {state.error}
        </p>
      )}
      <button disabled={pending} className="btn-primary self-start">
        {pending ? "등록하는 중" : "팀원 등록"}
      </button>
    </form>
  );
}
