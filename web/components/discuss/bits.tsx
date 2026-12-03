// 논의 화면 여러 곳에서 쓰는 작은 조각 (서버 · 클라이언트 어디서나)
import { KIND_LABEL, type DiscussionKind, type DueTone, type MyState } from "@/lib/discussions";

/** 논의 번호 표기 (할 일 #03 과 구분) */
export const discNo = (no: number) => `D${no}`;

// 마감 표시 색: 오늘 마감 주황 굵게, 마감 지남(목록을 읽은 뒤 지난 경우) 빨강 굵게, 나머지 보조 글자
export const DUE_TONE: Record<DueTone, string> = {
  urgent: "font-semibold text-st-doing",
  over: "font-semibold text-danger",
  calm: "text-text-2",
  none: "text-text-2",
};

/** 서버 액션이 던졌을 때(연결 끊김 등) 보여 줄 문구 */
export const OFFLINE = "연결이 끊겼어요. 다시 시도해 주세요.";

/** 화면이 다시 그려진 뒤 id 로 찾은 곳에 포커스 (제목 · 묶음은 tabIndex=-1) */
export function focusLater(id: string) {
  requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(id)?.focus()));
}

/** 누르는 자리: 휴대폰 44px · PC 40px */
export const TALL = "h-11 min-h-11 sm:h-10 sm:min-h-10";

/** 투표 방식 작은 표 */
export function KindTag({ kind, className = "" }: { kind: DiscussionKind; className?: string }) {
  return (
    <span
      className={`inline-flex h-5 shrink-0 items-center whitespace-nowrap rounded-[3px] bg-fill px-1.5 text-[11px] font-semibold leading-none text-text-2 ${className}`}
    >
      {KIND_LABEL[kind]}
    </span>
  );
}

/** 결정됨 표 (--st-done 글자, 패널 위) */
export function DecidedTag({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[12px] font-semibold text-st-done ${className}`}>
      <svg aria-hidden viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2.5 6.2 5 8.5l4.5-5" />
      </svg>
      결정됨
    </span>
  );
}

/** 참여 막대: 지금 팀원 중 투표한 사람 / 지금 팀원 수 */
export function ParticipationBar({ voters, members, className = "" }: { voters: number; members: number; className?: string }) {
  const ratio = members > 0 ? Math.min(1, voters / members) : 0;
  return (
    <span aria-hidden className={`block h-1 overflow-hidden rounded-full bg-fill ${className}`}>
      <span className="bar-fill block h-full rounded-full bg-accent" style={{ width: `${ratio * 100}%` }} />
    </span>
  );
}

/** 내 상태 글자 모양 */
export function MyStateText({ state, className = "" }: { state: MyState; className?: string }) {
  if (state === "결정됨") return <DecidedTag className={className} />;
  if (state === "-")
    return (
      <span className={`text-[12px] text-text-2 ${className}`}>
        <span aria-hidden>—</span>
        <span className="sr-only">참여 없음</span>
      </span>
    );
  if (state === "투표 안 함")
    return (
      // 파란색은 링크 · "나" 에 쓰므로 쓰지 않는다. 진한 글자 + 빈 동그라미 (투표함의 ✓ 와 같은 10px 자리)
      <span className={`inline-flex items-center gap-1 whitespace-nowrap text-[12px] font-semibold text-text ${className}`}>
        <svg aria-hidden viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="1.6">
          <circle cx="6" cy="6" r="4.2" />
        </svg>
        투표 안 함
      </span>
    );
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap text-[12px] text-text-2 ${className}`}>
      {state === "투표함" && (
        <svg aria-hidden viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2.5 6.2 5 8.5l4.5-5" />
        </svg>
      )}
      {state}
    </span>
  );
}

/** 이름 첫 글자 동그라미 */
export function Avatar({ name, className = "" }: { name: string; className?: string }) {
  // 첫 글자: 이모지 · 결합 문자도 한 글자로 (Intl.Segmenter)
  const trimmed = name.trim();
  const first =
    (typeof Intl !== "undefined" && "Segmenter" in Intl
      ? new Intl.Segmenter("ko", { granularity: "grapheme" }).segment(trimmed)[Symbol.iterator]().next().value?.segment
      : [...trimmed][0]) ?? "?";
  return (
    <span
      aria-hidden
      className={`grid size-7 shrink-0 select-none place-items-center rounded-full bg-fill-2 text-[12px] font-semibold text-text-2 ${className}`}
    >
      {first.toUpperCase()}
    </span>
  );
}

export function PlusIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="shrink-0">
      <path d="M8 3v10M3 8h10" />
    </svg>
  );
}

export function BackIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
      <path d="M10 3.5 5.5 8l4.5 4.5" />
    </svg>
  );
}
