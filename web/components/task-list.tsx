"use client";

import { useOptimistic, useState, useTransition } from "react";
import type { Member, Task, WorkLog } from "@/lib/data";
import { displayName, STATUS_DOT, STATUS_LIST, STATUS_TEXT, type StatusName } from "@/lib/ui";
import { deleteTask, updateTask } from "@/app/actions";
import { Section } from "@/components/section";
import { ConfirmButton } from "@/components/confirm-button";

type Filter = "전체" | StatusName;
const FILTERS: Filter[] = ["전체", ...STATUS_LIST];

export function TaskList({
  tasks,
  members,
  logs,
  me,
}: {
  tasks: Task[];
  members: Member[];
  logs: WorkLog[];
  me?: string;
}) {
  const [editing, setEditing] = useState<number>();
  const [filter, setFilter] = useState<Filter>("전체");
  const [error, setError] = useState<string>();
  const [, startTransition] = useTransition();
  const [shown, setOptimistic] = useOptimistic(tasks, (list, next: { id: number; status: StatusName }) =>
    list.map((t) => (t.id === next.id ? { ...t, status: next.status } : t)),
  );

  const name = (id: string | null) => displayName(members.find((m) => m.github_id === id));
  const visible = filter === "전체" ? shown : shown.filter((t) => t.status === filter);
  const countOf = (f: Filter) => (f === "전체" ? shown.length : shown.filter((t) => t.status === f).length);

  function change(id: number, status: StatusName) {
    setError(undefined);
    startTransition(async () => {
      setOptimistic({ id, status });
      const res = await updateTask(id, { status });
      if (res?.error) setError(res.error);
    });
  }

  // iOS 세그먼트 컨트롤
  const segmented = (
    <div role="radiogroup" aria-label="상태로 거르기" className="flex rounded-full bg-fill p-[3px]">
      {FILTERS.map((f) => (
        <button
          key={f}
          role="radio"
          aria-checked={filter === f}
          onClick={() => setFilter(f)}
          className={`t-footnote whitespace-nowrap rounded-full px-3 py-1 font-medium text-label transition-[background,box-shadow] duration-200 ${
            filter === f ? "bg-segment-thumb font-semibold shadow-[0_3px_8px_rgba(0,0,0,0.12),0_1px_1px_rgba(0,0,0,0.04)]" : ""
          }`}
        >
          {f} <span className="num text-label-2">{countOf(f)}</span>
        </button>
      ))}
    </div>
  );

  return (
    <div>
      <Section
        id="tasks-title"
        title="할 일"
        aside={segmented}
        footer={
          error ? (
            <span className="text-red">{error}</span>
          ) : me ? (
            "내 할 일만 상태 변경 · 수정 · 삭제할 수 있어요."
          ) : (
            "내 할 일을 관리하려면 로그인하고 팀원으로 등록하세요."
          )
        }
      >
        {visible.length === 0 ? (
          <p className="cell px-5 py-4 text-label-2">&lsquo;{filter}&rsquo; 상태인 일이 없습니다.</p>
        ) : (
          visible.map((t) =>
            editing === t.id ? (
              <EditTaskRow key={t.id} task={t} onDone={() => setEditing(undefined)} />
            ) : (
            <div key={t.id} className="cell flex items-center gap-3 px-5 py-3">
              <span className={`size-2.5 shrink-0 rounded-full ${STATUS_DOT[t.status]}`} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="truncate">{t.title}</p>
                <p className="t-footnote text-label-2">
                  {t.role}, {name(t.assignee)}
                  {t.assignee === me && <span className="ml-1 font-semibold text-blue">(나)</span>}
                  {t.due_date && <span className="num">, 마감 {Number(t.due_date.slice(5, 7))}/{Number(t.due_date.slice(8))}</span>}
                </p>
                {t.assignee === me && (
                  <p className="t-footnote mt-1 flex gap-4">
                    <button type="button" className="pressable font-semibold text-blue" onClick={() => setEditing(t.id)}>
                      수정
                    </button>
                    <ConfirmButton
                      message={deleteMessage(logs.filter((l) => l.task_id === t.id), me)}
                      onConfirm={() => deleteTask(t.id)}
                    >
                      삭제
                    </ConfirmButton>
                  </p>
                )}
              </div>

              {t.assignee === me ? (
                <label className="relative shrink-0">
                  <span className="sr-only">{t.title} 상태</span>
                  <select
                    value={t.status}
                    onChange={(e) => change(t.id, e.target.value as StatusName)}
                    className={`t-subhead cursor-pointer appearance-none rounded-full bg-fill py-1 pl-3 pr-7 font-semibold ${STATUS_TEXT[t.status]}`}
                  >
                    {STATUS_LIST.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <svg
                    aria-hidden
                    viewBox="0 0 10 16"
                    width="7"
                    height="11"
                    className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-label-2"
                  >
                    <path d="M1 5.5 5 1.5l4 4M1 10.5l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </label>
              ) : (
                <span className={`t-subhead shrink-0 font-semibold ${STATUS_TEXT[t.status]}`}>{t.status}</span>
              )}
            </div>
            ),
          )
        )}
      </Section>
    </div>
  );
}

function deleteMessage(taskLogs: WorkLog[], me?: string) {
  if (taskLogs.some((l) => l.member !== me)) {
    return "다른 팀원의 작업 기록이 붙은 할 일이라 관리자만 지울 수 있습니다. 그래도 시도할까요?";
  }
  return taskLogs.length > 0
    ? `이 할 일을 지울까요? 작업 기록 ${taskLogs.length}개도 함께 지워집니다.`
    : "이 할 일을 지울까요?";
}

// 내 할 일 제목 · 마감 고치기
function EditTaskRow({ task, onDone }: { task: Task; onDone: () => void }) {
  const [title, setTitle] = useState(task.title);
  const [due, setDue] = useState(task.due_date ?? "");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function save() {
    setError(undefined);
    startTransition(async () => {
      const res = await updateTask(task.id, { title, due_date: due || null });
      if (res?.error) setError(res.error);
      else onDone();
    });
  }

  return (
    <div className="cell flex flex-col gap-2 px-5 py-3">
      <input
        aria-label="할 일 제목"
        value={title}
        maxLength={100}
        onChange={(e) => setTitle(e.target.value)}
        className="rounded-xl bg-fill px-3 py-2 outline-none"
      />
      <div className="flex items-center gap-3">
        <input
          aria-label="마감일"
          type="date"
          value={due}
          onChange={(e) => setDue(e.target.value)}
          className="num rounded-xl bg-fill px-3 py-2 outline-none"
        />
        <span className="flex-1" />
        <button type="button" onClick={onDone} className="pressable t-subhead text-label-2">
          취소
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={save}
          className="pressable t-subhead rounded-full bg-blue px-4 py-1.5 font-semibold text-white disabled:opacity-50"
        >
          {pending ? "저장 중" : "저장"}
        </button>
      </div>
      {error && <p className="t-footnote text-red" role="alert">{error}</p>}
    </div>
  );
}
