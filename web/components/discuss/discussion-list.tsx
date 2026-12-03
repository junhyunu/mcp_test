import Link from "next/link";
import { dueLabel, monthDay, myState, sortOpen, type DiscussionRow } from "@/lib/discussions";
import { taskNo } from "@/lib/ui";
import { DUE_TONE, DecidedTag, KindTag, MyStateText, ParticipationBar, PlusIcon, TALL, discNo } from "@/components/discuss/bits";

export type DiscussTab = "open" | "done" | "all";
const TABS: { key: DiscussTab; label: string }[] = [
  { key: "open", label: "진행 중" },
  { key: "done", label: "결정됨" },
  { key: "all", label: "전체" },
];

/** ?tab= 값 → 탭 (모르는 값은 진행 중) */
export function discussTab(v: unknown): DiscussTab {
  return v === "done" || v === "all" ? v : "open";
}

const closedMs = (r: DiscussionRow) => Date.parse(r.closed_at ?? "") || 0;

/** 탭별 줄: 진행 중은 sortOpen, 결정됨은 닫힌 때 최근 순, 전체는 진행 중 다음 결정됨 */
export function discussionTabs(rows: DiscussionRow[]) {
  const open = sortOpen(rows);
  const done = rows.filter((r) => r.closed_at).sort((a, b) => closedMs(b) - closedMs(a) || b.no - a.no);
  return { open, done, all: [...open, ...done] };
}

// PC 표 칸: 제목 · 투표 · 마감 · 댓글 · 나
const GRID = "md:grid md:grid-cols-[minmax(0,1fr)_136px_112px_52px_84px] md:items-center md:gap-4";

/** 논의 목록 화면 (데이터는 부르는 쪽이 준다) */
export function DiscussionList({ slug, rows, tab, now }: { slug: string; rows: DiscussionRow[]; tab: DiscussTab; now: Date }) {
  const lists = discussionTabs(rows);
  const shown = lists[tab];
  const base = `/p/${slug}/discuss`;

  return (
    <main className="mx-auto max-w-[1200px] px-4 pb-16 pt-4 sm:px-6 sm:pt-6">
      <header className="flex min-h-11 items-center gap-3">
        <h1 className="text-[20px] font-bold leading-7 tracking-[-0.015em]">논의</h1>
        <Link href={`${base}/new`} className={`btn-primary ml-auto ${TALL}`}>
          <PlusIcon />
          논의 올리기
        </Link>
      </header>

      <section aria-label="논의 목록" className="panel mt-4">
        <nav aria-label="논의 상태" className="flex items-center gap-0.5 border-b border-panel-line bg-panel-head px-1.5">
          {TABS.map((t) => {
            const on = t.key === tab;
            return (
              <Link
                key={t.key}
                href={t.key === "open" ? base : `${base}?tab=${t.key}`}
                aria-current={on ? "page" : undefined}
                scroll={false}
                className={`group inline-flex shrink-0 items-center focus-visible:outline-none ${TALL}`}
              >
                <span
                  className={`inline-flex h-8 items-center gap-1.5 rounded px-2.5 text-[13px] transition-colors duration-150 group-focus-visible:outline-2 group-focus-visible:outline-accent ${
                    on ? "bg-text font-semibold text-panel" : "text-text-2 group-hover:bg-fill group-hover:text-text"
                  }`}
                >
                  {t.label}
                  <span className={`num text-[12px] ${on ? "font-medium opacity-80" : "text-text-2"}`}>{lists[t.key].length}</span>
                </span>
              </Link>
            );
          })}
        </nav>

        {shown.length === 0 ? (
          <EmptyList tab={tab} hasAny={rows.length > 0} newHref={`${base}/new`} />
        ) : (
          <>
            <div aria-hidden className={`hidden min-h-9 border-b border-line-2 px-3 text-[12px] font-medium text-text-2 ${GRID}`}>
              <span>제목</span>
              <span>투표</span>
              <span>{tab === "done" ? "닫은 날" : "마감"}</span>
              <span className="text-right">댓글</span>
              <span>나</span>
            </div>
            <ul>
              {shown.map((r) => (
                <Row key={r.no} row={r} href={`${base}/${r.no}`} now={now} />
              ))}
            </ul>
          </>
        )}
      </section>
    </main>
  );
}

function Row({ row: r, href, now }: { row: DiscussionRow; href: string; now: Date }) {
  const closed = !!r.closed_at;
  const due = dueLabel(r.due_at, now);
  const state = myState(r);
  const hasVote = r.kind !== "의견";
  const dueText = closed ? `${monthDay(r.closed_at!)} 닫음` : r.overdue ? "마감 지남 · 결론 필요" : due.text;
  const dueTone = closed ? "text-text-2" : r.overdue ? DUE_TONE.over : DUE_TONE[due.tone];
  const calmDate = !closed && due.tone === "calm" && r.due_at ? `${monthDay(r.due_at)} · ` : "";
  const people = (
    <>
      <span className="num">
        {r.voter_count}/{r.member_count}
      </span>
      명
    </>
  );

  return (
    <li className="row-line">
      <Link
        href={href}
        className={`row-hover relative flex flex-col gap-1.5 px-3 py-3 focus-visible:outline-offset-[-2px] md:min-h-14 md:py-2 ${GRID} ${
          r.overdue ? "before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-danger" : ""
        }`}
      >
        {/* 제목 칸 */}
        <span className="min-w-0">
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="num shrink-0 text-[12px] text-text-2">{discNo(r.no)}</span>
            <span dir="auto" title={r.title} className="min-w-0 text-[14px] font-semibold leading-5 break-keep [overflow-wrap:anywhere] max-md:line-clamp-2 md:truncate">
              {r.title}
            </span>
            {closed && <DecidedTag className="max-md:hidden" />}
          </span>
          {closed ? (
            <span className="mt-0.5 block min-w-0 text-[12px] leading-[18px] text-text-2">
              <span dir="auto" title={r.conclusion ?? ""} className="block truncate text-text">
                <span className="font-semibold text-st-done">결론</span> {r.conclusion}
              </span>
              <span className="flex min-w-0">
                <span dir="auto" className="min-w-0 truncate">{r.closed_by_name ?? "알 수 없음"}</span>
                <span className="shrink-0">&nbsp;· {monthDay(r.closed_at!)}에 닫음</span>
              </span>
            </span>
          ) : (
            <span className="mt-0.5 flex min-w-0 text-[12px] leading-[18px] text-text-2">
              <span dir="auto" className="min-w-0 truncate">{r.created_by_name}</span>
              <span className="shrink-0 whitespace-nowrap">
                &nbsp;· {monthDay(r.created_at)}
                {r.task_no !== null && <> · 관련 할 일 <span className="num">{taskNo(r.task_no)}</span></>}
              </span>
            </span>
          )}
        </span>

        {/* 휴대폰: 한 줄 요약 */}
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-text-2 md:hidden">
          <KindTag kind={r.kind} />
          {hasVote && <span>{people}</span>}
          {!closed && <span className={dueTone}>{calmDate}{dueText}</span>}
          <span>
            댓글 <span className="num">{r.comment_count.toLocaleString("ko-KR")}</span>
          </span>
          {closed ? <DecidedTag className="ml-auto" /> : <MyStateText state={state} className="ml-auto" />}
        </span>

        {/* PC 칸들 */}
        <span className="hidden min-w-0 md:block">
          <span className="flex items-center justify-between gap-2">
            <KindTag kind={r.kind} />
            {hasVote && <span className="text-[12px] text-text-2">{people}</span>}
          </span>
          {hasVote && <ParticipationBar voters={r.voter_count} members={r.member_count} className="mt-1.5" />}
        </span>
        <span className={`hidden text-[12px] leading-4 md:block ${dueTone}`}>
          {calmDate}
          {dueText}
        </span>
        <span className={`num hidden text-right text-[13px] md:block ${r.comment_count ? "" : "text-text-2"}`}>
          {r.comment_count.toLocaleString("ko-KR")}
          <span className="sr-only">개 댓글</span>
        </span>
        <span className="hidden md:block">
          <MyStateText state={state} />
        </span>
      </Link>
    </li>
  );
}

function EmptyList({ tab, hasAny, newHref }: { tab: DiscussTab; hasAny: boolean; newHref: string }) {
  const copy = !hasAny
    ? { title: "아직 논의가 없어요", body: "정할 거리가 생기면 올려 보세요. 투표와 댓글로 의견을 모으고, 결론을 남겨 닫을 수 있어요." }
    : tab === "open"
      ? { title: "진행 중인 논의가 없어요", body: "모두 결론을 냈어요. 새로 정할 거리가 생기면 올려 보세요." }
      : { title: "아직 결정된 논의가 없어요", body: "결론을 적고 닫은 논의가 여기에 남아요." };
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center break-keep">
      <svg aria-hidden viewBox="0 0 40 40" width="40" height="40" fill="none" className="text-text-2">
        <rect x="5" y="8" width="22" height="16" rx="4" stroke="currentColor" strokeWidth="1.6" />
        <path d="M11 24v5l5-5" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <rect x="16" y="15" width="19" height="13" rx="4" fill="var(--panel)" stroke="currentColor" strokeWidth="1.6" />
        <path d="M21 21.5l2.2 2 4.3-4.5" stroke="var(--accent)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <h2 className="mt-3 text-[15px] font-semibold">{copy.title}</h2>
      <p className="mt-1 max-w-[36ch] text-[13px] text-text-2">{copy.body}</p>
      {tab !== "done" && (
        <Link href={newHref} className={`btn-primary mt-4 ${TALL}`}>
          <PlusIcon />
          논의 올리기
        </Link>
      )}
    </div>
  );
}
