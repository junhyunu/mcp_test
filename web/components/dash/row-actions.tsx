"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import type { Task, WorkLog } from "@/lib/data";
import { deleteLog, deleteTask, updateLog, updateTask } from "@/app/p/[slug]/actions";
import { ConfirmButton } from "@/components/confirm-button";
import { Dialog, DialogShell } from "@/components/dash/dialog";
import { RequiredLegend, RequiredMark } from "@/components/field-label";

/*
 * 행 끝의 수정 · 삭제 아이콘.
 * 평소엔 숨기고, 행에 마우스를 올리거나(group/row) 키보드로 행 안에 들어오면 보인다.
 * 마우스가 없는 기기(터치)에서는 항상 보인다.
 */
const REVEAL =
  "opacity-0 transition-opacity duration-150 group-hover/row:opacity-100 group-focus-within/row:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100";
// 보이는 칸(FACE)은 28px, 누르는 자리(버튼)는 40px(휴대폰 44px). 위아래로 겹쳐 둬서 줄 높이는 늘리지 않는다 (FilledSelect tight 와 같은 방식)
const ICON_BTN = `group/icon -my-2 inline-flex size-11 shrink-0 items-center justify-center text-text-2 focus-visible:outline-none! sm:-my-1.5 sm:size-10 ${REVEAL}`;
const FACE =
  "inline-flex size-7 items-center justify-center rounded group-hover/icon:bg-fill group-focus-visible/icon:outline-2 group-focus-visible/icon:outline-offset-1 group-focus-visible/icon:outline-accent";

function Face({ children }: { children: React.ReactNode }) {
  return <span className={FACE}>{children}</span>;
}

function PencilIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
      <path d="M10.8 2.7a1.6 1.6 0 0 1 2.3 2.3L5.6 12.5l-3.1.8.8-3.1 7.5-7.5Z" />
      <path d="M9.6 3.9l2.3 2.3" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.5 4h11M6.5 4V2.75h3V4M4 4l.7 9.25h6.6L12 4M6.75 6.75v4M9.25 6.75v4" />
    </svg>
  );
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[12px] font-medium text-text-2">
        {label}
        {required && <RequiredMark />}
      </span>
      {children}
    </label>
  );
}

function SaveRow({ pending, error, close }: { pending: boolean; error?: string; close: () => void }) {
  return (
    <>
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={close} className="btn-ghost text-text-2">
          취소
        </button>
        <button disabled={pending} className="btn-primary">
          {pending ? "저장 중" : "변경 사항 저장"}
        </button>
      </div>
    </>
  );
}

// ---------- 할 일 ----------

function EditTaskForm({ slug, task, close }: { slug: string; task: Task; close: () => void }) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        startTransition(async () => {
          setError(undefined);
          const res = await updateTask(slug, task.id, { title: String(f.get("title") ?? ""), due_date: String(f.get("due_date") ?? "") || null });
          if (res?.error) setError(res.error);
          else close();
        });
      }}
    >
      <RequiredLegend />
      <Field label="제목" required>
        <input name="title" required maxLength={100} defaultValue={task.title} className="input" />
      </Field>
      <Field label="마감일 (선택)">
        <input name="due_date" type="date" defaultValue={task.due_date ?? ""} className="input num" />
      </Field>
      <SaveRow pending={pending} error={error} close={close} />
    </form>
  );
}

function taskDeleteMessage(taskLogs: WorkLog[], me: string) {
  if (taskLogs.some((l) => l.member !== me)) {
    return "다른 팀원의 작업 기록이 붙은 할 일이라 관리자만 지울 수 있습니다. 그래도 시도할까요?";
  }
  return taskLogs.length > 0 ? `이 할 일을 지울까요? 작업 기록 ${taskLogs.length}개도 함께 지워집니다.` : "이 할 일을 지울까요?";
}

/** 할 일 지우기 확인 문구 (이 할 일에 붙은 작업 기록 기준) */
function taskDeleteText(task: Task, logs: WorkLog[], me: string) {
  return taskDeleteMessage(logs.filter((l) => l.task_id === task.id), me);
}

const EDIT_TITLE = "할 일 수정";

export function TaskRowActions({ slug, task, logs, me }: { slug: string; task: Task; logs: WorkLog[]; me: string }) {
  return (
    <span className="flex shrink-0 items-start">
      <Dialog title={EDIT_TITLE} trigger={<Face><PencilIcon /></Face>} triggerLabel={`${task.title} 수정`} triggerClassName={`${ICON_BTN} hover:text-text`}>
        {(close) => <EditTaskForm slug={slug} task={task} close={close} />}
      </Dialog>
      <ConfirmButton
        message={taskDeleteText(task, logs, me)}
        onConfirm={() => deleteTask(slug, task.id)}
        label={`${task.title} 삭제`}
        className={`${ICON_BTN} hover:text-danger`}
      >
        <Face>
          <TrashIcon />
        </Face>
      </ConfirmButton>
    </span>
  );
}

function EllipsisIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" width="16" height="16" fill="currentColor">
      <circle cx="3.25" cy="8" r="1.35" />
      <circle cx="8" cy="8" r="1.35" />
      <circle cx="12.75" cy="8" r="1.35" />
    </svg>
  );
}

const MENU_ITEM =
  "flex min-h-11 w-full cursor-pointer select-none items-center gap-2.5 rounded px-3 text-left text-[15px] leading-5 hover:bg-panel-hover focus-visible:bg-panel-hover focus-visible:outline-none! focus-visible:shadow-[inset_0_0_0_1.5px_var(--accent)] sm:min-h-10 sm:text-[14px]";

/*
 * 팀 할 일 행 끝의 ⋯ 메뉴 (수정 · 삭제). 늘 보이되 옅게(text-3), 행에 올리거나 행 안에 포커스가 있으면 text-2.
 * 누르는 자리는 40px(휴대폰 44px), 보이는 칸은 32px. 위아래로 겹쳐 둬서 줄 높이는 늘리지 않는다.
 * 수정 창 · 지우기 확인은 TaskRowActions 와 같은 것(EditTaskForm · taskDeleteText · deleteTask)을 쓴다.
 *
 * 접근성: 메뉴 버튼(aria-haspopup="menu") → role="menu" → role="menuitem".
 * 키보드: Enter · Space · ↓ 로 열면 첫 줄, ↑ 로 열면 마지막 줄에 포커스. 안에서 ↑↓(끝에서 돌아감) · Home · End,
 * Esc 는 닫고 버튼으로, Tab 은 닫고 버튼 다음 칸으로. 바깥 누르기 · 바깥 스크롤 · 화면 크기 변경이면 닫는다.
 * 표의 넘침 영역에 잘리지 않게 목록은 body 로 옮겨(portal) 화면 기준(fixed)으로 띄운다:
 * 보이는 칸의 오른쪽 끝에 맞추고, 아래가 모자라면 위로 연다. 창을 닫으면 포커스는 ⋯ 버튼으로 돌아온다.
 */
export function TaskRowMenu({ slug, task, logs, me }: { slug: string; task: Task; logs: WorkLog[]; me: string }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const button = useRef<HTMLButtonElement>(null);
  const face = useRef<HTMLSpanElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const focusAt = useRef<"first" | "last">("first");

  const items = () => Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);

  const openMenu = (at: "first" | "last") => {
    focusAt.current = at;
    setPos(null);
    setOpen(true);
  };
  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) button.current?.focus();
  }, []);

  // 자리 잡기: 숨긴 채 그려 크기를 잰 뒤, 보이는 칸의 오른쪽 끝에 맞춰 아래(모자라면 위)에 둔다
  useLayoutEffect(() => {
    if (!open || pos) return;
    const r = (face.current ?? button.current)?.getBoundingClientRect();
    const m = menu.current;
    if (!r || !m) return;
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const w = m.offsetWidth;
    const h = m.offsetHeight;
    const left = Math.max(8, Math.min(r.right - w, vw - 8 - w));
    const up = vh - r.bottom < h + 12 && r.top > vh - r.bottom;
    setPos({ top: up ? Math.max(8, r.top - 4 - h) : r.bottom + 4, left, up });
  }, [open, pos]);

  // 열리면 첫(↑ 로 열었으면 마지막) 줄에 포커스
  useEffect(() => {
    if (!open || !pos) return;
    const list = items();
    (focusAt.current === "last" ? list[list.length - 1] : list[0])?.focus({ preventScroll: true });
  }, [open, pos]);

  // 바깥 누르기 · 화면 크기 변경 · 바깥 스크롤이면 닫는다
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (menu.current?.contains(e.target as Node) || button.current?.contains(e.target as Node)) return;
      const inside = menu.current?.contains(document.activeElement);
      setOpen(false);
      if (inside) {
        setTimeout(() => {
          if (!document.activeElement || document.activeElement === document.body) button.current?.focus();
        });
      }
    };
    const onScroll = (e: Event) => {
      if (menu.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    const onResize = () => setOpen(false);
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

  const edit = () => {
    close(true); // 창이 닫힐 때 브라우저가 이 버튼으로 포커스를 돌려준다
    setEditing(true);
  };
  const closeEdit = useCallback(() => {
    setEditing(false);
    button.current?.focus();
  }, []);

  const remove = () => {
    close(true);
    const message = taskDeleteText(task, logs, me);
    // 메뉴가 화면에서 사라진 뒤에 확인 창을 띄운다. 확인 창이 닫히면 포커스는 ⋯ 버튼에 남는다
    requestAnimationFrame(() =>
      setTimeout(() => {
        if (!window.confirm(message)) return;
        setError(undefined);
        startTransition(async () => {
          const res = await deleteTask(slug, task.id);
          if (res?.error) setError(res.error);
        });
      }),
    );
  };

  const onButtonKey = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (open) close(false);
      else openMenu("first");
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) openMenu("last");
    }
  };

  const onMenuKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const list = items();
    const at = list.indexOf(document.activeElement as HTMLElement);
    const go = (i: number) => list[(i + list.length) % list.length]?.focus({ preventScroll: true });
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        go(at + 1);
        return;
      case "ArrowUp":
        e.preventDefault();
        go(at < 0 ? list.length - 1 : at - 1);
        return;
      case "Home":
        e.preventDefault();
        go(0);
        return;
      case "End":
        e.preventDefault();
        go(list.length - 1);
        return;
      case "Escape":
        e.preventDefault();
        close(true);
        return;
      case "Tab":
        // 버튼으로 먼저 돌려 두면 Tab 은 버튼 다음 칸으로(Shift+Tab 은 앞 칸으로) 간다
        button.current?.focus();
        setOpen(false);
        return;
    }
  };

  const label = `할 일 메뉴: ${task.title}`;

  return (
    <span className="inline-flex flex-col items-end">
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-busy={pending || undefined}
        disabled={pending}
        onClick={() => (open ? close(false) : openMenu("first"))}
        onKeyDown={onButtonKey}
        className={`group/menu -my-2 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center transition-colors duration-150 ease-out focus-visible:outline-none! disabled:cursor-default disabled:opacity-50 sm:-my-1.5 sm:size-10 ${
          open ? "text-text" : "text-text-3 group-focus-within/row:text-text-2 group-hover/row:text-text-2 hover:text-text!"
        }`}
      >
        <span
          ref={face}
          className={`inline-flex size-8 items-center justify-center rounded-md transition-colors duration-150 ease-out group-focus-visible/menu:outline-2 group-focus-visible/menu:outline-offset-1 group-focus-visible/menu:outline-accent ${
            open ? "bg-fill-2" : "group-hover/menu:bg-fill"
          }`}
        >
          <EllipsisIcon />
        </span>
      </button>
      {error && (
        <span role="alert" className="mt-1 max-w-56 text-right text-[12px] text-danger">
          {error}
        </span>
      )}

      {open &&
        createPortal(
          <div
            ref={menu}
            role="menu"
            aria-label={label}
            onKeyDown={onMenuKey}
            data-up={pos?.up || undefined}
            style={pos ? { top: pos.top, left: pos.left } : { top: 0, left: 0, visibility: "hidden" }}
            className={`${pos ? "menu-in-end" : ""} fixed z-40 w-max min-w-40 overflow-hidden rounded-lg bg-panel p-1 text-left shadow-[0_0_0_1px_var(--panel-line),0_16px_40px_-8px_rgba(0,0,0,0.28)]`}
          >
            <button type="button" role="menuitem" tabIndex={-1} onClick={edit} className={`${MENU_ITEM} text-text`}>
              <span className="text-text-2">
                <PencilIcon />
              </span>
              수정
            </button>
            <button type="button" role="menuitem" tabIndex={-1} onClick={remove} className={`${MENU_ITEM} text-danger`}>
              <TrashIcon />
              삭제
            </button>
          </div>,
          document.body,
        )}

      <DialogShell open={editing} onClose={closeEdit} title={EDIT_TITLE}>
        <EditTaskForm slug={slug} task={task} close={closeEdit} />
      </DialogShell>
    </span>
  );
}

// ---------- 작업 기록 ----------

function EditLogForm({ slug, log, close }: { slug: string; log: WorkLog; close: () => void }) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        startTransition(async () => {
          setError(undefined);
          const res = await updateLog(slug, log.id, { note: String(f.get("note") ?? "") });
          if (res?.error) setError(res.error);
          else close();
        });
      }}
    >
      <Field label="메모 (선택)">
        <input name="note" maxLength={200} defaultValue={log.note ?? ""} className="input" />
      </Field>
      <SaveRow pending={pending} error={error} close={close} />
    </form>
  );
}

export function LogRowActions({ slug, log }: { slug: string; log: WorkLog }) {
  return (
    <span className="flex shrink-0 items-start">
      <Dialog title="작업 기록 수정" trigger={<Face><PencilIcon /></Face>} triggerLabel="작업 기록 수정" triggerClassName={`${ICON_BTN} hover:text-text`}>
        {(close) => <EditLogForm slug={slug} log={log} close={close} />}
      </Dialog>
      <ConfirmButton message="이 작업 기록을 지울까요?" onConfirm={() => deleteLog(slug, log.id)} label="작업 기록 삭제" className={`${ICON_BTN} hover:text-danger`}>
        <Face>
          <TrashIcon />
        </Face>
      </ConfirmButton>
    </span>
  );
}
