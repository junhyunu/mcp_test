"use client";

import { useState } from "react";
import type { Member, Task, WorkLog } from "@/lib/data";
import { TASK_SORTS, teamTaskList, type TaskFilter, type TaskSort } from "@/lib/dashboard";
import { displayName, shortDate, STATUS_DOT, STATUS_LIST, STATUS_TEXT, taskNo } from "@/lib/ui";
import { Empty, Panel } from "@/components/dash/panel";
import { FilledSelect } from "@/components/dash/filled-select";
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
      className="@container md:col-span-2 lg:col-span-8"
      headClassName="flex-wrap gap-x-2 gap-y-0"
      asideClassName="contents"
      aside={
        <>
          {/* 좁으면: 제목 옆에서 가로로 밀어 보기 (스크롤 막대는 숨김) */}
          <div
            role="radiogroup"
            aria-label="할 일 거르기"
            className="flex min-w-0 flex-1 overflow-x-auto [scrollbar-width:none] @min-[620px]:ml-auto @min-[620px]:flex-none [&::-webkit-scrollbar]:hidden"
          >
            {FILTERS.map((f) => (
              <Chip key={f} role="radio" aria-checked={filter === f} on={filter === f} onClick={() => setFilter(f)}>
                {f} <span className="num opacity-70">{count(f)}</span>
              </Chip>
            ))}
          </div>
          <span aria-hidden className="hidden h-5 w-px bg-panel-line @min-[620px]:block" />
          {/* 좁으면 둘째 줄 */}
          {tasks.length > 0 && (
            <div className="flex basis-full items-center gap-1 @min-[620px]:basis-auto">
              <FilledSelect label="정렬" value={sort} onChange={(e) => setSort(e.target.value as TaskSort)}>
                {TASK_SORTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </FilledSelect>
              {me && (
                <Chip aria-pressed={excludeMe} on={excludeMe} onClick={() => setExcludeMe((v) => !v)}>
                  나 제외
                </Chip>
              )}
            </div>
          )}
          <span className="sr-only" aria-live="polite">
            할 일 {visible.length}개 표시
          </span>
        </>
      }
      bodyClassName="scroll-thin max-h-[420px] overflow-x-auto lg:max-h-[max(420px,calc(100dvh-160px))]"
    >
      {visible.length === 0 ? (
        // 빈 상태는 넓은 표 밖에서, 화면 너비 안에 보이게
        <Empty>{empty}</Empty>
      ) : (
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
            {visible.map((t) => {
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
                    <td className="px-3 py-1.5 text-right">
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
              })}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

// 거르기 칸 · 나 제외: 보이는 알약은 28px, 누르는 자리는 40px(휴대폰 44px). 켜지면 채움
function Chip({ on, children, ...props }: React.ComponentProps<"button"> & { on: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className="group/chip flex h-11 shrink-0 items-center px-0.5 focus-visible:outline-none! sm:h-10"
    >
      <span
        className={`flex h-7 items-center gap-1 whitespace-nowrap rounded px-2 text-[12px] font-medium group-focus-visible/chip:outline-2 group-focus-visible/chip:outline-offset-1 group-focus-visible/chip:outline-accent ${
          on ? "bg-text text-panel" : "text-text-2 group-hover/chip:bg-panel-hover"
        }`}
      >
        {children}
      </span>
    </button>
  );
}
