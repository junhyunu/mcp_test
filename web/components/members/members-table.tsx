"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useTransition } from "react";
import { DialogShell } from "@/components/dash/dialog";
import { RemoveMemberDialog } from "@/components/members/remove-member-dialog";
import { InviteButton } from "@/components/members/invite-dialog";
import { setMemberAdmin, setMemberRole } from "@/app/p/[slug]/members/actions";
import { ROLE_LIST } from "@/lib/ui";

/** 표 한 줄 (날짜 문구는 서버에서 계산해 넘긴다) */
export type MemberRow = {
  id: string;
  name: string;
  role: string;
  isAdmin: boolean;
  isMe: boolean;
  /** "11월 17일" */
  joined: string;
  /** "2시간 전" · 기록이 없으면 null */
  lastLog: string | null;
  left: boolean;
  removed: boolean;
};

type Notice = { tone: "ok" | "error"; text: string } | null;

const LAST_ADMIN = "마지막 관리자예요. 다른 팀원을 먼저 관리자로 지정해 주세요.";
const SELF_REMOVE = "나는 내보낼 수 없어요. 프로젝트 설정에서 나갈 수 있어요.";

export function MembersTable({
  slug,
  members,
  formerMembers,
  viewerIsAdmin,
}: {
  slug: string;
  members: MemberRow[];
  formerMembers: MemberRow[];
  viewerIsAdmin: boolean;
}) {
  const [notice, setNotice] = useState<Notice>(null);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const [roleOf, setRoleOf] = useState<MemberRow | null>(null);
  const [stepDown, setStepDown] = useState<MemberRow | null>(null);
  const [, startTransition] = useTransition();
  const adminCount = members.filter((m) => m.isAdmin).length;
  const alone = members.length <= 1;

  const run = useCallback((fn: () => Promise<{ ok?: string; error?: string } | undefined>, okText: (ok: string) => string) => {
    setNotice(null);
    startTransition(async () => {
      const r = await fn();
      if (r?.error) setNotice({ tone: "error", text: r.error });
      else if (r?.ok) setNotice({ tone: "ok", text: okText(r.ok) });
    });
  }, []);

  const toggleAdmin = (m: MemberRow) => {
    if (m.isMe && m.isAdmin) {
      setStepDown(m); // 나를 내려놓는 것만 한 번 더 묻는다 (스스로 되돌릴 수 없다)
      return;
    }
    run(
      () => setMemberAdmin(slug, m.id, !m.isAdmin),
      () => (m.isAdmin ? `${m.name} 님을 관리자에서 내렸어요.` : `${m.name} 님을 관리자로 지정했어요.`),
    );
  };

  return (
    <>
      <section aria-labelledby="members-title" className="panel mt-4">
        <div className="flex min-h-10 items-center justify-between gap-3 bg-panel-head px-3">
          <h2 id="members-title" className="label">
            지금 팀원
          </h2>
          <span className="text-[12px] text-text-2">
            관리자 <span className="num">{adminCount}</span>
          </span>
        </div>

        {/* 결과 알림: 화면 읽기 프로그램에도 읽힌다 */}
        <div role="status" aria-live="polite" className={notice ? "" : "sr-only"}>
          {notice && (
            <p
              className={`flex items-start gap-2 border-b border-line-2 px-3 py-2.5 text-[13px] break-keep ${
                notice.tone === "error" ? "text-danger" : "text-text"
              }`}
            >
              {notice.tone === "ok" ? (
                <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" className="mt-0.5 shrink-0 text-st-done">
                  <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : (
                <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" className="mt-0.5 shrink-0">
                  <circle cx="8" cy="8" r="6.2" />
                  <path d="M8 4.8v3.6M8 10.9v.1" strokeLinecap="round" />
                </svg>
              )}
              <span className="min-w-0 flex-1">{notice.text}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="알림 닫기"
                className="-my-2 -mr-2 grid size-11 shrink-0 place-items-center rounded text-text-2 hover:bg-panel-hover sm:size-10"
              >
                <svg aria-hidden viewBox="0 0 12 12" width="10" height="10" stroke="currentColor" strokeWidth="1.6">
                  <path d="M2 2l8 8M10 2l-8 8" strokeLinecap="round" />
                </svg>
              </button>
            </p>
          )}
        </div>

        <table className="w-full table-fixed border-collapse text-left">
          <caption className="sr-only">팀원 목록</caption>
          <thead>
            <tr className="border-b border-panel-line text-[12px] font-medium text-text-2">
              <th scope="col" className="h-9 px-3 font-medium">이름</th>
              <th scope="col" className="hidden w-[22%] px-3 font-medium md:table-cell">깃허브 아이디</th>
              <th scope="col" className="hidden w-[11%] px-3 font-medium md:table-cell">직군</th>
              <th scope="col" className="hidden w-[13%] px-3 font-medium lg:table-cell">들어온 날</th>
              <th scope="col" className="w-[96px] px-3 text-right font-medium sm:w-[13%] sm:text-left">마지막 기록</th>
              {viewerIsAdmin && (
                <th scope="col" className="w-14 px-1">
                  <span className="sr-only">관리</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id} className="row-hover border-b border-line-3 last:border-b-0">
                <th scope="row" className="min-w-0 px-3 py-2 text-left font-normal">
                  <NameCell m={m} />
                </th>
                <td className="hidden truncate px-3 text-[13px] text-text-2 md:table-cell" title={m.id}>
                  <span dir="ltr" className="num">{m.id}</span>
                </td>
                <td className="hidden px-3 text-[13px] md:table-cell">{m.role}</td>
                <td className="hidden px-3 text-[13px] text-text-2 lg:table-cell">{m.joined}</td>
                <td className="truncate px-3 text-right text-[13px] sm:text-left">
                  {m.lastLog ? <span className="text-text">{m.lastLog}</span> : <span className="text-text-3">기록 없음</span>}
                </td>
                {viewerIsAdmin && (
                  <td className="px-1 text-right">
                    <RowMenu
                      member={m}
                      lastAdmin={m.isAdmin && adminCount <= 1}
                      onToggleAdmin={() => toggleAdmin(m)}
                      onChangeRole={() => setRoleOf(m)}
                      onRemove={() => setRemoving({ id: m.id, name: m.name })}
                    />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>

        {alone && (
          <div className="flex flex-col items-start gap-3 border-t border-line-2 px-3 py-4 break-keep sm:flex-row sm:items-center">
            <p className="min-w-0 flex-1 text-[13px] text-text-2">
              {viewerIsAdmin
                ? "아직 나 혼자예요. 링크나 아이디 · 이메일로 팀원을 초대해 보세요."
                : "아직 나 혼자예요. 관리자에게 팀원 초대를 부탁해 보세요."}
            </p>
            {viewerIsAdmin && <InviteButton className="btn-ghost h-11 min-h-11 sm:h-10 sm:min-h-10">팀원 초대하기</InviteButton>}
          </div>
        )}

        {formerMembers.length > 0 && <FormerMembers rows={formerMembers} />}
      </section>

      {viewerIsAdmin && (
        <>
          <RemoveMemberDialog
            slug={slug}
            member={removing}
            onClose={() => setRemoving(null)}
            onDone={(text) => {
              setRemoving(null);
              setNotice({ tone: "ok", text });
            }}
          />
          <RoleDialog
            slug={slug}
            member={roleOf}
            onClose={() => setRoleOf(null)}
            onDone={(text) => {
              setRoleOf(null);
              setNotice({ tone: "ok", text });
            }}
          />
          <StepDownDialog
            slug={slug}
            member={stepDown}
            onClose={() => setStepDown(null)}
            onDone={(text) => {
              setStepDown(null);
              setNotice({ tone: "ok", text });
            }}
          />
        </>
      )}
    </>
  );
}

/** 이름 첫 글자 (상단 바 이름 메뉴와 같은 중립 색: 직군 색 위 흰 글자는 대비가 모자란다) */
function Avatar({ m }: { m: Pick<MemberRow, "name"> }) {
  return (
    <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-fill-2 text-[12px] font-semibold text-text">
      {Array.from(m.name.trim())[0] ?? "?"}
    </span>
  );
}

function Tag({ children, tone = "plain" }: { children: React.ReactNode; tone?: "plain" | "accent" }) {
  return (
    <span
      className={`inline-flex h-[18px] shrink-0 items-center rounded-[3px] px-[5px] text-[11px] font-semibold shadow-[inset_0_0_0_1px_var(--panel-line)] ${
        tone === "accent" ? "text-accent" : "text-text-2"
      }`}
    >
      {children}
    </span>
  );
}

function NameCell({ m }: { m: MemberRow }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <Avatar m={m} />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex min-w-0 items-center gap-1.5">
          <span dir="auto" title={m.name} className="min-w-0 truncate text-[14px] font-medium">
            {m.name}
          </span>
          {m.isMe && <Tag>나</Tag>}
          {m.isAdmin && <Tag tone="accent">관리자</Tag>}
          {m.removed && <Tag>내보냄</Tag>}
          {m.left && !m.removed && <Tag>나감</Tag>}
        </div>
        {/* 좁은 화면: 아이디 · 직군을 이름 아래에 */}
        <span className="truncate text-[12px] text-text-2 md:hidden" title={m.id}>
          <span dir="ltr" className="num">{m.id}</span> · {m.role}
        </span>
      </div>
    </div>
  );
}

/** 나간 사람: 접힌 구역 */
function FormerMembers({ rows }: { rows: MemberRow[] }) {
  return (
    <details className="group border-t border-line-2">
      <summary className="flex h-11 cursor-pointer list-none items-center gap-1.5 px-3 text-[13px] font-medium text-text-2 hover:bg-panel-hover hover:text-text sm:h-10 [&::-webkit-details-marker]:hidden">
        <svg aria-hidden viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.8" className="shrink-0 transition-transform duration-150 group-open:rotate-90">
          <path d="M6 3.5l4.5 4.5L6 12.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        나간 사람 <span className="num">{rows.length}</span>
      </summary>
      <ul className="border-t border-line-3">
        {rows.map((m) => (
          <li key={m.id} className="row-line flex min-h-12 items-center gap-3 px-3 py-2 opacity-90 [--inset:48px]">
            <div className="min-w-0 flex-1">
              <NameCell m={m} />
            </div>
            <span className="hidden w-[22%] truncate text-[13px] text-text-2 md:block" title={m.id}>
              <span dir="ltr" className="num">{m.id}</span>
            </span>
            <span className="hidden w-[11%] text-[13px] text-text-2 md:block">{m.role}</span>
            <span className="w-[96px] shrink-0 truncate text-right text-[12px] text-text-2 sm:w-[13%] sm:text-left">
              {m.lastLog ?? "기록 없음"}
            </span>
          </li>
        ))}
      </ul>
      <p className="border-t border-line-3 px-3 py-2.5 text-[12px] text-text-2 break-keep">
        스스로 나간 사람은 초대 링크로 다시 들어올 수 있어요. 내보낸 사람은 아이디 · 이메일로 다시 초대해야 해요.
      </p>
    </details>
  );
}

/**
 * 줄의 ⋯ 메뉴. 키보드: Enter · Space · ↓ 로 열면 첫 항목, ↑ 로 열면 마지막 항목.
 * ↑↓ 로 옮기고(끝에서 돌아감) Home · End, Esc 는 닫고 ⋯ 로 돌아감, Tab 은 닫기.
 * 쓸 수 없는 항목도 포커스는 받고(aria-disabled) 이유를 그 아래 적는다.
 * 패널이 넘치는 부분을 잘라 내므로 메뉴는 화면 기준(fixed)으로 띄운다.
 */
function RowMenu({
  member,
  lastAdmin,
  onToggleAdmin,
  onChangeRole,
  onRemove,
}: {
  member: MemberRow;
  lastAdmin: boolean;
  onToggleAdmin: () => void;
  onChangeRole: () => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; right: number; up: boolean } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const focusOnOpen = useRef<"first" | "last">("first");
  const id = useId();

  const items = () => Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);

  const place = useCallback(() => {
    const r = button.current?.getBoundingClientRect();
    if (!r) return;
    const up = window.innerHeight - r.bottom < 240 && r.top > 240;
    setPos({ top: up ? r.top - 4 : r.bottom + 4, right: Math.max(8, window.innerWidth - r.right), up });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    place();
  }, [open, place]);

  useEffect(() => {
    if (!open || !pos) return;
    const all = items();
    (focusOnOpen.current === "last" ? all[all.length - 1] : all[0])?.focus();
  }, [open, pos]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (menu.current?.contains(e.target as Node) || button.current?.contains(e.target as Node)) return;
      const inside = menu.current?.contains(document.activeElement);
      setOpen(false);
      if (inside) button.current?.focus();
    };
    const onMove = () => setOpen(false);
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open]);

  const openWith = (where: "first" | "last") => {
    focusOnOpen.current = where;
    setPos(null);
    setOpen(true);
  };
  const close = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) button.current?.focus();
  };

  const onButtonKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (open) close(false);
      else openWith("first");
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      openWith("last");
    }
  };

  const onMenuKey = (e: React.KeyboardEvent) => {
    const all = items();
    const at = all.indexOf(document.activeElement as HTMLElement);
    const go = (i: number) => all[(i + all.length) % all.length]?.focus();
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        go(at + 1);
        break;
      case "ArrowUp":
        e.preventDefault();
        go(at < 0 ? all.length - 1 : at - 1);
        break;
      case "Home":
        e.preventDefault();
        go(0);
        break;
      case "End":
        e.preventDefault();
        go(all.length - 1);
        break;
      case "Escape":
        e.preventDefault();
        close(true);
        break;
      case "Tab":
        setOpen(false);
        break;
    }
  };

  // 고른 뒤: 메뉴를 닫고 ⋯ 로 포커스를 돌린 다음 실행 (창이 열리면 창이 닫힐 때 ⋯ 로 돌아온다)
  const pick = (what: "admin" | "role" | "remove") => {
    close(true);
    if (what === "admin") onToggleAdmin();
    else if (what === "role") onChangeRole();
    else onRemove();
  };

  const adminLabel = member.isAdmin ? (member.isMe ? "관리자 내려놓기" : "관리자에서 내리기") : "관리자로 지정";
  const adminReason = member.isAdmin && lastAdmin ? LAST_ADMIN : undefined;
  const removeReason = member.isMe ? SELF_REMOVE : lastAdmin ? LAST_ADMIN : undefined;

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={`${member.name} 관리 메뉴`}
        onClick={() => (open ? close(false) : openWith("first"))}
        onKeyDown={onButtonKey}
        className={`inline-grid size-11 place-items-center rounded text-text-2 hover:bg-fill hover:text-text sm:size-10 ${open ? "bg-fill text-text" : ""}`}
      >
        <svg aria-hidden viewBox="0 0 16 16" width="16" height="16" fill="currentColor">
          <circle cx="3.5" cy="8" r="1.3" />
          <circle cx="8" cy="8" r="1.3" />
          <circle cx="12.5" cy="8" r="1.3" />
        </svg>
      </button>
      {open && (
        <div
          ref={menu}
          id={id}
          role="menu"
          aria-label={`${member.name} 관리`}
          onKeyDown={onMenuKey}
          style={pos ? { top: pos.top, right: pos.right, transform: pos.up ? "translateY(-100%)" : undefined } : { visibility: "hidden" }}
          className="menu-in fixed z-40 w-[min(272px,calc(100vw-16px))] rounded-lg bg-panel p-1 text-left shadow-[0_0_0_1px_var(--panel-line),0_16px_40px_-8px_rgba(0,0,0,0.28)]"
        >
          <MenuItem onSelect={() => pick("admin")} reason={adminReason}>
            {adminLabel}
          </MenuItem>
          {!member.isMe && <MenuItem onSelect={() => pick("role")}>직군 바꾸기</MenuItem>}
          <div role="separator" className="mx-1 my-1 h-px bg-line-2" />
          <MenuItem onSelect={() => pick("remove")} reason={removeReason} danger>
            내보내기
          </MenuItem>
        </div>
      )}
    </>
  );
}

function MenuItem({
  children,
  onSelect,
  reason,
  danger = false,
}: {
  children: React.ReactNode;
  onSelect: () => void;
  /** 있으면 쓸 수 없는 항목: 이유를 아래에 적고 title 에도 둔다 */
  reason?: string;
  danger?: boolean;
}) {
  const disabled = reason !== undefined;
  const reasonId = useId();
  return (
    <div
      role="menuitem"
      tabIndex={-1}
      aria-disabled={disabled || undefined}
      aria-describedby={disabled ? reasonId : undefined}
      title={reason}
      onClick={() => !disabled && onSelect()}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          if (!disabled) onSelect();
        }
      }}
      className={`flex min-h-11 w-full flex-col justify-center rounded px-2.5 py-1.5 text-[14px] outline-none sm:min-h-10 focus-visible:shadow-[inset_0_0_0_1.5px_var(--accent)] focus-visible:outline-none! ${
        disabled
          ? "cursor-default text-text-3"
          : `cursor-pointer hover:bg-panel-hover focus-visible:bg-panel-hover ${danger ? "text-danger" : "text-text"}`
      }`}
    >
      <span className="flex items-center gap-1.5">
        {disabled && (
          <svg aria-hidden viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.6" className="shrink-0">
            <rect x="3.5" y="7" width="9" height="6.5" rx="1.2" />
            <path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7" />
          </svg>
        )}
        {children}
      </span>
      {disabled && (
        <span id={reasonId} className="mt-0.5 text-[12px] leading-4 text-text-2 break-keep">
          {reason}
        </span>
      )}
    </div>
  );
}

/** 남의 직군 바꾸기 (관리자) */
function RoleDialog({
  slug,
  member,
  onClose,
  onDone,
}: {
  slug: string;
  member: MemberRow | null;
  onClose: () => void;
  onDone: (text: string) => void;
}) {
  return (
    <DialogShell open={member !== null} onClose={onClose} title="직군 바꾸기">
      {member && <RoleBody key={member.id} slug={slug} member={member} onClose={onClose} onDone={onDone} />}
    </DialogShell>
  );
}

function RoleBody({ slug, member, onClose, onDone }: { slug: string; member: MemberRow; onClose: () => void; onDone: (text: string) => void }) {
  const [role, setRole] = useState(member.role);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const id = useId();
  const save = () => {
    setError("");
    startTransition(async () => {
      const r = await setMemberRole(slug, member.id, role);
      if (r?.error) setError(r.error);
      else onDone(`${member.name} 님의 ${r?.ok ?? "직군을 바꿨어요."}`);
    });
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="flex flex-col gap-3 break-keep"
    >
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-role`} className="text-[12px] font-medium text-text-2">
          <span dir="auto" className="inline-block max-w-[60%] truncate align-bottom">{member.name}</span> 님의 이 프로젝트 직군
        </label>
        <select id={`${id}-role`} value={role} onChange={(e) => setRole(e.target.value)} className="input h-11 sm:h-10">
          {ROLE_LIST.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <p className="text-[12px] leading-[18px] text-text-2">이 사람이 맡은 할 일의 직군도 함께 바뀌어요.</p>
      </div>
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="btn-ghost h-11 min-h-11 text-text-2 sm:h-10 sm:min-h-10">
          취소
        </button>
        <button disabled={pending || role === member.role} className="btn-primary h-11 min-h-11 sm:h-10 sm:min-h-10">
          {pending ? "바꾸는 중…" : "직군 바꾸기"}
        </button>
      </div>
    </form>
  );
}

/** 내가 관리자를 내려놓을 때만 묻는다 (다시 관리자가 되려면 다른 관리자가 지정해야 한다) */
function StepDownDialog({
  slug,
  member,
  onClose,
  onDone,
}: {
  slug: string;
  member: MemberRow | null;
  onClose: () => void;
  onDone: (text: string) => void;
}) {
  return (
    <DialogShell open={member !== null} onClose={onClose} title="관리자 내려놓기">
      {/* 열 때마다 새로 그려 지난번 오류가 남지 않게 */}
      {member && <StepDownBody key={member.id} slug={slug} member={member} onClose={onClose} onDone={onDone} />}
    </DialogShell>
  );
}

function StepDownBody({ slug, member, onClose, onDone }: { slug: string; member: MemberRow; onClose: () => void; onDone: (text: string) => void }) {
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex flex-col gap-4 break-keep">
      <p className="text-[14px]">관리자를 내려놓을까요? 다시 관리자가 되려면 다른 관리자가 지정해 줘야 해요.</p>
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" data-autofocus onClick={onClose} className="btn-ghost h-11 min-h-11 text-text-2 sm:h-10 sm:min-h-10">
          취소
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            setError("");
            startTransition(async () => {
              const r = await setMemberAdmin(slug, member.id, false);
              if (r?.error) setError(r.error);
              else onDone("관리자를 내려놓았어요.");
            });
          }}
          className="btn-ghost h-11 min-h-11 text-danger shadow-[inset_0_0_0_1px_var(--danger)] sm:h-10 sm:min-h-10"
        >
          {pending ? "내려놓는 중…" : "관리자 내려놓기"}
        </button>
      </div>
    </div>
  );
}
