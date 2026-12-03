"use client";

import { useId, useOptimistic, useRef, useState, useTransition } from "react";
import { voteDiscussion } from "@/app/p/[slug]/discuss/actions";
import { KIND_LABEL, type DiscussionKind, type DiscussionOption, type DiscussionVoter } from "@/lib/discussions";
import { displayName } from "@/lib/ui";
import { OFFLINE } from "@/components/discuss/bits";

type Person = { member: string; name: string };

/** 찬반 선택지 글자색 (동의 초록 · 비동의 빨강 · 보류 회색) */
const YN_TONE: Record<string, { text: string; bar: string }> = {
  동의: { text: "text-st-done", bar: "bg-st-done" },
  비동의: { text: "text-danger", bar: "bg-danger" },
  보류: { text: "text-text-2", bar: "bg-text-2" },
};

/** PC 줄 오른쪽에 보이는 이름 수 (넘으면 "외 N명", 전체는 "누가 골랐는지 보기") */
const SHOWN_NAMES = 3;

/**
 * 투표 칸. 하나 고르기 · 찬반 = 라디오, 여러 개 고르기 = 체크박스 (진짜 input, fieldset + legend = 논의 제목).
 * 누르면 바로 저장하고(여러 개는 체크할 때마다), 서버 답을 기다리지 않고 내 표를 먼저 보여 준다.
 * 실패하면 원래대로 돌아가고 오류를 알린다. canVote 가 아니면(닫힘 · 마감 지남) 결과만.
 */
export function VoteBox({
  slug,
  no,
  title,
  kind,
  options,
  myOptionIds,
  me,
  canVote,
  closed,
  voterCount,
  memberCount,
  notVoted,
  due,
}: {
  slug: string;
  no: number;
  title: string;
  kind: Exclude<DiscussionKind, "의견">;
  options: DiscussionOption[];
  myOptionIds: number[];
  me: Person;
  canVote: boolean;
  closed: boolean;
  voterCount: number;
  memberCount: number;
  notVoted: Person[];
  /** 투표 머리 오른쪽 마감 표시 (PC). 없으면 그리지 않는다 */
  due?: { text: string; tone: string };
}) {
  const [mine, setMine] = useOptimistic(myOptionIds);
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [done, setDone] = useState("");
  const name = useId();
  const listRef = useRef<HTMLDivElement>(null);

  /** 같은 문구를 다시 알리도록 비운 뒤 다음 프레임에 넣는다 */
  const announce = (text: string) => {
    setDone("");
    requestAnimationFrame(() => setDone(text));
  };

  const vote = (next: number[], after?: () => void) => {
    setError(undefined);
    startTransition(async () => {
      setMine(next);
      try {
        const r = await voteDiscussion(slug, no, next);
        if (r?.error) setError(r.error);
        else announce(r?.ok ?? "");
      } catch {
        // 연결이 끊김: 낙관적 표시는 transition 이 끝나며 서버 값으로 돌아간다
        setError(OFFLINE);
      }
      after?.();
    });
  };

  /** 내 표 취소 뒤: 버튼이 사라지므로 첫 선택지로 포커스 */
  const cancel = () =>
    vote([], () => requestAnimationFrame(() => listRef.current?.querySelector<HTMLInputElement>("input")?.focus()));

  // 서버 값에서 내 표만 낙관적 값으로 바꿔 센다
  const had = new Set(myOptionIds);
  const has = new Set(mine);
  const meVoter: DiscussionVoter = { member: me.member, name: me.name, left: false };
  const shown = options.map((o) => {
    const others = o.voters.filter((v) => v.member !== me.member);
    const isMine = has.has(o.id);
    return {
      ...o,
      isMine,
      votes: Math.max(0, o.votes - (had.has(o.id) ? 1 : 0) + (isMine ? 1 : 0)),
      voters: isMine ? [meVoter, ...others] : others,
    };
  });
  const total = shown.reduce((s, o) => s + o.votes, 0);
  const top = Math.max(0, ...shown.map((o) => o.votes));
  const iVoted = mine.length > 0;
  const voters = Math.max(0, voterCount - (myOptionIds.length > 0 ? 1 : 0) + (iVoted ? 1 : 0));
  const waiting = iVoted ? notVoted.filter((p) => p.member !== me.member) : withMe(notVoted, me);
  const nameOf = (v: DiscussionVoter) => (v.member === me.member ? "나" : displayName(v));
  const many = shown.some((o) => o.voters.length > SHOWN_NAMES);

  const status = closed ? "닫힌 논의라 투표가 끝났어요." : !canVote ? "마감이 지나 투표가 멈췄어요." : null;

  return (
    <fieldset className="min-w-0" aria-describedby={`${name}-sum`}>
      <legend className="sr-only">{title}</legend>
      <div className="mb-2.5 flex min-h-6 flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p id={`${name}-sum`} className="text-[12px] text-text-2">
          <span className="font-semibold text-text">{KIND_LABEL[kind]}</span>
          {" · "}
          <span className="num">
            {voters}/{memberCount}
          </span>
          명 참여
          {kind === "여러개" && canVote && <span className="max-sm:hidden"> · 여러 개를 고를 수 있어요</span>}
        </p>
        {status ? (
          <p className="text-[12px] text-text-2">{status}</p>
        ) : (
          <span className="flex items-center gap-3">
            {due && <span className={`text-[12px] max-sm:hidden ${due.tone}`}>{due.text}</span>}
            {iVoted && (
            <button
              type="button"
              onClick={cancel}
              className="-my-2.5 -mr-2 inline-flex h-11 items-center px-2 text-[12px] font-medium text-text-2 underline decoration-text-3/50 underline-offset-[3px] hover:text-text hover:decoration-current sm:-my-2 sm:h-10"
            >
              내 표 취소
            </button>
            )}
          </span>
        )}
      </div>

      <div ref={listRef}>
      {kind === "찬반" ? (
        <div className="grid grid-cols-3 gap-2">
          {shown.map((o) => {
            const tone = YN_TONE[o.label] ?? YN_TONE["보류"];
            const ratio = o.votes / Math.max(1, total);
            const body = (
              <>
                <span className={`text-[14px] font-semibold ${tone.text}`}>{o.label}</span>
                <span aria-hidden className="num text-[20px] font-semibold leading-6">{o.votes}</span>
                <span aria-hidden className="mt-1 block h-1 w-full overflow-hidden rounded-full bg-fill">
                  <span
                    className={`block h-full origin-left rounded-full transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] ${tone.bar}`}
                    style={{ transform: `scaleX(${ratio})` }}
                  />
                </span>
                <Names voters={o.voters} nameOf={nameOf} className="mt-1.5 w-full text-center max-sm:hidden" />
                {o.isMine && <MineMark aria-hidden className="absolute right-1.5 top-1.5" />}
              </>
            );
            const box = `relative flex min-h-[92px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-md px-2 py-2.5 text-center ${
              o.isMine ? "shadow-[inset_0_0_0_2px_var(--accent)]" : "shadow-[inset_0_0_0_1px_var(--panel-line)]"
            }`;
            return canVote ? (
              <label
                key={o.id}
                className={`${box} cursor-pointer transition-[box-shadow,transform] duration-150 active:scale-[0.98] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent [@media(hover:hover)]:hover:bg-panel-hover`}
              >
                <input
                  type="radio"
                  name={name}
                  value={o.id}
                  checked={o.isMine}
                  onChange={() => vote([o.id])}
                  className="sr-only"
                  aria-describedby={`${name}-n-${o.id}`}
                />
                <span id={`${name}-n-${o.id}`} aria-hidden className="sr-only">
                  {o.votes}표
                </span>
                {body}
              </label>
            ) : (
              <div key={o.id} className={box}>
                <span className="sr-only">
                  {o.label} {o.votes}표{o.isMine ? ", 내 표" : ""}
                </span>
                <span aria-hidden className="contents">
                  {body}
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {shown.map((o) => {
            const ratio = o.votes / Math.max(1, total);
            const lead = closed && o.votes > 0 && o.votes === top;
            const row = `relative flex min-h-11 items-center gap-3 overflow-hidden rounded-md px-3 py-2 ${
              o.isMine ? "shadow-[inset_0_0_0_2px_var(--accent)]" : "shadow-[inset_0_0_0_1px_var(--panel-line)]"
            }`;
            const inner = (
              <>
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 origin-left bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]"
                  style={{ transform: `scaleX(${ratio})` }}
                />
                <span dir="auto" className={`relative min-w-0 flex-1 text-[14px] leading-5 break-keep [overflow-wrap:anywhere] ${lead ? "font-semibold" : ""}`}>
                  {o.label}
                </span>
                <Names voters={o.voters} nameOf={nameOf} className="relative max-w-[42%] shrink text-right max-sm:hidden" />
                <span aria-hidden className={`num relative w-6 shrink-0 text-right text-[14px] ${o.votes ? "font-semibold" : "text-text-2"}`}>{o.votes}</span>
              </>
            );
            return (
              <li key={o.id}>
                {canVote ? (
                  <label
                    className={`${row} cursor-pointer transition-[box-shadow,transform] duration-150 active:scale-[0.99] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent [@media(hover:hover)]:hover:bg-panel-hover`}
                  >
                    <input
                      type={kind === "여러개" ? "checkbox" : "radio"}
                      name={name}
                      value={o.id}
                      checked={o.isMine}
                      onChange={(e) =>
                        vote(kind === "여러개" ? (e.target.checked ? [...mine, o.id] : mine.filter((id) => id !== o.id)) : [o.id])
                      }
                      aria-describedby={`${name}-n-${o.id}`}
                      className="relative size-4 shrink-0 cursor-pointer accent-[var(--accent)] focus-visible:outline-none"
                    />
                    <span id={`${name}-n-${o.id}`} aria-hidden className="sr-only">
                      {o.votes}표
                    </span>
                    {inner}
                  </label>
                ) : (
                  <div className={row}>
                    <span className="sr-only">
                      {o.label} {o.votes}표{o.isMine ? ", 내 표" : ""}
                    </span>
                    <span aria-hidden className="contents">
                      {o.isMine ? <MineMark className="relative" /> : null}
                      {inner}
                    </span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      </div>

      {error && (
        <p role="alert" className="mt-2 text-[13px] text-danger">
          {error}
        </p>
      )}
      <p className="sr-only" aria-live="polite">
        {done}
      </p>

      {/* 휴대폰: 이름 목록은 접어 둔다. PC 는 줄 오른쪽에 있고, 이름이 많아 줄였을 때만 전체 목록을 연다 */}
      <details className={`group mt-1.5 ${many ? "" : "sm:hidden"}`}>
        <summary className="-mx-1 inline-flex h-11 cursor-pointer list-none items-center gap-1 rounded px-1 text-[12px] font-medium text-text-2 hover:text-text sm:h-10 [&::-webkit-details-marker]:hidden">
          누가 골랐는지 보기
          <svg aria-hidden viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="transition-transform duration-150 group-open:rotate-180">
            <path d="M3 4.5 6 7.5l3-3" />
          </svg>
        </summary>
        <dl className="mb-1 flex flex-col gap-1.5 rounded-md bg-panel-head px-3 py-2.5 text-[12px] leading-[18px]">
          {shown.map((o) => (
            <div key={o.id} className="flex min-w-0 gap-2">
              <dt dir="auto" className="w-[38%] shrink-0 font-semibold [overflow-wrap:anywhere]">
                {o.label} <span className="num font-normal text-text-2">{o.votes}</span>
              </dt>
              <dd className="min-w-0 text-text-2 [overflow-wrap:anywhere]">
                {o.voters.length ? o.voters.map(nameOf).join(" · ") : "아무도 안 골랐어요"}
              </dd>
            </div>
          ))}
        </dl>
      </details>

      {!closed && (
        <p className="mt-1 text-[12px] leading-[18px] text-text-2 [overflow-wrap:anywhere]">
          {waiting.length === 0 ? (
            "지금 팀원 모두 투표했어요."
          ) : (
            <>
              {canVote ? "아직 안 한 사람" : "투표 안 한 사람"}{" "}
              <span className="num">{waiting.length}</span>명:{" "}
              <WaitingNames names={waiting.map((p) => (p.member === me.member ? "나" : p.name))} />
            </>
          )}
        </p>
      )}
    </fieldset>
  );
}

/** 안 한 사람이 많으면 앞의 몇 명만 보이고 "외 N명 더 보기"로 펼친다 */
function WaitingNames({ names }: { names: string[] }) {
  const [all, setAll] = useState(false);
  const LIMIT = 12;
  if (names.length <= LIMIT || all) return <>{names.join(" · ")}</>;
  return (
    <>
      {names.slice(0, LIMIT).join(" · ")}{" "}
      <button
        type="button"
        onClick={() => setAll(true)}
        className="-my-3 inline-flex h-11 items-center px-1 font-medium text-text-2 underline decoration-text-3/50 underline-offset-[3px] hover:text-text sm:-my-2.5 sm:h-10"
      >
        외 <span className="num">{names.length - LIMIT}</span>명 더 보기
      </button>
    </>
  );
}

/** 표가 없던 내가 취소한 뒤처럼, 안 한 사람 목록에 나를 넣는다 (이미 있으면 그대로) */
function withMe(list: Person[], me: Person): Person[] {
  return list.some((p) => p.member === me.member) ? list : [...list, me];
}

function Names({ voters, nameOf, className = "" }: { voters: DiscussionVoter[]; nameOf: (v: DiscussionVoter) => string; className?: string }) {
  if (voters.length === 0) return null;
  const all = voters.map(nameOf);
  const rest = all.length - SHOWN_NAMES;
  return (
    <span aria-hidden title={all.join(" · ")} className={`block truncate text-[12px] text-text-2 ${className}`}>
      {all.slice(0, SHOWN_NAMES).join(" · ")}
      {rest > 0 && <> 외 <span className="num">{rest}</span>명</>}
    </span>
  );
}

function MineMark({ className = "", ...rest }: { className?: string; "aria-hidden"?: boolean }) {
  return (
    <span {...rest} className={`inline-flex h-4 shrink-0 items-center rounded-[3px] bg-accent-bg px-1 text-[10px] font-bold leading-none text-white ${className}`}>
      내 표
    </span>
  );
}
