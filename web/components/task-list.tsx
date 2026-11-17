"use client";

import { useOptimistic, useState, useTransition } from "react";
import type { Member, Task } from "@/lib/data";
import { STATUS_DOT, STATUS_LIST, STATUS_TEXT, type StatusName } from "@/lib/ui";
import { updateStatus } from "@/app/actions";
import { Section } from "@/components/section";

type Filter = "전체" | StatusName;
const FILTERS: Filter[] = ["전체", ...STATUS_LIST];

export function TaskList({
  tasks,
  members,
  canEdit,
  me,
}: {
  tasks: Task[];
  members: Member[];
  canEdit: boolean;
  me?: string;
}) {
  const [filter, setFilter] = useState<Filter>("전체");
  const [error, setError] = useState<string>();
  const [, startTransition] = useTransition();
  const [shown, setOptimistic] = useOptimistic(tasks, (list, next: { id: number; status: StatusName }) =>
    list.map((t) => (t.id === next.id ? { ...t, status: next.status } : t)),
  );

  const name = (id: string | null) => members.find((m) => m.github_id === id)?.name ?? "담당자 없음";
  const visible = filter === "전체" ? shown : shown.filter((t) => t.status === filter);
  const countOf = (f: Filter) => (f === "전체" ? shown.length : shown.filter((t) => t.status === f).length);

  function change(id: number, status: StatusName) {
    setError(undefined);
    startTransition(async () => {
      setOptimistic({ id, status });
      const res = await updateStatus(id, status);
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
          ) : canEdit ? (
            "상태를 눌러 바꿀 수 있어요. 바꾼 내용은 팀원 모두에게 바로 보입니다."
          ) : (
            "상태를 바꾸려면 로그인하세요."
          )
        }
      >
        {visible.length === 0 ? (
          <p className="cell px-5 py-4 text-label-2">&lsquo;{filter}&rsquo; 상태인 일이 없습니다.</p>
        ) : (
          visible.map((t) => (
            <div key={t.id} className="cell flex items-center gap-3 px-5 py-3">
              <span className={`size-2.5 shrink-0 rounded-full ${STATUS_DOT[t.status]}`} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="truncate">{t.title}</p>
                <p className="t-footnote text-label-2">
                  {t.role}, {name(t.assignee)}
                  {t.assignee === me && <span className="ml-1 font-semibold text-blue">(나)</span>}
                  {t.due_date && <span className="num">, 마감 {Number(t.due_date.slice(5, 7))}/{Number(t.due_date.slice(8))}</span>}
                </p>
              </div>

              {canEdit ? (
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
          ))
        )}
      </Section>
    </div>
  );
}
