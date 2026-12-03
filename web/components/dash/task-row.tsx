"use client";

import { useState, useTransition } from "react";
import type { Task, WorkLog } from "@/lib/data";
import { shortDate, STATUS_DOT, STATUS_LIST, STATUS_TEXT, taskNo, type StatusName } from "@/lib/ui";
import { updateTask } from "@/app/p/[slug]/actions";
import { TaskRowActions } from "@/components/dash/row-actions";


/** 상태 표시: 작은 색 점 + 상태 글자 (읽기 전용 칸, 고를 칸의 겉모양이 같이 쓴다) */
export function StatusText({ status, muted = false }: { status: StatusName; muted?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[12px] font-semibold ${muted ? "text-text-3" : STATUS_TEXT[status]}`}>
      <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${STATUS_DOT[status]}`} />
      {status}
    </span>
  );
}

/*
 * 상태 바꾸기 (내 할 일). 실패하면 원래 값으로 돌아간다.
 * 보이는 것은 StatusText + 작은 아래 화살표뿐 (배경 없음). 그 위에 투명한 진짜 select 를 겹쳐서
 * 키보드 · 화면 읽기 · 휴대폰 고르기 창은 기본 select 그대로 쓴다.
 * 글자 시작점은 읽기 전용 칸과 같다: 겉칸의 px-1.5 를 -mx-1.5 로 되돌려 둔다.
 * 누르는 자리는 40px(휴대폰 44px), 위아래로 겹쳐 둬서 줄 높이는 늘리지 않는다.
 */
export function StatusSelect({ slug, task, className = "" }: { slug: string; task: Task; className?: string }) {
  const [value, setValue] = useState<StatusName>(task.status);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  return (
    <span className={`inline-flex flex-col items-start ${className}`}>
      <span className="relative -my-2 inline-flex h-11 items-center sm:-my-1.5 sm:h-10">
        {/* 16px: 휴대폰(iOS)이 고를 때 화면을 확대하지 않게. 글자는 투명이라 보이지 않는다 */}
        <select
          aria-label={`${task.title} 상태`}
          value={value}
          disabled={pending}
          onChange={(e) => {
            const next = e.target.value as StatusName;
            const prev = value;
            setValue(next);
            setError(undefined);
            startTransition(async () => {
              const res = await updateTask(slug, task.id, { status: next });
              if (res?.error) {
                setValue(prev);
                setError(res.error);
              }
            });
          }}
          className="peer absolute inset-y-0 -inset-x-1.5 z-10 cursor-pointer appearance-none text-[16px] opacity-0 focus-visible:outline-none! disabled:cursor-not-allowed"
        >
          {STATUS_LIST.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <span
          aria-hidden
          className="-mx-1.5 inline-flex h-7 items-center gap-1 rounded px-1.5 transition-colors duration-150 ease-out peer-enabled:peer-hover:bg-fill peer-focus-visible:bg-fill peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-accent"
        >
          <StatusText status={value} muted={pending} />
          <svg viewBox="0 0 12 12" width="10" height="10" className="shrink-0 text-text-3">
            <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </span>
      {error && (
        <span role="alert" className="mt-1 text-[11px] text-danger">
          {error}
        </span>
      )}
    </span>
  );
}

/** 내 할 일 한 줄: 왼쪽 상태 띠 · 번호 · 제목/마감 · (올리면) 수정 · 삭제 · 상태 */
export function MyTaskRow({
  slug,
  task,
  logs,
  me,
  today,
}: {
  slug: string;
  task: Task;
  logs: WorkLog[];
  me: string;
  today: string;
}) {
  const overdue = task.due_date && task.status !== "완료" && task.due_date < today;

  return (
    <li className="group/row row-hover row-line flex items-center gap-2 py-2 pl-4 pr-3 [--inset:16px]">
      <span aria-hidden className={`absolute inset-y-1.5 left-0 w-[3px] rounded-r ${STATUS_DOT[task.status]}`} />
      <span className="num w-8 shrink-0 text-[12px] text-text-3">{taskNo(task.no)}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px]">{task.title}</p>
        <p className="text-[12px] text-text-2">
          {task.due_date ? (
            <span className={`num ${overdue ? "font-semibold text-danger" : ""}`}>
              {overdue ? "지남 " : "마감 "}
              {shortDate(task.due_date)}
            </span>
          ) : (
            "마감 없음"
          )}
        </p>
      </div>
      <TaskRowActions slug={slug} task={task} logs={logs} me={me} />
      <StatusSelect slug={slug} task={task} className="w-[4.5rem] shrink-0" />
    </li>
  );
}
