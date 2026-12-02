"use client";

import { createContext, startTransition, useActionState, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { FormState } from "@/app/actions";
import { createProject } from "@/app/projects/actions";
import { DialogShell } from "@/components/dash/dialog";
import { FieldLabel, RequiredLegend } from "@/components/field-label";
import { isValidSlug, suggestSlug } from "@/lib/slug";
import { randomSlugTail, SLUG_RULE } from "@/lib/projects";
import { ROLE_LIST } from "@/lib/ui";

// 프로젝트 추가 창은 화면에 하나만 두고, 여러 버튼(머리글 · 추가 카드 · 빈 상태)이 같은 창을 연다
const OpenContext = createContext<() => void>(() => {});

export function NewProjectProvider({
  defaultOpen = false,
  defaultRole,
  children,
}: {
  /** /projects?new=1 로 왔을 때 처음부터 열어 둔다 */
  defaultOpen?: boolean;
  /** 계정의 기본 직군 (미리 선택) */
  defaultRole: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  // 창을 열 때마다 새 폼 (지난번 입력 · 오류를 남기지 않는다)
  const [session, setSession] = useState(0);
  const show = useCallback(() => {
    setSession((n) => n + 1);
    setOpen(true);
  }, []);
  const close = useCallback(() => {
    setOpen(false);
    // ?new=1 로 열렸다면 주소에서 지운다 (새로고침 때 다시 열리지 않게). 화면은 다시 그리지 않는다
    const url = new URL(window.location.href);
    if (url.searchParams.has("new")) {
      url.searchParams.delete("new");
      window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    }
  }, []);

  return (
    <OpenContext value={show}>
      {children}
      <DialogShell open={open} onClose={close} title="프로젝트 추가">
        <NewProjectForm key={session} defaultRole={defaultRole} close={close} />
      </DialogShell>
    </OpenContext>
  );
}

/** 프로젝트 추가 창을 여는 버튼 */
export function NewProjectButton({ className, children }: { className?: string; children: React.ReactNode }) {
  const open = useContext(OpenContext);
  return (
    <button type="button" aria-haspopup="dialog" onClick={open} className={className}>
      {children}
    </button>
  );
}

type Field = "name" | "slug" | "description" | "role";

const SLUG_PLACEHOLDER = "my-app";
const noop = () => () => {};
/** 지금 열린 사이트의 호스트 (예: dayline.vercel.app). 서버 렌더에서는 비워 둔다 */
const useHost = () => useSyncExternalStore(noop, () => window.location.host, () => "");

function NewProjectForm({ defaultRole, close }: { defaultRole: string; close: () => void }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createProject, undefined);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [role, setRole] = useState((ROLE_LIST as readonly string[]).includes(defaultRole) ? defaultRole : "");
  // 사용자가 주소를 직접 고쳤으면 이름을 따라가지 않는다
  const [slugEdited, setSlugEdited] = useState(false);
  // 한글 이름의 무작위 꼬리는 창 하나에서 한 번만 만든다 (글자를 칠 때마다 주소가 바뀌지 않게)
  const tail = useRef<string | null>(null);
  // 브라우저에서 미리 본 오류 (서버 오류보다 먼저 보인다). 고치면 지운다
  const [local, setLocal] = useState<{ field: Field; message: string } | null>(null);
  const [serverShown, setServerShown] = useState<FormState>(undefined);
  const form = useRef<HTMLFormElement>(null);

  // 새 서버 결과가 오면 그 결과를 보여 준다 (입력을 고치면 숨긴다)
  const [lastState, setLastState] = useState<FormState>(undefined);
  if (state !== lastState) {
    setLastState(state);
    setServerShown(state);
    setLocal(null);
  }

  const error = local ?? (serverShown?.error ? { field: serverShown.field as Field | undefined, message: serverShown.error } : null);
  const errorFor = (f: Field) => (error?.field === f ? error.message : undefined);
  const generalError = error && !error.field ? error.message : undefined;

  // 오류가 난 칸으로 포커스를 옮긴다 (화면 읽기 프로그램이 칸 이름과 오류를 함께 읽는다)
  useEffect(() => {
    if (state?.field) form.current?.querySelector<HTMLElement>(`[name="${state.field}"]`)?.focus();
  }, [state]);

  const clear = (f: Field) => {
    if (local?.field === f) setLocal(null);
    if (serverShown?.field === f) setServerShown(undefined);
  };

  const onName = (v: string) => {
    setName(v);
    clear("name");
    if (!slugEdited) {
      const next = v.trim()
        ? suggestSlug(v, () => (tail.current ??= randomSlugTail()))
        : "";
      setSlug(next);
      clear("slug");
    }
  };

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    let bad: { field: Field; message: string } | null = null;
    if (!name.trim()) bad = { field: "name", message: "프로젝트 이름을 적어 주세요." };
    else if (!isValidSlug(slug)) bad = { field: "slug", message: SLUG_RULE };
    else if (!role) bad = { field: "role", message: "이 프로젝트에서 맡을 직군을 골라 주세요." };
    // 폼 자동 초기화를 피하려고 직접 보낸다 (실패해도 입력값이 그대로 남는다)
    e.preventDefault();
    if (pending) return;
    if (bad) {
      setLocal(bad);
      form.current?.querySelector<HTMLElement>(`[name="${bad.field}"]`)?.focus();
      return;
    }
    const data = new FormData(e.currentTarget);
    startTransition(() => action(data));
  };

  const a11y = (f: Field, hint?: boolean) => {
    const err = errorFor(f);
    const ids = [hint && `np-${f}-hint`, err && `np-${f}-error`].filter(Boolean).join(" ");
    return { id: `np-${f}`, "aria-invalid": err ? true : undefined, "aria-describedby": ids || undefined } as const;
  };

  const host = useHost();

  return (
    <form ref={form} onSubmit={onSubmit} noValidate className="flex flex-col gap-4 break-keep">
      <RequiredLegend className="-mb-1" />
      <div className="flex flex-col gap-1.5">
        <FieldLabel htmlFor="np-name" required>
          프로젝트 이름
        </FieldLabel>
        <input
          {...a11y("name")}
          name="name"
          required
          value={name}
          onChange={(e) => onName(e.target.value)}
          maxLength={40}
          autoComplete="off"
          placeholder="예: 졸업작품"
          className="input h-11 sm:h-10"
        />
        <FieldError field="name" message={errorFor("name")} />
      </div>

      <div className="flex flex-col gap-1.5">
        <FieldLabel htmlFor="np-slug" required>
          프로젝트 주소
        </FieldLabel>
        <div
          className={`input flex h-11 items-center gap-0 px-0 sm:h-10 ${
            errorFor("slug")
              ? "shadow-[inset_0_0_0_1.5px_var(--danger)] focus-within:shadow-[inset_0_0_0_2px_var(--danger)]"
              : "focus-within:shadow-[inset_0_0_0_1.5px_var(--accent)]"
          }`}
        >
          <span aria-hidden className="num select-none pl-2.5 text-[13px] text-text-2">
            /p/
          </span>
          <input
            {...a11y("slug", true)}
            name="slug"
            required
            value={slug}
            onChange={(e) => {
              const v = e.target.value.toLowerCase();
              setSlug(v);
              // 칸을 비우면 다시 이름을 따라간다
              setSlugEdited(v !== "");
              clear("slug");
            }}
            onBlur={() => {
              if (slug && !isValidSlug(slug)) setLocal({ field: "slug", message: SLUG_RULE });
            }}
            maxLength={30}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            inputMode="url"
            placeholder={SLUG_PLACEHOLDER}
            className="num h-full min-w-0 flex-1 bg-transparent pl-0.5 pr-2.5 text-[13px] outline-none!"
          />
        </div>
        {/* 만들어질 전체 주소 미리 보기 (아직 안 적었으면 예시를 흐리게) */}
        <p className="num flex min-w-0 text-[12px] text-text-2" title={host ? `${host}/p/${slug || SLUG_PLACEHOLDER}` : undefined}>
          <span className="shrink-0 font-sans">주소:&nbsp;</span>
          <span dir="ltr" className="min-w-0 truncate">
            {host}/p/{slug ? <span className="text-text">{slug}</span> : <span className="text-text-3">{SLUG_PLACEHOLDER}</span>}
          </span>
        </p>
        <p id="np-slug-hint" className="text-[12px] text-text-2">
          프로젝트 화면과 초대 링크에 쓰여요. 영문 소문자, 숫자, 하이픈(-)으로 3~30자를 쓰고, 나중에 바꿀 수 없어요.
        </p>
        <FieldError field="slug" message={errorFor("slug")} />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="np-description" className="text-[12px] font-medium text-text-2">
          설명 (선택)
        </label>
        <input
          {...a11y("description")}
          name="description"
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
            clear("description");
          }}
          maxLength={120}
          autoComplete="off"
          placeholder="무엇을 만드는 프로젝트인지 한 줄로"
          className="input h-11 sm:h-10"
        />
        <FieldError field="description" message={errorFor("description")} />
      </div>

      <div className="flex flex-col gap-1.5">
        <FieldLabel htmlFor="np-role" required>
          내 직군
        </FieldLabel>
        <select
          {...a11y("role", true)}
          name="role"
          required
          value={role}
          onChange={(e) => {
            setRole(e.target.value);
            clear("role");
          }}
          className="input h-11 sm:h-10"
        >
          <option value="" disabled>
            고르세요
          </option>
          {ROLE_LIST.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <p id="np-role-hint" className="text-[12px] text-text-2">
          이 프로젝트에서 맡는 일이에요. 기본 직군이 미리 골라져 있어요.
        </p>
        <FieldError field="role" message={errorFor("role")} />
      </div>

      {generalError && (
        <p role="alert" className="text-[13px] text-danger">
          {generalError}
        </p>
      )}

      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={close} className="btn-ghost h-11 min-h-11 text-text-2 sm:h-10 sm:min-h-10">
          취소
        </button>
        <button type="submit" disabled={pending} aria-disabled={pending} className="btn-primary h-11 min-h-11 sm:h-10 sm:min-h-10">
          {pending ? "만드는 중…" : "프로젝트 만들기"}
        </button>
      </div>
    </form>
  );
}

function FieldError({ field, message }: { field: Field; message?: string }) {
  if (!message) return null;
  return (
    <p id={`np-${field}-error`} role="alert" className="text-[13px] text-danger">
      {message}
    </p>
  );
}
