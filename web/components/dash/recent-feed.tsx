"use client";

import { useState } from "react";
import type { Member, Task, WorkLog } from "@/lib/data";
import { feedLogs, logAuthors, shortTime, weekStartKst, type LogPeriod } from "@/lib/dashboard";
import { displayName, taskNo } from "@/lib/ui";
import { Empty, Panel } from "@/components/dash/panel";
import { FilledSelect } from "@/components/dash/filled-select";
import { LogRowActions } from "@/components/dash/row-actions";

type Period = LogPeriod;
const PERIODS: Period[] = ["전체", "오늘", "이번 주", "이번 달", "직접 설정"];
const PAGE = 20; // 처음 보이는 건수 · 더 보기 한 번에 늘어나는 건수

const time = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });
const dateInput = "num h-11 min-w-0 flex-1 rounded bg-fill px-2 text-[12px] text-text sm:h-10";

// 최근 기록 (팀 전체): 기간 · 팀원으로 거르고, 길면 더 보기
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
  const [member, setMember] = useState(""); // "" = 전체

  // 팀원별 보기: 불러온 기록이 있는 사람만. 고른 사람의 기록이 모두 지워지면 전체로 돌아간다
  const authors = logAuthors(logs, members);
  const who = authors.some((a) => a.id === member) ? member : "";
  const whoName = !who ? "" : who === me ? "나" : displayName(members.find((m) => m.github_id === who), who);
  // 날짜는 모두 한국 달력 기준
  const matched = feedLogs(logs, { today, period, from, to, member: who || null });
  const visible = matched.slice(0, shown);
  const rest = matched.length - visible.length;

  return (
    <Panel
      id="recent"
      label="최근 기록"
      className="md:col-span-2 lg:col-span-4"
      headClassName="flex-wrap gap-x-3 gap-y-0"
      asideClassName="contents"
      aside={
        <>
          <span className="ml-auto flex h-11 items-center whitespace-nowrap sm:h-10">
            <span className="num">{matched.length}</span>건
          </span>
          {/* 자리가 모자라면 이 묶음째 둘째 줄로 */}
          <div className="flex min-w-0 items-center gap-2">
            {authors.length > 0 && (
              <FilledSelect
                label="팀원"
                value={who}
                onChange={(e) => {
                  setMember(e.target.value);
                  setShown(PAGE);
                }}
                className="min-w-0"
                selectClassName="max-w-[9.5rem]"
              >
                <option value="">전체</option>
                {authors.map((a) => (
                  <option key={a.id} value={a.id}>
                    {`${displayName(a.member, a.id)}${a.id === me ? " · 나" : ""}`}
                  </option>
                ))}
              </FilledSelect>
            )}
            <FilledSelect
              label="기간"
              value={period}
              onChange={(e) => {
                setPeriod(e.target.value as Period);
                setShown(PAGE);
              }}
            >
              {PERIODS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </FilledSelect>
          </div>
        </>
      }
      bodyClassName="scroll-thin max-h-[420px] lg:max-h-[max(420px,calc(100dvh-160px))]"
    >
      {period === "직접 설정" && (
        <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-panel-line bg-panel px-3 py-1 text-[12px] text-text-2">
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
        <Empty>
          {logs.length === 0 ? "아직 기록이 없습니다." : who ? `이 기간에 ${whoName}의 기록이 없습니다.` : "이 기간에 기록이 없습니다."}
        </Empty>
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
              className="block min-h-11 w-full border-t border-line-3 px-3 py-2 text-center text-[12px] font-medium text-text-2 hover:bg-panel-hover sm:min-h-10"
            >
              더 보기 <span className="num opacity-70">{visible.length} / {matched.length}건</span>
            </button>
          )}
        </>
      )}
    </Panel>
  );
}
