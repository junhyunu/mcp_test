"use client";

import { useSyncExternalStore } from "react";

type Mode = "auto" | "light" | "dark";
const KEY = "dayline-theme";
const NEXT: Record<Mode, Mode> = { auto: "light", light: "dark", dark: "auto" };
const NAME: Record<Mode, string> = { auto: "자동", light: "라이트", dark: "다크" };

// 지금 적용된 모드 = <html data-theme> (layout 의 인라인 스크립트가 저장값으로 설정)
function read(): Mode {
  const v = document.documentElement.getAttribute("data-theme");
  return v === "light" || v === "dark" ? v : "auto";
}

const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function apply(mode: Mode) {
  const html = document.documentElement;
  if (mode === "auto") html.removeAttribute("data-theme");
  else html.setAttribute("data-theme", mode);
  try {
    if (mode === "auto") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, mode);
  } catch {
    // 저장이 막힌 브라우저: 이번 화면에만 적용
  }
  listeners.forEach((fn) => fn());
}

// 화면 모드: 자동(OS) → 라이트 → 다크
export function ThemeToggle() {
  const mode = useSyncExternalStore(subscribe, read, () => "auto" as Mode);

  return (
    <button
      type="button"
      onClick={() => {
        apply(NEXT[mode]);
      }}
      aria-label={`화면 모드: ${NAME[mode]}. 눌러서 ${NAME[NEXT[mode]]}(으)로 바꾸기`}
      title={`화면 모드: ${NAME[mode]}`}
      className="btn-ghost h-11 min-h-11 w-11 gap-1.5 px-0 text-text-2 max-sm:shadow-none sm:h-10 sm:min-h-10 sm:w-auto sm:px-2.5"
    >
      <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5">
        {mode === "light" ? (
          <>
            <circle cx="8" cy="8" r="3" />
            <path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" strokeLinecap="round" />
          </>
        ) : mode === "dark" ? (
          <path d="M13.5 9.5A5.5 5.5 0 0 1 6.5 2.5a5.5 5.5 0 1 0 7 7Z" strokeLinejoin="round" />
        ) : (
          <>
            <circle cx="8" cy="8" r="5.5" />
            <path d="M8 2.5v11A5.5 5.5 0 0 0 8 2.5Z" fill="currentColor" stroke="none" />
          </>
        )}
      </svg>
      <span className="hidden text-[12px] font-medium sm:inline">{NAME[mode]}</span>
    </button>
  );
}
