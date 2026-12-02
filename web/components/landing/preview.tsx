// 랜딩의 화면 미리보기 · 기능 조각. 모두 예시 데이터(SAMPLE)로 그린 정지 화면이라
// 감싸는 <Inert> 가 클릭 · 포커스 · 스크린리더를 막고, 바로 앞에 설명 한 줄만 읽히게 한다.
// 서버 액션 · 링크 · 폼은 넣지 않는다 (버튼 모양은 span).
import { KpiDue, KpiProgress } from "@/components/dash/team-panels";
import { Panel } from "@/components/dash/panel";
import { myToday, shortTime } from "@/lib/dashboard";
import { SAMPLE, SAMPLE_ME, SAMPLE_PROJECTS } from "@/lib/sample";
import { displayName, shortDate, STATUS_DOT, STATUS_TEXT, taskNo } from "@/lib/ui";
import type { Task } from "@/lib/data";

/** 등장 효과를 받을 요소에 붙이는 클래스 (data-reveal 과 같이, reveal.tsx 가 reveal-wait 를 붙였다 뗀다). 200ms · opacity · translate 만 */
export const REVEAL =
  "transition-[opacity,translate] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] [&.reveal-wait]:translate-y-3 [&.reveal-wait]:opacity-0 motion-reduce:[&.reveal-wait]:translate-y-0 motion-reduce:[&.reveal-wait]:opacity-100";

/** 보이기만 하는 화면 조각: 스크린리더에는 label 한 줄, 그 아래는 inert · aria-hidden */
export function Inert({ label, className = "", children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={className}>
      <p className="sr-only">{label}</p>
      <div inert aria-hidden="true" className="select-none">
        {children}
      </div>
    </div>
  );
}

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-semibold tracking-tight text-text ${className}`}>
      <svg aria-hidden viewBox="0 0 16 16" className="size-4 shrink-0 text-accent">
        <rect x="1" y="1" width="6" height="6" rx="1" fill="currentColor" />
        <rect x="9" y="1" width="6" height="6" rx="1" fill="currentColor" opacity=".55" />
        <rect x="1" y="9" width="6" height="6" rx="1" fill="currentColor" opacity=".55" />
        <rect x="9" y="9" width="6" height="6" rx="1" fill="currentColor" opacity=".3" />
      </svg>
      dayLine
    </span>
  );
}

const Chevrons = () => (
  <svg aria-hidden viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-text-2">
    <path d="M5 6.5 8 3.5l3 3M5 9.5l3 3 3-3" />
  </svg>
);

/** 상태 알약 (대시보드의 상태 고르기와 같은 모양, 고르지는 못함) */
function StatusPill({ status }: { status: Task["status"] }) {
  return (
    <span className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded bg-fill pl-2 pr-1.5 text-[12px] font-semibold ${STATUS_TEXT[status]}`}>
      {status}
      <svg aria-hidden viewBox="0 0 10 16" width="6" height="10" className="text-text-2">
        <path d="M2 6l3-3 3 3M2 10l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

/** 대시보드의 할 일 한 줄 (왼쪽 상태 띠 · 번호 · 제목/보조 · 상태) */
function TaskLine({ task, sub }: { task: Task; sub: React.ReactNode }) {
  return (
    <li className="row-line relative flex items-center gap-2 py-2 pl-4 pr-3 [--inset:16px]">
      <span className={`absolute inset-y-1.5 left-0 w-[3px] rounded-r ${STATUS_DOT[task.status]}`} />
      <span className="num w-8 shrink-0 text-[12px] text-text-3">{taskNo(task.no)}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px]">{task.title}</p>
        <p className="text-[12px] text-text-2">{sub}</p>
      </div>
      <StatusPill status={task.status} />
    </li>
  );
}

// 내 오늘 숫자 칸 사이 짧은 세로선 (my-today.tsx 와 같은 모양)
const SEP = "relative before:absolute before:left-0 before:top-1/4 before:h-1/2 before:w-px before:bg-line-3";

/** 대시보드 "내 오늘" 패널의 보이기만 하는 판 (실제 패널은 서버 액션 · 고르기 칸이 붙어 있다) */
function SampleToday() {
  const me = SAMPLE.members.find((m) => m.github_id === SAMPLE_ME)!;
  const { open, doneThisWeek } = myToday(SAMPLE.tasks, SAMPLE_ME, SAMPLE.today);
  const doing = open.filter((t) => t.status === "진행 중").length;
  return (
    <Panel id="pv-my-today" label={`내 오늘 · ${me.name}`} aside={<span className="num">{me.role}</span>} className="h-full border-t-2 border-t-accent" bodyClassName="flex flex-col">
      <div className="grid grid-cols-3">
        <div className="px-3 py-3">
          <p className="kpi">{open.length - doing}</p>
          <p className="text-[12px] text-text-2">할 일</p>
        </div>
        <div className={`px-3 py-3 ${SEP}`}>
          <p className="kpi text-st-doing">{doing}</p>
          <p className="text-[12px] text-text-2">진행 중</p>
        </div>
        <div className={`px-3 py-3 ${SEP}`}>
          <p className="kpi text-st-done">{doneThisWeek.length}</p>
          <p className="text-[12px] text-text-2">이번 주 완료</p>
        </div>
      </div>
      <div className="flex gap-2 border-b border-line-2 px-3 py-2.5">
        <span className="btn-ghost flex-1">할 일 추가</span>
        <span className="btn-primary flex-1">작업 기록</span>
      </div>
      <ul>
        {open.map((t) => (
          <TaskLine key={t.id} task={t} sub={<span className="num">마감 {shortDate(t.due_date!)}</span>} />
        ))}
      </ul>
      <p className="mt-auto border-t border-line-2 px-3 py-2 text-[12px] font-medium text-text-2">
        이번 주 완료 <span className="num">{doneThisWeek.length}</span>개 ▸
      </p>
    </Panel>
  );
}

/** 최근 기록 (팀 전체) 의 보이기만 하는 판 */
function SampleFeed() {
  const name = (id: string) => (id === SAMPLE_ME ? "나" : displayName(SAMPLE.members.find((m) => m.github_id === id)));
  const logs = [...SAMPLE.logs].sort((a, b) => b.logged_at.localeCompare(a.logged_at)).slice(0, 4);
  return (
    <Panel id="pv-recent" label="최근 기록" aside={<><span className="num">{SAMPLE.logs.length}</span>건</>}>
      <ul>
        {logs.map((l) => {
          const t = SAMPLE.tasks.find((x) => x.id === l.task_id)!;
          return (
            <li key={l.id} className="row-line flex items-center gap-3 px-3 py-2 text-[13px]">
              <span className="num w-[72px] shrink-0 text-[12px] text-text-2">{shortTime(l.logged_at, SAMPLE.today)}</span>
              <span className={`w-12 shrink-0 truncate text-[12px] ${l.member === SAMPLE_ME ? "font-semibold text-accent" : "text-text-2"}`}>{name(l.member)}</span>
              <span className="num shrink-0 text-[12px] text-text-3">{taskNo(t.no)}</span>
              <span className="min-w-0 flex-1 truncate">{l.note}</span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/** 히어로 오른쪽: 실제 대시보드 패널을 예시 데이터로 그린 창 */
export function DashboardPreview() {
  const project = SAMPLE_PROJECTS[0];
  const me = SAMPLE.members.find((m) => m.github_id === SAMPLE_ME)!;
  const dateLabel = new Intl.DateTimeFormat("ko-KR", { timeZone: "UTC", month: "long", day: "numeric", weekday: "long" }).format(
    new Date(`${SAMPLE.today}T00:00:00Z`),
  );

  return (
    <div className="@container overflow-hidden rounded-[10px] bg-bg text-left shadow-[0_0_0_1px_var(--panel-line),0_30px_60px_-24px_rgba(0,0,0,0.3)]">
      {/* 상단 바: 로고 | 프로젝트 이름 ⇕ (전환기 모양) */}
      <div className="flex h-11 items-center gap-2.5 border-b border-panel-line bg-[var(--bar-bg)] px-4">
        <Logo className="text-[14px]" />
        <span className="h-3.5 w-px shrink-0 bg-panel-line" />
        <span className="inline-flex min-w-0 items-center gap-1 text-[13px] font-medium">
          <span className="truncate">{project.name}</span>
          <Chevrons />
        </span>
        <span className="ml-auto hidden gap-3.5 text-[12px] text-text-2 @[640px]:flex">
          <span>팀원</span>
          <span>설정</span>
          <span>{me.name}</span>
        </span>
      </div>

      <div className="px-4 pb-4 pt-3.5">
        <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <p className="text-[18px] font-semibold tracking-tight">{project.name}</p>
          <p className="text-[12px] text-text-2">
            {dateLabel} · 팀원 <span className="num">{SAMPLE.members.length}</span>명 · 할 일 <span className="num">{SAMPLE.tasks.length}</span>개
          </p>
        </div>
        {/* 넓은 창: 12칸 격자 (내 오늘 5 · 진행률 3 · 마감 4 / 최근 기록 7), 좁은 창: 내 오늘 · 진행률만 */}
        <div className="grid grid-cols-1 gap-2 @[640px]:grid-cols-12">
          <div className="min-w-0 @[640px]:col-span-5 @[640px]:row-span-2">
            <SampleToday />
          </div>
          <div className="min-w-0 @[640px]:col-span-3 [&>section]:h-full">
            <KpiProgress tasks={SAMPLE.tasks} />
          </div>
          <div className="hidden min-w-0 @[640px]:col-span-4 @[640px]:block [&>section]:h-full">
            <KpiDue slug={project.slug} tasks={SAMPLE.tasks} members={SAMPLE.members} today={SAMPLE.today} me={SAMPLE_ME} />
          </div>
          <div className="hidden min-w-0 @[640px]:col-span-7 @[640px]:block">
            <SampleFeed />
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------- 기능 조각 ----------

/** 공간: 상단 바 전환기 메뉴 (체크 없음 · 둘째 줄 "내 할 일 N" · + 프로젝트 추가) */
export function ProjectMenuFragment() {
  const row = "flex w-full items-center gap-2.5 rounded px-2.5";
  return (
    <div className="overflow-hidden rounded-lg bg-panel shadow-[0_0_0_1px_var(--panel-line),0_16px_40px_-12px_rgba(0,0,0,0.18)]">
      <p className="label px-3.5 pb-1 pt-2.5">내 프로젝트</p>
      <div className="p-1">
        {SAMPLE_PROJECTS.map((p, i) => (
          <div key={p.slug} className={`${row} min-h-12 py-1.5 ${i === 0 ? "bg-[color-mix(in_srgb,var(--accent)_8%,transparent)]" : ""}`}>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className={`truncate text-[14px] leading-5 ${i === 0 ? "font-semibold text-accent" : "text-text"}`}>{p.name}</span>
              <span className="text-[12px] leading-4 text-text-2">
                내 할 일 <span className="num">{p.myOpen}</span>
              </span>
            </span>
            {p.isAdmin && (
              <span className="mt-px inline-flex h-[18px] shrink-0 items-center self-start rounded-[3px] px-[5px] text-[11px] font-semibold text-text-2 shadow-[inset_0_0_0_1px_var(--panel-line)]">
                관리자
              </span>
            )}
          </div>
        ))}
      </div>
      <div className="mx-1 h-px bg-line-2" />
      <div className="p-1">
        <div className={`${row} min-h-10 gap-1.5 text-[14px] text-text-2`}>
          <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" className="shrink-0">
            <path d="M8 3v10M3 8h10" />
          </svg>
          프로젝트 추가
        </div>
        <div className={`${row} min-h-10 text-[14px] text-text-2`}>모든 프로젝트 보기</div>
      </div>
    </div>
  );
}

/** 초대: 초대 링크 + 복사한 뒤 모습 */
export function InviteFragment() {
  return (
    <div className="panel">
      <div className="flex min-h-10 items-center justify-between gap-3 bg-panel-head px-3">
        <span className="label">초대 링크</span>
        <span className="text-[12px] text-text-2">
          12월 9일까지 · <span className="num">2</span>명 참여
        </span>
      </div>
      <div className="flex gap-2 p-3">
        <span className="input num flex min-w-0 flex-1 items-center truncate text-[12px]">…/join/Ab3k9Q</span>
        <span className="btn-ghost min-h-[34px] text-st-done">
          <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="m3.5 8.5 3 3 6-7" />
          </svg>
          복사했어요
        </span>
      </div>
      <p className="px-3 pb-3 text-[12px] leading-[18px] text-text-2">이 링크를 가진 사람은 누구나 참여할 수 있어요.</p>
    </div>
  );
}

/** 기록: Claude 에게 한 말 → 기록된 할 일 */
export function ChatFragment() {
  const t = SAMPLE.tasks.find((x) => x.no === 3)!;
  const me = SAMPLE.members.find((m) => m.github_id === SAMPLE_ME)!;
  return (
    <div>
      <p className="ml-auto w-fit max-w-[90%] rounded-[12px_12px_2px_12px] bg-accent-bg px-3 py-2 text-[14px] text-white">로그인 화면 다 했어. 기록해 줘</p>
      <p className="my-2 ml-0.5 flex items-center gap-1.5 text-[12px] text-text-2">
        <span className="size-1.5 rounded-full bg-st-done" />
        {SAMPLE_PROJECTS[0].name}에 기록했어요
      </p>
      <ul className="panel">
        <TaskLine task={{ ...t, status: "완료" }} sub={<>{me.name} · 방금</>} />
      </ul>
    </div>
  );
}
