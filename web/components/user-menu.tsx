"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { signOut } from "@/app/actions";

export type MenuLink = { href: string; label: string };

/**
 * 이름 메뉴 (PC · 휴대폰 같은 메뉴): 내 정보 · 로그아웃.
 * links(프로젝트 안 관리/팀원 · 설정)는 휴대폰에서만 메뉴 안에 보인다 (PC 는 상단 바에 따로 있다).
 * 키보드는 프로젝트 전환기와 같다: 버튼에서 Enter · Space · ↓ 로 열고(첫 줄로), ↑ 로 열면 마지막 줄로.
 * 메뉴 안 ↑↓ · Home · End 로 옮기고, Esc · 바깥 누르기 · Tab 으로 닫는다. Esc 로 닫으면 버튼으로 포커스가 돌아온다.
 */
export function UserMenu({ name, links = [] }: { name: string; links?: MenuLink[] }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const focusOnOpen = useRef<"first" | "last">("first");
  const menuId = useId();
  const labelId = useId();

  // 화면에 보이는 줄만 (PC 에서 숨긴 휴대폰 전용 줄은 건너뛴다)
  const items = () =>
    Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []).filter((el) => el.getClientRects().length > 0);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) button.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const all = items();
    (focusOnOpen.current === "last" ? all[all.length - 1] : all[0])?.focus();

    const onDown = (e: PointerEvent) => {
      if (box.current?.contains(e.target as Node)) return;
      const inside = menu.current?.contains(document.activeElement);
      setOpen(false);
      if (inside) button.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const openWith = (where: "first" | "last") => {
    focusOnOpen.current = where;
    setOpen(true);
  };

  const onButtonKey = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (open) close(false);
      else openWith("first");
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      openWith("last");
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      close(true);
    }
  };

  const onMenuKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const all = items();
    const at = all.indexOf(document.activeElement as HTMLElement);
    const go = (i: number) => all[(i + all.length) % all.length]?.focus();
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        go(at + 1);
        break;
      case "ArrowUp":
        e.preventDefault();
        go(at < 0 ? all.length - 1 : at - 1);
        break;
      case "Home":
        e.preventDefault();
        go(0);
        break;
      case "End":
        e.preventDefault();
        go(all.length - 1);
        break;
      case "Escape":
        e.preventDefault();
        close(true);
        break;
      case "Tab":
        setOpen(false);
        break;
      case " ":
        // 링크는 Space 로 눌리지 않으므로 직접 누른다 (로그아웃 버튼도 같은 길로)
        if (at >= 0) {
          e.preventDefault();
          all[at].click();
        }
        break;
    }
  };

  const row =
    "flex min-h-11 w-full items-center rounded px-2.5 text-left text-[14px] hover:bg-panel-hover focus-visible:bg-panel-hover focus-visible:outline-none! focus-visible:shadow-[inset_0_0_0_1.5px_var(--accent)] sm:min-h-10";

  return (
    <div ref={box} className="relative">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`내 메뉴: ${name}`}
        title={name}
        onClick={() => (open ? close(false) : openWith("first"))}
        onKeyDown={onButtonKey}
        className={`flex size-11 items-center justify-center gap-1.5 rounded hover:bg-panel-hover hover:text-text sm:h-10 sm:w-auto sm:max-w-[18ch] sm:px-2 sm:text-[13px] sm:text-text-2 ${
          open ? "bg-panel-hover sm:text-text" : ""
        }`}
      >
        {/* 휴대폰: 이름 첫 글자 동그라미 */}
        <span aria-hidden className="grid size-[30px] shrink-0 place-items-center rounded-full bg-fill-2 text-[12px] font-bold text-text sm:hidden">
          {Array.from(name.trim())[0] ?? "?"}
        </span>
        {/* PC: 사람 표시 · 이름 · 펼침 표시 */}
        <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" className="hidden shrink-0 sm:block">
          <circle cx="8" cy="5.5" r="2.75" />
          <path d="M2.75 14c.6-2.6 2.7-4 5.25-4s4.65 1.4 5.25 4" strokeLinecap="round" />
        </svg>
        <span dir="auto" className="hidden min-w-0 truncate sm:block">
          {name}
        </span>
        <svg aria-hidden viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={`hidden shrink-0 transition-transform motion-reduce:transition-none sm:block ${open ? "rotate-180" : ""}`}>
          <path d="m4.5 6.5 3.5 3.5 3.5-3.5" />
        </svg>
      </button>

      {open && (
        <div
          ref={menu}
          id={menuId}
          role="menu"
          aria-labelledby={labelId}
          onKeyDown={onMenuKey}
          className="menu-in absolute right-0 top-[calc(100%+4px)] z-30 w-52 overflow-hidden rounded-lg bg-panel shadow-[0_0_0_1px_var(--panel-line),0_16px_40px_-8px_rgba(0,0,0,0.28)]"
        >
          <p id={labelId} role="none" dir="auto" className="truncate px-3.5 pb-1 pt-2.5 text-[12px] text-text-2" title={name}>
            {name}
          </p>
          <div className="p-1" role="none">
            <Link href="/settings" role="menuitem" tabIndex={-1} onClick={() => setOpen(false)} className={`${row} text-text`}>
              내 정보
            </Link>
          </div>
          {links.length > 0 && (
            <div role="none" className="sm:hidden">
              <div role="separator" className="mx-1 h-px bg-line-2" />
              <div className="p-1" role="none">
                {links.map((l) => (
                  <Link key={l.href} href={l.href} role="menuitem" tabIndex={-1} onClick={() => setOpen(false)} className={`${row} text-text`}>
                    {l.label}
                  </Link>
                ))}
              </div>
            </div>
          )}
          <div role="separator" className="mx-1 h-px bg-line-2" />
          <form action={signOut} className="p-1" role="none">
            <button type="submit" role="menuitem" tabIndex={-1} className={`${row} text-text-2 hover:text-text`}>
              로그아웃
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
