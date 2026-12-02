"use client";

import { useState, useTransition } from "react";
import type { Task, WorkLog } from "@/lib/data";
import { shortDate, STATUS_DOT, STATUS_LIST, STATUS_TEXT, taskNo, type StatusName } from "@/lib/ui";
import { updateTask } from "@/app/p/[slug]/actions";
import { TaskRowActions } from "@/components/dash/row-actions";


/** 상태 바꾸기 (내 할 일). 실패하면 원래 값으로 돌아간다 */
export function StatusSelect({ slug, task }: { slug: string; task: Task }) {
  const [value, setValue] = useState<StatusName>(task.status);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  return (
    <span className="inline-flex flex-col items-end">
      <label className="relative">
        <span className="sr-only">{task.title} 상태</span>
        <select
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
          className={`h-7 cursor-pointer appearance-none rounded bg-fill py-0 pl-2 pr-6 text-[12px] font-semibold ${STATUS_TEXT[value]}`}
        >
          {STATUS_LIST.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <svg aria-hidden viewBox="0 0 10 16" width="6" height="10" className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-text-2">
          <path d="M1 5.5 5 1.5l4 4M1 10.5l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </label>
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
      <StatusSelect slug={slug} task={task} />
    </li>
  );
}
