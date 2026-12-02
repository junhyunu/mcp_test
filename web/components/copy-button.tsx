"use client";

import { useEffect, useRef, useState } from "react";

/**
 * 누르면 text 를 복사하고 2초 동안 "복사했어요"로 바뀐다 (따로 둔 aria-live="polite" 자리로 알린다).
 * 클립보드를 쓸 수 없으면(권한 · http 등) selectTarget 의 글자를 선택해 두고 4초 동안 "직접 복사해 주세요"로 바뀐다.
 * name(화면 읽기용 이름)은 평소에만 쓴다. 바뀐 상태에서는 보이는 글자가 곧 이름이다 (WCAG 2.5.3)
 */
export function CopyButton({
  text,
  label = "복사",
  name,
  selectTarget,
  className = "btn-ghost h-11 min-h-11 sm:h-10 sm:min-h-10",
}: {
  text: string;
  /** 평소 버튼 글자 */
  label?: string;
  /** 화면 읽기용 버튼 이름. 한 화면에 복사 버튼이 여럿이면 무엇을 복사하는지까지 (예: "주소 복사"). 보이는 글자를 포함해야 한다 */
  name?: string;
  /** 복사에 실패했을 때 선택해 줄 입력 칸 */
  selectTarget?: React.RefObject<HTMLInputElement | null>;
  className?: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const settle = (next: "copied" | "manual") => {
    setState(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), next === "copied" ? 2000 : 4000);
  };

  const copy = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("no clipboard");
      await navigator.clipboard.writeText(text);
      settle("copied");
    } catch {
      const input = selectTarget?.current;
      if (input) {
        input.focus();
        input.select();
      }
      settle("manual");
    }
  };

  return (
    <>
      <button type="button" onClick={copy} aria-label={state === "idle" ? name : undefined} className={`${className} min-w-[88px]`}>
        {state === "copied" ? (
          <>
            <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" className="shrink-0 text-st-done">
              <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            복사했어요
          </>
        ) : state === "manual" ? (
          "직접 복사해 주세요"
        ) : (
          <>
            <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" className="shrink-0">
              <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
              <path d="M10.5 3.5v-.5a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h.5" strokeLinecap="round" />
            </svg>
            {label}
          </>
        )}
      </button>
      {/* 버튼 글자가 바뀌는 것만으로는 읽히지 않을 수 있어 알림 자리를 따로 둔다 */}
      <span aria-live="polite" className="sr-only">
        {state === "copied" ? "복사했어요" : state === "manual"
            ? selectTarget
              ? "자동으로 복사하지 못했어요. 주소를 선택해 두었으니 직접 복사해 주세요."
              : "자동으로 복사하지 못했어요. 내용을 직접 선택해 복사해 주세요."
            : ""}
      </span>
    </>
  );
}
