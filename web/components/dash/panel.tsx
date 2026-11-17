// 대시보드 패널: 위에 라벨 줄(제목 + 오른쪽 보조), 아래 내용
export function Panel({
  id,
  label,
  aside,
  className = "",
  bodyClassName = "",
  children,
}: {
  id: string;
  label: string;
  aside?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={`panel flex min-w-0 flex-col ${className}`}>
      <div className="flex min-h-10 items-center justify-between gap-3 border-b border-panel-line px-3">
        <h2 id={id} className="label">
          {label}
        </h2>
        {aside && <div className="flex items-center gap-2 text-[12px] text-text-2">{aside}</div>}
      </div>
      <div className={`min-h-0 flex-1 ${bodyClassName}`}>{children}</div>
    </section>
  );
}

// 빈 상태: 무엇을 하면 되는지 한 줄로
export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-3 py-6 text-center text-[13px] text-text-2">{children}</p>;
}
