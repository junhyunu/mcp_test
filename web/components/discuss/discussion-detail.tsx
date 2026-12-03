import Link from "next/link";
import { KIND_LABEL, dueAtLabel, dueLabel, monthDay, type DiscussionDetail } from "@/lib/discussions";
import { kstDate } from "@/lib/dashboard";
import { taskNo } from "@/lib/ui";
import { BackIcon, DUE_TONE, DecidedTag, KindTag, discNo } from "@/components/discuss/bits";
import { VoteBox } from "@/components/discuss/vote-box";
import { Comments } from "@/components/discuss/comments";
import { ClosePanel, type ManageTarget } from "@/components/discuss/close-panel";
import type { TaskChoice } from "@/components/discuss/discussion-form";

/**
 * 논의 자세히 보기 (데이터는 부르는 쪽이 준다).
 * PC 2칸: 왼쪽 내용 · 투표 · 댓글, 오른쪽 정보 + 결론 닫기(권한 있을 때, 따라 내려옴).
 * 휴대폰 한 줄: 내용 → 투표 → 닫기(권한 있을 때) → 댓글.
 */
export function DiscussionDetailView({
  slug,
  d,
  me,
  isAdmin,
  tasks,
  now,
}: {
  slug: string;
  d: DiscussionDetail;
  me: { member: string; name: string };
  isAdmin: boolean;
  tasks: TaskChoice[];
  now: Date;
}) {
  const closed = !!d.closed_at;
  const due = dueLabel(d.due_at, now);
  const duePassed = due.tone === "over";
  const canVote = !closed && !duePassed;
  const totalVotes = d.options.reduce((s, o) => s + o.votes, 0);
  const myChoices = d.options.filter((o) => d.my_option_ids.includes(o.id)).map((o) => o.label);
  const today = kstDate(now);

  const status = closed
    ? { text: "결정됨", tone: "text-st-done", dot: "bg-st-done" }
    : d.overdue
      ? { text: "마감 지남 · 결론 필요", tone: "text-danger", dot: "bg-danger" }
      : { text: "진행 중", tone: "text-st-doing", dot: "bg-st-doing" };

  const target: ManageTarget = {
    no: d.no,
    title: d.title,
    body: d.body,
    kind: d.kind,
    due_at: d.due_at,
    duePassed,
    overdue: d.overdue,
    closed,
    task_no: d.task_no,
    slack_url: d.slack_url,
    options: d.options.map((o) => o.label),
    totalVotes,
  };

  const dueInfo = d.due_at
    ? {
        text: closed
          ? `${dueAtLabel(d.due_at)} 마감`
          : duePassed
            ? "마감 지남"
            : due.tone === "urgent"
              ? "오늘 23:59 마감"
              : `${dueAtLabel(d.due_at)} 마감 · ${due.text}`,
        tone: closed ? "text-text-2" : duePassed ? DUE_TONE.over : DUE_TONE[due.tone],
      }
    : { text: "마감 없음", tone: "text-text-2" };
  const dueLine = <span className={dueInfo.tone}>{dueInfo.text}</span>;

  return (
    <main className="mx-auto max-w-[1200px] px-4 pb-16 pt-2 sm:px-6 sm:pt-4">
      <Link
        href={`/p/${slug}/discuss`}
        className="-ml-2 inline-flex h-11 items-center gap-1 rounded px-2 text-[13px] text-text-2 hover:bg-fill hover:text-text sm:h-10"
      >
        <BackIcon />
        논의 목록
      </Link>

      <div className="mt-1 grid grid-cols-1 items-start gap-3 lg:grid-cols-[minmax(0,1fr)_300px]">
        {/* 내용 + 투표 */}
        <article aria-labelledby="disc-title" className="panel min-w-0 lg:col-start-1 lg:row-start-1">
          {closed && (
            <div className="border-b border-panel-line bg-[color-mix(in_srgb,var(--st-done)_8%,var(--panel))] px-4 py-3 sm:px-5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <DecidedTag className="text-[13px]" />
                <span className="text-[12px] text-text-2">
                  {d.closed_by_name ?? "알 수 없음"} · {monthDay(d.closed_at!)}
                </span>
              </div>
              <p dir="auto" className="mt-1 whitespace-pre-wrap text-[15px] font-semibold leading-[22px] break-keep [overflow-wrap:anywhere]">
                {d.conclusion}
              </p>
            </div>
          )}

          <div className="px-4 py-4 sm:px-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="num text-[12px] font-medium text-text-2">{discNo(d.no)}</span>
              <KindTag kind={d.kind} />
              {!closed && (
                <span className={`inline-flex items-center gap-1.5 text-[12px] font-semibold ${status.tone} lg:hidden`}>
                  <span aria-hidden className={`size-1.5 rounded-full ${status.dot}`} />
                  {status.text}
                </span>
              )}
            </div>
            <h1 id="disc-title" tabIndex={-1} dir="auto" className="focus:outline-none mt-1.5 text-[19px] font-bold leading-[26px] tracking-[-0.01em] break-keep [overflow-wrap:anywhere] sm:text-[21px] sm:leading-7">
              {d.title}
            </h1>
            <p className="mt-1.5 text-[12px] leading-[18px] text-text-2 break-keep [overflow-wrap:anywhere]">
              {d.created_by_name} · {monthDay(d.created_at)} 올림
              <span className="lg:hidden"> · {dueLine}</span>
              {d.task_no !== null && (
                <>
                  {" · "}관련 할 일{" "}
                  <span className="text-text">
                    <span className="num">{taskNo(d.task_no)}</span> {d.task_title ?? ""}
                  </span>
                </>
              )}
            </p>

            {d.body && (
              <p dir="auto" className="mt-3.5 max-w-[68ch] whitespace-pre-wrap text-[14px] leading-[23px] break-keep [overflow-wrap:anywhere]">
                {d.body}
              </p>
            )}
            {d.slack_url && (
              <a
                href={d.slack_url}
                target="_blank"
                rel="noopener noreferrer"
                className="-mx-1 mt-2 inline-flex h-11 max-w-full items-center gap-1.5 rounded px-1 text-[13px] font-medium text-accent hover:underline sm:h-10"
              >
                <svg aria-hidden viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                  <path d="M6 3.5H3.5v9h9V10M9 3h4v4M13 3 7.5 8.5" />
                </svg>
                <span className="truncate">슬랙 대화 보기</span>
                <span className="sr-only">(새 탭)</span>
              </a>
            )}

            {d.kind !== "의견" ? (
              <div className="mt-4 border-t border-line-2 pt-4">
                <VoteBox
                  slug={slug}
                  no={d.no}
                  title={d.title}
                  kind={d.kind}
                  options={d.options}
                  myOptionIds={d.my_option_ids}
                  me={me}
                  canVote={canVote}
                  closed={closed}
                  voterCount={d.voter_count}
                  memberCount={d.member_count}
                  notVoted={d.not_voted}
                  due={dueInfo}
                />
              </div>
            ) : (
              <p className="mt-4 border-t border-line-2 pt-3 text-[12px] text-text-2">투표 없이 댓글로 의견을 모으는 논의예요.</p>
            )}
          </div>
        </article>

        {/* 정보 + 결론 닫기: PC 오른쪽(따라 내려옴), 휴대폰은 투표 다음 */}
        <aside
            aria-label="논의 정보"
            className={`panel min-w-0 lg:sticky lg:top-[72px] lg:col-start-2 lg:row-span-2 lg:row-start-1 ${d.can_manage ? "" : "max-lg:hidden"}`}
          >
            <dl className="max-lg:hidden">
              <Info label="상태">
                <span className={`inline-flex items-center gap-1.5 font-semibold ${status.tone}`}>
                  <span aria-hidden className={`size-1.5 rounded-full ${status.dot}`} />
                  {status.text}
                </span>
              </Info>
              <Info label="투표 방식">{d.kind === "의견" ? "의견만 · 투표 없음" : `${KIND_LABEL[d.kind]} · 기명`}</Info>
              <Info label="마감">
                {d.due_at ? <span className="tabular-nums">{dueAtLabel(d.due_at)}</span> : <span className="text-text-2">없음</span>}
              </Info>
              <Info label="올린 사람">
                <span title={d.created_by_name}>{d.created_by_name}</span>
              </Info>
              {d.kind !== "의견" && (
                <Info label="참여">
                  <span className="num">
                    {d.voter_count}/{d.member_count}
                  </span>
                  명
                </Info>
              )}
            </dl>
            {d.can_manage && (
              <div className="lg:border-t lg:border-panel-line">
                <ClosePanel slug={slug} target={target} tasks={tasks} today={today} />
              </div>
            )}
        </aside>

        {/* 댓글 */}
        <div className="min-w-0 lg:col-start-1 lg:row-start-2">
          <Comments
            slug={slug}
            no={d.no}
            comments={d.comments}
            closed={closed}
            isAdmin={isAdmin}
            me={me}
            myChoices={myChoices}
            now={now.toISOString()}
          />
        </div>
      </div>
    </main>
  );
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="row-line flex min-h-10 items-center justify-between gap-3 px-4 py-2 text-[13px] [--inset:16px]">
      <dt className="shrink-0 text-text-2">{label}</dt>
      <dd className="min-w-0 truncate text-right">{children}</dd>
    </div>
  );
}
