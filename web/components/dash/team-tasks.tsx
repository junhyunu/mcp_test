"use client";

import { useState } from "react";
import type { Member, Task, WorkLog } from "@/lib/data";
import { daysBetween } from "@/lib/dashboard";
import { displayName, shortDate, STATUS_DOT, STATUS_LIST, STATUS_TEXT, taskNo, type StatusName } from "@/lib/ui";
import { deleteTask } from "@/app/actions";
import { Panel } from "@/components/dash/panel";
import { ConfirmButton } from "@/components/confirm-button";
import { StatusSelect } from "@/components/dash/task-row";

type Filter = "전체" | StatusName | "마감 7일";
const FILTERS: Filter[] = ["전체", ...STATUS_LIST, "마감 7일"];

// 팀 할 일 표: 누구나 보기, 내 것만 상태 변경 · 삭제
export function TeamTasks({
  tasks,
  members,
  logs,
  me,
  today,
  initialFilter = "전체",
}: {
  tasks: Task[];
  members: Member[];
  logs: WorkLog[];
  me?: string;
  today: string;
  initialFilter?: Filter;
}) {
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const match = (t: Task, f: Filter) =>
    f === "전체" ||
    t.status === f ||
    (f === "마감 7일" && t.status !== "완료" && !!t.due_date && daysBetween(today, t.due_date) <= 7);
  const visible = tasks.filter((t) => match(t, filter));
  const name = (id: string | null) => displayName(members.find((m) => m.github_id === id));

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
              {f} <span className="num opacity-70">{tasks.filter((t) => match(t, f)).length}</span>
            </button>
          ))}
        </div>
      }
      bodyClassName="scroll-thin max-h-[420px] overflow-x-auto"
    >
      <table className="w-full min-w-[560px] border-collapse text-[13px]">
        <thead className="sticky top-0 bg-panel">
          <tr className="text-left text-[11px] font-semibold tracking-[0.08em] text-text-2">
            <th scope="col" className="w-20 border-b border-panel-line px-3 py-2 font-semibold">번호</th>
            <th scope="col" className="border-b border-panel-line px-2 py-2 font-semibold">할 일</th>
            <th scope="col" className="w-16 border-b border-panel-line px-2 py-2 font-semibold">직군</th>
            <th scope="col" className="w-28 border-b border-panel-line px-2 py-2 font-semibold">담당</th>
            <th scope="col" className="w-16 border-b border-panel-line px-2 py-2 font-semibold">마감</th>
            <th scope="col" className="w-28 border-b border-panel-line px-3 py-2 text-right font-semibold">상태</th>
          </tr>
        </thead>
        <tbody>
          {visible.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-3 py-6 text-center text-text-2">
                {tasks.length === 0 ? "아직 할 일이 없습니다. 내 오늘에서 할 일을 추가하세요." : `‘${filter}’에 해당하는 할 일이 없습니다.`}
              </td>
            </tr>
          ) : (
            visible.map((t) => {
              const mine = !!me && t.assignee === me;
              const overdue = t.due_date && t.status !== "완료" && t.due_date < today;
              const taskLogs = logs.filter((l) => l.task_id === t.id);
              return (
                <tr key={`${t.id}|${t.status}|${t.title}`} className="row-hover border-b border-panel-line last:border-b-0">
                  <td className="num whitespace-nowrap px-3 py-2 text-[12px] text-text-3">
                    <span className={`mr-2 inline-block size-1.5 rounded-full align-middle ${STATUS_DOT[t.status]}`} aria-hidden />
                    {taskNo(t.id)}
                  </td>
                  <td className="max-w-0 px-2 py-2">
                    <p className="truncate">{t.title}</p>
                    {mine && (
                      <ConfirmButton
                        message={
                          taskLogs.some((l) => l.member !== me)
                            ? "다른 팀원의 작업 기록이 붙은 할 일이라 관리자만 지울 수 있습니다. 그래도 시도할까요?"
                            : taskLogs.length
                              ? `이 할 일을 지울까요? 작업 기록 ${taskLogs.length}개도 함께 지워집니다.`
                              : "이 할 일을 지울까요?"
                        }
                        onConfirm={() => deleteTask(t.id)}
                        className="text-[11px] font-medium text-danger hover:underline"
                      >
                        삭제
                      </ConfirmButton>
                    )}
                  </td>
                  <td className="px-2 py-2 text-text-2">{t.role}</td>
                  <td className="truncate px-2 py-2">
                    {mine ? <span className="font-semibold text-accent">나</span> : <span className="text-text-2">{name(t.assignee)}</span>}
                  </td>
                  <td className={`num px-2 py-2 text-[12px] ${overdue ? "font-semibold text-danger" : "text-text-2"}`}>
                    {t.due_date ? shortDate(t.due_date) : "—"}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {mine ? (
                      <StatusSelect task={t} />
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
    </Panel>
  );
}
