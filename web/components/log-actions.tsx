"use client";

import { useState, useTransition } from "react";
import type { WorkLog } from "@/lib/data";
import { deleteLog, updateLog } from "@/app/actions";
import { ConfirmButton } from "@/components/confirm-button";

// 내 작업 기록 수정 · 삭제
export function LogActions({ log }: { log: WorkLog }) {
  const [editing, setEditing] = useState(false);
  const [hours, setHours] = useState(String(log.hours));
  const [note, setNote] = useState(log.note ?? "");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  if (!editing) {
    return (
      <p className="mt-0.5 flex gap-3 text-[12px]">
        <button type="button" className="font-medium text-accent hover:underline" onClick={() => setEditing(true)}>
          수정
        </button>
        <ConfirmButton message="이 작업 기록을 지울까요?" onConfirm={() => deleteLog(log.id)}>
          삭제
        </ConfirmButton>
      </p>
    );
  }

  function save() {
    setError(undefined);
    startTransition(async () => {
      const res = await updateLog(log.id, { hours: Number(hours), note });
      if (res?.error) setError(res.error);
      else setEditing(false);
    });
  }

  return (
    <div className="mt-2 flex flex-col gap-2">
      <div className="flex gap-2">
        <input
          aria-label="작업 시간"
          type="number"
          inputMode="decimal"
          step="0.5"
          min="0.5"
          max="24"
          value={hours}
          onChange={(e) => setHours(e.target.value)}
          className="input num w-20"
        />
        <input
          aria-label="메모"
          value={note}
          maxLength={200}
          placeholder="메모"
          onChange={(e) => setNote(e.target.value)}
          className="input min-w-0 flex-1"
        />
      </div>
      <div className="flex justify-end gap-3">
        <button type="button" onClick={() => setEditing(false)} className="btn-ghost text-text-2">
          취소
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={save}
          className="btn-primary"
        >
          {pending ? "저장 중" : "저장"}
        </button>
      </div>
      {error && <p className="text-[12px] text-danger" role="alert">{error}</p>}
    </div>
  );
}
