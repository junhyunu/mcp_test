"use client";

import { useActionState, useState } from "react";
import type { ApiKey } from "@/lib/data";
import { createKey, revokeKey, type KeyState } from "@/app/settings/actions";
import { Section } from "@/components/section";
import { ConfirmButton } from "@/components/confirm-button";

const fmt = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso))
    : "없음";

export function KeyManager({ keys }: { keys: ApiKey[] }) {
  const [state, action, pending] = useActionState<KeyState, FormData>(createKey, undefined);
  const [copiedKey, setCopiedKey] = useState<string>();
  const copied = Boolean(state?.key) && copiedKey === state?.key;

  return (
    <div className="space-y-9">
      <form action={action}>
        <Section
          id="new-key"
          title="새 키 만들기"
          footer={
            state?.error ? (
              <span className="text-red" role="alert">{state.error}</span>
            ) : (
              "PC 마다 하나씩 만들면, 잃어버린 PC 의 키만 폐기할 수 있어요."
            )
          }
        >
          <label className="cell flex items-center gap-3 px-5 py-3">
            <span className="w-16 shrink-0">이름</span>
            <input
              name="label"
              maxLength={40}
              placeholder="예: 집 노트북"
              className="min-w-0 flex-1 bg-transparent text-right outline-none placeholder:text-label-3"
            />
          </label>
          <div className="cell p-3">
            <button disabled={pending} className="pressable t-headline w-full rounded-full bg-blue py-3 text-white disabled:opacity-50">
              {pending ? "만드는 중" : "키 만들기"}
            </button>
          </div>
        </Section>
      </form>

      {state?.key && (
        <section aria-labelledby="key-once" className="group space-y-3 p-5">
          <h2 id="key-once" className="t-headline">
            새 키 (한 번만 보여요)
          </h2>
          <p className="t-subhead text-label-2">{state.ok}</p>
          <code className="num block break-all rounded-xl bg-fill px-4 py-3 text-[13px]">{state.key}</code>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(state.key!);
              setCopiedKey(state.key);
            }}
            className="pressable t-subhead rounded-full bg-fill px-4 py-1.5 font-semibold text-blue"
          >
            {copied ? "복사했어요" : "복사"}
          </button>
          <div className="t-subhead space-y-1 text-label-2">
            <p>등록 방법 (Windows PowerShell):</p>
            <code className="block break-all rounded-xl bg-fill px-4 py-3 text-[13px]">setx SPACELOG_KEY &quot;복사한 키&quot;</code>
            <p>그다음 VS Code 를 완전히 껐다 켜면 Claude 가 mylog 도구로 내 기록을 대신 남길 수 있어요.</p>
          </div>
        </section>
      )}

      <Section id="keys" title="내 키" footer="폐기한 키로는 더 이상 기록할 수 없습니다.">
        {keys.length === 0 ? (
          <p className="cell px-5 py-4 text-label-2">아직 만든 키가 없습니다.</p>
        ) : (
          keys.map((k) => (
            <div key={k.id} className="cell flex items-center gap-3 px-5 py-3">
              <div className="min-w-0 flex-1">
                <p className={`truncate ${k.revoked_at ? "text-label-3 line-through" : ""}`}>{k.label}</p>
                <p className="t-footnote text-label-2">
                  만든 날 {fmt(k.created_at)} · 마지막 사용 {fmt(k.last_used_at)}
                </p>
              </div>
              {k.revoked_at ? (
                <span className="t-footnote text-label-3">폐기됨</span>
              ) : (
                <ConfirmButton message={`'${k.label}' 키를 폐기할까요? 이 키를 쓰는 PC 에서는 기록할 수 없게 됩니다.`} onConfirm={() => revokeKey(k.id)}>
                  폐기
                </ConfirmButton>
              )}
            </div>
          ))
        )}
      </Section>
    </div>
  );
}
