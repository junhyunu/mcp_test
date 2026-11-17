"use client";

import { useActionState } from "react";
import type { Member } from "@/lib/data";
import { ROLE_LIST } from "@/lib/ui";
import { leaveTeam, updateMyInfo } from "@/app/settings/actions";
import type { FormState } from "@/app/actions";
import { Section } from "@/components/section";
import { ConfirmButton } from "@/components/confirm-button";

export function MyInfoForm({ me }: { me: Member }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateMyInfo, undefined);
  const cell = "cell flex items-center gap-3 px-5 py-3";
  const field = "min-w-0 flex-1 bg-transparent text-right outline-none";

  return (
    <div className="space-y-9">
      <form action={action}>
        <Section
          id="my-info"
          title="내 정보"
          footer={
            state?.error ? (
              <span className="text-red" role="alert">{state.error}</span>
            ) : state?.ok ? (
              <span className="text-green" role="status">{state.ok}</span>
            ) : (
              "깃허브 아이디를 바꾸면 내 할 일과 작업 기록에도 함께 반영됩니다."
            )
          }
        >
          <label className={cell}>
            <span className="w-24 shrink-0">깃허브 아이디</span>
            <input name="github_id" required maxLength={40} defaultValue={state?.values?.github_id ?? me.github_id} className={field} />
          </label>
          <label className={cell}>
            <span className="w-24 shrink-0">이름</span>
            <input name="name" required maxLength={20} defaultValue={state?.values?.name ?? me.name} className={field} />
          </label>
          <label className={cell}>
            <span className="w-24 shrink-0">직군</span>
            <select name="role" defaultValue={state?.values?.role ?? me.role} className={`${field} appearance-none`}>
              {ROLE_LIST.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <div className="cell p-3">
            <button
              disabled={pending}
              className="pressable t-headline w-full rounded-full bg-blue py-3 text-white disabled:opacity-50"
            >
              {pending ? "저장하는 중" : "저장하기"}
            </button>
          </div>
        </Section>
      </form>

      <Section id="leave" title="팀 탈퇴" footer="탈퇴해도 내 할 일과 작업 기록은 팀 현황에 남습니다. 지우는 건 관리자가 합니다.">
        <div className="cell flex items-center justify-between gap-3 px-5 py-3">
          <span className="text-label-2">계정 연결을 끊고 팀을 떠납니다</span>
          <ConfirmButton
            message="팀을 탈퇴할까요? 계정 연결이 끊기고 Claude 연결 키가 폐기됩니다. 할 일과 작업 기록은 남습니다."
            onConfirm={leaveTeam}
            className="t-subhead font-semibold text-red"
          >
            탈퇴하기
          </ConfirmButton>
        </div>
      </Section>
    </div>
  );
}
