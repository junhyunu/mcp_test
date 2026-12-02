"use client";

import { useEffect, useState } from "react";

/**
 * 프로젝트 나가기 · 삭제 뒤 /projects?done=… 로 돌아왔을 때 한 번 보여 주는 알림.
 * 문구는 서버가 정해 둔 것만 넘긴다. 보여 준 뒤 주소에서 done 을 지워 새로고침하면 다시 뜨지 않는다.
 */
export function DoneNotice({ text }: { text: string }) {
  const [open, setOpen] = useState(true);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("done")) return;
    url.searchParams.delete("done");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }, []);

  return (
    <div role="status" aria-live="polite" className={open ? "mt-4" : "sr-only"}>
      {open && (
        <p className="panel flex items-center gap-2 py-1 pl-3 pr-1 text-[13px] break-keep">
          <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" className="shrink-0 text-st-done">
            <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="min-w-0 flex-1">{text}</span>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="알림 닫기"
            className="grid size-11 shrink-0 place-items-center rounded text-text-2 hover:bg-panel-hover sm:size-10"
          >
            <svg aria-hidden viewBox="0 0 12 12" width="10" height="10" stroke="currentColor" strokeWidth="1.6">
              <path d="M2 2l8 8M10 2l-8 8" strokeLinecap="round" />
            </svg>
          </button>
        </p>
      )}
    </div>
  );
}
