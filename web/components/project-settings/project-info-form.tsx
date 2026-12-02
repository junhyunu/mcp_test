"use client";

import { useActionState, useId, useMemo, useRef, useState } from "react";
import { updateProject } from "@/app/p/[slug]/settings/actions";
import type { FormState } from "@/app/actions";
import { CopyButton } from "@/components/copy-button";
import { FieldLabel, RequiredLegend } from "@/components/field-label";
import { charCount, PROJECT_DESC_MAX, PROJECT_NAME_MAX } from "@/lib/project-settings";

const tall = "h-11 min-h-11 sm:h-10 sm:min-h-10";

/** 글자 수: 한도에 가까우면 진하게, 넘으면 빨강 (색만으로 알리지 않게 "넘었어요" 를 덧붙인다) */
function Counter({ id, n, max }: { id: string; n: number; max: number }) {
  const over = n > max;
  return (
    <span id={id} className={`num shrink-0 text-[12px] ${over ? "font-semibold text-danger" : n >= max - 5 ? "text-text" : "text-text-2"}`}>
      {n}/{max}
      {over && <span className="ml-1 font-sans">넘었어요</span>}
    </span>
  );
}

/** 프로젝트 주소: 읽기 전용 + 복사. 누르면 전체가 선택된다 */
function AddressField({ url }: { url: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[12px] font-medium text-text-2">
        프로젝트 주소
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          ref={ref}
          readOnly
          value={url}
          dir="ltr"
          onClick={(e) => e.currentTarget.select()}
          aria-describedby={`${id}-hint`}
          className={`input num min-w-0 flex-1 bg-panel-head text-[13px] text-text-2 ${tall}`}
        />
        <CopyButton text={url} label="복사" name="프로젝트 주소 복사" selectTarget={ref} />
      </div>
      <p id={`${id}-hint`} className="text-[12px] text-text-2">
        주소는 프로젝트를 만들 때 정해서 바꿀 수 없어요.
      </p>
    </div>
  );
}

export function ProjectInfoForm({
  slug,
  url,
  name,
  description,
  canEdit,
}: {
  slug: string;
  /** 이 프로젝트 대시보드의 전체 주소 */
  url: string;
  name: string;
  description: string | null;
  canEdit: boolean;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    useMemo(() => updateProject.bind(null, slug), [slug]),
    undefined,
  );
  // 저장한 값이 새 기준이 된다 (저장 뒤 다시 바꿔야 버튼이 켜진다)
  const saved =
    state?.ok && state.values
      ? { name: state.values.name ?? name, description: state.values.description ?? "" }
      : { name, description: description ?? "" };
  const [v, setV] = useState({ name, description: description ?? "" });
  const nameId = useId();
  const descId = useId();

  if (!canEdit) {
    return (
      <div className="flex flex-col gap-4 p-4">
        <dl className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <dt className="text-[12px] font-medium text-text-2">이름</dt>
            <dd className="text-[15px] font-semibold [overflow-wrap:anywhere]">{name}</dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-[12px] font-medium text-text-2">설명</dt>
            <dd className={`text-[13px] [overflow-wrap:anywhere] ${description ? "" : "text-text-2"}`}>{description || "설명이 없어요."}</dd>
          </div>
        </dl>
        <AddressField url={url} />
        <p className="flex items-center gap-1.5 text-[12px] text-text-2">
          <LockIcon />
          이름과 설명은 관리자만 바꿀 수 있어요.
        </p>
      </div>
    );
  }

  const nameLen = charCount(v.name.trim());
  const descLen = charCount(v.description.trim());
  const dirty = v.name.trim() !== saved.name.trim() || v.description.trim() !== saved.description.trim();
  const invalid = nameLen === 0 || nameLen > PROJECT_NAME_MAX || descLen > PROJECT_DESC_MAX;
  const fieldError = (f: string) => (state?.error && state.field === f ? state.error : "");

  return (
    <form action={action} className="flex flex-col gap-4 p-4" noValidate>
      <RequiredLegend className="-mb-1" />
      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <FieldLabel htmlFor={nameId} required>
            이름
          </FieldLabel>
          <Counter id={`${nameId}-count`} n={nameLen} max={PROJECT_NAME_MAX} />
        </div>
        <input
          id={nameId}
          name="name"
          required
          value={v.name}
          onChange={(e) => setV({ ...v, name: e.target.value })}
          aria-invalid={Boolean(fieldError("name")) || nameLen > PROJECT_NAME_MAX || undefined}
          aria-describedby={`${nameId}-count${fieldError("name") ? ` ${nameId}-err` : ""}`}
          className={`input min-w-0 text-[14px] ${tall}`}
        />
        {fieldError("name") && (
          <p id={`${nameId}-err`} className="text-[12px] text-danger">
            {fieldError("name")}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor={descId} className="text-[12px] font-medium text-text-2">
            설명 <span className="font-normal">(선택)</span>
          </label>
          <Counter id={`${descId}-count`} n={descLen} max={PROJECT_DESC_MAX} />
        </div>
        <textarea
          id={descId}
          name="description"
          rows={3}
          value={v.description}
          onChange={(e) => setV({ ...v, description: e.target.value })}
          placeholder="팀원이 알아볼 수 있게 한 줄로 적어 주세요."
          aria-invalid={Boolean(fieldError("description")) || descLen > PROJECT_DESC_MAX || undefined}
          aria-describedby={`${descId}-count${fieldError("description") ? ` ${descId}-err` : ""}`}
          className="input min-h-[84px] min-w-0 resize-y py-2 text-[14px] leading-5 break-keep field-sizing-content"
        />
        {fieldError("description") && (
          <p id={`${descId}-err`} className="text-[12px] text-danger">
            {fieldError("description")}
          </p>
        )}
      </div>

      <AddressField url={url} />

      <div className="flex flex-wrap items-center gap-3 border-t border-line-2 pt-4">
        <button disabled={pending || !dirty || invalid} className={`btn-primary ${tall}`}>
          {pending ? "저장하는 중…" : "변경 사항 저장"}
        </button>
        {dirty && !pending && (
          <button type="button" onClick={() => setV(saved)} className={`btn-ghost text-text-2 ${tall}`}>
            되돌리기
          </button>
        )}
        <p role={state?.error && !state.field ? "alert" : "status"} className="min-w-0 flex-1 text-[13px] break-keep">
          {state?.error && !state.field ? (
            <span className="text-danger">{state.error}</span>
          ) : state?.ok && !dirty ? (
            <span className="inline-flex items-center gap-1.5">
              <CheckIcon />
              {state.ok}
            </span>
          ) : null}
        </p>
      </div>
    </form>
  );
}

export function CheckIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" className="shrink-0 text-st-done">
      <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function LockIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.5" className="shrink-0">
      <rect x="3.25" y="7" width="9.5" height="6.5" rx="1.25" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" strokeLinecap="round" />
    </svg>
  );
}
