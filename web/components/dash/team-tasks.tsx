"use client";

import { useRef, useState } from "react";
import type { Member, Task, WorkLog } from "@/lib/data";
import {
  ASSIGNEE_ALL,
  assigneeOptions,
  assigneeValue,
  resolveAssignee,
  TASK_SORTS,
  teamTaskList,
  teamTasksEmpty,
  type TaskFilter,
  type TaskSort,
} from "@/lib/dashboard";
import { displayName, shortDate, STATUS_DOT, STATUS_LIST, taskNo } from "@/lib/ui";
import { Empty, Panel } from "@/components/dash/panel";
import { FilterMenu } from "@/components/dash/filter-menu";
import { TaskRowMenu } from "@/components/dash/row-actions";
import { StatusSelect, StatusText } from "@/components/dash/task-row";

const FILTERS: TaskFilter[] = ["전체", ...STATUS_LIST, "마감 7일"];

// 팀 할 일 표: 누구나 보기, 내 것만 상태 변경 · 삭제. 거르기(상태 · 마감 7일) + 정렬 + 담당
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
  const [assigneeRaw, setAssignee] = useState(assigneeValue(ASSIGNEE_ALL)); // 메뉴 값
  // 담당 항목: 전체 · 나 · 나 제외 · 담당자 없음 + 할 일을 맡은 팀원. 고른 사람이 목록에서 사라지면 전체로
  const options = assigneeOptions(tasks, members, me);
  const assignee = resolveAssignee(assigneeRaw, options);
  const visible = teamTaskList(tasks, { today, filter, sort, assignee, me });
  // 칸마다 숫자: 고른 담당까지 반영한 개수
  const count = (f: TaskFilter) => teamTaskList(tasks, { today, filter: f, assignee, me }).length;
  const name = (id: string | null) => displayName(members.find((m) => m.github_id === id));
  const empty = teamTasksEmpty(tasks.length, filter, assignee, members);
  const chipRefs = useRef<Partial<Record<TaskFilter, HTMLButtonElement | null>>>({});
  const onChipKey = (e: React.KeyboardEvent) => {
    const i = FILTERS.indexOf(filter);
    let next = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (i + 1) % FILTERS.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (i - 1 + FILTERS.length) % FILTERS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = FILTERS.length - 1;
    if (next < 0) return;
    e.preventDefault();
    const f = FILTERS[next];
    setFilter(f);
    chipRefs.current[f]?.focus();
  };

  return (
    <Panel
      id="team-tasks"
      label="팀 할 일"
      className="@container md:col-span-2 lg:col-span-8"
      headClassName="flex-wrap gap-x-2 gap-y-0"
      asideClassName="contents"
      aside={
        <>
          {/* 좁으면: 제목 옆에서 가로로 밀어 보기 (스크롤 막대는 숨김). px-1: 양 끝 칸의 포커스 테두리가 잘리지 않게
              라디오 묶음: Tab 한 번으로 지나가고(고른 칸만 tabIndex 0), ←/→ · Home/End 로 옮기면 바로 고른다 (초대 창 탭과 같은 방식) */}
          <div
            role="radiogroup"
            aria-label="할 일 거르기"
            onKeyDown={onChipKey}
            className="flex min-w-0 flex-1 overflow-x-auto px-1 [scrollbar-width:none] @min-[620px]:ml-auto @min-[620px]:flex-none [&::-webkit-scrollbar]:hidden"
          >
            {FILTERS.map((f) => (
              <Chip
                key={f}
                ref={(el) => {
                  chipRefs.current[f] = el;
                }}
                role="radio"
                aria-checked={filter === f}
                tabIndex={filter === f ? 0 : -1}
                on={filter === f}
                onClick={() => setFilter(f)}
              >
                {f} <span className="num opacity-70">{count(f)}</span>
              </Chip>
            ))}
          </div>
          <span aria-hidden className="hidden h-5 w-px bg-panel-line @min-[620px]:block" />
          {/* 좁으면 둘째 줄 */}
          {tasks.length > 0 && (
            <div className="flex min-w-0 basis-full items-center gap-2 @min-[620px]:basis-auto">
              <FilterMenu
                label="정렬"
                value={sort}
                onChange={(v) => setSort(v as TaskSort)}
                options={TASK_SORTS.map((s) => ({ value: s, label: s }))}
              />
              {/* 전체 · 나 · 나 제외 · 담당자 없음, 그 아래 구분선 + "팀원" 묶음 (모든 줄이 같은 x 에서 시작) */}
              <FilterMenu
                label="담당"
                value={assigneeValue(assignee)}
                onChange={setAssignee}
                options={options.special}
                group={{ label: "팀원", options: options.people }}
                className="min-w-0"
                valueClassName="min-w-12 max-w-[9.5rem]"
              />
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
        <>
          {/* 휴대폰(<640px): 두 줄 목록. 표는 sm 부터. 둘 중 하나만 보이고(display:none) 화면 읽기에도 하나만 읽힌다 */}
          <ul aria-label="팀 할 일 목록" className="sm:hidden">
            {visible.map((t) => (
              <TaskListRow
                key={`${t.id}|${t.status}|${t.title}|${t.due_date}`}
                slug={slug}
                task={t}
                logs={logs}
                me={me}
                today={today}
                assigneeName={name(t.assignee)}
              />
            ))}
          </ul>
          <table className="hidden w-full min-w-[560px] table-fixed border-collapse text-[13px] sm:table">
            <thead className="sticky top-0 z-[1] bg-panel">
              <tr className="text-left text-[11px] font-semibold tracking-[0.08em] text-text-2">
                <th scope="col" className="w-20 border-b border-panel-line px-3 py-2 font-semibold">번호</th>
                <th scope="col" className="border-b border-panel-line px-2 py-2 font-semibold">할 일</th>
                <th scope="col" className="w-16 border-b border-panel-line px-2 py-2 font-semibold">직군</th>
                <th scope="col" className="w-28 border-b border-panel-line px-2 py-2 font-semibold">담당</th>
                <th scope="col" className="w-16 border-b border-panel-line px-2 py-2 font-semibold">마감</th>
                <th scope="col" className="w-24 border-b border-panel-line px-2 py-2 font-semibold">상태</th>
                <th scope="col" className="w-12 border-b border-panel-line py-2 pr-2">
                  <span className="sr-only">메뉴</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((t) => {
                const mine = !!me && t.assignee === me;
                const overdue = isOverdue(t, today);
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
                    <td className="px-2 py-1.5">
                      {/* 점 · 글자 시작점은 모든 줄이 같다. 내 것만 글자 뒤에 작은 화살표(고르기) */}
                      {mine ? <StatusSelect slug={slug} task={t} /> : <StatusText status={t.status} />}
                    </td>
                    <td className="py-1.5 pr-2 text-right">
                      {/* 내 것만 ⋯ (수정 · 삭제). 남의 줄은 비워 둔다 */}
                      {mine && <TaskRowMenu slug={slug} task={t} logs={logs} me={me!} />}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
    </Panel>
  );
}

const isOverdue = (t: Task, today: string) => !!t.due_date && t.status !== "완료" && t.due_date < today;

/*
 * 휴대폰 한 줄 (두 줄 모양). 첫 줄: 상태 점 · 번호 · 제목(두 줄까지) · ⋯(내 것만)
 * 둘째 줄(제목 시작점에 맞춤): 직군 · 담당 · 마감 + 끝에 상태(내 것은 고르기).
 * 화면 읽기 순서는 제목 → 번호 → 직군 · 담당 · 마감 → 상태 → 메뉴 (격자 자리로 보이는 순서를 따로 잡는다)
 */
function TaskListRow({
  slug,
  task: t,
  logs,
  me,
  today,
  assigneeName,
}: {
  slug: string;
  task: Task;
  logs: WorkLog[];
  me?: string;
  today: string;
  assigneeName: string;
}) {
  const mine = !!me && t.assignee === me;
  const overdue = isOverdue(t, today);
  return (
    <li className="group/row row-line grid grid-cols-[2.875rem_minmax(0,1fr)_auto] items-start gap-x-1 py-2.5 pl-3 pr-3 [--inset:12px]">
      <p className="col-start-2 row-start-1 line-clamp-2 break-keep text-[14px] font-medium leading-5 text-text [overflow-wrap:anywhere]">
        {t.title}
      </p>
      <span className="num col-start-1 row-start-1 flex h-5 items-center gap-2 whitespace-nowrap text-[12px] text-text-2">
        <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${STATUS_DOT[t.status]}`} />
        {taskNo(t.no)}
      </span>
      <div className="col-span-2 col-start-2 row-start-2 mt-1 flex min-h-7 items-center gap-3">
        <p className="flex min-w-0 flex-1 items-center text-[12px] text-text-2">
          <span className="shrink-0">
            <span className="sr-only">직군 </span>
            {t.role}
          </span>
          <Dot />
          <span className="min-w-0 truncate">
            <span className="sr-only">담당 </span>
            {mine ? <span className="font-semibold text-accent">나</span> : assigneeName}
          </span>
          <Dot />
          <span className={`shrink-0 whitespace-nowrap ${overdue ? "font-semibold text-danger" : ""}`}>
            {t.due_date ? (
              <>
                마감 <span className="num">{shortDate(t.due_date)}</span>
              </>
            ) : (
              "마감 없음"
            )}
          </span>
        </p>
        <span className="flex shrink-0 items-center">{mine ? <StatusSelect slug={slug} task={t} /> : <StatusText status={t.status} />}</span>
      </div>
      {mine && (
        <span className="col-start-3 row-start-1 -mr-3 flex h-5 items-center">
          <TaskRowMenu slug={slug} task={t} logs={logs} me={me!} />
        </span>
      )}
    </li>
  );
}

function Dot() {
  return (
    <span aria-hidden className="shrink-0 px-1.5 text-text-3">
      ·
    </span>
  );
}

// 거르기 칸: 보이는 알약은 28px, 누르는 자리는 40px(휴대폰 44px). 켜지면 채움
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
