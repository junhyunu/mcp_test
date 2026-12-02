"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import type { Task } from "@/lib/data";
import type { FormState } from "@/app/actions";
import { addTask, logWork } from "@/app/p/[slug]/actions";
import { Dialog } from "@/components/dash/dialog";
import { taskNo } from "@/lib/ui";
import { RequiredLegend, RequiredMark } from "@/components/field-label";

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[12px] font-medium text-text-2">
        {label}
        {required && <RequiredMark />}
      </span>
      {children}
    </label>
  );
}

function Message({ state }: { state: FormState }) {
  if (state?.error)
    return (
      <p role="alert" className="text-[13px] text-danger">
        {state.error}
      </p>
    );
  return null;
}

/** 성공하면 폼을 비우고 창을 닫는다 */
function useCloseOnOk(state: FormState, close: () => void) {
  const form = useRef<HTMLFormElement>(null);
  const handled = useRef<FormState>(undefined);
  useEffect(() => {
    // 같은 성공 결과로 두 번 닫지 않는다 (다시 연 창이 다시 렌더될 때 닫히는 것 방지)
    if (state?.ok && state !== handled.current) {
      handled.current = state;
      form.current?.reset();
      close();
    }
  }, [state, close]);
  return form;
}

// 할 일 추가 (담당자 = 나, 직군 = 내 직군)
export function AddTaskForm({ slug, close }: { slug: string; close: () => void }) {
  const bound = useMemo(() => addTask.bind(null, slug), [slug]);
  const [state, action, pending] = useActionState<FormState, FormData>(bound, undefined);
  const form = useCloseOnOk(state, close);

  return (
    <form ref={form} action={action} className="flex flex-col gap-3">
      <RequiredLegend />
      <Field label="제목" required>
        <input name="title" required maxLength={100} autoFocus defaultValue={state?.values?.title} className="input" placeholder="무엇을 할까요" />
      </Field>
      <Field label="마감일 (선택)">
        <input name="due_date" type="date" defaultValue={state?.values?.due_date} className="input num" />
      </Field>
      <p className="text-[12px] text-text-2">담당자는 나, 직군은 내 직군으로 들어갑니다.</p>
      <Message state={state} />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={close} className="btn-ghost text-text-2">
          취소
        </button>
        <button disabled={pending} className="btn-primary">
          {pending ? "추가하는 중" : "할 일 추가"}
        </button>
      </div>
    </form>
  );
}

// 작업 기록
export function LogWorkForm({ slug, close, tasks, me }: { slug: string; close: () => void; tasks: Task[]; me: string }) {
  const bound = useMemo(() => logWork.bind(null, slug), [slug]);
  const [state, action, pending] = useActionState<FormState, FormData>(bound, undefined);
  const form = useCloseOnOk(state, close);
  const open = tasks.filter((t) => t.status !== "완료");
  const mine = open.filter((t) => t.assignee === me);
  const others = open.filter((t) => t.assignee !== me);
  const [taskId, setTaskId] = useState("");
  const [done, setDone] = useState(false);
  // 상태는 내 할 일만 바꿀 수 있다
  const picked = mine.find((t) => String(t.id) === taskId);

  return (
    <form ref={form} action={action} className="flex flex-col gap-3">
      <RequiredLegend />
      <Field label="할 일" required>
        <select
          name="task_id"
          required
          value={taskId}
          onChange={(e) => {
            setTaskId(e.target.value);
            setDone(false);
          }}
          autoFocus
          className="input"
        >
          <option value="" disabled>
            고르세요
          </option>
          {mine.length > 0 && (
            <optgroup label="내 할 일">
              {mine.map((t) => (
                <option key={t.id} value={t.id}>
                  {taskNo(t.no)} {t.title}
                </option>
              ))}
            </optgroup>
          )}
          {others.length > 0 && (
            <optgroup label="다른 할 일">
              {others.map((t) => (
                <option key={t.id} value={t.id}>
                  {taskNo(t.no)} {t.title}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </Field>
      <Field label="메모 (선택)">
        <input name="note" maxLength={200} placeholder="무엇을 했나요" className="input" />
      </Field>
      {picked && (
        <div className="flex flex-col gap-1">
          <label className="flex w-fit cursor-pointer items-center gap-2 text-[13px]">
            <input
              type="checkbox"
              name="done"
              checked={done}
              onChange={(e) => setDone(e.target.checked)}
              className="size-4 accent-[var(--accent)]"
            />
            이 할 일 완료로 바꾸기
          </label>
          {!done && picked.status === "할 일" && (
            <p className="pl-6 text-[12px] text-text-2">체크하지 않으면 &lsquo;진행 중&rsquo;으로 바뀌어요.</p>
          )}
        </div>
      )}
      {open.length === 0 && <p className="text-[12px] text-text-2">기록할 할 일이 없습니다. 먼저 할 일을 추가하세요.</p>}
      <Message state={state} />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={close} className="btn-ghost text-text-2">
          취소
        </button>
        <button disabled={pending || open.length === 0} className="btn-primary">
          {pending ? "기록하는 중" : "작업 기록"}
        </button>
      </div>
    </form>
  );
}

// 서버 컴포넌트에서 바로 쓰는 버튼 + 작은 창
export function AddTaskDialog({ slug, className = "btn-ghost" }: { slug: string; className?: string }) {
  return (
    <Dialog title="할 일 추가" trigger="할 일 추가" triggerClassName={className}>
      {(close) => <AddTaskForm slug={slug} close={close} />}
    </Dialog>
  );
}

export function LogWorkDialog({
  slug,
  tasks,
  me,
  className = "btn-primary",
}: {
  slug: string;
  tasks: Task[];
  me: string;
  className?: string;
}) {
  return (
    <Dialog title="작업 기록" trigger="작업 기록" triggerClassName={className}>
      {(close) => <LogWorkForm slug={slug} close={close} tasks={tasks} me={me} />}
    </Dialog>
  );
}
