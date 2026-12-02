import Link from "next/link";
import type { ProjectCard as Card } from "@/lib/data";
import { progressLabel, progressSegments, relativeTime } from "@/lib/projects";

/** 관리자 표시 (카드 · 전환기 공통 모양) */
export function AdminTag({ tone = "accent" }: { tone?: "accent" | "quiet" }) {
  return (
    <span
      className={`inline-flex h-5 shrink-0 items-center rounded-[3px] px-1.5 text-[11px] font-semibold ${
        tone === "accent"
          ? "text-accent shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent)_40%,var(--panel-line))]"
          : "text-text-2 shadow-[inset_0_0_0_1px_var(--panel-line)]"
      }`}
    >
      관리자
    </span>
  );
}

// 내 프로젝트 카드 한 장. 카드 전체가 링크 하나
export function ProjectCard({ project: p, now }: { project: Card; now: Date }) {
  const seg = progressSegments(p.done, p.doing, p.total);
  return (
    <Link
      href={`/p/${p.slug}`}
      className="panel flex min-w-0 flex-col transition-[border-color] duration-150 ease-out hover:border-[color-mix(in_srgb,var(--accent)_45%,var(--panel-line))]"
    >
      <div className="flex min-h-10 items-center justify-between gap-3 bg-panel-head px-3">
        <h2 dir="auto" title={p.name} className="min-w-0 truncate text-[16px] font-bold leading-[22px] tracking-[-0.01em]">
          {p.name}
        </h2>
        {p.isAdmin && <AdminTag />}
      </div>

      <div className="flex flex-1 flex-col gap-2.5 px-3 pb-3 pt-2.5">
        <div className="flex items-baseline justify-between text-[12px] text-text-2">
          <span>진행률</span>
          <b className="num text-[15px] font-semibold text-text">{progressLabel(p.done, p.total)}</b>
        </div>
        {/* 막대는 보이는 모양만. 화면 읽기 프로그램에는 숫자를 따로 읽어 준다 */}
        <div aria-hidden className="h-1.5 overflow-hidden rounded-sm bg-fill">
          {seg.done + seg.doing > 0 && (
            <div className="bar-fill flex h-full">
              {/* 할 일이 1개라도 있는 구간은 최소 4px 로 보이게. 넘치면 flex 가 줄여 막대 밖으로 나가지 않는다 */}
              {seg.done > 0 && <i className="block h-full min-w-1 bg-st-done" style={{ width: `${seg.done}%` }} />}
              {/* 두 구간이 다 있으면 사이에 1px 패널색 틈 (색만으로 경계를 구분하지 않게) */}
              {seg.doing > 0 && (
                <i
                  className={`block h-full min-w-1 bg-st-doing ${seg.done > 0 ? "shadow-[-1px_0_0_var(--panel)]" : ""}`}
                  style={{ width: `${seg.doing}%` }}
                />
              )}
            </div>
          )}
        </div>
        <p className="sr-only">
          완료 {p.done} · 진행 중 {p.doing} · 전체 {p.total}
        </p>
        <dl className="mt-auto grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-[5px] border-t border-line-3 pt-2.5 text-[12px]">
          <dt className="text-text-2">팀원</dt>
          <dd className="num text-right">{p.memberCount}</dd>
          <dt className="text-text-2">내 할 일</dt>
          <dd className="truncate text-right">
            {p.myOpen > 0 ? (
              <>
                <span className="num">{p.myOpen}</span>
                {p.myDue7 > 0 && (
                  <>
                    {" · "}
                    <span className="font-semibold text-st-doing">
                      7일 안 마감 <span className="num">{p.myDue7}</span>
                    </span>
                  </>
                )}
              </>
            ) : (
              <span className="text-text-3">없음</span>
            )}
          </dd>
          <dt className="text-text-2">마지막 기록</dt>
          <dd className="truncate text-right">
            {p.lastLogAt ? relativeTime(p.lastLogAt, now) : <span className="text-text-3">기록 없음</span>}
          </dd>
        </dl>
      </div>
    </Link>
  );
}
