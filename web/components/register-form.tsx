"use client";

import { useActionState } from "react";
import { registerMember, type FormState } from "@/app/actions";
import { ROLE_LIST } from "@/lib/ui";
import { GITHUB_ID_MAX } from "@/lib/profile";
import { FieldLabel } from "@/components/field-label";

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
  const id = `reg-${name}`;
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

// 로그인했지만 아직 프로필이 없는 계정: 깃허브 아이디 · 이름 · 기본 직군을 등록한다 (/welcome)
export function RegisterForm({ next, suggestedName = "" }: { next: string; suggestedName?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(registerMember, undefined);
  const errorFor = (field: string) => (state?.field === field ? state.error : undefined);
  const generalError = state?.error && !state.field ? state.error : undefined;

  return (
    <form action={action} className="flex flex-col">
      <input type="hidden" name="next" value={next} />
      <div className="flex flex-col gap-4">
        <Field name="github_id" label="깃허브 아이디" required hint="팀원에게 보이는 아이디예요. 나중에 내 정보에서 바꿀 수 있어요." error={errorFor("github_id")}>
          {(a11y) => (
            <input
              {...a11y}
              name="github_id"
              defaultValue={state?.values?.github_id}
              required
              maxLength={GITHUB_ID_MAX}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              className="input num h-11 sm:h-10"
            />
          )}
        </Field>
        <Field name="name" label="이름" required error={errorFor("name")}>
          {(a11y) => (
            <input
              {...a11y}
              name="name"
              defaultValue={state?.values?.name ?? suggestedName}
              required
              maxLength={40}
              autoComplete="name"
              className="input h-11 sm:h-10"
            />
          )}
        </Field>
        <Field name="role" label="기본 직군" required hint="프로젝트마다 다르게 바꿀 수 있어요" error={errorFor("role")}>
          {(a11y) => (
            <select {...a11y} name="role" required defaultValue={state?.values?.role ?? ""} className="input h-11 sm:h-10">
              <option value="" disabled>
                고르세요
              </option>
              {ROLE_LIST.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>

      {/* 글이 있으면 칸 묶음 ↔ 글 32 · 글 ↔ 버튼 10, 없으면 칸 묶음 ↔ 버튼 32 */}
      {generalError && (
        <p className="mt-8 text-[13px] text-danger" role="alert">
          {generalError}
        </p>
      )}
      <button disabled={pending} className={`btn-primary h-11 w-full ${generalError ? "mt-2.5" : "mt-8"}`}>
        {pending ? "등록하는 중" : "등록하고 시작하기"}
      </button>
    </form>
  );
}
