"use client";

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, useTransition } from "react";
import { DialogShell } from "@/components/dash/dialog";
import { FieldLabel } from "@/components/field-label";
import { CopyButton } from "@/components/copy-button";
import { createInviteLink, inviteMember, revokeInviteLink } from "@/app/p/[slug]/members/actions";
import { expiryLabel, INVITEE_MAX, LINK_DAYS, normalizeInvitee, type LinkDays } from "@/lib/members";
import type { FormState } from "@/app/actions";

/** 지금 살아 있는 초대 링크 (관리자 화면에만 넘어온다) */
export type LiveLink = { url: string; expiresAt: string; uses: number };

type Tab = "link" | "direct";

/** 링크 상자가 어디에 그려졌는지 (같은 화면에 창 안 · 패널 두 벌이 있을 수 있다) */
export type LinkScope = "dialog" | "panel";

/**
 * 링크를 만들거나 폐기하면 화면이 다시 읽혀 상자가 통째로 바뀐다(만들기 ↔ 링크 상자).
 * 바뀐 쪽이 처음 그려질 때 포커스를 받을 수 있게, 누른 쪽이 어디로 넘길지 적어 둔다
 */
const focusHandoff: { current: { scope: LinkScope; to: "box" | "creator" } | null } = { current: null };
type Ctx = { openInvite: (tab?: Tab) => void };
const InviteContext = createContext<Ctx>({ openInvite: () => {} });

/**
 * 초대 창 하나를 화면 전체가 같이 쓴다 (머리의 [초대하기] · 링크 패널의 [링크 만들기]).
 * ?invite=1 로 들어오면 열린 채로 시작하고, 닫으면 주소에서 invite 를 지운다.
 */
export function InviteProvider({
  slug,
  link,
  now,
  defaultOpen,
  canInvite,
  children,
}: {
  slug: string;
  link: LiveLink | null;
  now: string;
  defaultOpen: boolean;
  /** 관리자만 참. 거짓이면 초대 창 자체를 그리지 않는다 */
  canInvite: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(canInvite && defaultOpen);
  const [tab, setTab] = useState<Tab>("link");
  // 창을 다시 열 때마다 폼을 새로 그린다 (이전 입력 · 안내가 남지 않게)
  const [round, setRound] = useState(0);

  const openInvite = useCallback((t: Tab = "link") => {
    setTab(t);
    setRound((r) => r + 1);
    setOpen(true);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    const url = new URL(window.location.href);
    if (url.searchParams.has("invite")) {
      url.searchParams.delete("invite");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    }
  }, []);

  return (
    <InviteContext.Provider value={{ openInvite }}>
      {children}
      {canInvite && (
        <DialogShell open={open} onClose={close} title="팀원 초대">
          <InviteTabs key={round} slug={slug} link={link} now={now} tab={tab} onTab={setTab} />
        </DialogShell>
      )}
    </InviteContext.Provider>
  );
}

export function InviteButton({
  tab,
  className = "btn-primary h-11 min-h-11 sm:h-10 sm:min-h-10",
  children,
}: {
  tab?: Tab;
  className?: string;
  children: React.ReactNode;
}) {
  const { openInvite } = useContext(InviteContext);
  return (
    <button type="button" aria-haspopup="dialog" onClick={() => openInvite(tab)} className={className}>
      {children}
    </button>
  );
}

const TABS: { key: Tab; label: string }[] = [
  { key: "link", label: "링크" },
  { key: "direct", label: "아이디 · 이메일" },
];

/**
 * 탭: ←/→ 로 옮기면 바로 그 탭이 열린다(자동 활성화), Home/End 로 처음 · 끝.
 * 탭 목록은 Tab 한 번으로 지나간다 (선택된 탭만 tabIndex 0).
 */
function InviteTabs({
  slug,
  link,
  now,
  tab,
  onTab,
}: {
  slug: string;
  link: LiveLink | null;
  now: string;
  tab: Tab;
  onTab: (t: Tab) => void;
}) {
  const base = useId();
  const refs = useRef<Record<Tab, HTMLButtonElement | null>>({ link: null, direct: null });

  const onKey = (e: React.KeyboardEvent) => {
    const i = TABS.findIndex((t) => t.key === tab);
    let next = -1;
    if (e.key === "ArrowRight") next = (i + 1) % TABS.length;
    else if (e.key === "ArrowLeft") next = (i - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = TABS.length - 1;
    if (next < 0) return;
    e.preventDefault();
    const k = TABS[next].key;
    onTab(k);
    refs.current[k]?.focus();
  };

  return (
    <div className="-mx-4 -mt-4 break-keep">
      <div role="tablist" aria-label="초대 방법" onKeyDown={onKey} className="flex gap-1 border-b border-panel-line px-3">
        {TABS.map((t) => {
          const selected = t.key === tab;
          return (
            <button
              key={t.key}
              ref={(el) => {
                refs.current[t.key] = el;
              }}
              type="button"
              role="tab"
              id={`${base}-tab-${t.key}`}
              aria-selected={selected}
              aria-controls={`${base}-panel-${t.key}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onTab(t.key)}
              className={`relative -mb-px inline-flex h-11 items-center px-2.5 text-[13px] font-semibold sm:h-10 ${
                selected
                  ? "text-text after:absolute after:inset-x-1.5 after:bottom-0 after:h-0.5 after:rounded-full after:bg-accent"
                  : "text-text-2 hover:text-text"
              } focus-visible:outline-offset-[-2px]`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {TABS.map((t) => (
        <div
          key={t.key}
          role="tabpanel"
          id={`${base}-panel-${t.key}`}
          aria-labelledby={`${base}-tab-${t.key}`}
          hidden={t.key !== tab}
          className="p-4"
        >
          {t.key === "link" ? <LinkTab slug={slug} link={link} now={now} /> : <DirectTab slug={slug} />}
        </div>
      ))}
    </div>
  );
}

function LinkTab({ slug, link, now }: { slug: string; link: LiveLink | null; now: string }) {
  return (
    <div className="flex flex-col gap-3">
      {link ? <LinkBox slug={slug} link={link} now={now} scope="dialog" /> : <LinkCreator slug={slug} scope="dialog" />}
      <p className="text-[12px] leading-[18px] text-text-2">이 링크를 가진 사람은 누구나 참여할 수 있어요. 필요 없어지면 폐기하세요.</p>
    </div>
  );
}

/** 링크 만들기: 기간(1일 · 7일 · 30일, 기본 7일) */
export function LinkCreator({ slug, scope, compact = false }: { slug: string; scope: LinkScope; compact?: boolean }) {
  const [days, setDays] = useState<LinkDays>(7);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const name = useId();
  const box = useRef<HTMLDivElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  // 누르는 동안 버튼이 꺼져 포커스가 빠지므로, 실패하면 다시 켜진 뒤 버튼으로 되돌린다
  const refocus = useRef(false);
  useEffect(() => {
    if (!pending && refocus.current) {
      refocus.current = false;
      createButton.current?.focus();
    }
  }, [pending]);

  // 링크를 폐기해서 이 자리로 바뀌었으면 고른 기간에 포커스
  useEffect(() => {
    const h = focusHandoff.current;
    if (h?.scope === scope && h.to === "creator") {
      focusHandoff.current = null;
      box.current?.querySelector<HTMLInputElement>("input:checked")?.focus();
    }
  }, [scope]);

  const create = () => {
    setError("");
    focusHandoff.current = { scope, to: "box" };
    startTransition(async () => {
      // 성공하면 화면이 다시 읽혀 이 자리가 링크 상자로 바뀌고, 새 주소 칸이 포커스를 받는다.
      // 실패하거나 요청이 끊기면(throw) 넘길 곳을 지워, 나중에 엉뚱한 상자가 포커스를 가져가지 않게 한다
      let failed: string | undefined;
      try {
        failed = (await createInviteLink(slug, days))?.error;
      } catch {
        failed = "링크를 만들지 못했어요. 잠시 뒤 다시 시도해 주세요.";
      }
      if (failed) {
        focusHandoff.current = null;
        setError(failed);
        refocus.current = true;
      }
    });
  };

  return (
    // aria-busy: 요청 중에는 창(DialogShell)이 Esc 로 닫히지 않는다
    <div ref={box} aria-busy={pending} className="flex flex-col gap-3">
      <fieldset className="flex flex-col gap-1.5" disabled={pending}>
        <legend className="mb-1.5 text-[12px] font-medium text-text-2">링크를 쓸 수 있는 기간</legend>
        <div className={`grid grid-cols-3 gap-1 rounded-md bg-fill p-1 ${compact ? "sm:w-72" : ""}`}>
          {LINK_DAYS.map((d) => (
            <label
              key={d}
              className="relative flex h-11 cursor-pointer items-center justify-center rounded text-[13px] font-medium text-text-2 has-[:checked]:bg-panel has-[:checked]:font-semibold has-[:checked]:text-text has-[:checked]:shadow-[0_0_0_1px_var(--panel-line)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent sm:h-10"
            >
              <input
                type="radio"
                name={name}
                value={d}
                checked={days === d}
                data-autofocus={days === d ? "" : undefined}
                onChange={() => setDays(d)}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
              <span className="num">{d}</span>일
            </label>
          ))}
        </div>
      </fieldset>
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
      <button ref={createButton} type="button" onClick={create} disabled={pending} className="btn-primary h-11 min-h-11 self-start sm:h-10 sm:min-h-10">
        {pending ? "만드는 중…" : "링크 만들기"}
      </button>
    </div>
  );
}

/**
 * 살아 있는 링크: 주소 + [복사] · 만료일 · 참여 수 · [폐기].
 * 폐기는 되돌릴 수 없으므로 그 자리에서 한 번 더 묻는다 (확인 버튼 "링크 폐기").
 */
export function LinkBox({ slug, link, now, scope }: { slug: string; link: LiveLink; now: string; scope: LinkScope }) {
  const input = useRef<HTMLInputElement>(null);
  const revokeButton = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);
  // 실패하면 버튼이 다시 켜진 뒤 "링크 폐기"로 포커스를 되돌린다
  const refocus = useRef(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const wasConfirming = useRef(false);
  const expiry = expiryLabel(link.expiresAt, new Date(now));
  const id = useId();

  // 링크를 막 만들어 이 자리로 바뀌었으면 새 주소 칸에 포커스
  useEffect(() => {
    const h = focusHandoff.current;
    if (h?.scope === scope && h.to === "box") {
      focusHandoff.current = null;
      input.current?.focus();
    }
  }, [scope]);

  useEffect(() => {
    if (confirming) cancelButton.current?.focus();
    else if (wasConfirming.current) revokeButton.current?.focus();
    wasConfirming.current = confirming;
  }, [confirming]);

  useEffect(() => {
    if (!pending && refocus.current) {
      refocus.current = false;
      confirmButton.current?.focus();
    }
  }, [pending]);

  const revoke = () => {
    setError("");
    focusHandoff.current = { scope, to: "creator" };
    startTransition(async () => {
      let failed: string | undefined;
      try {
        failed = (await revokeInviteLink(slug))?.error;
      } catch {
        failed = "링크를 폐기하지 못했어요. 잠시 뒤 다시 시도해 주세요.";
      }
      if (failed) {
        focusHandoff.current = null;
        setError(failed);
        refocus.current = true;
      } else setConfirming(false);
    });
  };

  return (
    <div aria-busy={pending} className="flex min-w-0 flex-col gap-2.5">
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
        <label htmlFor={`${id}-url`} className="sr-only">
          초대 링크 주소
        </label>
        <input
          ref={input}
          id={`${id}-url`}
          readOnly
          value={link.url}
          title={link.url}
          onClick={(e) => e.currentTarget.select()}
          className="input num h-11 min-w-0 flex-1 text-[13px] text-text-2 sm:h-10"
        />
        <CopyButton text={link.url} selectTarget={input} />
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="min-w-0 flex-1 text-[13px] text-text-2">
          <span className={expiry.soon ? "font-semibold text-st-doing" : ""}>
            {expiry.soon && (
              <svg aria-hidden viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" className="-mt-0.5 mr-1 inline-block">
                <circle cx="8" cy="8" r="6" />
                <path d="M8 5v3.2l2 1.3" strokeLinecap="round" />
              </svg>
            )}
            {expiry.text}
            {expiry.soon && <span className="sr-only"> (곧 만료돼요)</span>}
          </span>
          {" · "}
          <span className="whitespace-nowrap">
            <span className="num">{link.uses}</span>명 참여
          </span>
        </p>
        {!confirming && (
          <button
            ref={revokeButton}
            type="button"
            onClick={() => setConfirming(true)}
            className="btn-ghost h-11 min-h-11 text-danger sm:h-10 sm:min-h-10"
          >
            폐기
          </button>
        )}
      </div>

      {confirming && (
        <div
          role="group"
          aria-labelledby={`${id}-confirm`}
          // Esc 는 확인만 취소한다 (창 전체를 닫지 않는다). 안의 어느 버튼에 포커스가 있어도
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              if (!pending) setConfirming(false);
            }
          }}
          className="flex flex-col gap-2.5 rounded-md p-3 shadow-[inset_0_0_0_1px_var(--danger)] sm:flex-row sm:items-center"
        >
          <p id={`${id}-confirm`} className="min-w-0 flex-1 text-[13px]">
            이 링크를 폐기할까요? 링크를 받은 사람은 더 이상 참여할 수 없어요.
          </p>
          <div className="flex gap-2">
            <button
              ref={cancelButton}
              type="button"
              disabled={pending}
              onClick={() => setConfirming(false)}
              className="btn-ghost h-11 min-h-11 flex-1 text-text-2 sm:h-10 sm:min-h-10"
            >
              취소
            </button>
            <button
              ref={confirmButton}
              type="button"
              disabled={pending}
              onClick={revoke}
              className="btn-ghost h-11 min-h-11 flex-1 text-danger shadow-[inset_0_0_0_1px_var(--danger)] sm:h-10 sm:min-h-10"
            >
              {pending ? "폐기하는 중…" : "링크 폐기"}
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** 아이디 · 이메일 초대: 한 칸. 보낸 뒤 안내는 항상 같다 */
function DirectTab({ slug }: { slug: string }) {
  const [state, setState] = useState<FormState>(undefined);
  const [value, setValue] = useState("");
  const [pending, startTransition] = useTransition();
  const field = useRef<HTMLInputElement>(null);
  const id = useId();
  const fieldError = state?.error && state.field === "invitee";

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    // 모양이 틀리면 서버에 보내지 않고 칸 바로 아래에 알린다
    const check = normalizeInvitee(form.get("invitee"));
    if (check.error) {
      setState({ error: check.error, field: "invitee" });
      field.current?.focus();
      return;
    }
    startTransition(async () => {
      const r = await inviteMember(slug, undefined, form);
      setState(r);
      if (r?.ok) setValue("");
      field.current?.focus();
    });
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <FieldLabel htmlFor={`${id}-invitee`} required>
          깃허브 아이디 또는 이메일
        </FieldLabel>
        <input
          ref={field}
          id={`${id}-invitee`}
          name="invitee"
          required
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            if (state) setState(undefined);
          }}
          maxLength={INVITEE_MAX}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          inputMode="email"
          placeholder="honggildong 또는 minji@example.com"
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={`${id}-help${state?.error ? ` ${id}-err` : ""}`}
          className={`input h-11 min-w-0 text-[14px] sm:h-10 ${fieldError ? "shadow-[inset_0_0_0_1.5px_var(--danger)]!" : ""}`}
        />
        {state?.error && (
          <p id={`${id}-err`} role="alert" className="text-[13px] text-danger">
            {state.error}
          </p>
        )}
        <div id={`${id}-help`} className="flex flex-col gap-0.5 text-[12px] leading-[18px] text-text-2">
          <p>깃허브 아이디로 보내면 지금 그 아이디를 쓰는 dayLine 계정에 초대가 가요.</p>
          <p>아직 가입하지 않은 사람은 이메일이나 링크로 초대하세요.</p>
        </div>
      </div>

      <div className="flex justify-end">
        <button disabled={pending || !value.trim()} className="btn-primary h-11 min-h-11 max-sm:w-full sm:h-10 sm:min-h-10">
          {pending ? "보내는 중…" : "초대 보내기"}
        </button>
      </div>

      <p role="status" className={state?.ok ? "flex gap-2 rounded-md bg-fill px-3 py-2.5 text-[13px]" : "sr-only"}>
        {state?.ok && (
          <>
            <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" className="mt-0.5 shrink-0 text-st-done">
              <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>{state.ok}</span>
          </>
        )}
      </p>
    </form>
  );
}
