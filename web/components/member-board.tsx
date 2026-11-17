import { addDays, kstDate, type Member, type Task, type WorkLog } from "@/lib/data";
import { ROLE_TINT } from "@/lib/ui";
import { Avatar, Section } from "@/components/section";

const DAYS = 14;

// 팀원별 작업량: 최근 14일 작업 시간 + 날짜별 막대
export function MemberBoard({
  members,
  tasks,
  logs,
  today,
  me,
}: {
  members: Member[];
  tasks: Task[];
  logs: WorkLog[];
  today: string;
  me?: string;
}) {
  const days = Array.from({ length: DAYS }, (_, i) => addDays(today, i - (DAYS - 1)));
  const start = days[0];
  const short = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;

  const rows = members
    .map((m) => {
      const mine = tasks.filter((t) => t.assignee === m.github_id);
      const myLogs = logs.filter((l) => l.member === m.github_id);
      const perDay = new Map<string, number>();
      for (const l of myLogs) {
        const d = kstDate(l.logged_at);
        if (d >= start) perDay.set(d, (perDay.get(d) ?? 0) + l.hours);
      }
      return {
        ...m,
        assigned: mine.length,
        done: mine.filter((t) => t.status === "완료").length,
        doing: mine.filter((t) => t.status === "진행 중").length,
        totalHours: myLogs.reduce((s, l) => s + l.hours, 0),
        recentHours: [...perDay.values()].reduce((s, h) => s + h, 0),
        perDay,
      };
    })
    .sort((a, b) => b.recentHours - a.recentHours);

  const maxDay = Math.max(4, ...rows.flatMap((r) => [...r.perDay.values()]));

  return (
    <Section
      id="members-title"
      title="누가 얼마나 했나"
      aside="최근 14일"
      footer={`막대 하나가 하루예요. ${short(start)}부터 오늘까지, 작업 시간이 많은 순서로 보여 줍니다.`}
    >
      {rows.map((r) => (
        <div key={r.github_id} className="cell flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:flex-nowrap sm:gap-4 sm:px-5">
          <Avatar name={r.name} tint={ROLE_TINT[r.role] ?? "bg-gray3"} />

          <div className="min-w-0 flex-1 sm:w-32 sm:flex-none">
            <p className="t-headline truncate">
              {r.name}
              {r.left && <span className="t-caption ml-1.5 text-label-3">탈퇴</span>}
              {r.github_id === me && <span className="t-caption ml-1.5 font-semibold text-blue">나</span>}
            </p>
            <p className="t-footnote num truncate text-label-2">
              {r.role}, 완료 {r.done}/{r.assigned}
            </p>
          </div>

          <div
            className="order-last flex h-9 min-w-0 basis-full items-end gap-[3px] pl-[52px] sm:order-none sm:basis-auto sm:flex-1 sm:pl-0"
            role="img"
            aria-label={`${r.name} 최근 14일 작업 ${r.recentHours.toFixed(1)}시간`}
          >
            {days.map((d) => {
              const h = r.perDay.get(d) ?? 0;
              return (
                <div
                  key={d}
                  title={`${short(d)}: ${h ? `${h}시간` : "기록 없음"}`}
                  className={`flex-1 rounded-[3px] ${h ? "bg-blue" : "bg-fill-2"}`}
                  style={{ height: h ? `${Math.max(22, (h / maxDay) * 100)}%` : "4px" }}
                />
              );
            })}
          </div>

          <div className="w-16 shrink-0 text-right">
            <p className="num t-headline">{r.recentHours.toFixed(1)}h</p>
            <p className="num t-caption text-label-2">누적 {r.totalHours.toFixed(1)}h</p>
          </div>
        </div>
      ))}
    </Section>
  );
}
