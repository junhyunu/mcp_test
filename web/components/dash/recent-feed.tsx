"use client";

import { useState } from "react";
import type { Member, Task, WorkLog } from "@/lib/data";
import { kstDate, shortTime, weekStartKst } from "@/lib/dashboard";
import { displayName, taskNo } from "@/lib/ui";
import { Empty, Panel } from "@/components/dash/panel";
import { LogRowActions } from "@/components/dash/row-actions";

type Period = "전체" | "오늘" | "이번 주" | "이번 달" | "직접 설정";
const PERIODS: Period[] = ["전체", "오늘", "이번 주", "이번 달", "직접 설정"];
const PAGE = 20; // 처음 보이는 건수 · 더 보기 한 번에 늘어나는 건수

const time = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });
const dateInput = "num h-7 min-w-0 flex-1 rounded bg-fill px-2 text-[12px] text-text";

// 최근 기록 (팀 전체): 기간으로 거르고, 길면 더 보기
export function RecentFeed({
  slug,
  logs,
  tasks,
  members,
  me,
  today,
}: {
  slug: string;
  logs: WorkLog[];
  tasks: Task[];
  members: Member[];
  me?: string;
  today: string;
}) {
  const [period, setPeriod] = useState<Period>("전체");
  const [from, setFrom] = useState(weekStartKst(today));
  const [to, setTo] = useState(today);
  const [shown, setShown] = useState(PAGE);

  // 날짜는 모두 한국 달력 기준 (YYYY-MM-DD 문자열 비교)
  const inPeriod = (l: WorkLog) => {
    if (period === "전체") return true;
    const ymd = kstDate(l.logged_at);
    if (period === "오늘") return ymd === today;
    if (period === "이번 주") return ymd >= weekStartKst(today);
    if (period === "이번 달") return ymd.slice(0, 7) === today.slice(0, 7);
    return (!from || ymd >= from) && (!to || ymd <= to);
  };
  const matched = logs.filter(inPeriod);
  const visible = matched.slice(0, shown);
  const rest = matched.length - visible.length;

  return (
    <Panel
      id="recent"
      label="최근 기록"
      className="md:col-span-2 lg:col-span-4"
      aside={
        <>
          <span>
            <span className="num">{matched.length}</span>건
          </span>
          <label className="relative">
            <span className="sr-only">기록 기간</span>
            <select
              value={period}
              onChange={(e) => {
                setPeriod(e.target.value as Period);
                setShown(PAGE);
              }}
              className="h-7 cursor-pointer appearance-none rounded bg-fill py-0 pl-2 pr-6 text-[12px] font-semibold text-text"
            >
              {PERIODS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <svg aria-hidden viewBox="0 0 10 16" width="6" height="10" className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-text-2">
              <path d="M1 5.5 5 1.5l4 4M1 10.5l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </label>
        </>
      }
      bodyClassName="scroll-thin max-h-[420px] lg:max-h-[max(420px,calc(100dvh-160px))]"
    >
      {period === "직접 설정" && (
        <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-panel-line bg-panel px-3 py-2 text-[12px] text-text-2">
          <input
            type="date"
            aria-label="시작 날짜"
            value={from}
            max={to || undefined}
            onChange={(e) => {
              setFrom(e.target.value);
              setShown(PAGE);
            }}
            className={dateInput}
          />
          <span aria-hidden>~</span>
          <input
            type="date"
            aria-label="끝 날짜"
            value={to}
            min={from || undefined}
            onChange={(e) => {
              setTo(e.target.value);
              setShown(PAGE);
            }}
            className={dateInput}
          />
        </div>
      )}

      {matched.length === 0 ? (
        <Empty>{logs.length === 0 ? "아직 기록이 없습니다." : "이 기간에 기록이 없습니다."}</Empty>
      ) : (
        <>
          <ol>
            {visible.map((l) => {
              const t = tasks.find((x) => x.id === l.task_id);
              return (
                <li key={`${l.id}|${l.note}`} className="group/row row-hover row-line flex gap-2 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium">{displayName(members.find((m) => m.github_id === l.member), l.member)}</p>
                    <p className="truncate text-[12px] text-text-2">{t ? `${taskNo(t.no)} ${t.title}` : "지워진 할 일"}</p>
                    {l.note && <p className="text-[12px] text-text-2">{l.note}</p>}
                  </div>
                  {/* 오른쪽: 위에 수정 · 삭제, 아래에 시간 */}
                  <div className="flex shrink-0 flex-col items-end justify-between gap-1">
                    {l.member === me && <LogRowActions slug={slug} log={l} />}
                    <time dateTime={l.logged_at} title={time.format(new Date(l.logged_at))} className="num mt-auto text-[11px] text-text-3">
                      {shortTime(l.logged_at, today)}
                    </time>
                  </div>
                </li>
              );
            })}
          </ol>
          {rest > 0 && (
            <button
              type="button"
              onClick={() => setShown((n) => n + PAGE)}
              className="block w-full border-t border-line-3 px-3 py-2 text-center text-[12px] font-medium text-text-2 hover:bg-panel-hover"
            >
              더 보기 <span className="num opacity-70">{visible.length} / {matched.length}건</span>
            </button>
          )}
        </>
      )}
    </Panel>
  );
}
