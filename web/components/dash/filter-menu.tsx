"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";

export type FilterMenuOption = { value: string; label: string };

/**
 * 패널 머리의 거르기 메뉴 (정렬 · 담당 · 팀원 · 기간).
 * 닫힌 모양은 FilledSelect 와 같다: 라벨 + 28px 회색 알약(값 + 화살표), 누르는 자리는 40px(휴대폰 44px).
 * 열린 목록은 프로젝트 전환기와 같은 판 · 그림자 · 줄 모양. 모든 줄이 같은 x 에서 시작하고(들여쓰기 없음),
 * 묶음(예: 팀원)은 구분선 + 작은 라벨로 나눈다. 고른 줄은 옅은 파랑 바탕 + 파란 글자 + 오른쪽 체크.
 *
 * 접근성: 단일 선택 listbox. 버튼(aria-haspopup="listbox") → 목록(role="listbox") → 줄(role="option").
 * 키보드: 버튼에서 Enter · Space · ↓ · ↑ 로 열면 고른 줄에 포커스. 목록 안 ↑↓ · Home · End 로 옮기고(전환기처럼 끝에서 돌아감),
 * 첫 글자로 건너뛰기, Enter · Space 로 고르고 닫기. Esc · Tab · 바깥 누르기로 닫는다. 포커스는 버튼으로 돌아온다.
 * 포커스는 전환기와 같이 줄 자체로 옮긴다 (roving focus).
 * 패널이 넘치는 부분을 잘라 내므로 목록은 화면 기준(fixed)으로 띄우고, 화면 밖으로 나가지 않게 맞춘다.
 */
export function FilterMenu({
  label,
  value,
  onChange,
  options,
  group,
  className = "shrink-0",
  valueClassName = "",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: FilterMenuOption[];
  /** 아래쪽 묶음 (구분선 + 라벨). 비었으면 보이지 않는다 */
  group?: { label: string; options: FilterMenuOption[] };
  /** 바깥(라벨 + 알약)의 클래스. 기본은 줄어들지 않음(shrink-0). 긴 이름이 오는 칸은 "min-w-0" 을 넘겨 좁은 화면에서 값이 줄어들게 */
  className?: string;
  /** 값 글자에 더할 클래스 (예: 최대 너비) */
  valueClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; minWidth: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const labelId = useId();
  const groupId = useId();
  const optionId = useId();

  const groupOptions = group?.options ?? [];
  const all = [...options, ...groupOptions];
  const selected = all.find((o) => o.value === value) ?? options[0];

  const rows = () => Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? []);

  // 줄에 포커스. 브라우저 기본 스크롤은 쓰지 않는다 (넘침을 숨긴 패널까지 스크롤되면 패널 내용이 밀리고 목록이 닫힌다).
  // 대신 목록 안에서만 보이게 맞춘다
  const focusRow = (el: HTMLElement | undefined) => {
    if (!el) return;
    el.focus({ preventScroll: true });
    const box = el.parentElement?.closest<HTMLElement>("[data-scroll]") ?? el.closest<HTMLElement>("[data-scroll]");
    if (!box) return;
    const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    if (top < box.scrollTop + 4) box.scrollTop = top - 4;
    else if (top + el.offsetHeight > box.scrollTop + box.clientHeight - 4) box.scrollTop = top + el.offsetHeight - box.clientHeight + 4;
  };

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) button.current?.focus();
  }, []);

  const openMenu = () => {
    setPos(null);
    setOpen(true);
  };

  // 자리 잡기: 먼저 숨긴 채 그려 너비 · 높이를 잰 뒤, 버튼 아래(모자라면 위)에 화면 안으로 맞춰 둔다
  useLayoutEffect(() => {
    if (!open || pos) return;
    const r = button.current?.getBoundingClientRect();
    const m = menu.current;
    if (!r || !m) return;
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const w = Math.max(m.offsetWidth, r.width);
    const h = m.offsetHeight;
    // 왼쪽 끝을 버튼에 맞추되, 넘치면 버튼 오른쪽 끝에 맞추고, 그래도 넘치면 화면 가장자리 8px 안으로
    let left = r.left;
    if (left + w > vw - 8) left = r.right - w;
    left = Math.max(8, Math.min(left, vw - 8 - w));
    const up = vh - r.bottom < h + 12 && r.top > vh - r.bottom;
    // 위로 열 때도 transform 을 쓰지 않는다 (열림 애니메이션의 transform 과 겹치지 않게)
    setPos({ top: up ? Math.max(8, r.top - 2 - h) : r.bottom + 2, left, minWidth: r.width });
  }, [open, pos]);

  // 열리면 고른 줄에 포커스
  useEffect(() => {
    if (!open || !pos) return;
    const list = rows();
    focusRow(list.find((el) => el.getAttribute("aria-selected") === "true") ?? list[0]);
  }, [open, pos]);

  // 바깥 누르기 · 화면 크기 변경 · 바깥 스크롤이면 닫는다 (목록 안 스크롤은 그대로)
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (menu.current?.contains(e.target as Node) || button.current?.contains(e.target as Node)) return;
      const inside = menu.current?.contains(document.activeElement);
      setOpen(false);
      // 메뉴 안에 포커스가 있었다면 버튼으로 돌린다. 바깥의 다른 칸을 눌렀다면 그 칸이 포커스를 가져가므로 그대로 둔다
      if (inside) {
        setTimeout(() => {
          if (!document.activeElement || document.activeElement === document.body) button.current?.focus();
        });
      }
    };
    const onScroll = (e: Event) => {
      if (menu.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    const onResize = () => setOpen(false);
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

  const pick = (v: string) => {
    close(true);
    if (v !== value) onChange(v);
  };

  const onButtonKey = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (open) close(false);
      else openMenu();
    }
  };

  const onMenuKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const list = rows();
    const at = list.indexOf(document.activeElement as HTMLElement);
    const go = (i: number) => focusRow(list[(i + list.length) % list.length]);
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        go(at + 1);
        return;
      case "ArrowUp":
        e.preventDefault();
        go(at < 0 ? list.length - 1 : at - 1);
        return;
      case "Home":
        e.preventDefault();
        go(0);
        return;
      case "End":
        e.preventDefault();
        go(list.length - 1);
        return;
      case "Enter":
      case " ":
        e.preventDefault();
        if (at >= 0) pick(all[at].value);
        return;
      case "Escape":
        e.preventDefault();
        close(true);
        return;
      case "Tab":
        // 버튼으로 먼저 돌려 두면 Tab 은 버튼 다음 칸으로(Shift+Tab 은 버튼 앞 칸으로) 자연스럽게 간다
        button.current?.focus();
        setOpen(false);
        return;
    }
    // 첫 글자로 건너뛰기: 지금 줄 다음부터 그 글자로 시작하는 줄
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.trim()) {
      const ch = e.key.toLocaleLowerCase("ko");
      for (let k = 1; k <= all.length; k++) {
        const i = (at + k) % all.length;
        if (all[i].label.toLocaleLowerCase("ko").startsWith(ch)) {
          e.preventDefault();
          go(i);
          return;
        }
      }
    }
  };

  const row = (o: FilterMenuOption, i: number) => {
    const on = o.value === selected?.value;
    return (
      <div
        key={o.value}
        id={`${optionId}-${i}`}
        role="option"
        aria-selected={on}
        tabIndex={-1}
        title={o.label}
        onClick={() => pick(o.value)}
        className={`flex min-h-11 w-full cursor-pointer select-none items-center gap-2 rounded px-3 text-left text-[15px] leading-5 hover:bg-panel-hover focus-visible:bg-panel-hover focus-visible:outline-none! focus-visible:shadow-[inset_0_0_0_1.5px_var(--accent)] sm:min-h-10 sm:text-[14px] ${
          on ? "bg-[color-mix(in_srgb,var(--accent)_8%,transparent)] font-semibold text-accent" : "text-text"
        }`}
      >
        <span dir="auto" className="min-w-0 flex-1 truncate">
          {o.label}
        </span>
        {/* 체크 자리는 늘 비워 둔다: 고른 줄이 바뀌어도 긴 이름이 같은 자리에서 잘린다 */}
        <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${on ? "" : "invisible"}`}>
          <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
        </svg>
      </div>
    );
  };

  return (
    <div className={`relative inline-flex ${className}`}>
      <button
        ref={button}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`${label}: ${selected?.label ?? ""}`}
        title={selected && selected.label.length > 8 ? selected.label : undefined}
        onClick={() => (open ? close(false) : openMenu())}
        onKeyDown={onButtonKey}
        className="group/fm inline-flex h-11 min-w-0 cursor-pointer items-center gap-1.5 focus-visible:outline-none! sm:h-10"
      >
        <span id={labelId} className="shrink-0 whitespace-nowrap text-[12px] text-text-2">
          {label}
        </span>
        <span className="relative inline-flex min-w-0 items-center">
          <span
            aria-hidden
            className={`pointer-events-none absolute inset-x-0 top-1/2 h-7 -translate-y-1/2 rounded group-focus-visible/fm:outline-2 group-focus-visible/fm:outline-offset-2 group-focus-visible/fm:outline-accent ${
              open ? "bg-fill-2" : "bg-fill"
            }`}
          />
          <span dir="auto" className={`relative min-w-0 truncate py-0 pl-2 pr-6 text-[12px] font-semibold text-text ${valueClassName}`}>
            {selected?.label}
          </span>
          <svg aria-hidden viewBox="0 0 10 16" width="6" height="10" className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-text-2">
            <path d="M1 5.5 5 1.5l4 4M1 10.5l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </button>

      {open && (
        <div
          ref={menu}
          id={menuId}
          role="listbox"
          aria-labelledby={labelId}
          onKeyDown={onMenuKey}
          style={
            pos
              ? { top: pos.top, left: pos.left, minWidth: pos.minWidth }
              : { top: 0, left: 0, visibility: "hidden" }
          }
          className={`${pos ? "menu-in" : ""} fixed z-40 w-max max-w-[min(240px,calc(100vw-16px))] overflow-hidden rounded-lg bg-panel text-left shadow-[0_0_0_1px_var(--panel-line),0_16px_40px_-8px_rgba(0,0,0,0.28)]`}
        >
          <div data-scroll className="max-h-[min(55vh,360px)] overflow-y-auto overscroll-contain p-1 [scrollbar-width:thin]">
            {options.map((o, i) => row(o, i))}
            {group && groupOptions.length > 0 && (
              <>
                <div aria-hidden className="my-1 h-px bg-line-2" />
                <p id={groupId} aria-hidden className="label truncate px-3 pb-1 pt-1.5">
                  {group.label}
                </p>
                <div role="group" aria-labelledby={groupId}>
                  {groupOptions.map((o, i) => row(o, options.length + i))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
