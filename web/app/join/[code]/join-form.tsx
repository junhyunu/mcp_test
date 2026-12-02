"use client";

import { useActionState, useId, useMemo } from "react";
import { joinByLink } from "@/app/join/[code]/actions";
import { ROLE_LIST } from "@/lib/ui";
import type { FormState } from "@/app/actions";

/** 참여 확인: 이 프로젝트에서의 직군 + [참여하기] */
export function JoinForm({ code, defaultRole }: { code: string; defaultRole: string }) {
  const bound = useMemo(() => joinByLink.bind(null, code), [code]);
  const [state, action, pending] = useActionState<FormState, FormData>(bound, undefined);
  const id = useId();
  const initial = state?.values?.role || ((ROLE_LIST as readonly string[]).includes(defaultRole) ? defaultRole : ROLE_LIST[0]);
  const roleError = Boolean(state?.error && state.field === "role");

  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-role`} className="text-[12px] font-medium text-text-2">
          이 프로젝트에서 내 직군
        </label>
        <select
          key={initial}
          id={`${id}-role`}
          name="role"
          defaultValue={initial}
          aria-invalid={roleError || undefined}
          aria-describedby={`${id}-hint`}
          className="input h-11 text-[14px] sm:h-10"
        >
          {ROLE_LIST.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <p id={`${id}-hint`} className="text-[12px] leading-[18px] text-text-2">
          기본 직군이 미리 골라져 있어요. 참여한 뒤 프로젝트 설정에서 바꿀 수 있어요.
        </p>
      </div>
      {state?.error && (
        <p role="alert" className="text-[13px] text-danger">
          {state.error}
        </p>
      )}
      <button disabled={pending} className="btn-primary h-11 min-h-11 w-full text-[14px]">
        {pending ? "참여하는 중…" : "참여하기"}
      </button>
    </form>
  );
}
