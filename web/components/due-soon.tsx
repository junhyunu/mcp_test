import { daysBetween, type Member, type Task } from "@/lib/data";
import { displayName } from "@/lib/ui";
import { Section } from "@/components/section";

// 7일 안에 마감인 미완료 일 (이미 지난 일 포함)
export function DueSoon({ tasks, members, today }: { tasks: Task[]; members: Member[]; today: string }) {
  const name = (id: string | null) => displayName(members.find((m) => m.github_id === id));
  const items = tasks
    .filter((t) => t.status !== "완료" && t.due_date && daysBetween(today, t.due_date) <= 7)
    .sort((a, b) => (a.due_date! < b.due_date! ? -1 : 1));

  return (
    <Section id="due-title" title="곧 마감" aside="7일 안">
      {items.length === 0 ? (
        <p className="cell px-5 py-4 text-label-2">7일 안에 마감인 일이 없습니다.</p>
      ) : (
        items.map((t) => {
          const left = daysBetween(today, t.due_date!);
          const urgent = left <= 1;
          return (
            <div key={t.id} className="cell flex items-center gap-3 px-5 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate">{t.title}</p>
                <p className="t-footnote text-label-2">
                  {name(t.assignee)}, {t.status}
                </p>
              </div>
              <span
                className={`num t-subhead shrink-0 rounded-full px-2.5 py-0.5 font-semibold ${
                  urgent ? "bg-red/15 text-red" : "bg-fill text-label-2"
                }`}
              >
                {left < 0 ? "지남" : left === 0 ? "오늘" : `D-${left}`}
              </span>
            </div>
          );
        })
      )}
    </Section>
  );
}
