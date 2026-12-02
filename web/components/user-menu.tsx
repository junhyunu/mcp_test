"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { signOut } from "@/app/actions";

// 좁은 화면 전용: 이름을 누르면 내 정보 · (프로젝트 관리자면) 관리자 · 로그아웃이 펼쳐진다
export function UserMenu({ name, adminHref }: { name: string; adminHref?: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const item = "flex h-10 w-full items-center px-3 text-left text-[13px] hover:bg-panel-hover";

  return (
    <div ref={box} className="relative sm:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="user-menu"
        onClick={() => setOpen((v) => !v)}
        className="flex h-8 max-w-[12ch] items-center gap-1.5 rounded px-2 text-[13px] text-text-2 hover:bg-panel-hover hover:text-text"
      >
        <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" className="shrink-0">
          <circle cx="8" cy="5.5" r="2.75" />
          <path d="M2.75 14c.6-2.6 2.7-4 5.25-4s4.65 1.4 5.25 4" strokeLinecap="round" />
        </svg>
        <span className="truncate">{name}</span>
        <svg aria-hidden viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.6" className="shrink-0">
          <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div id="user-menu" className="panel absolute right-0 top-10 z-30 w-40 py-1 shadow-lg">
          <Link href="/settings" onClick={() => setOpen(false)} className={item}>
            내 정보
          </Link>
          {adminHref && (
            <Link href={adminHref} onClick={() => setOpen(false)} className={item}>
              관리자
            </Link>
          )}
          <form action={signOut} className="border-t border-panel-line">
            <button className={`${item} text-text-2`}>로그아웃</button>
          </form>
        </div>
      )}
    </div>
  );
}
