import Link from "next/link";
import type { Member, Task, WorkLog } from "@/lib/data";
import { RegisterForm } from "@/components/register-form";
import { LogActions } from "@/components/log-actions";
import { Panel } from "@/components/dash/panel";
import { AddTaskDialog, LogWorkDialog } from "@/components/dash/forms";
import { kstDate } from "@/lib/dashboard";
import { MyTaskRow } from "@/components/dash/task-row";
import { shortDate, taskNo } from "@/lib/ui";

const time = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });

// 나 중심 대시보드의 주인공 패널
export function MyToday({
  me,
  open,
  doneThisWeek,
  weekHours,
  tasks,
  logs,
  today,
}: {
  me: Member;
  open: Task[];
  doneThisWeek: Task[];
  weekHours: number;
  tasks: Task[];
  logs: WorkLog[];
  today: string;
}) {
  const myLogs = logs.filter((l) => l.member === me.github_id).slice(0, 3);
  const doing = open.filter((t) => t.status === "진행 중").length;

  return (
    <Panel
      id="my-today"
      label={`내 오늘 · ${me.name}`}
      aside={<span className="num">{me.role}</span>}
      className="border-t-2 border-t-accent lg:row-span-2"
      bodyClassName="flex flex-col"
    >
      {/* 이번 주 숫자: 이 화면에서 가장 큰 글자 */}
      <div className="grid grid-cols-3 border-b border-panel-line">
        <div className="px-3 py-3">
          <p className="kpi">
            {weekHours}
            <span className="ml-0.5 text-[15px] text-text-2">h</span>
          </p>
          <p className="text-[12px] text-text-2">이번 주 내 시간</p>
        </div>
        <div className="border-l border-panel-line px-3 py-3">
          <p className="kpi text-st-doing">{doing}</p>
          <p className="text-[12px] text-text-2">진행 중</p>
        </div>
        <div className="border-l border-panel-line px-3 py-3">
          <p className="kpi">{open.length - doing}</p>
          <p className="text-[12px] text-text-2">할 일</p>
        </div>
      </div>

      <div className="flex gap-2 border-b border-panel-line px-3 py-2.5">
        <AddTaskDialog className="btn-ghost flex-1" />
        <LogWorkDialog tasks={tasks} me={me.github_id} className="btn-primary flex-1" />
      </div>

      <div className="scroll-thin max-h-[340px] min-h-0 flex-1">
        {open.length === 0 ? (
          <p className="px-3 py-6 text-center text-[13px] text-text-2">남은 할 일이 없습니다. 위의 &lsquo;할 일 추가&rsquo;로 시작하세요.</p>
        ) : (
          <ul aria-label="내 할 일">
            {open.map((t) => (
              <MyTaskRow key={`${t.id}|${t.title}|${t.due_date}|${t.status}`} task={t} logs={logs} me={me.github_id} today={today} />
            ))}
          </ul>
        )}

        {doneThisWeek.length > 0 && (
          <details className="border-t border-panel-line">
            <summary className="cursor-pointer list-none px-3 py-2 text-[12px] font-medium text-text-2 hover:text-text">
              이번 주 완료 <span className="num">{doneThisWeek.length}</span>개 ▸
            </summary>
            <ul className="pb-1">
              {doneThisWeek.map((t) => (
                <li key={t.id} className="flex items-center gap-3 px-4 py-1.5 text-[13px] text-text-2">
                  <span className="num w-8 text-[12px] text-text-3">{taskNo(t.id)}</span>
                  <span className="flex-1 truncate line-through decoration-text-3">{t.title}</span>
                  {t.done_at && <span className="num text-[12px]">{shortDate(kstDate(t.done_at))}</span>}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>

      <div className="border-t border-panel-line">
        <p className="label px-3 pt-2.5">내 최근 기록</p>
        {myLogs.length === 0 ? (
          <p className="px-3 pb-3 pt-1 text-[13px] text-text-2">아직 기록이 없습니다.</p>
        ) : (
          <ul className="pb-1">
            {myLogs.map((l) => (
              <li key={`${l.id}|${l.hours}|${l.note}`} className="px-3 py-1.5">
                <p className="flex items-baseline gap-2 text-[13px]">
                  <span className="num font-semibold">{l.hours}h</span>
                  <span className="min-w-0 flex-1 truncate text-text-2">
                    {tasks.find((t) => t.id === l.task_id)?.title}
                    {l.note && ` — ${l.note}`}
                  </span>
                  <span className="num shrink-0 text-[11px] text-text-3">{time.format(new Date(l.logged_at))}</span>
                </p>
                <LogActions log={l} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  );
}

// 로그인 안 했거나 아직 팀원 등록 전일 때 같은 자리
export function MyTodayPlaceholder({ kind }: { kind: "guest" | "unlinked" }) {
  return (
    <Panel id="my-today" label="내 오늘" className="border-t-2 border-t-accent lg:row-span-2" bodyClassName="p-4">
      {kind === "guest" ? (
        <div className="flex h-full flex-col justify-center gap-3 py-8">
          <p className="text-[18px] font-semibold">로그인하면 내 할 일이 여기 보여요</p>
          <p className="text-[13px] text-text-2">내 할 일 · 이번 주 작업 시간 · 최근 기록을 한곳에서 관리합니다. 팀 현황은 로그인 없이도 볼 수 있어요.</p>
          <Link href="/login" className="btn-primary w-fit">
            로그인
          </Link>
        </div>
      ) : (
        <RegisterForm />
      )}
    </Panel>
  );
}
