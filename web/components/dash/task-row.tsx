"use client";

import { useState, useTransition } from "react";
import type { Task, WorkLog } from "@/lib/data";
import { shortDate, STATUS_DOT, STATUS_LIST, STATUS_TEXT, taskNo, type StatusName } from "@/lib/ui";
import { deleteTask, updateTask } from "@/app/actions";
import { ConfirmButton } from "@/components/confirm-button";


function deleteMessage(taskLogs: WorkLog[], me: string) {
  if (taskLogs.some((l) => l.member !== me)) {
    return "다른 팀원의 작업 기록이 붙은 할 일이라 관리자만 지울 수 있습니다. 그래도 시도할까요?";
  }
  return taskLogs.length > 0
    ? `이 할 일을 지울까요? 작업 기록 ${taskLogs.length}개도 함께 지워집니다.`
    : "이 할 일을 지울까요?";
}

/** 상태 바꾸기 (내 할 일). 실패하면 원래 값으로 돌아간다 */
export function StatusSelect({ task }: { task: Task }) {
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
              const res = await updateTask(task.id, { status: next });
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

/** 내 할 일 한 줄: 왼쪽 상태 띠 · 번호 · 제목 · 마감 · 상태 · 수정/삭제 */
export function MyTaskRow({ task, logs, me, today }: { task: Task; logs: WorkLog[]; me: string; today: string }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [due, setDue] = useState(task.due_date ?? "");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const overdue = task.due_date && task.status !== "완료" && task.due_date < today;

  if (editing) {
    return (
      <li className="flex flex-col gap-2 border-b border-panel-line px-3 py-2.5 last:border-b-0">
        <input aria-label="할 일 제목" value={title} maxLength={100} autoFocus onChange={(e) => setTitle(e.target.value)} className="input" />
        <div className="flex items-center gap-2">
          <input aria-label="마감일" type="date" value={due} onChange={(e) => setDue(e.target.value)} className="input num" />
          <span className="flex-1" />
          <button type="button" onClick={() => setEditing(false)} className="btn-ghost text-text-2">
            취소
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                setError(undefined);
                const res = await updateTask(task.id, { title, due_date: due || null });
                if (res?.error) setError(res.error);
                else setEditing(false);
              })
            }
            className="btn-primary"
          >
            {pending ? "저장 중" : "저장"}
          </button>
        </div>
        {error && (
          <p role="alert" className="text-[12px] text-danger">
            {error}
          </p>
        )}
      </li>
    );
  }

  return (
    <li className="group/row relative flex items-center gap-3 border-b border-panel-line py-2 pl-4 pr-3 last:border-b-0 row-hover">
      <span aria-hidden className={`absolute inset-y-1.5 left-0 w-[3px] rounded-r ${STATUS_DOT[task.status]}`} />
      <span className="num w-8 shrink-0 text-[12px] text-text-3">{taskNo(task.id)}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px]">{task.title}</p>
        <p className="flex gap-3 text-[12px] text-text-2">
          {task.due_date ? (
            <span className={`num ${overdue ? "font-semibold text-danger" : ""}`}>
              {overdue ? "지남 " : "마감 "}
              {shortDate(task.due_date)}
            </span>
          ) : (
            <span>마감 없음</span>
          )}
          <button type="button" onClick={() => setEditing(true)} className="font-medium text-accent hover:underline">
            수정
          </button>
          <ConfirmButton
            message={deleteMessage(logs.filter((l) => l.task_id === task.id), me)}
            onConfirm={() => deleteTask(task.id)}
            className="text-[12px] font-medium text-danger hover:underline"
          >
            삭제
          </ConfirmButton>
        </p>
      </div>
      <StatusSelect task={task} />
    </li>
  );
}
