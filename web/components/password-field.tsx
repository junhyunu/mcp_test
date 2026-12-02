"use client";

import { useState } from "react";
import { FieldLabel } from "@/components/field-label";

/**
 * 비밀번호 칸 + 보기/숨기기 버튼 (로그인 · 가입 · 새 비밀번호).
 * 라벨은 늘 보이고, 도움말 · 오류는 칸 바로 아래 (aria-describedby 로 칸과 이어 준다).
 * 붙여넣기 · 비밀번호 관리자를 막지 않는다 (autoComplete 를 그대로 넘긴다)
 */
export function PasswordField({
  id,
  name = "password",
  label = "비밀번호",
  autoComplete,
  hint,
  error,
  below,
  autoFocus,
}: {
  id: string;
  name?: string;
  label?: string;
  autoComplete: "current-password" | "new-password";
  /** 칸 아래 늘 보이는 도움말 (예: 6자 이상) */
  hint?: string;
  /** 이 칸 때문에 실패했을 때의 문구 */
  error?: string;
  /** 칸 아래 오른쪽에 붙일 것 (예: 비밀번호를 잊었어요 링크) */
  below?: React.ReactNode;
  autoFocus?: boolean;
}) {
  const [shown, setShown] = useState(false);
  // 오류가 있으면 도움말 대신 오류를 보인다 (같은 내용을 두 번 읽지 않게)
  const showHint = hint && !error;
  const described = error ? `${id}-error` : showHint ? `${id}-hint` : undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <FieldLabel htmlFor={id} required>
        {label}
      </FieldLabel>
      <div className="relative">
        <input
          id={id}
          name={name}
          type={shown ? "text" : "password"}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          autoFocus={autoFocus}
          aria-invalid={error ? true : undefined}
          aria-describedby={described}
          className="input h-11 w-full pr-12 sm:h-10 sm:pr-11"
        />
        <button
          type="button"
          onClick={() => setShown((v) => !v)}
          // 이름은 늘 "비밀번호 보기", 켜졌는지는 aria-pressed 가 알린다 (토글 버튼의 이름은 바꾸지 않는다). 그림만 눈 뜸/감음으로 바뀐다
          aria-pressed={shown}
          aria-label="비밀번호 보기"
          aria-controls={id}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded text-text-2 hover:text-text sm:w-10"
        >
          {shown ? (
            // 눈 감음
            <svg aria-hidden viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 3l14 14" />
              <path d="M8.6 5.2A7.6 7.6 0 0 1 10 5c4.2 0 7 3.6 7.7 5-.3.6-1 1.7-2 2.7M5.4 6.6C3.9 7.6 2.8 9 2.3 10c.7 1.4 3.5 5 7.7 5 1.3 0 2.4-.3 3.4-.8" />
              <path d="M8.3 8.4a2.4 2.4 0 0 0 3.3 3.3" />
            </svg>
          ) : (
            // 눈 뜸
            <svg aria-hidden viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2.3 10C3 8.6 5.8 5 10 5s7 3.6 7.7 5c-.7 1.4-3.5 5-7.7 5s-7-3.6-7.7-5z" />
              <circle cx="10" cy="10" r="2.4" />
            </svg>
          )}
        </button>
      </div>
      {error && (
        <p id={`${id}-error`} className="text-[13px] text-danger" role="alert">
          {error}
        </p>
      )}
      {(showHint || below) && (
        <div className="flex items-start justify-between gap-3">
          {showHint ? (
            <p id={`${id}-hint`} className="pt-0.5 text-[12px] text-text-2">
              {hint}
            </p>
          ) : (
            <span />
          )}
          {below}
        </div>
      )}
    </div>
  );
}
