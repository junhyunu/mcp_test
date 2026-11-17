"use client";

import { useActionState } from "react";
import type { Member } from "@/lib/data";
import { claimMember, type FormState } from "@/app/actions";

// 로그인했지만 아직 팀원과 연결되지 않은 계정: 내 자리를 고른다
export function ClaimForm({ members }: { members: Member[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(claimMember, undefined);

  return (
    <form action={action} className="group mb-9 p-5">
      <p className="t-headline">어떤 팀원인지 골라 주세요</p>
      <p className="t-subhead mt-1 text-label-2">
        계정을 팀원과 연결해야 작업을 기록하고 상태를 바꿀 수 있습니다. 한 번 연결하면 바꿀 수 없어요.
      </p>
      {members.length === 0 ? (
        <p className="t-subhead mt-4 text-label-2">연결할 수 있는 팀원 자리가 없습니다.</p>
      ) : (
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <select
            name="github_id"
            required
            defaultValue=""
            className="flex-1 appearance-none rounded-xl bg-fill px-4 py-3 outline-none"
          >
            <option value="" disabled>
              팀원 선택
            </option>
            {members.map((m) => (
              <option key={m.github_id} value={m.github_id}>
                {m.name} ({m.role}, {m.github_id})
              </option>
            ))}
          </select>
          <button
            disabled={pending}
            className="pressable t-headline rounded-full bg-blue px-6 py-3 text-white disabled:opacity-50"
          >
            {pending ? "연결하는 중" : "연결하기"}
          </button>
        </div>
      )}
      {state?.error && <p className="t-footnote mt-3 text-red" role="alert">{state.error}</p>}
    </form>
  );
}
