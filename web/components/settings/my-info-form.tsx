"use client";

import { useActionState } from "react";
import type { Role } from "@/lib/data";
import { ROLE_LIST } from "@/lib/ui";
import { GITHUB_ID_MAX } from "@/lib/profile";
import { FieldLabel } from "@/components/field-label";
import { updateMyInfo } from "@/app/settings/actions";
import type { FormState } from "@/app/actions";

/** 라벨 · 칸 · 도움말 · 그 칸의 오류(바로 아래) */
function Field({
  name,
  label,
  hint,
  error,
  required,
  children,
}: {
  name: string;
  label: string;
  /** 꼭 적을 칸: 라벨 뒤 빨간 * (칸에는 required 를 함께 둔다) */
  required?: boolean;
  hint?: string;
  error?: string;
  children: (a11y: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => React.ReactNode;
}) {
  const id = `my-${name}`;
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  return (
    <div className="flex flex-col gap-1.5">
      <FieldLabel htmlFor={id} required={required}>
        {label}
      </FieldLabel>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": described || undefined })}
      {hint && (
        <p id={`${id}-hint`} className="text-[12px] text-text-3">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-[13px] text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function MyInfoForm({ me }: { me: { github_id: string; name: string; role: Role } }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateMyInfo, undefined);
  const errorFor = (field: string) => (state?.field === field ? state.error : undefined);
  const generalError = state?.error && !state.field ? state.error : undefined;

  return (
    <form action={action} className="flex flex-col gap-3 p-4">
      <Field name="github_id" label="깃허브 아이디" required hint="바꾸면 모든 프로젝트의 내 할 일과 기록에도 함께 반영돼요." error={errorFor("github_id")}>
        {(a11y) => (
          <input
            {...a11y}
            name="github_id"
            required
            maxLength={GITHUB_ID_MAX}
            autoCapitalize="none"
            spellCheck={false}
            defaultValue={state?.values?.github_id ?? me.github_id}
            className="input num h-11 min-h-11 sm:h-10 sm:min-h-10"
          />
        )}
      </Field>
      <Field name="name" label="이름" required error={errorFor("name")}>
        {(a11y) => (
          <input {...a11y} name="name" required maxLength={40} defaultValue={state?.values?.name ?? me.name} className="input h-11 min-h-11 sm:h-10 sm:min-h-10" />
        )}
      </Field>
      <Field name="role" label="기본 직군" required hint="프로젝트마다 다르게 바꿀 수 있어요" error={errorFor("role")}>
        {(a11y) => (
          <select {...a11y} name="role" required defaultValue={state?.values?.role ?? me.role} className="input h-11 min-h-11 w-full sm:h-10 sm:min-h-10 sm:w-[200px]">
            {ROLE_LIST.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        )}
      </Field>
      <div className="flex items-center gap-3 pt-1">
        <button disabled={pending} className="btn-primary h-11 min-h-11 sm:h-10 sm:min-h-10">
          {pending ? "저장하는 중…" : "변경 사항 저장"}
        </button>
        <p className="text-[13px]" role={generalError ? "alert" : "status"}>
          {generalError ? <span className="text-danger">{generalError}</span> : state?.ok ? <span className="text-st-done">{state.ok}</span> : null}
        </p>
      </div>
    </form>
  );
}
