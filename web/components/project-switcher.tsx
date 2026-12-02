"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { ProjectRef } from "@/lib/data";

/** 전환기 한 줄에 필요한 것: 이름 · 관리자 여부 · 내 할 일 수 */
export type SwitcherProject = ProjectRef & { myOpen?: number };

/**
 * 상단 바의 프로젝트 전환기: 지금 프로젝트 이름 버튼 → 내 프로젝트 메뉴.
 * 키보드: 버튼에서 Enter · Space · ↓ 로 열고(첫 줄로), ↑ 로 열면 마지막 줄로.
 * 메뉴 안 ↑↓ · Home · End 로 옮기고, Esc · 바깥 누르기 · Tab 으로 닫는다. Esc 로 닫으면 버튼으로 포커스가 돌아온다.
 */
export function ProjectSwitcher({ current, projects }: { current: ProjectRef; projects: SwitcherProject[] }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  // 열 때 어느 줄에 포커스를 둘지 ("first" | "last")
  const focusOnOpen = useRef<"first" | "last">("first");
  const menuId = useId();
  const labelId = useId();

  // 지금 프로젝트가 목록에 없을 수도 있다 (막 들어온 직후 등). 그래도 메뉴 맨 위에 보인다
  const list: SwitcherProject[] = projects.some((p) => p.slug === current.slug) ? projects : [current, ...projects];

  const items = () => Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);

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
      // 메뉴 안에 포커스가 있었다면 버튼으로 돌린다 (바깥의 다른 칸을 눌렀다면 그 칸이 포커스를 가져간다)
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
        // 메뉴를 닫고 포커스는 자연스러운 다음 칸으로
        setOpen(false);
        break;
      case " ":
        // 링크는 Space 로 눌리지 않으므로 직접 누른다
        if (at >= 0) {
          e.preventDefault();
          all[at].click();
        }
        break;
    }
  };

  const row =
    "flex w-full items-center gap-2.5 rounded px-2.5 text-left hover:bg-panel-hover focus-visible:bg-panel-hover focus-visible:outline-none! focus-visible:shadow-[inset_0_0_0_1.5px_var(--accent)]";

  return (
    <div ref={box} className="flex min-w-0 sm:relative">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`프로젝트 전환: 지금 ${current.name}`}
        title={current.name}
        onClick={() => (open ? close(false) : openWith("first"))}
        onKeyDown={onButtonKey}
        className={`-ml-1.5 flex h-11 min-w-0 items-center gap-1.5 rounded px-1.5 text-[14px] font-medium text-text hover:bg-fill sm:-ml-2 sm:h-10 sm:max-w-[32ch] sm:pl-2 sm:pr-1.5 ${
          open ? "bg-fill" : ""
        }`}
      >
        <span dir="auto" className="min-w-0 truncate">{current.name}</span>
        <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-text-2">
          <path d="M5 6.5 8 3.5l3 3M5 9.5l3 3 3-3" />
        </svg>
      </button>

      {open && (
        <div
          ref={menu}
          id={menuId}
          role="menu"
          aria-labelledby={labelId}
          onKeyDown={onMenuKey}
          className="menu-in absolute left-2 right-2 top-[calc(100%-4px)] z-30 overflow-hidden rounded-lg bg-panel shadow-[0_0_0_1px_var(--panel-line),0_16px_40px_-8px_rgba(0,0,0,0.28)] sm:left-[-8px] sm:right-auto sm:top-[calc(100%+6px)] sm:w-[320px]"
        >
          <p id={labelId} role="none" className="label px-3.5 pb-1 pt-2.5">
            내 프로젝트
          </p>
          <div className="max-h-[min(55vh,400px)] overflow-y-auto overscroll-contain p-1 [scrollbar-width:thin]" role="none">
            {list.map((p) => {
              const isCurrent = p.slug === current.slug;
              return (
                <Link
                  key={p.slug}
                  href={`/p/${p.slug}`}
                  role="menuitem"
                  tabIndex={-1}
                  title={p.name}
                  aria-current={isCurrent ? "page" : undefined}
                  onClick={() => setOpen(false)}
                  className={`${row} min-h-12 py-1.5 ${isCurrent ? "bg-[color-mix(in_srgb,var(--accent)_8%,transparent)]" : ""}`}
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span dir="auto" className={`truncate text-[15px] leading-5 sm:text-[14px] ${isCurrent ? "font-semibold text-accent" : "text-text"}`}>
                      {p.name}
                    </span>
                    {p.myOpen !== undefined && (
                      <span className="text-[12px] leading-4 text-text-2">
                        내 할 일 <span className="num">{p.myOpen}</span>
                      </span>
                    )}
                  </span>
                  {p.isAdmin && (
                    <span className="inline-flex h-[18px] shrink-0 items-center self-start rounded-[3px] px-[5px] text-[11px] font-semibold text-text-2 shadow-[inset_0_0_0_1px_var(--panel-line)] mt-px">
                      관리자
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
          <div role="separator" className="mx-1 h-px bg-line-2" />
          <div className="p-1" role="none">
            <Link href="/projects?new=1" role="menuitem" tabIndex={-1} onClick={() => setOpen(false)} className={`${row} min-h-11 gap-1.5 text-[14px] text-text-2 hover:text-text sm:min-h-10`}>
              <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" className="shrink-0">
                <path d="M8 3v10M3 8h10" />
              </svg>
              프로젝트 추가
            </Link>
            <Link href="/projects" role="menuitem" tabIndex={-1} onClick={() => setOpen(false)} className={`${row} min-h-11 text-[14px] text-text-2 hover:text-text sm:min-h-10`}>
              모든 프로젝트 보기
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
