"use client";

import Link from "next/link";
import { useActionState, useId, useMemo, useState, useTransition } from "react";
import { DialogShell } from "@/components/dash/dialog";
import { deleteProject, leaveProject } from "@/app/p/[slug]/settings/actions";
import type { FormState } from "@/app/actions";
import { sameProjectName, type LeaveBlock } from "@/lib/project-settings";
import { LockIcon } from "@/components/project-settings/project-info-form";

const tall = "h-11 min-h-11 sm:h-10 sm:min-h-10";
/** 위험한 일의 버튼: 빨강 글자 + 빨강 테두리 (흰 글자 + 빨강 바탕은 다크 모드에서 대비가 모자란다) */
const dangerBtn = `btn-ghost text-danger shadow-[inset_0_0_0_1px_var(--danger)] ${tall}`;

/** 숫자: 고정폭 + 천 단위 쉼표 */
const N = ({ children }: { children: number }) => <span className="num">{children.toLocaleString("ko-KR")}</span>;

export function DangerZone({
  slug,
  name,
  isAdmin,
  block,
  counts,
}: {
  slug: string;
  name: string;
  isAdmin: boolean;
  /** 나가기를 막는 이유 (마지막 관리자) */
  block: LeaveBlock;
  /** 삭제하면 지워지는 것 */
  counts: { tasks: number; logs: number; members: number };
}) {
  const [dialog, setDialog] = useState<"leave" | "delete" | null>(null);
  const close = () => setDialog(null);
  const reasonId = useId();

  return (
    <section aria-labelledby="danger-title" className="panel border-danger md:col-span-2">
      <div className="flex min-h-10 items-center gap-2 border-b border-line-2 px-3">
        <svg aria-hidden viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" className="shrink-0 text-danger">
          <path d="M8 2.2 14.5 13.5h-13z" strokeLinejoin="round" />
          <path d="M8 6.5v3.2M8 11.6v.1" strokeLinecap="round" />
        </svg>
        <h2 id="danger-title" className="label text-danger">
          위험 구역
        </h2>
      </div>

      <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 break-keep">
          <h3 className="text-[14px] font-semibold">프로젝트 나가기</h3>
          <p className="mt-0.5 text-[13px] text-text-2">내 할 일과 기록은 프로젝트에 남아요. 초대 링크로 다시 들어오면 이어서 쓸 수 있어요.</p>
          {block && (
            <p id={reasonId} className="mt-2 flex items-start gap-1.5 text-[13px] text-text">
              <span className="mt-[3px] text-text-2">
                <LockIcon />
              </span>
              <span>
                {block === "alone" ? (
                  <>혼자 있는 프로젝트라 나갈 수 없어요. 더 쓰지 않는다면 아래에서 프로젝트를 삭제해 주세요.</>
                ) : (
                  <>
                    마지막 관리자라 나갈 수 없어요. 다른 팀원을 먼저 관리자로 지정해 주세요.{" "}
                    <Link href={`/p/${slug}/members`} className="inline-flex min-h-6 items-center font-semibold text-accent underline-offset-2 hover:underline">
                      팀원 화면으로
                    </Link>
                  </>
                )}
              </span>
            </p>
          )}
        </div>
        <button
          type="button"
          disabled={Boolean(block)}
          aria-describedby={block ? reasonId : undefined}
          onClick={() => setDialog("leave")}
          className={`${dangerBtn} self-start disabled:text-text-2 disabled:shadow-[inset_0_0_0_1px_var(--panel-line)]`}
        >
          프로젝트 나가기
        </button>
      </div>

      {isAdmin && (
        <div className="flex flex-col gap-3 border-t border-line-2 px-4 py-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 break-keep">
            <h3 className="text-[14px] font-semibold">프로젝트 삭제</h3>
            <p className="mt-0.5 text-[13px] text-text-2">
              할 일 · 기록 · 팀원 · 초대가 모두 지워지고 되돌릴 수 없어요. 팀원의 계정과 Claude 연결 키는 남아요.
            </p>
          </div>
          <button type="button" onClick={() => setDialog("delete")} className={`${dangerBtn} self-start`}>
            프로젝트 삭제
          </button>
        </div>
      )}

      <DialogShell open={dialog === "leave"} onClose={close} title="프로젝트 나가기">
        <LeaveBody slug={slug} name={name} onClose={close} />
      </DialogShell>
      {isAdmin && (
        <DialogShell open={dialog === "delete"} onClose={close} title="프로젝트 삭제">
          <DeleteBody slug={slug} name={name} counts={counts} onClose={close} />
        </DialogShell>
      )}
    </section>
  );
}

function LeaveBody({ slug, name, onClose }: { slug: string; name: string; onClose: () => void }) {
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex flex-col gap-4 break-keep">
      <p className="text-[14px]">
        <strong className="font-semibold [overflow-wrap:anywhere]">{name}</strong> 프로젝트에서 나갈까요?
      </p>
      <p className="text-[13px] text-text-2">
        내 할 일과 기록은 남고 이름 옆에 (나감)이 붙어요. 다시 들어오려면 초대 링크를 받거나 관리자에게 초대를 부탁해야 해요.
      </p>
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" data-autofocus onClick={onClose} className={`btn-ghost text-text-2 ${tall}`}>
          취소
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            setError("");
            startTransition(async () => {
              // 성공하면 서버가 /projects 로 보낸다
              const r = await leaveProject(slug);
              if (r?.error) setError(r.error);
            });
          }}
          className={dangerBtn}
        >
          {pending ? "나가는 중…" : "프로젝트 나가기"}
        </button>
      </div>
    </div>
  );
}

function DeleteBody({
  slug,
  name,
  counts,
  onClose,
}: {
  slug: string;
  name: string;
  counts: { tasks: number; logs: number; members: number };
  onClose: () => void;
}) {
  const bound = useMemo(() => deleteProject.bind(null, slug), [slug]);
  const [state, action, pending] = useActionState<FormState, FormData>(bound, undefined);
  const [typed, setTyped] = useState(state?.values?.confirm ?? "");
  const id = useId();
  const match = sameProjectName(typed, name);
  // 적는 중이면 조용히, 이름과 어긋나는 순간(앞부분이 다르거나 더 길면) 알려 준다
  const differs = !match && typed.trim().length > 0 && !name.trim().startsWith(typed.trim());
  const serverError = state?.error ?? "";

  return (
    <form action={action} className="flex flex-col gap-4 break-keep">
      <p className="text-[14px]">
        <strong className="font-semibold [overflow-wrap:anywhere]">{name}</strong> 프로젝트를 삭제할까요?
      </p>
      <ul className="flex flex-col gap-1 rounded-md bg-fill px-3 py-2.5 text-[13px]">
        <li>
          할 일 <N>{counts.tasks}</N>개 · 작업 기록 <N>{counts.logs}</N>개
        </li>
        <li>
          팀원 <N>{counts.members}</N>명의 참여 · 초대 링크와 보낸 초대
        </li>
        <li className="text-text-2">모두 지워지고 되돌릴 수 없어요. 팀원의 계정과 Claude 연결 키는 남아요.</li>
      </ul>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={id} className="text-[13px]">
          확인을 위해 프로젝트 이름을 그대로 입력해 주세요.
        </label>
        <p aria-hidden className="w-fit max-w-full select-all rounded bg-fill px-2 py-0.5 text-[13px] font-semibold [overflow-wrap:anywhere]">
          {name}
        </p>
        <input
          id={id}
          name="confirm"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={differs || Boolean(serverError) || undefined}
          aria-describedby={`${id}-hint`}
          className={`input min-w-0 text-[14px] ${tall}`}
        />
        <p id={`${id}-hint`} className={`text-[12px] ${differs || serverError ? "text-danger" : "text-text-2"}`}>
          {serverError
            ? serverError
            : differs
              ? "이름이 달라요. 띄어쓰기와 대소문자까지 똑같이 적어 주세요."
              : match
                ? "이름이 맞아요. 삭제하면 되돌릴 수 없어요."
                : "위 이름을 똑같이 적으면 삭제 버튼이 켜져요."}
        </p>
        {/* 화면 읽기 알림은 상태가 "다름" · "일치"로 바뀔 때만 (글자를 칠 때마다 읽지 않게). 같은 상태에서는 글자가 그대로라 다시 읽히지 않는다 */}
        <span aria-live="polite" className="sr-only">
          {serverError ? serverError : differs ? "이름이 달라요." : match ? "이름이 맞아요. 삭제 버튼이 켜졌어요." : ""}
        </span>
      </div>

      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className={`btn-ghost text-text-2 ${tall}`}>
          취소
        </button>
        <button disabled={!match || pending} className={`${dangerBtn} disabled:text-text-2 disabled:shadow-[inset_0_0_0_1px_var(--panel-line)]`}>
          {pending ? "삭제하는 중…" : "프로젝트 삭제"}
        </button>
      </div>
    </form>
  );
}
