"use client";

import { useId, useState, useTransition } from "react";
import { setMyRole } from "@/app/p/[slug]/settings/actions";
import { ROLE_LIST } from "@/lib/ui";
import { CheckIcon } from "@/components/project-settings/project-info-form";

const tall = "h-11 min-h-11 sm:h-10 sm:min-h-10";

// 이 프로젝트에서의 내 직군. 고른 뒤 "직군 바꾸기" 를 눌러야 바뀐다 (실수로 고른 값이 바로 저장되지 않게)
export function MyRoleForm({ slug, role }: { slug: string; role: string }) {
  const [saved, setSaved] = useState(role);
  const [value, setValue] = useState(role);
  const [result, setResult] = useState<{ ok?: string; error?: string }>({});
  const [pending, startTransition] = useTransition();
  const id = useId();
  const dirty = value !== saved;

  return (
    <form
      className="flex flex-col gap-3 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!dirty) return;
        setResult({});
        startTransition(async () => {
          const r = await setMyRole(slug, value);
          if (r?.error) setResult({ error: r.error });
          else {
            setSaved(value);
            setResult({ ok: r?.ok });
          }
        });
      }}
    >
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id} className="text-[12px] font-medium text-text-2">
          이 프로젝트에서 내 직군
        </label>
        <div className="flex flex-wrap gap-2">
          <select
            id={id}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setResult({});
            }}
            aria-describedby={`${id}-hint`}
            className={`input min-w-[140px] flex-1 text-[14px] sm:flex-none ${tall}`}
          >
            {ROLE_LIST.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <button disabled={pending || !dirty} className={`btn-primary ${tall}`}>
            {pending ? "바꾸는 중…" : "직군 바꾸기"}
          </button>
        </div>
        <p id={`${id}-hint`} className="text-[12px] text-text-2 break-keep">
          이 프로젝트의 내 할 일 직군도 함께 바뀌어요. 다른 프로젝트와 기본 직군은 그대로예요.
        </p>
      </div>
      <p role={result.error ? "alert" : "status"} className={result.error || result.ok ? "text-[13px] break-keep" : "sr-only"}>
        {result.error ? (
          <span className="text-danger">{result.error}</span>
        ) : result.ok ? (
          <span className="inline-flex items-center gap-1.5">
            <CheckIcon />
            {result.ok}
          </span>
        ) : null}
      </p>
    </form>
  );
}
