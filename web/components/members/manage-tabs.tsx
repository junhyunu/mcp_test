"use client";

import { useId, useOptimistic, useRef, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { MANAGE_TABS, type ManageTab } from "@/lib/members";

const LABEL: Record<ManageTab, string> = { members: "팀원", tasks: "할 일", logs: "작업 기록" };

/**
 * 관리 화면 탭 (관리자만): 팀원 · 할 일 · 작업 기록. 초대 창의 탭과 같은 모양 · 같은 키보드.
 * ←/→ 로 옮기면 바로 그 탭이 열리고(자동 활성화), Home/End 로 처음 · 끝. 선택된 탭만 tabIndex 0.
 * 탭을 바꾸면 주소(?tab=)를 router.replace 로 바꾼다 (뒤로 가기 기록을 쌓지 않는다, 스크롤은 그대로).
 * 세 탭 모두 그려 두고 hidden 으로 감추므로, 탭을 오가도 쓰던 칸이 사라지지 않는다.
 */
export function ManageTabs({
  tab: fromServer,
  counts,
  panels,
}: {
  tab: ManageTab;
  counts: Record<ManageTab, number>;
  panels: Record<ManageTab, ReactNode>;
}) {
  const router = useRouter();
  const base = useId();
  const list = useRef<HTMLDivElement>(null);
  const refs = useRef<Record<ManageTab, HTMLButtonElement | null>>({ members: null, tasks: null, logs: null });
  // 누른 탭을 바로 보여 주고, 주소 바꾸기가 끝나면 서버가 준 탭(같은 값)으로 넘어간다.
  // 다른 링크로 주소가 바뀌어도(예: "할 일 탭으로") 서버 값을 따른다
  const [tab, setTab] = useOptimistic(fromServer);
  const [, startTransition] = useTransition();

  const choose = (k: ManageTab) => {
    if (k === tab) return;
    startTransition(() => {
      setTab(k);
      // 지금 화면 주소에서 ?tab 만 바꾼다 (팀원 탭은 ?tab 없이). 다른 쿼리(예: ?invite=1)는 버린다
      router.replace(k === "members" ? window.location.pathname : `${window.location.pathname}?tab=${k}`, { scroll: false });
    });
    // 탭 줄이 상단 바 뒤로 올라가 있었다면 탭 줄이 보이는 자리까지만 내린다
    const el = list.current;
    if (el) {
      const top = el.getBoundingClientRect().top;
      const bar = 56;
      if (top < bar) window.scrollBy({ top: top - bar - 8 });
    }
  };

  const onKey = (e: React.KeyboardEvent) => {
    const i = MANAGE_TABS.indexOf(tab);
    let next = -1;
    if (e.key === "ArrowRight") next = (i + 1) % MANAGE_TABS.length;
    else if (e.key === "ArrowLeft") next = (i - 1 + MANAGE_TABS.length) % MANAGE_TABS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = MANAGE_TABS.length - 1;
    if (next < 0) return;
    e.preventDefault();
    const k = MANAGE_TABS[next];
    choose(k);
    refs.current[k]?.focus();
  };

  return (
    <>
      <div
        ref={list}
        role="tablist"
        aria-label="관리 항목"
        onKeyDown={onKey}
        className="mt-3 flex gap-1 overflow-x-auto border-b border-panel-line [scrollbar-width:none]"
      >
        {MANAGE_TABS.map((k) => {
          const selected = k === tab;
          return (
            <button
              key={k}
              ref={(el) => {
                refs.current[k] = el;
              }}
              type="button"
              role="tab"
              id={`${base}-tab-${k}`}
              aria-selected={selected}
              aria-controls={`${base}-panel-${k}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => choose(k)}
              className={`relative -mb-px inline-flex h-11 shrink-0 items-center gap-1.5 px-2.5 text-[13px] font-semibold sm:h-10 ${
                selected
                  ? "text-text after:absolute after:inset-x-1.5 after:bottom-0 after:h-0.5 after:rounded-full after:bg-accent"
                  : "text-text-2 hover:text-text"
              } focus-visible:outline-offset-[-2px]`}
            >
              {LABEL[k]}
              <span className="num text-[12px] font-medium text-text-2">{counts[k].toLocaleString("ko-KR")}</span>
            </button>
          );
        })}
      </div>

      {MANAGE_TABS.map((k) => (
        <div key={k} role="tabpanel" id={`${base}-panel-${k}`} aria-labelledby={`${base}-tab-${k}`} hidden={k !== tab}>
          {panels[k]}
        </div>
      ))}
    </>
  );
}
