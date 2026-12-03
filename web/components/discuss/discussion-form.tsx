"use client";

import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { useActionState, useEffect, useId, useMemo, useRef, useState } from "react";
import type { FormState } from "@/app/actions";
import { createDiscussion } from "@/app/p/[slug]/discuss/actions";
import {
  DISCUSSION_KINDS,
  KIND_LABEL,
  discussionErrorField,
  dueChoice,
  ymdLabel,
  type DiscussionKind,
  type DueChoice,
} from "@/lib/discussions";
import { taskNo } from "@/lib/ui";
import { FieldLabel, RequiredLegend, RequiredMark } from "@/components/field-label";
import { OFFLINE, TALL } from "@/components/discuss/bits";

export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 8;
const count = (s: string) => [...s].length;

const KIND_HINT: Record<DiscussionKind, string> = {
  의견: "투표 없이 댓글로 의견만 모아요.",
  찬반: "동의 · 비동의 · 보류 세 칸이 자동으로 생겨요.",
  하나: "선택지 중 하나만 고를 수 있어요.",
  여러개: "선택지를 여러 개 함께 고를 수 있어요.",
};

const DUE_LABEL: Record<DueChoice, string> = {
  none: "마감 없음",
  today: "오늘까지",
  tomorrow: "내일까지",
  "3d": "3일 뒤까지",
  "7d": "7일 뒤까지",
  date: "날짜 고르기",
};

export type TaskChoice = { no: number; title: string; done: boolean };

/** 선택지 칸 하나 (key 를 위한 id) */
type Opt = { key: number; value: string };
let seq = 0;
const opt = (value = ""): Opt => ({ key: ++seq, value });

/** 대소문자 · 앞뒤 공백을 무시하고 같은 선택지 (두 번째부터) */
export function duplicateKeys(opts: Opt[]): Set<number> {
  const seen = new Set<string>();
  const dup = new Set<number>();
  for (const o of opts) {
    const k = o.value.trim().toLowerCase();
    if (!k) continue;
    if (seen.has(k)) dup.add(o.key);
    seen.add(k);
  }
  return dup;
}

/**
 * 선택지 줄 추가 · 빼기 (최소 2 · 최대 8). 칸 이름은 option (같은 이름 여러 칸).
 * 줄을 더하면 새 칸으로, 빼면 위 칸으로 포커스를 옮긴다.
 */
export function OptionsEditor({
  opts,
  setOpts,
  invalid,
  describedBy,
  disabled = false,
}: {
  opts: Opt[];
  setOpts: (next: Opt[]) => void;
  invalid?: boolean;
  describedBy?: string;
  disabled?: boolean;
}) {
  const refs = useRef(new Map<number, HTMLInputElement>());
  const focusKey = useRef<number | null>(null);
  const dups = duplicateKeys(opts);

  useEffect(() => {
    if (focusKey.current === null) return;
    refs.current.get(focusKey.current)?.focus();
    focusKey.current = null;
  });

  return (
    <div className="flex flex-col gap-1.5">
      <ol className="flex flex-col gap-1.5">
        {opts.map((o, i) => {
          const dup = dups.has(o.key);
          return (
            <li key={o.key} className="flex items-center gap-1.5">
              <span aria-hidden className="num w-4 shrink-0 text-right text-[12px] text-text-2">
                {i + 1}
              </span>
              <input
                ref={(el) => {
                  if (el) refs.current.set(o.key, el);
                  else refs.current.delete(o.key);
                }}
                name="option"
                value={o.value}
                maxLength={40}
                disabled={disabled}
                aria-label={`선택지 ${i + 1}`}
                aria-invalid={dup || (invalid && o.value.trim() === "") || undefined}
                aria-describedby={describedBy}
                placeholder={i === 0 ? "예: 화요일" : i === 1 ? "예: 목요일" : `선택지 ${i + 1}`}
                onChange={(e) => setOpts(opts.map((x) => (x.key === o.key ? { ...x, value: e.target.value } : x)))}
                onKeyDown={(e) => {
                  // 마지막 칸에서 Enter: 줄 추가 (폼을 보내지 않는다)
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    if (i === opts.length - 1 && opts.length < MAX_OPTIONS) {
                      const n = opt();
                      focusKey.current = n.key;
                      setOpts([...opts, n]);
                    } else {
                      refs.current.get(opts[i + 1]?.key ?? -1)?.focus();
                    }
                  }
                }}
                className={`input min-w-0 flex-1 text-[14px] ${TALL} ${
                  dup ? "shadow-[inset_0_0_0_1.5px_var(--danger)]! focus:shadow-[inset_0_0_0_1.5px_var(--danger)]!" : ""
                }`}
              />
              <button
                type="button"
                disabled={disabled || opts.length <= MIN_OPTIONS}
                aria-label={`선택지 ${i + 1} 빼기`}
                title={opts.length <= MIN_OPTIONS ? "선택지는 2개 이상이어야 해요" : "빼기"}
                onClick={() => {
                  focusKey.current = opts[i - 1]?.key ?? opts[i + 1]?.key ?? null;
                  setOpts(opts.filter((x) => x.key !== o.key));
                }}
                className="group/x inline-flex size-11 shrink-0 items-center justify-center text-text-2 hover:text-danger focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:text-text-2 sm:size-10"
              >
                <span className="inline-flex size-7 items-center justify-center rounded group-hover/x:bg-fill group-disabled/x:bg-transparent group-focus-visible/x:outline-2 group-focus-visible/x:outline-accent">
                  <svg aria-hidden viewBox="0 0 12 12" width="10" height="10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                    <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" />
                  </svg>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-x-3 pl-5">
        {opts.length < MAX_OPTIONS ? (
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              const n = opt();
              focusKey.current = n.key;
              setOpts([...opts, n]);
            }}
            className={`btn-ghost text-text-2 ${TALL}`}
          >
            <svg aria-hidden viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M8 3v10M3 8h10" />
            </svg>
            선택지 추가
          </button>
        ) : (
          <span className="text-[12px] text-text-2">선택지는 8개까지예요.</span>
        )}
        {dups.size > 0 && !invalid && (
          <span className="text-[12px] font-medium text-danger" aria-live="polite">
            같은 선택지가 있어요
          </span>
        )}
      </div>
    </div>
  );
}

export const initialOpts = (values: string[]) => {
  const list = values.map((v) => opt(v));
  while (list.length < MIN_OPTIONS) list.push(opt());
  return list;
};

/** 새 논의 올리기 폼. 실패하면 입력값은 그대로 두고 오류를 그 칸 아래에 보여 준 뒤 그 칸으로 포커스 */
export function DiscussionForm({ slug, tasks, today }: { slug: string; tasks: TaskChoice[]; today: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(
    useMemo(
      () => async (prev: FormState, form: FormData) => {
        try {
          return await createDiscussion(slug, prev, form);
        } catch (err) {
          unstable_rethrow(err); // 올린 뒤 상세로 가는 이동(redirect)은 그대로
          return { error: OFFLINE };
        }
      },
      [slug],
    ),
    undefined,
  );
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [kind, setKind] = useState<DiscussionKind>("하나");
  const [opts, setOpts] = useState<Opt[]>(() => initialOpts([]));
  const [due, setDue] = useState<DueChoice>("none");
  const [dueDate, setDueDate] = useState("");
  const [task, setTask] = useState("");
  const [slack, setSlack] = useState("");
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);

  const field = discussionErrorField(state?.error);
  const needsOptions = kind === "하나" || kind === "여러개";
  const dueYmd = due === "date" ? dueChoice("date", today, dueDate) : dueChoice(due, today);
  const open = tasks.filter((t) => !t.done);
  const doneTasks = tasks.filter((t) => t.done);

  // 오류가 오면 그 칸으로 (없으면 아래 오류 문구로)
  useEffect(() => {
    if (!state?.error) return;
    const f = formRef.current;
    if (!f) return;
    const target =
      field === "option"
        ? (Array.from(f.querySelectorAll<HTMLInputElement>('input[name="option"]')).find((el) => el.getAttribute("aria-invalid") === "true") ??
          f.querySelector<HTMLInputElement>('input[name="option"]'))
        : field === "kind"
          ? f.querySelector<HTMLInputElement>('input[name="kind"]:checked')
          : field === "due"
            ? f.querySelector<HTMLElement>(due === "date" ? 'input[name="due_date"]' : 'select[name="due_choice"]')
            : field
              ? f.querySelector<HTMLElement>(`[name="${field}"]`)
              : f.querySelector<HTMLElement>(`#${CSS.escape(`${id}-error`)}`);
    target?.focus();
    // state 가 바뀔 때만 (같은 오류를 다시 받아도 새 객체라 다시 옮긴다)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const err = (f: NonNullable<typeof field>) =>
    field === f ? (
      <p id={`${id}-${f}-err`} className="text-[12px] font-medium text-danger">
        {state?.error}
      </p>
    ) : null;
  const errProps = (f: NonNullable<typeof field>, hint?: string) => ({
    "aria-invalid": field === f || undefined,
    "aria-describedby": [field === f ? `${id}-${f}-err` : "", hint ?? ""].filter(Boolean).join(" ") || undefined,
  });

  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-5" aria-busy={pending}>
      <RequiredLegend />

      {/* 제목 */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-end justify-between gap-3">
          <FieldLabel htmlFor={`${id}-title`} required>
            제목
          </FieldLabel>
          <Count n={count(title.trim())} max={100} />
        </div>
        <input
          id={`${id}-title`}
          name="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          aria-required
          maxLength={100}
          autoFocus
          placeholder="무엇을 정할까요? 예: 배포 요일 정하기"
          className={`input text-[14px] ${TALL}`}
          {...errProps("title")}
        />
        {err("title")}
      </div>

      {/* 내용 */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-end justify-between gap-3">
          <FieldLabel htmlFor={`${id}-body`}>내용 (선택)</FieldLabel>
          <Count n={count(body.trim())} max={1000} />
        </div>
        <textarea
          id={`${id}-body`}
          name="body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={1000}
          placeholder="배경이나 고려할 점을 적어 주세요"
          className="input field-sizing-content max-h-80 min-h-24 resize-none py-2.5 text-[14px] leading-[22px]"
          {...errProps("body")}
        />
        {err("body")}
      </div>

      {/* 투표 방식: 라디오 그룹, 겉모양은 세그먼트 */}
      <fieldset className="flex min-w-0 flex-col gap-1.5" aria-describedby={`${id}-kind-hint`}>
        <legend className="mb-1.5 text-[12px] font-medium text-text-2">
          투표 방식
          <RequiredMark />
        </legend>
        <div className="grid grid-cols-2 gap-1 rounded-md bg-fill p-1 sm:grid-cols-4">
          {DISCUSSION_KINDS.map((k) => (
            <label
              key={k}
              className="relative flex min-h-11 cursor-pointer items-center justify-center rounded px-2 text-center text-[13px] text-text-2 transition-[background-color,color,box-shadow] duration-150 hover:text-text has-[:checked]:bg-panel has-[:checked]:font-semibold has-[:checked]:text-text has-[:checked]:shadow-[0_1px_2px_rgba(0,0,0,0.12),0_0_0_1px_var(--panel-line)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-accent sm:min-h-10"
            >
              <input
                type="radio"
                name="kind"
                value={k}
                checked={kind === k}
                onChange={() => setKind(k)}
                className="sr-only"
              />
              {KIND_LABEL[k]}
            </label>
          ))}
        </div>
        <p id={`${id}-kind-hint`} className="text-[12px] text-text-2" aria-live="polite">
          {KIND_HINT[kind]}
        </p>
        {err("kind")}
      </fieldset>

      {/* 선택지: 하나 · 여러 개일 때만 (의견 · 찬반이면 숨기고 보내지 않는다) */}
      {needsOptions ? (
        <fieldset className="flex min-w-0 flex-col gap-1.5">
          <legend className="mb-1.5 flex w-full items-end justify-between text-[12px] font-medium text-text-2">
            <span>
              선택지
              <RequiredMark />
            </span>
          </legend>
          <p id={`${id}-opt-hint`} className="-mt-1 mb-0.5 text-[12px] text-text-2">
            2~8개, 하나에 40자까지. 투표가 들어오면 선택지는 바꿀 수 없어요.
          </p>
          <OptionsEditor
            opts={opts}
            setOpts={setOpts}
            invalid={field === "option"}
            describedBy={[field === "option" ? `${id}-option-err` : "", `${id}-opt-hint`].filter(Boolean).join(" ")}
          />
          {err("option")}
        </fieldset>
      ) : kind === "찬반" ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-[12px] font-medium text-text-2">선택지</span>
          <div className="flex gap-1.5" aria-label="자동으로 생기는 선택지">
            {(
              [
                ["동의", "text-st-done"],
                ["비동의", "text-danger"],
                ["보류", "text-text-2"],
              ] as const
            ).map(([l, c]) => (
              <span key={l} className={`inline-flex h-8 flex-1 items-center justify-center rounded-md text-[13px] font-semibold shadow-[inset_0_0_0_1px_var(--panel-line)] ${c}`}>
                {l}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {/* 마감 · 관련 할 일 */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          <FieldLabel htmlFor={`${id}-due`}>마감 (선택)</FieldLabel>
          <div className="flex min-w-0 gap-2">
            <select
              id={`${id}-due`}
              name="due_choice"
              value={due}
              onChange={(e) => setDue(e.target.value as DueChoice)}
              className={`input min-w-0 text-[14px] ${due === "date" ? "w-[46%] shrink-0" : "flex-1"} ${TALL}`}
              {...errProps("due", `${id}-due-hint`)}
            >
              {(Object.keys(DUE_LABEL) as DueChoice[]).map((c) => (
                <option key={c} value={c}>
                  {DUE_LABEL[c]}
                </option>
              ))}
            </select>
            {due === "date" && (
              <input
                type="date"
                name="due_date"
                aria-label="마감 날짜"
                value={dueDate}
                min={today}
                onChange={(e) => setDueDate(e.target.value)}
                className={`input num min-w-0 flex-1 text-[14px] ${TALL}`}
                {...errProps("due")}
              />
            )}
          </div>
          <p id={`${id}-due-hint`} className="text-[12px] text-text-2">
            {dueYmd ? (
              <>
                <span className="tabular-nums">{ymdLabel(dueYmd)} 23:59</span>에 투표가 멈춰요.
              </>
            ) : due === "date" ? (
              "날짜를 골라 주세요. 그날 23:59에 투표가 멈춰요."
            ) : (
              "결론을 적어 닫을 때까지 투표할 수 있어요."
            )}
          </p>
          {err("due")}
        </div>

        <div className="flex min-w-0 flex-col gap-1.5">
          <FieldLabel htmlFor={`${id}-task`}>관련 할 일 (선택)</FieldLabel>
          <select
            id={`${id}-task`}
            name="task_no"
            value={task}
            onChange={(e) => setTask(e.target.value)}
            className={`input w-full min-w-0 truncate text-[14px] ${TALL}`}
            {...errProps("task_no")}
          >
            <option value="">없음</option>
            {open.length > 0 && (
              <optgroup label="진행 중 · 할 일">
                {open.map((t) => (
                  <option key={t.no} value={t.no}>
                    {taskNo(t.no)} {t.title}
                  </option>
                ))}
              </optgroup>
            )}
            {doneTasks.length > 0 && (
              <optgroup label="완료">
                {doneTasks.map((t) => (
                  <option key={t.no} value={t.no}>
                    {taskNo(t.no)} {t.title}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          {tasks.length === 0 && <p className="text-[12px] text-text-2">이 프로젝트에 아직 할 일이 없어요.</p>}
          {err("task_no")}
        </div>
      </div>

      {/* 슬랙 링크 */}
      <div className="flex flex-col gap-1.5">
        <FieldLabel htmlFor={`${id}-slack`}>슬랙 대화 링크 (선택)</FieldLabel>
        <input
          id={`${id}-slack`}
          name="slack_url"
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          value={slack}
          onChange={(e) => setSlack(e.target.value)}
          maxLength={500}
          dir="ltr"
          placeholder="https://….slack.com/archives/…"
          className={`input min-w-0 text-[14px] ${TALL}`}
          {...errProps("slack_url", `${id}-slack-hint`)}
        />
        <p id={`${id}-slack-hint`} className="text-[12px] text-text-2">
          슬랙에서 하던 얘기를 이어 받을 때 붙여 두면 논의에서 바로 열 수 있어요.
        </p>
        {err("slack_url")}
      </div>

      {state?.error && !field && (
        <p id={`${id}-error`} tabIndex={-1} role="alert" className="text-[13px] text-danger focus:outline-none">
          {state.error}
        </p>
      )}
      {state?.error && field && (
        <p role="alert" className="sr-only">
          {state.error}
        </p>
      )}

      <div className="flex flex-col-reverse gap-2 border-t border-line-2 pt-4 sm:flex-row sm:justify-end">
        <Link href={`/p/${slug}/discuss`} className={`btn-ghost text-text-2 ${TALL}`}>
          취소
        </Link>
        <button disabled={pending} className={`btn-primary sm:min-w-24 ${TALL}`}>
          {pending ? "올리는 중…" : "논의 올리기"}
        </button>
      </div>
    </form>
  );
}

/** 글자 수: 한도 가까우면 진하게 */
function Count({ n, max }: { n: number; max: number }) {
  if (n === 0) return null;
  return (
    <span className={`num text-[12px] ${n > max ? "font-semibold text-danger" : n >= max * 0.9 ? "text-text" : "text-text-2"}`}>
      <span className="sr-only">글자 수 </span>
      {n}/{max}
    </span>
  );
}
