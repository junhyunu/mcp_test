import Link from "next/link";
import type { Member, Task, WorkLog } from "@/lib/data";
import { addDays, dueSoon, heatLevel, type MemberRow, teamCounts } from "@/lib/dashboard";
import { displayName, ROLE_LIST, shortDate, taskNo } from "@/lib/ui";
import { Empty, Panel } from "@/components/dash/panel";
import { LogActions } from "@/components/log-actions";

// ---------- 팀 진행률 ----------
export function KpiProgress({ tasks }: { tasks: Task[] }) {
  const c = teamCounts(tasks);
  const w = (n: number) => `${c.total ? (n / c.total) * 100 : 0}%`;

  return (
    <Panel id="kpi-progress" label="팀 진행률" aside={<span className="num">{c.done} / {c.total}</span>} className="lg:col-span-3" bodyClassName="p-3">
      <p className="kpi">
        {c.pct.toFixed(1)}
        <span className="ml-0.5 text-[15px] text-text-2">%</span>
      </p>
      <div className="mt-2 flex h-2 overflow-hidden rounded-sm bg-fill" role="img" aria-label={`완료 ${c.done}, 진행 중 ${c.doing}, 할 일 ${c.todo}`}>
        <div className="bar-fill bg-st-done" style={{ width: w(c.done) }} />
        <div className="bar-fill bg-st-doing" style={{ width: w(c.doing) }} />
      </div>
      <dl className="mt-2 grid grid-cols-3 text-[12px]">
        {[
          ["완료", c.done, "text-st-done"],
          ["진행 중", c.doing, "text-st-doing"],
          ["할 일", c.todo, "text-text-2"],
        ].map(([k, v, cls]) => (
          <div key={k as string}>
            <dt className="text-text-2">{k}</dt>
            <dd className={`num font-semibold ${cls}`}>{v}</dd>
          </div>
        ))}
      </dl>
      <ul className="mt-3 space-y-1.5 border-t border-panel-line pt-2.5" aria-label="직군별 진행률">
        {ROLE_LIST.map((role) => {
          const r = teamCounts(tasks.filter((t) => t.role === role));
          return (
            <li key={role} className="grid grid-cols-[52px_1fr_44px] items-center gap-2 text-[12px]">
              <span className="text-text-2">{role}</span>
              <span className="h-1.5 overflow-hidden rounded-sm bg-fill">
                <span className="bar-fill block h-full bg-st-done" style={{ width: `${r.pct}%` }} />
              </span>
              <span className="num text-right text-text-2">
                {r.done}/{r.total}
              </span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

// ---------- 마감 임박 ----------
export function KpiDue({ tasks, members, today, me }: { tasks: Task[]; members: Member[]; today: string; me?: string }) {
  const d = dueSoon(tasks, today, me);
  const name = (id: string | null) => displayName(members.find((m) => m.github_id === id));

  return (
    <Panel id="kpi-due" label="마감 임박 · 7일" className="lg:col-span-4" bodyClassName="flex flex-col">
      <div className="flex items-end gap-4 px-3 pt-3">
        <p className={`kpi ${d.total ? "text-st-doing" : ""}`}>{String(d.total).padStart(2, "0")}</p>
        {me && <p className="pb-1 text-[12px] text-text-2">내 것 <span className="num font-semibold text-text">{d.mine}</span></p>}
      </div>
      {d.items.length === 0 ? (
        <Empty>7일 안에 마감인 일이 없습니다.</Empty>
      ) : (
        <ul className="mt-2 border-t border-panel-line">
          {d.items.map((t) => (
            <li key={t.id} className="flex items-center gap-3 border-b border-panel-line px-3 py-1.5 text-[13px] last:border-b-0">
              <span className={`num w-12 shrink-0 text-[12px] font-semibold ${t.left < 0 ? "text-danger" : t.left <= 2 ? "text-st-doing" : "text-text-2"}`}>
                {t.left < 0 ? "지남" : t.left === 0 ? "오늘" : `D-${t.left}`}
              </span>
              <span className="min-w-0 flex-1 truncate">{t.title}</span>
              <span className={`shrink-0 text-[12px] ${t.assignee === me ? "font-semibold text-accent" : "text-text-2"}`}>
                {t.assignee === me ? "나" : name(t.assignee)}
              </span>
            </li>
          ))}
        </ul>
      )}
      {d.more > 0 && (
        <Link href="/?due=7#team-tasks" className="border-t border-panel-line px-3 py-2 text-[12px] font-medium text-accent hover:underline">
          외 <span className="num">{d.more}</span>개 더 보기
        </Link>
      )}
    </Panel>
  );
}

// ---------- 누가 얼마나 (14일 히트맵) ----------
const HEAT = ["bg-heat-0", "bg-accent/25", "bg-accent/50", "bg-accent/75", "bg-accent"];

export function Heatmap({ rows, me, today }: { rows: MemberRow[]; me?: string; today: string }) {
  return (
    <Panel
      id="heatmap"
      label="누가 얼마나 · 14일"
      aside={
        <span className="flex items-center gap-1" aria-hidden>
          적음
          {HEAT.map((c) => (
            <i key={c} className={`size-2.5 rounded-[2px] ${c}`} />
          ))}
          많음
        </span>
      }
      className="md:col-span-2 lg:col-span-7"
      bodyClassName="scroll-thin max-h-[300px]"
    >
      {rows.length === 0 ? (
        <Empty>아직 등록한 팀원이 없습니다.</Empty>
      ) : (
        <ul>
          {rows.map((r) => (
            <li
              key={r.member.github_id}
              className={`grid grid-cols-[minmax(96px,140px)_1fr_56px] items-center gap-3 border-b border-panel-line px-3 py-2 last:border-b-0 ${r.member.left ? "opacity-55" : ""}`}
            >
              <div className="min-w-0">
                <p className="truncate text-[13px] font-medium">
                  {r.member.name}
                  {r.member.github_id === me && <span className="ml-1.5 text-[11px] font-semibold text-accent">나</span>}
                  {r.member.left && <span className="ml-1.5 text-[11px] text-text-3">탈퇴</span>}
                </p>
                <p className="num truncate text-[11px] text-text-2">
                  완료 {r.done}/{r.assigned} · 누적 {r.totalHours}h
                </p>
              </div>
              <div className="grid grid-cols-14 gap-[3px]" role="img" aria-label={`${r.member.name} 최근 14일 작업 ${r.sum14}시간`}>
                {r.days.map((h, i) => (
                  <i
                    key={i}
                    title={`${shortDate(addDays(today, i - 13))} · ${h}h`}
                    className={`h-4 rounded-[2px] ${HEAT[heatLevel(h)]} ${i === 13 ? "ring-1 ring-text-3" : ""}`}
                  />
                ))}
              </div>
              <p className="num text-right text-[13px] font-semibold">{r.sum14}h</p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

// ---------- 최근 기록 (팀 전체) ----------
const time = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });

export function RecentFeed({ logs, tasks, members, me }: { logs: WorkLog[]; tasks: Task[]; members: Member[]; me?: string }) {
  return (
    <Panel id="recent" label="최근 기록" className="md:col-span-2 lg:col-span-4" bodyClassName="scroll-thin max-h-[420px]">
      {logs.length === 0 ? (
        <Empty>아직 기록이 없습니다.</Empty>
      ) : (
        <ol>
          {logs.map((l) => {
            const t = tasks.find((x) => x.id === l.task_id);
            return (
              <li key={`${l.id}|${l.hours}|${l.note}`} className="border-b border-panel-line px-3 py-2 last:border-b-0">
                <p className="flex items-baseline gap-2 text-[13px]">
                  <span className="font-medium">{displayName(members.find((m) => m.github_id === l.member), l.member)}</span>
                  <span className="num font-semibold">{l.hours}h</span>
                  <span className="num ml-auto shrink-0 text-[11px] text-text-3">{time.format(new Date(l.logged_at))}</span>
                </p>
                <p className="truncate text-[12px] text-text-2">
                  {t ? `${taskNo(t.id)} ${t.title}` : "지워진 할 일"}
                </p>
                {l.note && <p className="text-[12px] text-text-2">{l.note}</p>}
                {l.member === me && <LogActions log={l} />}
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}
