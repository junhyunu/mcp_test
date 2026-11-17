"use client";

import { useActionState, useEffect, useRef } from "react";
import { addTask, type FormState } from "@/app/actions";
import { Section } from "@/components/section";

// 내 할 일 추가 (담당자 = 나, 직군 = 내 직군)
export function AddTaskForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(addTask, undefined);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action}>
      <Section
        id="add-task-title"
        title="할 일 추가"
        footer={
          state?.error ? (
            <span className="text-red" role="alert">{state.error}</span>
          ) : state?.ok ? (
            <span className="text-green" role="status">{state.ok}</span>
          ) : (
            "담당자는 나, 직군은 내 직군으로 들어갑니다."
          )
        }
      >
        <label className="cell flex items-center gap-3 px-5 py-3">
          <span className="w-16 shrink-0">제목</span>
          <input
            name="title"
            defaultValue={state?.values?.title}
            required
            maxLength={100}
            placeholder="무엇을 할까요"
            className="min-w-0 flex-1 bg-transparent text-right outline-none placeholder:text-label-3"
          />
        </label>
        <label className="cell flex items-center gap-3 px-5 py-3">
          <span className="w-16 shrink-0">마감</span>
          <input name="due_date" type="date" defaultValue={state?.values?.due_date} className="num min-w-0 flex-1 bg-transparent text-right outline-none" />
        </label>
        <div className="cell p-3">
          <button disabled={pending} className="pressable t-headline w-full rounded-full bg-blue py-3 text-white disabled:opacity-50">
            {pending ? "추가하는 중" : "추가하기"}
          </button>
        </div>
      </Section>
    </form>
  );
}
