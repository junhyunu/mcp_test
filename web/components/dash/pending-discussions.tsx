import Link from "next/link";
import { dueLabel, KIND_LABEL, type DueTone, type PendingDiscussion } from "@/lib/discussions";
import { Panel } from "@/components/dash/panel";

const MAX_ROWS = 3;
// 마감 표시 색: 오늘 마감 주황 굵게, 마감 지남(목록을 읽은 뒤 지난 경우) 빨강 굵게, 나머지 보조 글자
const DUE_TONE: Record<DueTone, string> = {
  urgent: "font-semibold text-st-doing",
  over: "font-semibold text-danger",
  calm: "text-text-2",
  none: "text-text-2",
};

/**
 * 대시보드 "투표 기다리는 논의": 내가 아직 투표 안 한 진행 중 논의가 있을 때만 보인다 (없으면 아무것도 그리지 않는다).
 * 최대 3줄, 줄 전체가 그 논의 상세로 가는 링크. 오늘 마감이면 주황 굵게.
 */
export function PendingDiscussions({ slug, items, now }: { slug: string; items: PendingDiscussion[]; now: Date }) {
  if (items.length === 0) return null;

  return (
    <Panel
      id="pending-discussions"
      label={
        <>
          투표 기다리는 논의{" "}
          <span className="num ml-1 text-accent">{items.length}</span>
          <span className="sr-only">개</span>
        </>
      }
      aside={
        <Link
          href={`/p/${slug}/discuss`}
          aria-label="논의 전체 보기"
          className="-mr-3 inline-flex h-11 items-center gap-1 px-3 font-medium text-accent hover:underline focus-visible:outline-offset-[-2px] sm:h-10"
        >
          전체 보기
          <span aria-hidden>→</span>
        </Link>
      }
    >
      <ul className="border-t border-line-2">
        {items.slice(0, MAX_ROWS).map((d) => {
          const due = dueLabel(d.due_at, now);
          return (
            <li key={d.no} className="row-line">
              <Link
                href={`/p/${slug}/discuss/${d.no}`}
                className="row-hover flex min-h-11 items-center gap-3 px-3 py-1.5 focus-visible:outline-offset-[-2px]"
              >
                <span className="min-w-0 flex-1">
                  <span dir="auto" title={d.title} className="block truncate text-[13px] font-medium leading-[18px] text-text">
                    {d.title}
                  </span>
                  <span className="block truncate text-[12px] leading-4 text-text-2">
                    {KIND_LABEL[d.kind]} · <span className="num">{d.voter_count}/{d.member_count}</span>명
                  </span>
                </span>
                <span className={`shrink-0 whitespace-nowrap text-[12px] ${DUE_TONE[due.tone]}`}>
                  {due.text}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
