// 패널 머리 · 표 줄에 쓰는 회색 드롭다운.
// 보이는 모양은 28px 알약이지만 누르는 자리(select 자체)는 40px(휴대폰 44px).
// 너비는 고른 값에 맞춘다 (field-sizing). tight: 줄 높이를 늘리지 않게 위아래로 겹쳐 둔다 (표 줄 안에서)
export function FilledSelect({
  label,
  hideLabel = false,
  tone = "text-text",
  tight = false,
  className = "",
  selectClassName = "",
  ...props
}: Omit<React.ComponentProps<"select">, "className"> & {
  label: string;
  hideLabel?: boolean;
  /** 글자색 클래스 */
  tone?: string;
  tight?: boolean;
  className?: string;
  selectClassName?: string;
}) {
  return (
    <label className={`relative inline-flex shrink-0 items-center gap-1.5 ${className}`}>
      <span className={hideLabel ? "sr-only" : "whitespace-nowrap text-[12px] text-text-2"}>{label}</span>
      <span className="relative inline-flex min-w-0 items-center">
        <select
          {...props}
          className={`peer relative z-10 h-11 min-w-0 field-sizing-content cursor-pointer appearance-none disabled:cursor-not-allowed truncate bg-transparent py-0 pl-2 pr-6 text-[12px] font-semibold focus-visible:outline-none! sm:h-10 ${
            tight ? "-my-2 sm:-my-1.5" : ""
          } ${tone} ${selectClassName}`}
        />
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-1/2 h-7 -translate-y-1/2 rounded bg-fill peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent"
        />
        <svg aria-hidden viewBox="0 0 10 16" width="6" height="10" className="pointer-events-none absolute right-2 top-1/2 z-20 -translate-y-1/2 text-text-2">
          <path d="M1 5.5 5 1.5l4 4M1 10.5l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </label>
  );
}
