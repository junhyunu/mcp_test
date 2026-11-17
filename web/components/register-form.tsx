"use client";

import { useActionState } from "react";
import { registerMember, type FormState } from "@/app/actions";
import { ROLE_LIST } from "@/lib/ui";

// 로그인했지만 아직 팀원이 아닌 계정: 내 정보를 등록한다
export function RegisterForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(registerMember, undefined);
  const field = "min-w-0 flex-1 rounded-xl bg-fill px-4 py-3 outline-none placeholder:text-label-3";

  return (
    <form action={action} className="group mb-9 p-5">
      <p className="t-headline">팀원으로 등록하세요</p>
      <p className="t-subhead mt-1 text-label-2">
        등록하면 내 할 일을 추가하고 작업 시간을 기록할 수 있습니다. 나중에 내 정보에서 고칠 수 있어요.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto]">
        <input name="github_id" defaultValue={state?.values?.github_id} required maxLength={40} placeholder="깃허브 아이디" autoComplete="username" className={field} />
        <input name="name" defaultValue={state?.values?.name} required maxLength={20} placeholder="이름" className={field} />
        <select name="role" required defaultValue={state?.values?.role ?? ""} className={`${field} appearance-none`}>
          <option value="" disabled>
            직군
          </option>
          {ROLE_LIST.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <button disabled={pending} className="pressable t-headline rounded-full bg-blue px-6 py-3 text-white disabled:opacity-50">
          {pending ? "등록하는 중" : "등록하기"}
        </button>
      </div>
      {state?.error && <p className="t-footnote mt-3 text-red" role="alert">{state.error}</p>}
    </form>
  );
}
