"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import type { FormState } from "@/app/actions";
import { STATUS_LIST, taskNo } from "@/lib/ui";
import { manageHref } from "@/lib/members";
import { adminDeleteLog, adminDeleteTask, adminSaveLog, adminSaveTask } from "@/app/p/[slug]/admin/actions";
import { DialogShell } from "@/components/dash/dialog";
import { RequiredMark } from "@/components/field-label";

// 관리 표 (관리 화면의 할 일 · 작업 기록 탭): 할 일 · 작업 기록을 줄마다 바로 고친다.
// 넓은 화면(lg)은 한 줄 표, 좁은 화면은 칸마다 라벨이 붙은 카드로 쌓인다 (가로 스크롤 없음).

/** 담당자 · 기록한 사람 선택지 (나가지 않은 팀원. 지금 값이 나간 사람이면 그 사람도 덧붙인다) */
export type PersonOption = { id: string; label: string; active: boolean };
export type AdminTask = { id: number; no: number; title: string; assignee: string | null; status: string; due_date: string | null; logCount: number };
export type AdminLog = { id: number; task_id: number; member: string; note: string | null; when: string };

const tall = "h-11 min-h-11 lg:h-10 lg:min-h-10";
const ctrl = `input w-full min-w-0 text-[13px] ${tall}`;
const dangerBtn = `btn-ghost text-danger shadow-[inset_0_0_0_1px_var(--danger)] ${tall}`;

/** 좁은 화면에서만 보이는 칸 라벨 (넓은 화면에서는 화면 읽기용으로 남는다. 머리글 줄이 같은 글자를 보여 준다) */
function Cell({ label, required, className = "", children }: { label: string; required?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <label className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <span className="text-[11px] font-medium text-text-2 lg:sr-only">
        {label}
        {required && <RequiredMark />}
      </span>
      {children}
    </label>
  );
}

function PersonSelect({ label, value, onChange, people, placeholder, required }: { label: string; value: string; onChange: (v: string) => void; people: PersonOption[]; placeholder: string; required?: boolean }) {
  return (
    <Cell label={label} required={required}>
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-required={required || undefined} className={ctrl}>
        <option value="" disabled={placeholder !== "담당자 없음"}>
          {placeholder}
        </option>
        {people
          .filter((p) => p.active || p.id === value)
          .map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
      </select>
    </Cell>
  );
}

/** 줄 끝 결과 문구 */
function RowMessage({ msg, id }: { msg: FormState; id?: string }) {
  // 특정 칸 때문이면 칸 이름을 앞에 붙인다 (그 칸은 aria-describedby 로 이 문구를 가리킨다)
  const field = msg?.field === "due_date" ? "마감: " : "";
  return (
    <p
      id={id}
      role={msg?.error ? "alert" : "status"}
      className={msg?.error || msg?.ok ? "col-span-full text-[12px] break-keep lg:text-right" : "sr-only"}
    >
      {msg?.error ? (
        <span className="text-danger">
          {field}
          {msg.error}
        </span>
      ) : msg?.ok ? (
        <span className="text-text-2">✓ {msg.ok}</span>
      ) : null}
    </p>
  );
}

function SaveButton({ isNew, pending, disabled }: { isNew: boolean; pending: boolean; disabled: boolean }) {
  return (
    <button disabled={disabled || pending} className={`${isNew ? "btn-primary" : "btn-ghost"} ${tall} min-w-[64px]`}>
      {pending ? (isNew ? "추가 중…" : "저장 중…") : isNew ? "추가" : "저장"}
    </button>
  );
}

/** 표 머리글 (넓은 화면에서만. 칸 이름은 각 칸의 라벨이 화면 읽기에 따로 알려 준다) */
function Head({ cols, grid }: { cols: string[]; grid: string }) {
  return (
    <div aria-hidden className={`hidden border-b border-panel-line px-3 py-2 text-[12px] font-medium text-text-2 lg:grid ${grid} lg:gap-2`}>
      {cols.map((c, i) => (
        <span key={i} className={i === cols.length - 1 ? "text-right" : ""}>
          {c}
        </span>
      ))}
    </div>
  );
}

/** 지우기 전에 묻는 창 (확인 버튼 글자는 하는 일 그대로) */
function ConfirmDelete({
  target,
  onClose,
}: {
  target: { title: string; body: React.ReactNode; action: string; run: () => Promise<FormState>; onDone: (ok: string) => void } | null;
  onClose: () => void;
}) {
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  return (
    <DialogShell
      open={Boolean(target)}
      onClose={() => {
        setError("");
        onClose();
      }}
      title={target?.title ?? ""}
    >
      {target && (
        <div className="flex flex-col gap-4 break-keep">
          <div className="text-[14px] [overflow-wrap:anywhere]">{target.body}</div>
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
              className={dangerBtn}
              onClick={() => {
                setError("");
                startTransition(async () => {
                  const r = await target.run();
                  if (r?.error) setError(r.error);
                  else {
                    target.onDone(r?.ok ?? "삭제했어요.");
                    onClose();
                  }
                });
              }}
            >
              {pending ? "삭제하는 중…" : target.action}
            </button>
          </div>
        </div>
      )}
    </DialogShell>
  );
}

type DeleteTarget = Parameters<typeof ConfirmDelete>[0]["target"];

/** 표 위 알림 (지운 뒤처럼 줄이 사라진 결과) */
function Notice({ text, onClose }: { text: string; onClose: () => void }) {
  return (
    <div role="status" aria-live="polite" className={text ? "" : "sr-only"}>
      {text && (
        <p className="flex items-center gap-2 border-b border-line-2 px-3 py-1 text-[13px]">
          <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" className="shrink-0 text-st-done">
            <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="min-w-0 flex-1">{text}</span>
          <button type="button" onClick={onClose} aria-label="알림 닫기" className="grid size-11 shrink-0 place-items-center rounded text-text-2 hover:bg-panel-hover sm:size-10">
            <svg aria-hidden viewBox="0 0 12 12" width="10" height="10" stroke="currentColor" strokeWidth="1.6">
              <path d="M2 2l8 8M10 2l-8 8" strokeLinecap="round" />
            </svg>
          </button>
        </p>
      )}
    </div>
  );
}

// ---------- 할 일 ----------

const TASK_GRID = "lg:grid-cols-[52px_minmax(0,1fr)_160px_112px_152px_140px]";
type TaskV = { title: string; assignee: string; status: string; due_date: string };
const EMPTY_TASK: TaskV = { title: "", assignee: "", status: "할 일", due_date: "" };

function TaskRow({
  slug,
  t,
  people,
  onDelete,
}: {
  slug: string;
  t?: AdminTask;
  people: PersonOption[];
  onDelete?: (t: AdminTask) => void;
}) {
  const base: TaskV = t ? { title: t.title, assignee: t.assignee ?? "", status: t.status, due_date: t.due_date ?? "" } : EMPTY_TASK;
  const [v, setV] = useState(base);
  const [msg, setMsg] = useState<FormState>();
  const [pending, startTransition] = useTransition();
  const dirty = (Object.keys(base) as (keyof TaskV)[]).some((k) => v[k].trim() !== base[k].trim());
  const msgId = useId();
  const dueInvalid = Boolean(msg?.error) && msg?.field === "due_date";
  const set = (patch: Partial<TaskV>) => {
    setV({ ...v, ...patch });
    setMsg(undefined);
  };

  return (
    <li className={`border-b border-line-3 last:border-b-0 ${t ? "row-hover" : "bg-panel-head"}`}>
      <form
        aria-label={t ? `할 일 ${taskNo(t.no)}` : "새 할 일"}
        className={`grid grid-cols-2 gap-2 px-3 py-3 sm:grid-cols-3 lg:items-end lg:py-2 ${TASK_GRID}`}
        onSubmit={(e) => {
          e.preventDefault();
          if (!dirty && t) return;
          startTransition(async () => {
            const r = await adminSaveTask(slug, t?.id ?? null, v);
            setMsg(r);
            if (!r?.error && !t) setV(EMPTY_TASK);
          });
        }}
      >
        <div className="col-span-2 flex min-w-0 items-end gap-2 sm:col-span-3 lg:contents">
          <span className={`num w-10 shrink-0 pb-3 text-[12px] lg:w-auto lg:pb-2.5 ${t ? "text-text-2" : "font-sans font-semibold text-accent"}`}>
            {t ? taskNo(t.no) : "새"}
          </span>
          <Cell label="제목" required className="flex-1">
            <input
              value={v.title}
              aria-required="true"
              title={v.title.length > 30 ? v.title : undefined}
              maxLength={100}
              placeholder={t ? "" : "새 할 일 제목"}
              onChange={(e) => set({ title: e.target.value })}
              className={ctrl}
            />
          </Cell>
        </div>
        <PersonSelect label="담당자" value={v.assignee} onChange={(a) => set({ assignee: a })} people={people} placeholder={t ? "담당자 없음" : "담당자 고르기"} required={!t} />
        <Cell label="상태" required>
          <select aria-required="true" value={v.status} onChange={(e) => set({ status: e.target.value })} className={ctrl}>
            {STATUS_LIST.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </Cell>
        <Cell label="마감 (선택)" className="col-span-2 sm:col-span-1">
          <input
            type="date"
            value={v.due_date}
            onChange={(e) => set({ due_date: e.target.value })}
            aria-invalid={dueInvalid || undefined}
            aria-describedby={dueInvalid ? msgId : undefined}
            className={`${ctrl} num ${dueInvalid ? "shadow-[inset_0_0_0_1.5px_var(--danger)]" : ""}`}
          />
        </Cell>
        <div className="col-span-2 flex items-center justify-end gap-2 sm:col-span-3 lg:col-span-1">
          <SaveButton isNew={!t} pending={pending} disabled={!dirty || !v.title.trim() || (!t && !v.assignee)} />
          {t && onDelete && (
            <button type="button" onClick={() => onDelete(t)} className={`btn-ghost text-danger ${tall}`}>
              삭제
            </button>
          )}
        </div>
        <RowMessage msg={msg} id={msgId} />
      </form>
    </li>
  );
}

export function TasksTable({ slug, tasks, people }: { slug: string; tasks: AdminTask[]; people: PersonOption[] }) {
  const [target, setTarget] = useState<DeleteTarget>(null);
  const [notice, setNotice] = useState("");
  const noPeople = !people.some((p) => p.active);

  return (
    <>
      <Notice text={notice} onClose={() => setNotice("")} />
      <Head cols={["번호", "제목", "담당자", "상태", "마감", "동작"]} grid={TASK_GRID} />
      <ul aria-label="할 일 목록">
        {!noPeople && <TaskRow slug={slug} people={people} />}
        {tasks.map((t) => (
          <TaskRow
            key={t.id}
            slug={slug}
            t={t}
            people={people}
            onDelete={(task) =>
              setTarget({
                title: "할 일 삭제",
                action: "할 일 삭제",
                body: (
                  <>
                    <span className="block font-semibold">
                      <span className="num">{taskNo(task.no)}</span> {task.title}
                    </span>
                    <span className="mt-1 block">이 할 일을 삭제할까요?</span>
                    <span className="mt-1.5 block text-[13px] text-text-2">
                      {task.logCount > 0 ? (
                        <>
                          이 할 일의 작업 기록 <span className="num">{task.logCount.toLocaleString("ko-KR")}</span>개도 함께 지워져요. 되돌릴 수 없어요.
                        </>
                      ) : (
                        "되돌릴 수 없어요."
                      )}
                    </span>
                  </>
                ),
                run: () => adminDeleteTask(slug, task.id),
                onDone: () => setNotice(`${taskNo(task.no)} 할 일을 삭제했어요.`),
              })
            }
          />
        ))}
      </ul>
      {tasks.length === 0 && (
        <p className="px-3 py-8 text-center text-[13px] text-text-2 break-keep">
          아직 할 일이 없어요. 맨 위 줄에 제목과 담당자를 적고 추가해 보세요.
        </p>
      )}
      <ConfirmDelete target={target} onClose={() => setTarget(null)} />
    </>
  );
}

// ---------- 작업 기록 ----------

const LOG_GRID = "lg:grid-cols-[116px_160px_minmax(0,1fr)_minmax(0,1fr)_140px]";
type LogV = { task_id: number; member: string; note: string };

function LogRow({
  slug,
  l,
  tasks,
  people,
  onDelete,
}: {
  slug: string;
  l?: AdminLog;
  tasks: AdminTask[];
  people: PersonOption[];
  onDelete?: (l: AdminLog) => void;
}) {
  const empty: LogV = { task_id: 0, member: "", note: "" };
  const base: LogV = l ? { task_id: l.task_id, member: l.member, note: l.note ?? "" } : empty;
  const [v, setV] = useState(base);
  const [msg, setMsg] = useState<FormState>();
  const [pending, startTransition] = useTransition();
  const dirty = v.task_id !== base.task_id || v.member !== base.member || v.note.trim() !== base.note.trim();
  const set = (patch: Partial<LogV>) => {
    setV({ ...v, ...patch });
    setMsg(undefined);
  };
  const task = tasks.find((t) => t.id === v.task_id);

  return (
    <li className={`border-b border-line-3 last:border-b-0 ${l ? "row-hover" : "bg-panel-head"}`}>
      <form
        aria-label={l ? `작업 기록 ${l.when}` : "새 작업 기록"}
        className={`grid grid-cols-2 gap-2 px-3 py-3 lg:items-end lg:py-2 ${LOG_GRID}`}
        onSubmit={(e) => {
          e.preventDefault();
          if (!dirty && l) return;
          startTransition(async () => {
            const r = await adminSaveLog(slug, l?.id ?? null, v);
            setMsg(r);
            if (!r?.error && !l) setV(empty);
          });
        }}
      >
        <span className={`num col-span-2 text-[12px] lg:col-span-1 lg:pb-2.5 ${l ? "text-text-2" : "font-sans font-semibold text-accent"}`}>
          {l ? l.when : "새 기록"}
        </span>
        <PersonSelect label="기록한 사람" value={v.member} onChange={(m) => set({ member: m })} people={people} placeholder="팀원 고르기" required />
        <Cell label="할 일" required>
          <select
            value={v.task_id || ""}
            aria-required="true"
            onChange={(e) => set({ task_id: Number(e.target.value) })}
            title={task ? `${taskNo(task.no)} ${task.title}` : undefined}
            className={ctrl}
          >
            <option value="" disabled>
              할 일 고르기
            </option>
            {tasks.map((t) => (
              <option key={t.id} value={t.id}>
                {taskNo(t.no)} {t.title}
              </option>
            ))}
          </select>
        </Cell>
        <Cell label="메모 (선택)" className="col-span-2 lg:col-span-1">
          <input value={v.note} maxLength={200} placeholder="메모 (선택)" title={v.note.length > 30 ? v.note : undefined} onChange={(e) => set({ note: e.target.value })} className={ctrl} />
        </Cell>
        <div className="col-span-2 flex items-center justify-end gap-2 lg:col-span-1">
          <SaveButton isNew={!l} pending={pending} disabled={!dirty || !v.task_id || !v.member} />
          {l && onDelete && (
            <button type="button" onClick={() => onDelete(l)} className={`btn-ghost text-danger ${tall}`}>
              삭제
            </button>
          )}
        </div>
        <RowMessage msg={msg} />
      </form>
    </li>
  );
}

export function LogsTable({ slug, logs, tasks, people }: { slug: string; logs: AdminLog[]; tasks: AdminTask[]; people: PersonOption[] }) {
  const [target, setTarget] = useState<DeleteTarget>(null);
  const [notice, setNotice] = useState("");
  const name = (id: string) => people.find((p) => p.id === id)?.label ?? id;

  return (
    <>
      <Notice text={notice} onClose={() => setNotice("")} />
      {tasks.length === 0 ? (
        <div className="flex flex-col items-center gap-3 px-3 py-8 text-center text-[13px] text-text-2 break-keep">
          <p>기록을 남길 할 일이 아직 없어요. 할 일을 먼저 추가해 주세요.</p>
          <Link href={manageHref(slug, "tasks")} className="btn-ghost h-11 min-h-11 sm:h-10 sm:min-h-10">
            할 일 탭으로
          </Link>
        </div>
      ) : (
        <>
          <Head cols={["날짜", "기록한 사람", "할 일", "메모", "동작"]} grid={LOG_GRID} />
          <ul aria-label="작업 기록 목록">
            <LogRow slug={slug} tasks={tasks} people={people} />
            {logs.map((l) => (
              <LogRow
                key={l.id}
                slug={slug}
                l={l}
                tasks={tasks}
                people={people}
                onDelete={(log) =>
                  setTarget({
                    title: "작업 기록 삭제",
                    action: "기록 삭제",
                    body: (
                      <>
                        <strong className="font-semibold">{name(log.member)}</strong> 님의 {log.when} 기록을 삭제할까요?
                        <span className="mt-1.5 block text-[13px] text-text-2">{log.note || "메모 없음"} · 되돌릴 수 없어요.</span>
                      </>
                    ),
                    run: () => adminDeleteLog(slug, log.id),
                    onDone: () => setNotice(`${name(log.member)} 님의 ${log.when} 기록을 삭제했어요.`),
                  })
                }
              />
            ))}
          </ul>
          {logs.length === 0 && (
            <p className="px-3 py-8 text-center text-[13px] text-text-2 break-keep">
              아직 작업 기록이 없어요. 팀원이 대시보드나 Claude 로 기록하면 여기에 모여요.
            </p>
          )}
        </>
      )}
      <ConfirmDelete target={target} onClose={() => setTarget(null)} />
    </>
  );
}
