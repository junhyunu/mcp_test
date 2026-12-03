"use client";

import { useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import type { FormState } from "@/app/actions";
import { DialogShell } from "@/components/dash/dialog";
import { OFFLINE, TALL } from "@/components/discuss/bits";

/**
 * 지우기 같은 되돌릴 수 없는 일의 확인 창. 누르는 버튼(trigger)과 창을 함께 그린다.
 * 확인을 누르면 onConfirm 을 부르고, 실패하면 창 안에 오류를 보여 준다(창은 열린 채). 성공하면 닫는다.
 */
export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  pendingLabel,
  onConfirm,
  onDone,
  trigger,
  triggerLabel,
  triggerClassName,
}: {
  title: string;
  message: React.ReactNode;
  confirmLabel: string;
  pendingLabel: string;
  onConfirm: () => Promise<FormState>;
  /** 성공한 뒤 (창을 닫은 다음) */
  onDone?: () => void;
  trigger: React.ReactNode;
  triggerLabel?: string;
  triggerClassName: string;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const close = () => {
    if (pending) return;
    setOpen(false);
    setError(undefined);
  };

  return (
    <>
      <button type="button" className={triggerClassName} aria-label={triggerLabel} onClick={() => setOpen(true)}>
        {trigger}
      </button>
      <DialogShell open={open} onClose={close} title={title}>
        <div className="flex flex-col gap-4 break-keep" aria-busy={pending}>
          <div className="text-[14px] leading-[22px]">{message}</div>
          {error && (
            <p role="alert" className="text-[13px] text-danger">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" data-autofocus onClick={close} disabled={pending} className={`btn-ghost text-text-2 ${TALL}`}>
              취소
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setError(undefined);
                startTransition(async () => {
                  let r: FormState;
                  try {
                    r = await onConfirm();
                  } catch (err) {
                    unstable_rethrow(err); // 지운 뒤 목록으로 가는 이동(redirect)은 그대로
                    setError(OFFLINE);
                    return;
                  }
                  if (r?.error) {
                    setError(r.error);
                    return;
                  }
                  setOpen(false);
                  onDone?.();
                });
              }}
              className={`btn-ghost text-danger shadow-[inset_0_0_0_1px_var(--danger)] ${TALL}`}
            >
              {pending ? pendingLabel : confirmLabel}
            </button>
          </div>
        </div>
      </DialogShell>
    </>
  );
}
