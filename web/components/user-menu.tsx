"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { signOut } from "@/app/actions";

export type MenuLink = { href: string; label: string };

// 좁은 화면 전용: 이름을 누르면 내 정보 · (프로젝트 안이면) 팀원 · 설정 · 관리 · 로그아웃이 펼쳐진다
export function UserMenu({ name, links = [] }: { name: string; links?: MenuLink[] }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const item = "flex h-11 w-full items-center px-3 text-left text-[14px] hover:bg-panel-hover";

  return (
    <div ref={box} className="relative sm:hidden">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls="user-menu"
        aria-label={`내 메뉴: ${name}`}
        onClick={() => setOpen((v) => !v)}
        className="grid size-11 place-items-center rounded hover:bg-panel-hover"
      >
        <span aria-hidden className="grid size-[30px] shrink-0 place-items-center rounded-full bg-fill-2 text-[12px] font-bold text-text">
          {Array.from(name.trim())[0] ?? "?"}
        </span>
      </button>
      {open && (
        <div id="user-menu" className="panel menu-in absolute right-0 top-[calc(100%+4px)] z-30 w-48 py-1 shadow-lg">
          <p className="truncate px-3 pb-1 pt-1.5 text-[12px] text-text-2" title={name}>
            {name}
          </p>
          <Link href="/settings" onClick={() => setOpen(false)} className={item}>
            내 정보
          </Link>
          {links.length > 0 && (
            <div className="border-t border-line-2 py-1">
              {links.map((l) => (
                <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className={item}>
                  {l.label}
                </Link>
              ))}
            </div>
          )}
          <form action={signOut} className="border-t border-line-2 pt-1">
            <button className={`${item} text-text-2`}>로그아웃</button>
          </form>
        </div>
      )}
    </div>
  );
}
