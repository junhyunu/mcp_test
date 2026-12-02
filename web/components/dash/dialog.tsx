"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** 창 안에 요청 중인 곳이 있는가 */
const isBusy = (d: HTMLElement | null) => !!d?.querySelector('[aria-busy="true"]');

/**
 * 작은 창의 틀 (열림 상태는 부르는 쪽이 갖는다).
 * <dialog> 기본 동작: Esc 로 닫힘, 바깥은 조작 불가, 열면 첫 입력칸에 포커스, 닫으면 연 버튼으로 포커스가 돌아간다.
 */
export function DialogShell({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const downOnBackdrop = useRef(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // data-autofocus 가 있으면 그 칸, 없으면 첫 입력칸. 숨은 영역(hidden, 예: 고르지 않은 탭) 안의 것은 건너뛴다
      const first = (sel: string) =>
        Array.from(d.querySelectorAll<HTMLElement>(sel)).find((el) => !el.closest("[hidden]"));
      (first("[data-autofocus]") ?? first("input, select, textarea"))?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);

  // 안에서 요청 중(aria-busy="true")이면 Esc 로 닫지 않는다. 누른 버튼이 꺼지면 포커스가 창 밖(body)으로 빠지므로 window 에서 잡는다
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isBusy(ref.current)) e.preventDefault();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label={title}
      onClose={onClose}
      onCancel={(e) => {
        if (isBusy(ref.current)) e.preventDefault();
      }}
      onMouseDown={(e) => {
        downOnBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (downOnBackdrop.current && e.target === e.currentTarget) onClose(); // 바깥(배경) 누르면 닫힘
      }}
    >
      {open && (
        <>
          <div className="flex items-center justify-between border-b border-panel-line py-2 pl-4 pr-2">
            <h2 className="text-[14px] font-semibold">{title}</h2>
            <button type="button" onClick={onClose} aria-label="닫기" className="btn-ghost size-11 min-h-11 px-0 text-text-2 sm:size-10 sm:min-h-10">
              <svg aria-hidden viewBox="0 0 12 12" width="10" height="10" stroke="currentColor" strokeWidth="1.6">
                <path d="M2 2l8 8M10 2l-8 8" strokeLinecap="round" />
              </svg>
            </button>
          </div>
          <div className="p-4">{children}</div>
        </>
      )}
    </dialog>
  );
}

// 버튼을 누르면 뜨는 작은 창. 내용은 close() 를 받아 저장 성공 때 닫는다.
export function Dialog({
  trigger,
  triggerLabel,
  triggerClassName = "btn-primary",
  title,
  children,
}: {
  trigger: React.ReactNode;
  /** 아이콘만 있는 버튼의 이름 (화면 읽기 · 마우스 올림 설명) */
  triggerLabel?: string;
  triggerClassName?: string;
  title: string;
  children: (close: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <button type="button" className={triggerClassName} aria-label={triggerLabel} title={triggerLabel} onClick={() => setOpen(true)}>
        {trigger}
      </button>
      <DialogShell open={open} onClose={close} title={title}>
        {children(close)}
      </DialogShell>
    </>
  );
}
