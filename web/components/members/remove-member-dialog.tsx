"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { DialogShell } from "@/components/dash/dialog";
import { previewRemoval, removeMember } from "@/app/p/[slug]/members/actions";
import type { RemovalCounts } from "@/lib/members";

type Preview = { kind: "loading" } | { kind: "ready"; counts: RemovalCounts } | { kind: "error"; message: string };

/**
 * 내보내기 확인 창. 열리면 DB 에 "데이터까지 지우면 몇 개가 바뀌는지"를 물어 보여 준다.
 * 기본은 "기록은 남기기". 숫자를 받기 전 · 받지 못했을 때는 "지우기"를 고를 수 없다.
 */
export function RemoveMemberDialog({
  slug,
  member,
  onClose,
  onDone,
  loadPreview = previewRemoval,
}: {
  slug: string;
  /** 내보낼 사람. null 이면 닫혀 있다 */
  member: { id: string; name: string } | null;
  onClose: () => void;
  onDone: (message: string) => void;
  /** 미리 보기 개수를 받아 오는 함수 (기본: DB 함수 remove_member_preview) */
  loadPreview?: typeof previewRemoval;
}) {
  return (
    <DialogShell open={member !== null} onClose={onClose} title="팀원 내보내기">
      {member && (
        <RemoveBody key={member.id} slug={slug} member={member} onClose={onClose} onDone={onDone} loadPreview={loadPreview} />
      )}
    </DialogShell>
  );
}

function RemoveBody({
  slug,
  member,
  onClose,
  onDone,
  loadPreview,
}: {
  slug: string;
  member: { id: string; name: string };
  onClose: () => void;
  onDone: (message: string) => void;
  loadPreview: typeof previewRemoval;
}) {
  const [preview, setPreview] = useState<Preview>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [deleteData, setDeleteData] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const name = useId();

  useEffect(() => {
    let live = true;
    loadPreview(slug, member.id).then(
      (r) => {
        if (!live) return;
        setPreview(r.counts ? { kind: "ready", counts: r.counts } : { kind: "error", message: r.error ?? "" });
      },
      () => live && setPreview({ kind: "error", message: "연결이 잠깐 끊겼을 수 있어요." }),
    );
    return () => {
      live = false;
    };
  }, [slug, member.id, attempt, loadPreview]);

  const confirm = () => {
    setError("");
    startTransition(async () => {
      const r = await removeMember(slug, member.id, deleteData);
      if (r?.error) {
        setError(r.error);
        return;
      }
      onDone(`${member.name} 님을 ${r?.ok ?? "내보냈어요."}`);
    });
  };

  const option =
    "flex cursor-pointer gap-3 rounded-md p-3 shadow-[inset_0_0_0_1px_var(--panel-line)] has-[:checked]:shadow-[inset_0_0_0_1.5px_var(--accent)] has-[:checked]:bg-[color-mix(in_srgb,var(--accent)_5%,var(--panel))] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent has-[:disabled]:cursor-default";

  return (
    <div className="flex flex-col gap-4 break-keep">
      <p className="text-[14px]">
        <strong dir="auto" className="font-semibold [overflow-wrap:anywhere]">
          {member.name}
        </strong>{" "}
        님을 이 프로젝트에서 내보낼까요?
      </p>

      <fieldset className="flex flex-col gap-2" disabled={pending}>
        <legend className="mb-2 text-[12px] font-medium text-text-2">이 사람의 할 일 · 기록</legend>

        <label className={option}>
          <input
            type="radio"
            name={name}
            checked={!deleteData}
            onChange={() => setDeleteData(false)}
            className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]"
          />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-[14px] font-semibold">기록은 남기기</span>
            <span className="text-[12px] leading-[18px] text-text-2">할 일 · 기록은 그대로 두고, 이름 옆에 (내보냄)이 붙어요.</span>
          </span>
        </label>

        <label className={option}>
          <input
            type="radio"
            name={name}
            checked={deleteData}
            onChange={() => setDeleteData(true)}
            disabled={preview.kind !== "ready"}
            aria-describedby={`${name}-sum`}
            className="mt-0.5 size-4 shrink-0 accent-[var(--danger)]"
          />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-[14px] font-semibold">이 프로젝트의 할 일 · 기록 · 표 · 댓글도 지우기</span>
            <span id={`${name}-sum`} className="text-[12px] leading-[18px] text-text-2" aria-live="polite">
              {preview.kind === "loading" && (
                <>
                  <span className="sr-only">지울 개수를 세는 중</span>
                  <span aria-hidden className="mt-1 block h-3 w-56 max-w-full rounded-sm bg-fill motion-safe:animate-pulse" />
                </>
              )}
              {preview.kind === "ready" && (
                <span className={deleteData ? "text-danger" : ""}>
                  할 일 <N>{preview.counts.deletedTasks}</N>개 · 기록 <N>{preview.counts.deletedLogs}</N>개
                  {preview.counts.deletedVotes > 0 && (
                    <>
                      {" "}· 표 <N>{preview.counts.deletedVotes}</N>개
                    </>
                  )}
                  {preview.counts.deletedComments > 0 && (
                    <>
                      {" "}· 댓글 <N>{preview.counts.deletedComments}</N>개
                    </>
                  )}
                  를 지우고, 할 일{" "}
                  <N>{preview.counts.unassignedTasks}</N>개는 담당자 없이 남아요
                </span>
              )}
              {preview.kind === "error" && (
                <span className="flex flex-wrap items-center gap-x-2">
                  <span>지울 개수를 불러오지 못했어요. {preview.message}</span>
                </span>
              )}
            </span>
          </span>
        </label>
        {preview.kind === "error" && (
          <button
            type="button"
            onClick={() => {
              setPreview({ kind: "loading" });
              setAttempt((a) => a + 1);
            }}
            className="btn-ghost h-11 min-h-11 self-start sm:h-10 sm:min-h-10"
          >
            개수 다시 불러오기
          </button>
        )}
      </fieldset>

      <p className="text-[12px] leading-[18px] text-text-2">
        내보낸 사람은 초대 링크로 다시 들어올 수 없어요. 아이디 · 이메일로 다시 초대하면 들어올 수 있어요.
      </p>

      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} disabled={pending} className="btn-ghost h-11 min-h-11 text-text-2 sm:h-10 sm:min-h-10">
          취소
        </button>
        <button
          type="button"
          onClick={confirm}
          disabled={pending}
          className="btn-ghost h-11 min-h-11 text-danger shadow-[inset_0_0_0_1px_var(--danger)] sm:h-10 sm:min-h-10"
        >
          {pending ? "내보내는 중…" : "내보내기"}
        </button>
      </div>
    </div>
  );
}

/** 숫자만 고정폭 */
function N({ children }: { children: React.ReactNode }) {
  return <span className="num font-semibold">{children}</span>;
}
