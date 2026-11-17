import { ROLES, type Task } from "@/lib/data";
import { Section } from "@/components/section";

function Bar({ done, doing, total, tall }: { done: number; doing: number; total: number; tall?: boolean }) {
  return (
    <div className={`bar-fill flex overflow-hidden rounded-full bg-fill-2 ${tall ? "h-3" : "h-1.5"}`}>
      <div className="bg-green" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
      <div className="bg-orange" style={{ width: `${total ? (doing / total) * 100 : 0}%` }} />
    </div>
  );
}

// 팀 전체 진행률 + 직군별 진행률
export function ProgressRibbon({ tasks }: { tasks: Task[] }) {
  const count = (list: Task[]) => ({
    total: list.length,
    done: list.filter((t) => t.status === "완료").length,
    doing: list.filter((t) => t.status === "진행 중").length,
  });
  const all = count(tasks);
  const pct = all.total ? Math.round((all.done / all.total) * 100) : 0;

  return (
    <Section
      id="progress-title"
      title="진행률"
      footer={
        <span className="flex flex-wrap gap-x-4 gap-y-1">
          <span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-green" />완료</span>
          <span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-orange" />진행 중</span>
          <span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-fill-2" />할 일</span>
        </span>
      }
    >
      <div className="cell px-5 pb-5 pt-4">
        <div className="flex items-baseline justify-between gap-4">
          <p className="num text-[56px] font-bold leading-none tracking-[-0.03em]">
            {pct}
            <span className="text-[28px] font-semibold text-label-2">%</span>
          </p>
          <p className="t-subhead num text-right text-label-2">
            {all.total}개 중 {all.done}개 완료
            <br />
            {all.doing}개 진행 중
          </p>
        </div>
        <div className="mt-4">
          <Bar {...all} tall />
        </div>
      </div>

      {ROLES.map((role) => {
        const c = count(tasks.filter((t) => t.role === role));
        if (!c.total) return null;
        return (
          <div key={role} className="cell flex items-center gap-4 px-5 py-3">
            <span className="w-14 shrink-0">{role}</span>
            <div className="min-w-0 flex-1">
              <Bar {...c} />
            </div>
            <span className="num w-10 shrink-0 text-right text-label-2">
              {c.done}/{c.total}
            </span>
          </div>
        );
      })}
    </Section>
  );
}
