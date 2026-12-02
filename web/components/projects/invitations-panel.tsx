"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { answerInvitation } from "@/app/projects/actions";
import { ROLE_LIST } from "@/lib/ui";

export type InvitationRow = {
  id: number;
  projectName: string;
  invitedBy: string;
  /** 그 프로젝트의 팀원 수. 모르면(옛 응답) null → "팀원 N ·" 을 숨긴다 */
  memberCount: number | null;
  /** 서버에서 계산한 상대 시간 ("2일 전") */
  ago: string;
};

/**
 * 받은 초대. 초대가 없으면 아무것도 그리지 않는다.
 * 거절은 확인을 묻지 않는다 (다시 초대받으면 되는 일). 대신 짧은 확인 문구를 남긴다.
 * 참여하기를 누르면 그 줄에서 직군을 고르고 [참여] — 성공하면 그 프로젝트로 간다.
 */
export function InvitationsPanel({ invitations, defaultRole }: { invitations: InvitationRow[]; defaultRole: string }) {
  // 거절한 줄은 서버가 다시 그리기 전에 바로 숨긴다
  const [hidden, setHidden] = useState<number[]>([]);
  const [notice, setNotice] = useState("");
  const rows = invitations.filter((i) => !hidden.includes(i.id));

  return (
    <>
      {/* 화면 읽기 프로그램용 알림 자리는 항상 둔다 (내용이 바뀔 때 읽힌다) */}
      <p role="status" className="sr-only">
        {notice}
      </p>
      {(rows.length > 0 || notice) && (
        <section aria-labelledby="inv-title" className="panel mt-4 break-keep">
          <div className="flex min-h-10 items-center justify-between gap-3 bg-panel-head px-3">
            <h2 id="inv-title" className="label">
              받은 초대 {rows.length > 0 && <span className="num">{rows.length}</span>}
            </h2>
          </div>
          {rows.length > 0 && (
            <ul>
              {rows.map((inv) => (
                <Row
                  key={inv.id}
                  inv={inv}
                  defaultRole={defaultRole}
                  onDeclined={() => {
                    setHidden((h) => [...h, inv.id]);
                    setNotice(`‘${inv.projectName}’ 초대를 거절했어요.`);
                  }}
                />
              ))}
            </ul>
          )}
          {notice && (
            <p aria-hidden className="flex min-h-10 items-center gap-2 border-t border-line-3 px-4 py-2 text-[13px] text-text-2 first:border-t-0">
              <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" className="shrink-0 text-st-done">
                <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="min-w-0 truncate">{notice}</span>
            </p>
          )}
        </section>
      )}
    </>
  );
}

function Row({ inv, defaultRole, onDeclined }: { inv: InvitationRow; defaultRole: string; onDeclined: () => void }) {
  const [choosing, setChoosing] = useState(false);
  const [role, setRole] = useState((ROLE_LIST as readonly string[]).includes(defaultRole) ? defaultRole : ROLE_LIST[0]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"join" | "decline" | null>(null);
  const [, startTransition] = useTransition();
  const select = useRef<HTMLSelectElement>(null);
  const joinButton = useRef<HTMLButtonElement>(null);
  const wasChoosing = useRef(false);

  // 펼치면 직군 칸으로, 접으면 참여하기 버튼으로 포커스
  useEffect(() => {
    if (choosing) select.current?.focus();
    else if (wasChoosing.current) joinButton.current?.focus();
    wasChoosing.current = choosing;
  }, [choosing]);

  const answer = (accept: boolean) => {
    setError("");
    setBusy(accept ? "join" : "decline");
    startTransition(async () => {
      const r = await answerInvitation(inv.id, accept, role);
      // 수락에 성공하면 서버가 그 프로젝트로 보낸다 (여기로 돌아오지 않는다)
      if (r?.error) {
        setError(r.error);
        setBusy(null);
        return;
      }
      setBusy(null);
      if (!accept) onDeclined();
    });
  };

  const id = `inv-${inv.id}`;
  return (
    <li className="row-line relative flex flex-wrap items-center gap-x-3 gap-y-2.5 py-3 pl-4 pr-3 [--inset:16px] before:absolute before:bottom-2 before:left-0 before:top-2 before:w-[3px] before:rounded-r-[2px] before:bg-accent">
      <div className="min-w-0 flex-1 basis-[14rem]">
        <p dir="auto" id={`${id}-name`} title={inv.projectName} className="truncate text-[14px] font-semibold">
          {inv.projectName}
        </p>
        <p
          className="truncate text-[12px] text-text-2"
          title={`${inv.invitedBy} 님이 초대했어요 · ${inv.memberCount == null ? "" : `팀원 ${inv.memberCount} · `}${inv.ago}`}
        >
          {inv.invitedBy} 님이 초대했어요 ·{" "}
          {inv.memberCount != null && (
            <>
              팀원 <span className="num">{inv.memberCount}</span> ·{" "}
            </>
          )}
          {inv.ago}
        </p>
      </div>

      {choosing ? (
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap">
          <label htmlFor={`${id}-role`} className="text-[12px] font-medium text-text-2">
            내 직군
          </label>
          <select
            ref={select}
            id={`${id}-role`}
            value={role}
            onChange={(e) => setRole(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                setChoosing(false);
              }
            }}
            disabled={busy !== null}
            className="input h-11 min-w-0 flex-1 text-[13px] sm:h-10 sm:w-32 sm:flex-none"
          >
            {ROLE_LIST.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setChoosing(false)}
            disabled={busy !== null}
            className="btn-ghost h-11 min-h-11 text-text-2 sm:h-10 sm:min-h-10"
          >
            취소
          </button>
          <button
            type="button"
            onClick={() => answer(true)}
            disabled={busy !== null}
            aria-describedby={`${id}-name`}
            className="btn-primary h-11 min-h-11 flex-1 sm:h-10 sm:min-h-10 sm:flex-none"
          >
            {busy === "join" ? "참여하는 중…" : "참여"}
          </button>
        </div>
      ) : (
        <div className="flex w-full gap-2 sm:w-auto">
          <button
            type="button"
            onClick={() => answer(false)}
            disabled={busy !== null}
            aria-describedby={`${id}-name`}
            className="btn-ghost h-11 min-h-11 flex-1 text-text-2 sm:h-10 sm:min-h-10 sm:flex-none"
          >
            {busy === "decline" ? "거절하는 중…" : "거절"}
          </button>
          <button
            ref={joinButton}
            type="button"
            onClick={() => setChoosing(true)}
            disabled={busy !== null}
            aria-describedby={`${id}-name`}
            className="btn-primary h-11 min-h-11 flex-1 sm:h-10 sm:min-h-10 sm:flex-none"
          >
            참여하기
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="w-full text-[13px] text-danger">
          {error}
        </p>
      )}
    </li>
  );
}
