import Link from "next/link";
import { dueLabel, type PendingDiscussion } from "@/lib/discussions";
import { DUE_TONE } from "@/components/discuss/bits";

/**
 * 칸이 좁아지면 줄을 바꾸지 않고 보이는 논의 수를 줄인다: 휴대폰 위(sm) 1개 · md 2개 · lg 3개.
 * li 의 보이기 클래스와 "외 N개" 의 보이기 클래스는 같은 기준점을 쓴다.
 */
const CHIP_SHOW = ["flex", "hidden md:flex", "hidden lg:flex"];
const REST_SHOW: [number, string][] = [
  [1, "hidden sm:inline md:hidden"],
  [2, "hidden md:inline lg:hidden"],
  [3, "hidden lg:inline"],
];

/** 투표함: 칸에 들어가는 종이 한 장 (장식, 파란색은 링크 · 숫자에만 쓰므로 회색) */
function BallotIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0 text-text-2"
    >
      <path d="M4.5 8.5V3a.5.5 0 0 1 .5-.5h6a.5.5 0 0 1 .5.5v5.5" />
      <path d="m6.3 5.6 1.2 1.2 2.2-2.3" />
      <path d="M2.5 8.5h11v4.5a.5.5 0 0 1-.5.5H3a.5.5 0 0 1-.5-.5z" />
      <path d="M6 11h4" />
    </svg>
  );
}

/**
 * 대시보드 맨 위 한 줄 "투표 기다리는 논의": 내가 아직 투표 안 한 진행 중 논의가 있을 때만 (없으면 아무것도 그리지 않는다).
 * PC: 라벨 · 가까운 마감 순 논의 최대 3개 · 외 N개 · 전체 보기. 휴대폰: 라벨 · 첫 논의 제목 한 줄이 통째로 링크
 * (1개면 그 논의, 여러 개면 목록으로).
 */
export function PendingDiscussions({ slug, items, now }: { slug: string; items: PendingDiscussion[]; now: Date }) {
  if (items.length === 0) return null;

  const n = items.length;
  const first = items[0];
  const firstDue = dueLabel(first.due_at, now);
  const list = `/p/${slug}/discuss`;
  const phoneHref = n === 1 ? `${list}/${first.no}` : list;

  return (
    <section
      aria-labelledby="pending-discussions"
      className="panel relative mb-2 flex min-h-11 items-center has-[.strip-phone:active]:bg-fill has-[.strip-phone:focus-visible]:outline-2 has-[.strip-phone:focus-visible]:outline-offset-2 has-[.strip-phone:focus-visible]:outline-accent"
    >
      <div className="flex shrink-0 items-center gap-2 pl-3 pr-2">
        <BallotIcon />
        <h2 id="pending-discussions" className="whitespace-nowrap text-[13px] font-semibold text-text">
          투표 기다리는 논의{" "}
          <span className="num ml-1 text-accent">{n}</span>
          <span className="sr-only">개</span>
        </h2>
      </div>

      {/* 휴대폰: 줄 전체가 링크 (after 로 칸을 덮는다) */}
      <Link
        href={phoneHref}
        className="strip-phone flex min-w-0 flex-1 items-center gap-1.5 self-stretch pr-3 text-[13px] outline-none! after:absolute after:inset-0 after:content-[''] sm:hidden"
      >
        <span aria-hidden className="shrink-0 text-text-3">
          ·
        </span>
        <span dir="auto" className="min-w-0 truncate font-medium text-text">
          {first.title}
        </span>
        {/* 320px 대 화면에서는 마감을 글자로만 숨기고(읽어 주기는 남긴다) 제목 자리를 지킨다 */}
        {firstDue.tone !== "none" && (
          <span className={`shrink-0 whitespace-nowrap text-[12px] max-[359px]:sr-only ${DUE_TONE[firstDue.tone]}`}>
            <span className="sr-only">, </span>
            {firstDue.text}
          </span>
        )}
        {n > 1 && <span className="sr-only">, 외 {n - 1}개, 논의 전체 보기</span>}
        <span aria-hidden className="ml-auto shrink-0 pl-1 text-text-2">
          →
        </span>
      </Link>

      {/* PC: 가까운 마감 순 최대 3개, 좁아질수록 줄인다 */}
      <ul className="hidden min-w-0 items-center sm:flex">
        {items.slice(0, CHIP_SHOW.length).map((d, i) => {
          const due = dueLabel(d.due_at, now);
          return (
            <li
              key={d.no}
              className={`${CHIP_SHOW[i]} min-w-0 items-center before:mr-1 before:h-4 before:w-px before:shrink-0 before:bg-line-2 before:content-['']`}
            >
              <Link
                href={`${list}/${d.no}`}
                className="flex h-10 min-w-0 items-center gap-1.5 rounded px-2 text-[13px] transition-colors duration-150 ease-out hover:bg-fill focus-visible:outline-offset-[-2px]!"
              >
                <span dir="auto" title={d.title} className="min-w-0 max-w-[24ch] truncate font-medium text-text">
                  {d.title}
                </span>
                {due.tone !== "none" && (
                  <>
                    <span className="shrink-0 text-text-3">
                      <span aria-hidden>·</span>
                      <span className="sr-only">, </span>
                    </span>
                    <span className={`shrink-0 whitespace-nowrap text-[12px] ${DUE_TONE[due.tone]}`}>{due.text}</span>
                  </>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
      {REST_SHOW.map(([shown, cls]) =>
        n > shown ? (
          <span key={shown} className={`${cls} shrink-0 whitespace-nowrap pl-1.5 pr-2 text-[12px] text-text-2`}>
            외 <span className="num">{n - shown}</span>개
          </span>
        ) : null,
      )}

      <Link
        href={list}
        aria-label="논의 전체 보기"
        className="ml-auto mr-0.5 hidden h-10 shrink-0 items-center gap-1 whitespace-nowrap rounded px-2.5 text-[13px] font-medium text-accent transition-colors duration-150 ease-out hover:bg-fill focus-visible:outline-offset-[-2px]! sm:inline-flex"
      >
        전체 보기
        <span aria-hidden>→</span>
      </Link>
    </section>
  );
}
