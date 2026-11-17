import type { Member, Task, WorkLog } from "@/lib/data";
import { ROLE_TINT } from "@/lib/ui";
import { Section } from "@/components/section";

export function RecentLogs({ logs, tasks, members }: { logs: WorkLog[]; tasks: Task[]; members: Member[] }) {
  const fmt = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

  return (
    <Section id="recent-title" title="최근 기록">
      {logs.length === 0 ? (
        <p className="cell px-5 py-4 text-label-2">아직 기록이 없습니다.</p>
      ) : (
        logs.map((l) => {
          const m = members.find((x) => x.github_id === l.member);
          return (
            <div key={l.id} className="cell flex gap-3 px-5 py-3">
              <span className={`mt-1.5 size-2 shrink-0 rounded-full ${ROLE_TINT[m?.role ?? ""] ?? "bg-gray3"}`} />
              <div className="min-w-0 flex-1">
                <p className="flex items-baseline justify-between gap-2">
                  <span className="t-headline truncate">{m?.name ?? l.member}</span>
                  <span className="num t-headline shrink-0">{l.hours}h</span>
                </p>
                <p className="t-subhead truncate text-label-2">
                  {tasks.find((t) => t.id === l.task_id)?.title}
                </p>
                {l.note && <p className="t-subhead text-label-2">{l.note}</p>}
                <p className="t-caption mt-0.5 text-label-3">{fmt.format(new Date(l.logged_at))}</p>
              </div>
            </div>
          );
        })
      )}
    </Section>
  );
}
