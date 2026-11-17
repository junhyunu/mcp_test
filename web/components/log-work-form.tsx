"use client";

import { useActionState, useEffect, useRef } from "react";
import type { Task } from "@/lib/data";
import { logWork, type FormState } from "@/app/actions";
import { Section } from "@/components/section";

// 내 작업 시간 기록하기 (iOS 폼 셀 스타일)
export function LogWorkForm({ tasks, myTaskIds }: { tasks: Task[]; myTaskIds: number[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(logWork, undefined);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  const mine = tasks.filter((t) => myTaskIds.includes(t.id));
  const others = tasks.filter((t) => !myTaskIds.includes(t.id));

  return (
    <form ref={formRef} action={action}>
      <Section
        id="log-title"
        title="작업 기록하기"
        footer={
          state?.error ? (
            <span className="text-red" role="alert">{state.error}</span>
          ) : state?.ok ? (
            <span className="text-green" role="status">{state.ok}</span>
          ) : (
            "오늘 한 일을 남기면 '누가 얼마나 했나'에 바로 반영됩니다."
          )
        }
      >
        <label className="cell flex items-center gap-3 px-5 py-3">
          <span className="w-16 shrink-0">할 일</span>
          <select name="task_id" required defaultValue="" className="min-w-0 flex-1 appearance-none bg-transparent text-right text-label-2 outline-none">
            <option value="" disabled>
              선택
            </option>
            {mine.length > 0 && (
              <optgroup label="내 할 일">
                {mine.map((t) => (
                  <option key={t.id} value={t.id}>{t.title}</option>
                ))}
              </optgroup>
            )}
            <optgroup label="다른 할 일">
              {others.map((t) => (
                <option key={t.id} value={t.id}>{t.title}</option>
              ))}
            </optgroup>
          </select>
        </label>

        <label className="cell flex items-center gap-3 px-5 py-3">
          <span className="w-16 shrink-0">시간</span>
          <input
            name="hours"
            type="number"
            inputMode="decimal"
            step="0.5"
            min="0.5"
            max="24"
            required
            placeholder="1.5"
            className="num min-w-0 flex-1 bg-transparent text-right outline-none placeholder:text-label-3"
          />
          <span className="text-label-2">시간</span>
        </label>

        <label className="cell flex items-center gap-3 px-5 py-3">
          <span className="w-16 shrink-0">메모</span>
          <input
            name="note"
            maxLength={200}
            placeholder="무엇을 했나요"
            className="min-w-0 flex-1 bg-transparent text-right outline-none placeholder:text-label-3"
          />
        </label>

        <div className="cell p-3">
          <button
            disabled={pending}
            className="pressable t-headline w-full rounded-full bg-blue py-3 text-white disabled:opacity-50"
          >
            {pending ? "기록하는 중" : "기록하기"}
          </button>
        </div>
      </Section>
    </form>
  );
}
