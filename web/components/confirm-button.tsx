"use client";

import { useState, useTransition } from "react";
import type { FormState } from "@/app/actions";

// 확인 창을 띄운 뒤 서버 액션을 실행하는 버튼. 실패 문구는 버튼 옆에 보여 준다
export function ConfirmButton({
  message,
  onConfirm,
  children,
  label,
  className = "text-[12px] font-semibold text-danger hover:underline",
}: {
  message: string;
  onConfirm: () => Promise<FormState>;
  children: React.ReactNode;
  /** 아이콘만 있는 버튼의 이름 */
  label?: string;
  className?: string;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();

  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        disabled={pending}
        aria-label={label}
        title={label}
        className={`disabled:opacity-50 ${className}`}
        onClick={() => {
          if (!window.confirm(message)) return;
          setError(undefined);
          startTransition(async () => {
            const res = await onConfirm();
            if (res?.error) setError(res.error);
          });
        }}
      >
        {pending ? "처리 중" : children}
      </button>
      {error && (
        <span role="alert" className="mt-1 max-w-56 text-right text-[12px] text-danger">
          {error}
        </span>
      )}
    </span>
  );
}
