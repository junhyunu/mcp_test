"use client";

import { useActionState, useEffect, useRef } from "react";
import type { Task } from "@/lib/data";
import { addTask, logWork, type FormState } from "@/app/actions";
import { Dialog } from "@/components/dash/dialog";
import { taskNo } from "@/lib/ui";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[12px] font-medium text-text-2">{label}</span>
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
export function AddTaskForm({ close }: { close: () => void }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addTask, undefined);
  const form = useCloseOnOk(state, close);

  return (
    <form ref={form} action={action} className="flex flex-col gap-3">
      <Field label="제목">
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

// 작업 시간 기록
export function LogWorkForm({ close, tasks, me }: { close: () => void; tasks: Task[]; me: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(logWork, undefined);
  const form = useCloseOnOk(state, close);
  const open = tasks.filter((t) => t.status !== "완료");
  const mine = open.filter((t) => t.assignee === me);
  const others = open.filter((t) => t.assignee !== me);

  return (
    <form ref={form} action={action} className="flex flex-col gap-3">
      <Field label="할 일">
        <select name="task_id" required defaultValue="" autoFocus className="input">
          <option value="" disabled>
            고르세요
          </option>
          {mine.length > 0 && (
            <optgroup label="내 할 일">
              {mine.map((t) => (
                <option key={t.id} value={t.id}>
                  {taskNo(t.id)} {t.title}
                </option>
              ))}
            </optgroup>
          )}
          {others.length > 0 && (
            <optgroup label="다른 할 일">
              {others.map((t) => (
                <option key={t.id} value={t.id}>
                  {taskNo(t.id)} {t.title}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </Field>
      <div className="grid grid-cols-[110px_1fr] gap-3">
        <Field label="시간">
          <input name="hours" type="number" inputMode="decimal" step="0.5" min="0.5" max="24" required placeholder="1.5" className="input num" />
        </Field>
        <Field label="메모 (선택)">
          <input name="note" maxLength={200} placeholder="무엇을 했나요" className="input" />
        </Field>
      </div>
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
export function AddTaskDialog({ className = "btn-ghost" }: { className?: string }) {
  return (
    <Dialog title="할 일 추가" trigger="할 일 추가" triggerClassName={className}>
      {(close) => <AddTaskForm close={close} />}
    </Dialog>
  );
}

export function LogWorkDialog({ tasks, me, className = "btn-primary" }: { tasks: Task[]; me: string; className?: string }) {
  return (
    <Dialog title="작업 기록" trigger="작업 기록" triggerClassName={className}>
      {(close) => <LogWorkForm close={close} tasks={tasks} me={me} />}
    </Dialog>
  );
}
