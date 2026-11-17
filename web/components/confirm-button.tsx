"use client";

import { useState, useTransition } from "react";
import type { FormState } from "@/app/actions";

// 확인 창을 띄운 뒤 서버 액션을 실행하는 버튼. 실패 문구는 버튼 옆에 보여 준다
export function ConfirmButton({
  message,
  onConfirm,
  children,
  className = "t-footnote font-semibold text-red",
}: {
  message: string;
  onConfirm: () => Promise<FormState>;
  children: React.ReactNode;
  className?: string;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();

  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        disabled={pending}
        className={`pressable disabled:opacity-50 ${className}`}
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
        <span role="alert" className="t-caption mt-1 max-w-56 text-right text-red">
          {error}
        </span>
      )}
    </span>
  );
}
