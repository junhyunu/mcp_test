"use client";

import { useActionState, useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import type { FormState } from "@/app/actions";
import {
  closeDiscussion,
  removeDiscussion,
  reopenDiscussion,
  updateDiscussion,
  type DiscussionPatch,
} from "@/app/p/[slug]/discuss/actions";
import { addDays, kstDate } from "@/lib/dashboard";
import { DISCUSSION_MSG, dueAtLabel, type DiscussionKind } from "@/lib/discussions";
import { taskNo } from "@/lib/ui";
import { DialogShell } from "@/components/dash/dialog";
import { FieldLabel, RequiredLegend } from "@/components/field-label";
import { OFFLINE, TALL, discNo, focusLater } from "@/components/discuss/bits";
import { ConfirmDialog } from "@/components/discuss/confirm-dialog";
import { OptionsEditor, initialOpts, type TaskChoice } from "@/components/discuss/discussion-form";

const count = (s: string) => [...s].length;
const CONCLUSION_MAX = 200;

export type ManageTarget = {
  no: number;
  title: string;
  body: string;
  kind: DiscussionKind;
  due_at: string | null;
  /** 마감 시각이 지났다 (서버가 그린 시각 기준) */
  duePassed: boolean;
  overdue: boolean;
  closed: boolean;
  task_no: number | null;
  slack_url: string | null;
  options: string[];
  /** 표가 하나라도 있으면 선택지를 못 바꾼다 */
  totalVotes: number;
};

/**
 * 결론 적고 닫기 · 다시 열기 · 고치기 · 지우기 (올린 사람 · 관리자에게만 그린다. DB 도 따로 막는다).
 * 열려 있으면 결론 칸, 닫혀 있으면 다시 열기. 마감이 지났는데 안 닫혔으면 결론을 재촉한다.
 */
export function ClosePanel({ slug, target, tasks, today }: { slug: string; target: ManageTarget; tasks: TaskChoice[]; today: string }) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3 px-4 pt-4 pb-1.5">
      <h2 id={titleId} className="text-[13px] font-semibold">
        {target.closed ? "결정을 바꿔야 하나요?" : "결론 적고 닫기"}
      </h2>
      {target.closed ? (
        <ReopenButton slug={slug} target={target} today={today} />
      ) : (
        <CloseForm slug={slug} no={target.no} overdue={target.overdue} />
      )}
      <div className="-mx-1 flex items-center gap-1 border-t border-line-2 pt-2">
        {!target.closed && <EditButton slug={slug} target={target} tasks={tasks} today={today} />}
        <ConfirmDialog
          title="논의 지우기"
          message={
            <>
              <strong className="block font-semibold [overflow-wrap:anywhere]">
                {discNo(target.no)} {target.title}
              </strong>
              <span className="mt-1 block">이 논의를 지울까요? 표와 댓글도 함께 지워지고 되돌릴 수 없어요.</span>
            </>
          }
          confirmLabel="지우기"
          pendingLabel="지우는 중…"
          onConfirm={() => removeDiscussion(slug, target.no)}
          trigger="지우기"
          triggerClassName={`inline-flex items-center rounded px-2 text-[12px] font-medium text-text-2 hover:bg-fill hover:text-danger ${TALL}`}
        />
      </div>
    </section>
  );
}

function CloseForm({ slug, no, overdue }: { slug: string; no: number; overdue: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    useMemo(
      () => async (prev: FormState, form: FormData) => {
        try {
          return await closeDiscussion(slug, no, prev, form);
        } catch (err) {
          unstable_rethrow(err);
          return { error: OFFLINE, values: { conclusion: String(form.get("conclusion") ?? "") } };
        }
      },
      [slug, no],
    ),
    undefined,
  );
  const [text, setText] = useState("");
  const id = useId();
  const n = count(text.trim());

  return (
    <form action={action} className="flex flex-col gap-2" aria-busy={pending}>
      {overdue && (
        <p className="text-[12px] font-semibold text-danger">마감이 지났어요. 결과를 보고 결론을 적어 주세요.</p>
      )}
      <label htmlFor={id} className="sr-only">
        결론
      </label>
      <textarea
        id={id}
        name="conclusion"
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={CONCLUSION_MAX}
        rows={2}
        placeholder="예: 목요일 14시에 배포"
        aria-invalid={!!state?.error}
        aria-describedby={`${id}-hint ${id}-n`}
        className="input field-sizing-content max-h-40 min-h-[68px] resize-none py-2 text-[14px] leading-[22px]"
      />
      <div className="flex items-center gap-2">
        <span id={`${id}-n`} className={`num text-[12px] ${n > CONCLUSION_MAX - 20 ? "text-text" : "text-text-2"}`}>
          <span className="sr-only">글자 수 </span>
          {n}/{CONCLUSION_MAX}
        </span>
        <button disabled={pending || n < 1} className={`btn-primary ml-auto ${TALL}`}>
          {pending ? "닫는 중…" : "결론 적고 닫기"}
        </button>
      </div>
      {state?.error && (
        <p role="alert" className="text-[13px] text-danger">
          {state.error}
        </p>
      )}
      <p id={`${id}-hint`} className="text-[12px] leading-[18px] text-text-2">
        닫으면 투표와 댓글이 멈추고, 결론이 맨 위에 남아요.
      </p>
    </form>
  );
}

type ReopenDue = "keep" | "new" | "none";

function ReopenButton({ slug, target, today }: { slug: string; target: ManageTarget; today: string }) {
  const [open, setOpen] = useState(false);
  const passed = target.duePassed;
  const [choice, setChoice] = useState<ReopenDue>(target.due_at && !passed ? "keep" : target.due_at ? "new" : "keep");
  const [date, setDate] = useState(addDays(today, 3));
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const name = useId();

  const submit = () => {
    if (choice === "new" && !date) return setError("새 마감 날짜를 골라 주세요.");
    setError(undefined);
    start(async () => {
      try {
        const r = await reopenDiscussion(slug, target.no, choice === "new" ? date : null, choice === "none");
        if (r?.error) return setError(r.error);
        setOpen(false);
        // 닫기 패널이 결론 칸으로 바뀌므로 논의 제목으로 포커스를 옮긴다
        focusLater("disc-title");
      } catch (err) {
        unstable_rethrow(err);
        setError(OFFLINE);
      }
    });
  };

  const radio =
    "flex cursor-pointer items-center gap-3 rounded-md px-3 py-2.5 shadow-[inset_0_0_0_1px_var(--panel-line)] has-[:checked]:shadow-[inset_0_0_0_1.5px_var(--accent)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent min-h-11";

  return (
    <>
      <p className="text-[12px] leading-[18px] text-text-2">다시 열면 결론이 지워지고 투표와 댓글을 다시 받을 수 있어요.</p>
      <button type="button" onClick={() => setOpen(true)} className={`btn-ghost w-full ${TALL}`}>
        다시 열기
      </button>
      <DialogShell open={open} onClose={() => !pending && setOpen(false)} title="논의 다시 열기">
        <div className="flex flex-col gap-4 break-keep" aria-busy={pending}>
          <p className="text-[14px] leading-[22px]">결론을 지우고 다시 열어요. 마감은 어떻게 할까요?</p>
          <fieldset className="flex flex-col gap-2" disabled={pending}>
            <legend className="sr-only">마감</legend>
            {target.due_at && !passed && (
              <label className={radio}>
                <input type="radio" name={name} checked={choice === "keep"} onChange={() => setChoice("keep")} className="size-4 accent-[var(--accent)]" data-autofocus />
                <span className="text-[14px]">
                  지금 마감 그대로 <span className="tabular-nums text-text-2">({dueAtLabel(target.due_at)})</span>
                </span>
              </label>
            )}
            {!target.due_at && (
              <label className={radio}>
                <input type="radio" name={name} checked={choice === "keep"} onChange={() => setChoice("keep")} className="size-4 accent-[var(--accent)]" />
                <span className="text-[14px]">마감 없이 열기</span>
              </label>
            )}
            <label className={`${radio} flex-wrap`}>
              <input type="radio" name={name} checked={choice === "new"} onChange={() => setChoice("new")} className="size-4 accent-[var(--accent)]" />
              <span className="text-[14px]">새 마감</span>
              <input
                type="date"
                aria-label="새 마감 날짜"
                value={date}
                min={today}
                onChange={(e) => {
                  setDate(e.target.value);
                  setChoice("new");
                }}
                className="input num ml-auto h-9 min-h-9 text-[13px]"
              />
            </label>
            {target.due_at && (
              <label className={radio}>
                <input type="radio" name={name} checked={choice === "none"} onChange={() => setChoice("none")} className="size-4 accent-[var(--accent)]" />
                <span className="text-[14px]">마감 없애기</span>
              </label>
            )}
          </fieldset>
          {passed && <p className="text-[12px] text-text-2">지난 마감({dueAtLabel(target.due_at)})으로는 다시 열 수 없어요.</p>}
          {error && (
            <p role="alert" className="text-[13px] text-danger">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} disabled={pending} className={`btn-ghost text-text-2 ${TALL}`}>
              취소
            </button>
            <button type="button" onClick={submit} disabled={pending} className={`btn-primary ${TALL}`}>
              {pending ? "여는 중…" : "다시 열기"}
            </button>
          </div>
        </div>
      </DialogShell>
    </>
  );
}

function EditButton({ slug, target, tasks, today }: { slug: string; target: ManageTarget; tasks: TaskChoice[]; today: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center rounded px-2 text-[12px] font-medium text-text-2 hover:bg-fill hover:text-text ${TALL}`}
      >
        고치기
      </button>
      <DialogShell open={open} onClose={() => !busy && setOpen(false)} title="논의 고치기">
        <EditForm slug={slug} target={target} tasks={tasks} today={today} close={() => setOpen(false)} onBusy={setBusy} />
      </DialogShell>
    </>
  );
}

function EditForm({
  slug,
  target,
  tasks,
  today,
  close,
  onBusy,
}: {
  slug: string;
  target: ManageTarget;
  tasks: TaskChoice[];
  today: string;
  close: () => void;
  onBusy: (b: boolean) => void;
}) {
  const startDue = target.due_at ? kstDate(new Date(target.due_at)) : "";
  const [title, setTitle] = useState(target.title);
  const [body, setBody] = useState(target.body);
  const [due, setDue] = useState(startDue);
  const [task, setTask] = useState(target.task_no === null ? "" : String(target.task_no));
  const [slack, setSlack] = useState(target.slack_url ?? "");
  const [opts, setOpts] = useState(() => initialOpts(target.options));
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const id = useId();
  const optsEditable = (target.kind === "하나" || target.kind === "여러개") && target.totalVotes === 0;
  const errRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => onBusy(pending), [pending, onBusy]);
  useEffect(() => {
    if (error) errRef.current?.focus();
  }, [error]);

  const save = () => {
    if (title.trim() === "") return setError(DISCUSSION_MSG.title);
    // 마감 지난 논의는 지난 날짜가 그대로 들어 있다. 바꾼 경우에만 오늘 이후인지 본다
    if (due !== startDue && due !== "" && due < today) return setError(DISCUSSION_MSG.duePast);
    const patch: DiscussionPatch = {};
    if (title.trim() !== target.title) patch.title = title;
    if (body.trim() !== target.body.trim()) patch.body = body;
    if (due !== startDue) patch.due = due === "" ? null : due;
    const t = task === "" ? null : Number(task);
    if (t !== target.task_no) patch.task_no = t;
    if (slack.trim() !== (target.slack_url ?? "")) patch.slack_url = slack.trim() || null;
    if (optsEditable) {
      const next = opts.map((o) => o.value.trim()).filter(Boolean);
      if (next.join("\u0000") !== target.options.join("\u0000")) patch.options = next;
    }
    if (Object.keys(patch).length === 0) return close();
    setError(undefined);
    start(async () => {
      try {
        const r = await updateDiscussion(slug, target.no, patch);
        if (r?.error) setError(r.error);
        else close();
      } catch (err) {
        unstable_rethrow(err);
        setError(OFFLINE);
      }
    });
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      aria-busy={pending}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <RequiredLegend />
      <div className="flex flex-col gap-1.5">
        <FieldLabel htmlFor={`${id}-t`} required>
          제목
        </FieldLabel>
        <input id={`${id}-t`} value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={100} className={`input text-[14px] ${TALL}`} />
      </div>
      <div className="flex flex-col gap-1.5">
        <FieldLabel htmlFor={`${id}-b`}>내용 (선택)</FieldLabel>
        <textarea
          id={`${id}-b`}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={1000}
          className="input field-sizing-content max-h-60 min-h-20 resize-none py-2 text-[14px] leading-[22px]"
        />
      </div>
      {optsEditable ? (
        <fieldset className="flex min-w-0 flex-col gap-1.5">
          <legend className="mb-1.5 text-[12px] font-medium text-text-2">선택지</legend>
          <OptionsEditor opts={opts} setOpts={setOpts} />
        </fieldset>
      ) : (
        (target.kind === "하나" || target.kind === "여러개") && (
          <p className="rounded-md bg-panel-head px-3 py-2 text-[12px] text-text-2">이미 표가 있어 선택지는 바꿀 수 없어요.</p>
        )
      )}
      <div className="flex flex-col gap-1.5">
        <FieldLabel htmlFor={`${id}-d`}>마감 (선택)</FieldLabel>
        <div className="flex gap-2">
          <input id={`${id}-d`} type="date" value={due} min={today} onChange={(e) => setDue(e.target.value)} className={`input num min-w-0 flex-1 text-[14px] ${TALL}`} />
          {due && (
            <button type="button" onClick={() => setDue("")} className={`btn-ghost text-text-2 ${TALL}`}>
              마감 없애기
            </button>
          )}
        </div>
        <p className="text-[12px] text-text-2">{due ? "그날 23:59에 투표가 멈춰요." : "마감 없이 결론을 적을 때까지 열어 둬요."}</p>
      </div>
      <div className="flex flex-col gap-1.5">
        <FieldLabel htmlFor={`${id}-k`}>관련 할 일 (선택)</FieldLabel>
        <select id={`${id}-k`} value={task} onChange={(e) => setTask(e.target.value)} className={`input w-full min-w-0 text-[14px] ${TALL}`}>
          <option value="">없음</option>
          {tasks.map((t) => (
            <option key={t.no} value={t.no}>
              {taskNo(t.no)} {t.title}
              {t.done ? " (완료)" : ""}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1.5">
        <FieldLabel htmlFor={`${id}-s`}>슬랙 대화 링크 (선택)</FieldLabel>
        <input
          id={`${id}-s`}
          type="url"
          dir="ltr"
          value={slack}
          onChange={(e) => setSlack(e.target.value)}
          maxLength={500}
          placeholder="https://….slack.com/archives/…"
          className={`input min-w-0 text-[14px] ${TALL}`}
        />
      </div>
      {error && (
        <p ref={errRef} tabIndex={-1} role="alert" className="text-[13px] text-danger focus:outline-none">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={close} disabled={pending} className={`btn-ghost text-text-2 ${TALL}`}>
          취소
        </button>
        <button disabled={pending || title.trim() === ""} className={`btn-primary ${TALL}`}>
          {pending ? "저장 중…" : "변경 사항 저장"}
        </button>
      </div>
    </form>
  );
}
