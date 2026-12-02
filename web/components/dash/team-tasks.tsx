"use client";

import { useState } from "react";
import type { Member, Task, WorkLog } from "@/lib/data";
import { TASK_SORTS, teamTaskList, type TaskFilter, type TaskSort } from "@/lib/dashboard";
import { displayName, shortDate, STATUS_DOT, STATUS_LIST, STATUS_TEXT, taskNo } from "@/lib/ui";
import { Panel } from "@/components/dash/panel";
import { TaskRowActions } from "@/components/dash/row-actions";
import { StatusSelect } from "@/components/dash/task-row";

const FILTERS: TaskFilter[] = ["전체", ...STATUS_LIST, "마감 7일"];

// 팀 할 일 표: 누구나 보기, 내 것만 상태 변경 · 삭제. 거르기(상태 · 마감 7일) + 정렬 + 나 제외
export function TeamTasks({
  slug,
  tasks,
  members,
  logs,
  me,
  today,
  initialFilter = "전체",
}: {
  slug: string;
  tasks: Task[];
  members: Member[];
  logs: WorkLog[];
  me?: string;
  today: string;
  initialFilter?: TaskFilter;
}) {
  const [filter, setFilter] = useState<TaskFilter>(initialFilter);
  const [sort, setSort] = useState<TaskSort>("번호순");
  const [excludeMe, setExcludeMe] = useState(false);
  const without = excludeMe && me ? me : null;
  const visible = teamTaskList(tasks, { today, filter, sort, excludeMe: without });
  // 칸마다 숫자: 나 제외까지 반영한 개수
  const count = (f: TaskFilter) => teamTaskList(tasks, { today, filter: f, excludeMe: without }).length;
  const name = (id: string | null) => displayName(members.find((m) => m.github_id === id));
  const empty =
    tasks.length === 0
      ? "아직 할 일이 없습니다. 내 오늘에서 할 일을 추가하세요."
      : without
        ? `‘${filter}’ 중 내 것을 빼면 남는 할 일이 없습니다.`
        : `‘${filter}’에 해당하는 할 일이 없습니다.`;

  return (
    <Panel
      id="team-tasks"
      label="팀 할 일"
      className="md:col-span-2 lg:col-span-8"
      aside={
        <div role="radiogroup" aria-label="할 일 거르기" className="flex flex-wrap gap-1">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              role="radio"
              aria-checked={filter === f}
              onClick={() => setFilter(f)}
              className={`h-7 rounded px-2 text-[12px] font-medium ${
                filter === f ? "bg-text text-panel" : "text-text-2 hover:bg-panel-hover"
              }`}
            >
              {f} <span className="num opacity-70">{count(f)}</span>
            </button>
          ))}
        </div>
      }
      bodyClassName="flex flex-col"
    >
      {tasks.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-panel-line px-3 py-1 text-[12px] text-text-2">
          <label className="flex items-center gap-2">
            정렬
            <select value={sort} onChange={(e) => setSort(e.target.value as TaskSort)} className="input h-11 text-[13px] sm:h-10">
              {TASK_SORTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          {me && (
            <label className="flex h-11 cursor-pointer items-center gap-2 rounded px-2 text-[13px] text-text hover:bg-panel-hover sm:h-10">
              <input type="checkbox" checked={excludeMe} onChange={(e) => setExcludeMe(e.target.checked)} className="size-4 cursor-pointer accent-accent-bg" />
              나 제외
            </label>
          )}
          <span className="sr-only" aria-live="polite">
            할 일 {visible.length}개 표시
          </span>
        </div>
      )}
      <div className="scroll-thin max-h-[420px] min-h-0 flex-1 overflow-x-auto lg:max-h-[max(420px,calc(100dvh-160px))]">
        <table className="w-full min-w-[560px] border-collapse text-[13px]">
          <thead className="sticky top-0 bg-panel">
            <tr className="text-left text-[11px] font-semibold tracking-[0.08em] text-text-2">
              <th scope="col" className="w-20 border-b border-panel-line px-3 py-2 font-semibold">번호</th>
              <th scope="col" className="border-b border-panel-line px-2 py-2 font-semibold">할 일</th>
              <th scope="col" className="w-16 border-b border-panel-line px-2 py-2 font-semibold">직군</th>
              <th scope="col" className="w-28 border-b border-panel-line px-2 py-2 font-semibold">담당</th>
              <th scope="col" className="w-16 border-b border-panel-line px-2 py-2 font-semibold">마감</th>
              <th scope="col" className="w-44 border-b border-panel-line px-3 py-2 text-right font-semibold">상태</th>
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-text-2">
                  {empty}
                </td>
              </tr>
            ) : (
              visible.map((t) => {
                const mine = !!me && t.assignee === me;
                const overdue = t.due_date && t.status !== "완료" && t.due_date < today;
                return (
                  <tr key={`${t.id}|${t.status}|${t.title}|${t.due_date}`} className="group/row row-hover border-b border-line-3 last:border-b-0">
                    <td className="num whitespace-nowrap px-3 py-2 text-[12px] text-text-3">
                      <span className={`mr-2 inline-block size-1.5 rounded-full align-middle ${STATUS_DOT[t.status]}`} aria-hidden />
                      {taskNo(t.no)}
                    </td>
                    <td className="max-w-0 px-2 py-2.5">
                      <p className="truncate">{t.title}</p>
                    </td>
                    <td className="px-2 py-2 text-text-2">{t.role}</td>
                    <td className="px-2 py-2">
                      {/* 긴 이름이 할 일 칸을 밀어내지 않게 담당 칸 너비 안에서 자른다 */}
                      {mine ? (
                        <span className="font-semibold text-accent">나</span>
                      ) : (
                        <span title={name(t.assignee)} className="block max-w-24 truncate text-text-2">
                          {name(t.assignee)}
                        </span>
                      )}
                    </td>
                    <td className={`num px-2 py-2 text-[12px] ${overdue ? "font-semibold text-danger" : "text-text-2"}`}>
                      {t.due_date ? shortDate(t.due_date) : "—"}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {mine ? (
                        <span className="inline-flex items-center justify-end gap-1">
                          <TaskRowActions slug={slug} task={t} logs={logs} me={me!} />
                          <StatusSelect slug={slug} task={t} />
                        </span>
                      ) : (
                        <span className={`text-[12px] font-semibold ${STATUS_TEXT[t.status]}`}>{t.status}</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
