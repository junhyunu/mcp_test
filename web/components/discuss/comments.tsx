"use client";

import { startTransition, useActionState, useEffect, useId, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import type { FormState } from "@/app/actions";
import { addComment, editComment, removeComment } from "@/app/p/[slug]/discuss/actions";
import { stampLabel, type DiscussionComment } from "@/lib/discussions";
import { displayName } from "@/lib/ui";
import { Avatar, OFFLINE, focusLater } from "@/components/discuss/bits";
import { ConfirmDialog } from "@/components/discuss/confirm-dialog";

const MAX = 1000;
/** 글자 수: DB char_length 처럼 코드 포인트로 */
const count = (s: string) => [...s].length;

/** 줄 안의 작은 글자 버튼. 보이는 높이는 줄에 맞추고 누르는 자리는 휴대폰 44 · PC 40 */
const TEXT_BTN =
  "-my-3 inline-flex h-11 shrink-0 items-center px-1.5 text-[12px] font-medium text-text-2 hover:text-text focus-visible:outline-offset-[-4px] sm:-my-2.5 sm:h-10";

type Pending = DiscussionComment & { pending?: true };

/**
 * 댓글: 오래된 순. 이름 · 시간 · 그 사람이 지금 고른 표. 내 댓글은 고치기 · 지우기, 관리자는 남의 댓글 지우기.
 * 입력칸은 맨 아래(휴대폰은 화면 아래 고정). 닫힌 논의는 새 댓글 · 고치기가 멈춘다(관리자 지우기만).
 */
export function Comments({
  slug,
  no,
  comments,
  closed,
  isAdmin,
  me,
  myChoices,
  now,
}: {
  slug: string;
  no: number;
  comments: DiscussionComment[];
  closed: boolean;
  isAdmin: boolean;
  me: { member: string; name: string };
  /** 지금 내 표 (보내는 중인 내 댓글에 붙인다) */
  myChoices: string[];
  /** 서버가 그린 시각 (ISO). "오늘 · 어제" 계산이 서버 · 브라우저에서 같게 */
  now: string;
}) {
  const nowDate = useMemo(() => new Date(now), [now]);
  const [list, addPending] = useOptimistic<Pending[], Pending>(comments, (cur, c) => [...cur, c]);
  const [removed, markRemoved] = useState<Set<number>>(new Set());
  // 고치는 중인 댓글 수: 휴대폰에서 아래 고정 입력칸이 고치기 칸의 버튼을 가리지 않게 그동안은 고정을 푼다
  const [editing, setEditing] = useState<Set<number>>(new Set());
  const stopEditing = (cid: number) =>
    setEditing((s) => {
      if (!s.has(cid)) return s;
      const n = new Set(s);
      n.delete(cid);
      return n;
    });
  const shown = list.filter((c) => !removed.has(c.id));
  const titleId = useId();

  return (
    <section aria-labelledby={titleId} className="panel overflow-visible">
      <div className="flex min-h-10 items-center gap-2 rounded-t-[6px] border-b border-panel-line bg-panel-head px-4">
        <h2 id={titleId} tabIndex={-1} className="label focus:outline-none">
          댓글 <span className="num ml-1">{shown.filter((c) => !c.pending).length}</span>
          <span className="sr-only">개</span>
        </h2>
      </div>

      {shown.length === 0 ? (
        <p className="px-4 py-8 text-center text-[13px] text-text-2 break-keep">
          {closed ? "남긴 댓글 없이 닫혔어요." : "아직 댓글이 없어요. 고른 이유나 다른 생각을 남겨 보세요."}
        </p>
      ) : (
        <ol>
          {shown.map((c) => (
            <CommentItem
              key={c.id}
              slug={slug}
              comment={c}
              canEdit={c.mine && !closed && !c.pending}
              canDelete={!c.pending && ((c.mine && !closed) || isAdmin)}
              onRemoved={() => {
                markRemoved((s) => new Set(s).add(c.id));
                stopEditing(c.id);
                // 지운 댓글 자리의 버튼이 사라지므로 댓글 제목으로 포커스
                focusLater(titleId);
              }}
              onEditing={(on) => (on ? setEditing((s) => new Set(s).add(c.id)) : stopEditing(c.id))}
              now={nowDate}
            />
          ))}
        </ol>
      )}

      {closed ? (
        <p className="rounded-b-[6px] border-t border-panel-line bg-panel-head px-4 py-3 text-[12px] text-text-2">
          닫힌 논의라 댓글을 더 남길 수 없어요.
        </p>
      ) : (
        <CommentInput slug={slug} no={no} me={me} myChoices={myChoices} addPending={addPending} sticky={!shown.some((c) => editing.has(c.id))} />
      )}
    </section>
  );
}

function CommentItem({
  slug,
  comment: c,
  canEdit,
  canDelete,
  onRemoved,
  onEditing,
  now,
}: {
  slug: string;
  comment: Pending;
  canEdit: boolean;
  canDelete: boolean;
  onRemoved: () => void;
  onEditing: (on: boolean) => void;
  now: Date;
}) {
  const [editing, setEditingState] = useState(false);
  const editBtn = useRef<HTMLButtonElement>(null);
  const setEditing = (on: boolean) => {
    setEditingState(on);
    onEditing(on);
    // 고치기를 마치면(저장 · 취소) 고치기 버튼으로 포커스를 돌린다
    if (!on) requestAnimationFrame(() => editBtn.current?.focus());
  };
  const name = displayName(c);

  return (
    <li className={`row-line flex gap-3 px-4 py-3 [--inset:56px] ${c.pending ? "opacity-60" : ""}`}>
      <Avatar name={c.name} className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <div className="flex min-h-5 flex-wrap items-center gap-x-2 gap-y-0.5">
          <span dir="auto" className="min-w-0 max-w-full truncate text-[13px] font-semibold">
            {name}
          </span>
          <span className="text-[12px] tabular-nums text-text-2">
            {c.pending ? "보내는 중" : stampLabel(c.created_at, now)}
            {c.edited_at && !c.pending && <span> · 고침</span>}
          </span>
          {c.choice_labels.length > 0 && (
            <span className="flex min-w-0 flex-wrap gap-1">
              <span className="sr-only">고른 표:</span>
              {c.choice_labels.map((l) => (
                <span
                  key={l}
                  dir="auto"
                  title={l}
                  className="inline-flex h-[18px] max-w-[16ch] items-center truncate rounded-[3px] bg-fill px-1.5 text-[11px] font-semibold leading-none text-accent"
                >
                  <span className="truncate">{l}</span>
                </span>
              ))}
            </span>
          )}
          {(canEdit || canDelete) && !editing && (
            <span className="ml-auto flex items-center">
              {canEdit && (
                <button ref={editBtn} type="button" onClick={() => setEditing(true)} className={TEXT_BTN} aria-label="내 댓글 고치기">
                  고치기
                </button>
              )}
              {canDelete && (
                <ConfirmDialog
                  title="댓글 지우기"
                  message={c.mine ? "이 댓글을 지울까요? 지운 댓글은 되돌릴 수 없어요." : `${name} 님의 댓글을 지울까요? 지운 댓글은 되돌릴 수 없어요.`}
                  confirmLabel="지우기"
                  pendingLabel="지우는 중…"
                  onConfirm={() => removeComment(slug, c.id)}
                  onDone={onRemoved}
                  trigger="지우기"
                  triggerLabel={c.mine ? "내 댓글 지우기" : `${name} 님의 댓글 지우기`}
                  triggerClassName={`${TEXT_BTN} hover:text-danger`}
                />
              )}
            </span>
          )}
        </div>
        {editing ? (
          <EditComment slug={slug} comment={c} onDone={() => setEditing(false)} />
        ) : (
          <p dir="auto" className="mt-1 whitespace-pre-wrap text-[14px] leading-[22px] break-keep [overflow-wrap:anywhere]">
            {c.body}
          </p>
        )}
      </div>
    </li>
  );
}

function EditComment({ slug, comment, onDone }: { slug: string; comment: DiscussionComment; onDone: () => void }) {
  const [text, setText] = useState(comment.body);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const ref = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const n = count(text.trim());

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  const save = () => {
    if (n < 1 || n > MAX) return setError("댓글은 1~1000자로 적어 주세요.");
    if (text.trim() === comment.body.trim()) return onDone();
    setError(undefined);
    start(async () => {
      let r: FormState;
      try {
        r = await editComment(slug, comment.id, text);
      } catch {
        setError(OFFLINE);
        return;
      }
      if (r?.error) setError(r.error);
      else onDone();
    });
  };

  return (
    <form
      className="mt-1.5 flex flex-col gap-2"
      aria-busy={pending}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <label htmlFor={id} className="sr-only">
        댓글 고치기
      </label>
      <textarea
        id={id}
        ref={ref}
        value={text}
        maxLength={MAX}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape") {
            e.preventDefault();
            onDone();
          } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            save();
          }
        }}
        aria-invalid={!!error}
        aria-describedby={`${id}-n`}
        className="input field-sizing-content max-h-72 min-h-20 w-full resize-none py-2 text-[14px] leading-[22px]"
      />
      <div className="flex flex-wrap items-center gap-2">
        <Counter id={`${id}-n`} n={n} />
        <span className="ml-auto flex gap-2">
          <button type="button" onClick={onDone} disabled={pending} className="btn-ghost h-11 min-h-11 text-text-2 sm:h-9 sm:min-h-9">
            취소
          </button>
          <button disabled={pending || n < 1} className="btn-primary h-11 min-h-11 sm:h-9 sm:min-h-9">
            {pending ? "저장 중…" : "저장"}
          </button>
        </span>
      </div>
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
    </form>
  );
}

function Counter({ id, n }: { id: string; n: number }) {
  const over = n > MAX;
  return (
    <span id={id} className={`num text-[12px] ${over ? "font-semibold text-danger" : n >= MAX - 50 ? "text-text" : "text-text-2"}`}>
      <span className="sr-only">글자 수 </span>
      {n}/{MAX}
    </span>
  );
}

function CommentInput({
  slug,
  no,
  me,
  myChoices,
  addPending,
  sticky,
}: {
  slug: string;
  no: number;
  me: { member: string; name: string };
  myChoices: string[];
  addPending: (c: Pending) => void;
  /** 휴대폰에서 화면 아래 고정 */
  sticky: boolean;
}) {
  const [text, setText] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const [said, setSaid] = useState("");
  /** 결과를 받은 횟수: 같은 오류가 다시 와도 알림을 새로 그려 다시 읽히게 (결과가 나온 뒤에만 올린다) */
  const [sent, setSent] = useState(0);
  const [state, formAction, pending] = useActionState<FormState, FormData>(async (prev, form) => {
    const body = String(form.get("body") ?? "").trim();
    addPending({
      id: -Date.now(),
      member: me.member,
      name: me.name,
      left: false,
      body,
      created_at: new Date().toISOString(),
      edited_at: null,
      choice_labels: myChoices,
      mine: true,
      pending: true,
    });
    let r: FormState;
    try {
      r = await addComment(slug, no, prev, form);
    } catch {
      // 연결이 끊김: 보내는 중 댓글은 사라지고, 글은 칸에 되돌린다
      r = { error: OFFLINE, values: { body: String(form.get("body") ?? "") } };
    }
    setSent((x) => x + 1);
    if (r?.error) {
      // 실패하면 보낸 글을 칸에 되돌린다 (그새 새로 쓴 글이 있으면 그대로 둔다)
      const back = r.values?.body ?? "";
      setText((cur) => (cur === "" ? back : cur));
    } else {
      // 같은 문구도 다시 읽히게 비운 뒤 잠시 뒤에 넣는다
      setSaid("");
      setTimeout(() => setSaid("댓글을 남겼어요."), 60);
    }
    // 보내는 동안 꺼졌던 버튼에서 빠진 포커스를 입력칸으로 돌린다. 그새 다른 곳으로 옮겼으면 건드리지 않는다
    requestAnimationFrame(() => {
      const active = document.activeElement;
      if (!active || active === document.body || formRef.current?.contains(active)) areaRef.current?.focus();
    });
    return r;
  }, undefined);
  const id = useId();
  const n = count(text.trim());

  const submit = () => {
    const form = formRef.current;
    if (!form || pending) return;
    if (n < 1 || n > MAX) return;
    const data = new FormData(form);
    setText(""); // 보내면 바로 비운다
    startTransition(() => formAction(data));
  };

  return (
    <form
      ref={formRef}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className={`z-10 rounded-b-[6px] max-lg:bg-[var(--bar-bg)] max-lg:backdrop-blur-xl max-lg:backdrop-saturate-[1.8] border-t border-panel-line px-3 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] ${sticky ? "max-lg:sticky max-lg:bottom-0" : ""} sm:px-4 lg:bg-panel-head`}
    >
      <label htmlFor={id} className="sr-only">
        댓글 남기기
      </label>
      <div className="flex items-end gap-2">
        <textarea
          id={id}
          ref={areaRef}
          name="body"
          value={text}
          maxLength={MAX}
          rows={1}
          placeholder="의견 남기기…"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              submit();
            }
          }}
          aria-invalid={!!state?.error}
          aria-describedby={`${id}-n ${id}-hint`}
          className="input field-sizing-content max-h-40 min-h-11 min-w-0 flex-1 resize-none py-[11px] text-[14px] leading-[22px] sm:min-h-10 sm:py-[9px]"
        />
        <button disabled={pending || n < 1} className="btn-primary h-11 min-h-11 sm:h-10 sm:min-h-10">
          {pending ? "남기는 중…" : "남기기"}
        </button>
      </div>
      <div className={`mt-1.5 flex min-h-4 items-center gap-2 text-[12px] text-text-2 ${n === 0 ? "max-sm:hidden" : ""}`}>
        <span id={`${id}-hint`} className="max-sm:sr-only">
          Ctrl(⌘) + Enter로 보내기
        </span>
        <span className={`ml-auto ${n === 0 ? "invisible" : ""}`}>
          <Counter id={`${id}-n`} n={n} />
        </span>
      </div>
      {state?.error && !pending && (
        <p key={sent} role="alert" className="mt-1 text-[13px] text-danger">
          {state.error}
        </p>
      )}
      <p className="sr-only" aria-live="polite">
        {said}
      </p>
    </form>
  );
}
