"use client";

import { useState, useTransition } from "react";
import { cancelInvitation } from "@/app/p/[slug]/members/actions";
import { InviteButton, LinkBox, LinkCreator, type LiveLink } from "@/components/members/invite-dialog";

export type SentInvite = {
  id: number;
  invitee: string;
  kind: "github" | "email";
  /** "어제" (서버에서 계산) */
  ago: string;
};

/** 보낸 초대 (관리자만). 대기 중인 것만 보인다 */
export function SentInvitesPanel({ slug, invites }: { slug: string; invites: SentInvite[] }) {
  const [hidden, setHidden] = useState<number[]>([]);
  const [notice, setNotice] = useState("");
  const rows = invites.filter((i) => !hidden.includes(i.id));

  return (
    <section aria-labelledby="sent-title" className="panel flex min-w-0 flex-col">
      <div className="flex min-h-10 items-center justify-between gap-3 bg-panel-head px-3">
        <h2 id="sent-title" className="label">
          보낸 초대 <span className="num">{rows.length}</span>
        </h2>
      </div>
      <p role="status" className={notice ? "flex items-center gap-2 border-b border-line-2 px-3 py-2.5 text-[13px]" : "sr-only"}>
        {notice && (
          <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" className="shrink-0 text-st-done">
            <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
        <span className="min-w-0 truncate">{notice}</span>
      </p>
      {rows.length === 0 ? (
        <div className="flex flex-1 flex-col items-start justify-center gap-3 px-3 py-5 break-keep">
          <p className="text-[13px] text-text-2">기다리는 초대가 없어요. 깃허브 아이디나 이메일로 초대를 보낼 수 있어요.</p>
          <InviteButton tab="direct" className="btn-ghost h-11 min-h-11 sm:h-10 sm:min-h-10">
            아이디 · 이메일로 초대
          </InviteButton>
        </div>
      ) : (
        <ul className="max-h-[420px] overflow-y-auto [scrollbar-width:thin]">
          {rows.map((inv) => (
            <InviteRow
              key={inv.id}
              slug={slug}
              inv={inv}
              onCancelled={() => {
                setHidden((h) => [...h, inv.id]);
                setNotice(`${inv.invitee} 초대를 취소했어요.`);
              }}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function InviteRow({ slug, inv, onCancelled }: { slug: string; inv: SentInvite; onCancelled: () => void }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const nameId = `sent-${inv.id}`;
  return (
    <li className="row-line flex flex-wrap items-center gap-x-3 gap-y-1 py-2 pl-3 pr-2">
      <div className="min-w-0 flex-1">
        <p id={nameId} title={inv.invitee} className="truncate text-[14px] font-medium">
          {inv.invitee}
        </p>
        <p className="text-[12px] text-text-2">
          {inv.kind === "email" ? "이메일" : "깃허브"} · 대기 · {inv.ago}
        </p>
      </div>
      <button
        type="button"
        disabled={pending}
        aria-describedby={nameId}
        onClick={() => {
          setError("");
          startTransition(async () => {
            const r = await cancelInvitation(slug, inv.id);
            if (r?.error) setError(r.error);
            else onCancelled();
          });
        }}
        className="btn-ghost h-11 min-h-11 text-text-2 sm:h-10 sm:min-h-10"
      >
        {pending ? "취소하는 중…" : "취소"}
      </button>
      {error && (
        <p role="alert" className="w-full text-[13px] text-danger break-keep">
          {error}
        </p>
      )}
    </li>
  );
}

/** 초대 링크 (관리자만): 살아 있으면 주소 · 복사 · 만료 · 참여 수 · 폐기, 없으면 바로 만들기 */
export function LinkPanel({ slug, link, now }: { slug: string; link: LiveLink | null; now: string }) {
  return (
    <section aria-labelledby="link-title" className="panel flex min-w-0 flex-col">
      <div className="flex min-h-10 items-center justify-between gap-3 bg-panel-head px-3">
        <h2 id="link-title" className="label">
          초대 링크
        </h2>
        {link && <span className="text-[12px] text-st-done">사용 중</span>}
      </div>
      <div className="flex flex-col gap-3 p-3 break-keep">
        {link ? (
          <LinkBox slug={slug} link={link} now={now} scope="panel" />
        ) : (
          <>
            <p className="text-[13px] text-text-2">지금 쓸 수 있는 초대 링크가 없어요. 링크를 만들어 단톡방 등에 보내 보세요.</p>
            <LinkCreator slug={slug} scope="panel" compact />
          </>
        )}
        <p className="text-[12px] leading-[18px] text-text-2">이 링크를 가진 사람은 누구나 참여할 수 있어요. 필요 없어지면 폐기하세요.</p>
      </div>
    </section>
  );
}
