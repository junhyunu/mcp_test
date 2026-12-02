"use client";

import { useActionState, useState } from "react";
import type { ApiKey } from "@/lib/data";
import { createKey, revokeKey, type KeyState } from "@/app/settings/actions";
import { Panel } from "@/components/dash/panel";
import { ConfirmButton } from "@/components/confirm-button";
import { RequiredMark } from "@/components/field-label";

const fmt = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso))
    : "—";

type Os = "win" | "mac";

const SETUP: Record<Os, { tab: string; where: string; cmd: string; after: string }> = {
  win: {
    tab: "Windows",
    where: "PowerShell 에서 등록:",
    cmd: 'setx DAYLINE_KEY "복사한 키"',
    after: "그다음 VS Code 를 완전히 껐다 켜면",
  },
  mac: {
    tab: "Mac",
    where: "터미널에서 등록:",
    cmd: `echo 'export DAYLINE_KEY="복사한 키"' >> ~/.zshrc`,
    after: "그다음 VS Code 를 Cmd+Q 로 완전히 종료했다 켜면",
  },
};

/** 새 키 안내는 키를 만든 뒤(브라우저에서)만 보이므로 서버 렌더와 어긋나지 않는다 */
const guessOs = (): Os => (typeof navigator !== "undefined" && /Mac/i.test(navigator.userAgent) ? "mac" : "win");

export function KeyManager({ keys }: { keys: ApiKey[] }) {
  const [label, setLabel] = useState("");
  const [state, action, pending] = useActionState<KeyState, FormData>(async (prev, form) => {
    const next = await createKey(prev, form);
    if (next?.key) setLabel("");
    return next;
  }, undefined);
  const [copiedKey, setCopiedKey] = useState<string>();
  const [pickedOs, setPickedOs] = useState<Os>();
  const os = pickedOs ?? guessOs();
  const copied = Boolean(state?.key) && copiedKey === state?.key;
  const live = keys.filter((k) => !k.revoked_at).length;
  const canCreate = label.trim().length > 0 && !pending;

  return (
    <div className="grid grid-cols-1 gap-2 md:grid-cols-[320px_1fr] md:items-start">
      <div className="flex flex-col gap-2">
        <Panel id="new-key" label="새 키 만들기">
          <form action={action} className="flex flex-col gap-3 p-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium text-text-2">
                키 이름
                <RequiredMark />
              </span>
              <input
                name="label"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                required
                maxLength={40}
                placeholder="예: 집 노트북"
                className="input"
              />
              <span className="text-[12px] text-text-3">PC 마다 하나씩 만들면 잃어버린 PC 의 키만 폐기할 수 있어요.</span>
            </label>
            {state?.error && (
              <p role="alert" className="text-[13px] text-danger">
                {state.error}
              </p>
            )}
            <button disabled={!canCreate} className="btn-primary">
              {pending ? "만드는 중" : "키 만들기"}
            </button>
          </form>
        </Panel>

        {state?.key && (
          <section aria-labelledby="key-once" className="panel border-t-2 border-t-st-done p-4">
            <h2 id="key-once" className="text-[14px] font-semibold">
              새 키 — 이 화면을 벗어나면 다시 볼 수 없어요
            </h2>
            <code className="num mt-3 block break-all rounded bg-fill px-3 py-2.5 text-[12px]">{state.key}</code>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(state.key!);
                setCopiedKey(state.key);
              }}
              className="btn-ghost mt-2"
            >
              {copied ? "복사했어요" : "키 복사"}
            </button>
            <div className="mt-4">
              <div role="tablist" aria-label="내 PC 종류" className="flex gap-1 border-b border-panel-line">
                {(Object.keys(SETUP) as Os[]).map((o) => (
                  <button
                    key={o}
                    type="button"
                    role="tab"
                    id={`setup-tab-${o}`}
                    aria-selected={os === o}
                    aria-controls="setup-panel"
                    tabIndex={os === o ? 0 : -1}
                    onClick={() => setPickedOs(o)}
                    onKeyDown={(e) => {
                      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                      const other: Os = o === "win" ? "mac" : "win";
                      setPickedOs(other);
                      document.getElementById(`setup-tab-${other}`)?.focus();
                    }}
                    className={`-mb-px border-b-2 px-3 py-1.5 text-[12px] font-semibold ${
                      os === o ? "border-accent text-accent" : "border-transparent text-text-2 hover:text-text"
                    }`}
                  >
                    {SETUP[o].tab}
                  </button>
                ))}
              </div>
              <div
                role="tabpanel"
                id="setup-panel"
                aria-labelledby={`setup-tab-${os}`}
                className="mt-3 space-y-1.5 text-[12px] text-text-2"
              >
                <p>{SETUP[os].where}</p>
                <code className="num block break-all rounded bg-fill px-3 py-2 text-[12px] text-text">{SETUP[os].cmd}</code>
                <p>{SETUP[os].after} Claude 가 mylog 도구로 내 기록을 대신 남길 수 있어요.</p>
              </div>
            </div>
          </section>
        )}
      </div>

      <Panel id="keys" label="내 키" aside={<span className="num">사용 중 {live} / 5</span>} bodyClassName="overflow-x-auto">
        {keys.length === 0 ? (
          <p className="px-3 py-6 text-center text-[13px] text-text-2">아직 만든 키가 없습니다. 왼쪽에서 첫 키를 만드세요.</p>
        ) : (
          <table className="w-full min-w-[480px] border-collapse text-[13px]">
            <thead>
              <tr className="text-left text-[11px] tracking-[0.08em] text-text-2">
                <th scope="col" className="border-b border-panel-line px-3 py-2 font-semibold">이름</th>
                <th scope="col" className="border-b border-panel-line px-2 py-2 font-semibold">만든 날</th>
                <th scope="col" className="border-b border-panel-line px-2 py-2 font-semibold">마지막 사용</th>
                <th scope="col" className="border-b border-panel-line px-3 py-2 text-right font-semibold">상태</th>
              </tr>
            </thead>
            <tbody>
              {keys.map((k) => (
                <tr key={k.id} className="row-hover border-b border-line-3 last:border-b-0">
                  <td className={`px-3 py-2 ${k.revoked_at ? "text-text-3 line-through" : ""}`}>{k.label}</td>
                  <td className="num px-2 py-2 text-[12px] text-text-2">{fmt(k.created_at)}</td>
                  <td className="num px-2 py-2 text-[12px] text-text-2">{fmt(k.last_used_at)}</td>
                  <td className="px-3 py-2 text-right">
                    {k.revoked_at ? (
                      <span className="text-[12px] text-text-3">폐기됨</span>
                    ) : (
                      <ConfirmButton
                        message={`'${k.label}' 키를 폐기할까요? 이 키를 쓰는 PC 에서는 기록할 수 없게 됩니다.`}
                        onConfirm={() => revokeKey(k.id)}
                        className="text-[12px] font-semibold text-danger hover:underline"
                      >
                        폐기
                      </ConfirmButton>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </div>
  );
}
