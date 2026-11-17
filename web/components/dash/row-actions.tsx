"use client";

import { useState, useTransition } from "react";
import type { Task, WorkLog } from "@/lib/data";
import { deleteLog, deleteTask, updateLog, updateTask } from "@/app/actions";
import { ConfirmButton } from "@/components/confirm-button";
import { Dialog } from "@/components/dash/dialog";

/*
 * 행 끝의 수정 · 삭제 아이콘.
 * 평소엔 숨기고, 행에 마우스를 올리거나(group/row) 키보드로 행 안에 들어오면 보인다.
 * 마우스가 없는 기기(터치)에서는 항상 보인다.
 */
const REVEAL =
  "opacity-0 transition-opacity duration-150 group-hover/row:opacity-100 group-focus-within/row:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100";
const ICON_BTN = `inline-flex size-7 items-center justify-center rounded text-text-2 hover:bg-fill ${REVEAL}`;

function PencilIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
      <path d="M10.8 2.7a1.6 1.6 0 0 1 2.3 2.3L5.6 12.5l-3.1.8.8-3.1 7.5-7.5Z" />
      <path d="M9.6 3.9l2.3 2.3" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.5 4h11M6.5 4V2.75h3V4M4 4l.7 9.25h6.6L12 4M6.75 6.75v4M9.25 6.75v4" />
    </svg>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[12px] font-medium text-text-2">{label}</span>
      {children}
    </label>
  );
}

function SaveRow({ pending, error, close }: { pending: boolean; error?: string; close: () => void }) {
  return (
    <>
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={close} className="btn-ghost text-text-2">
          취소
        </button>
        <button disabled={pending} className="btn-primary">
          {pending ? "저장 중" : "변경 사항 저장"}
        </button>
      </div>
    </>
  );
}

// ---------- 할 일 ----------

function EditTaskForm({ task, close }: { task: Task; close: () => void }) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        startTransition(async () => {
          setError(undefined);
          const res = await updateTask(task.id, { title: String(f.get("title") ?? ""), due_date: String(f.get("due_date") ?? "") || null });
          if (res?.error) setError(res.error);
          else close();
        });
      }}
    >
      <Field label="제목">
        <input name="title" required maxLength={100} defaultValue={task.title} className="input" />
      </Field>
      <Field label="마감일">
        <input name="due_date" type="date" defaultValue={task.due_date ?? ""} className="input num" />
      </Field>
      <SaveRow pending={pending} error={error} close={close} />
    </form>
  );
}

function taskDeleteMessage(taskLogs: WorkLog[], me: string) {
  if (taskLogs.some((l) => l.member !== me)) {
    return "다른 팀원의 작업 기록이 붙은 할 일이라 관리자만 지울 수 있습니다. 그래도 시도할까요?";
  }
  return taskLogs.length > 0 ? `이 할 일을 지울까요? 작업 기록 ${taskLogs.length}개도 함께 지워집니다.` : "이 할 일을 지울까요?";
}

export function TaskRowActions({ task, logs, me }: { task: Task; logs: WorkLog[]; me: string }) {
  return (
    <span className="flex shrink-0 items-start">
      <Dialog title="할 일 수정" trigger={<PencilIcon />} triggerLabel={`${task.title} 수정`} triggerClassName={`${ICON_BTN} hover:text-text`}>
        {(close) => <EditTaskForm task={task} close={close} />}
      </Dialog>
      <ConfirmButton
        message={taskDeleteMessage(logs.filter((l) => l.task_id === task.id), me)}
        onConfirm={() => deleteTask(task.id)}
        label={`${task.title} 삭제`}
        className={`${ICON_BTN} hover:text-danger`}
      >
        <TrashIcon />
      </ConfirmButton>
    </span>
  );
}

// ---------- 작업 기록 ----------

function EditLogForm({ log, close }: { log: WorkLog; close: () => void }) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        startTransition(async () => {
          setError(undefined);
          const res = await updateLog(log.id, { hours: Number(f.get("hours")), note: String(f.get("note") ?? "") });
          if (res?.error) setError(res.error);
          else close();
        });
      }}
    >
      <div className="grid grid-cols-[110px_1fr] gap-3">
        <Field label="시간">
          <input name="hours" type="number" inputMode="decimal" step="0.5" min="0.5" max="24" required defaultValue={log.hours} className="input num" />
        </Field>
        <Field label="메모">
          <input name="note" maxLength={200} defaultValue={log.note ?? ""} className="input" />
        </Field>
      </div>
      <SaveRow pending={pending} error={error} close={close} />
    </form>
  );
}

export function LogRowActions({ log }: { log: WorkLog }) {
  return (
    <span className="flex shrink-0 items-start">
      <Dialog title="작업 기록 수정" trigger={<PencilIcon />} triggerLabel="작업 기록 수정" triggerClassName={`${ICON_BTN} hover:text-text`}>
        {(close) => <EditLogForm log={log} close={close} />}
      </Dialog>
      <ConfirmButton message="이 작업 기록을 지울까요?" onConfirm={() => deleteLog(log.id)} label="작업 기록 삭제" className={`${ICON_BTN} hover:text-danger`}>
        <TrashIcon />
      </ConfirmButton>
    </span>
  );
}
