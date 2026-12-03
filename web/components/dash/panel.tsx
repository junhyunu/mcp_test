// 대시보드 패널: 위에 라벨 줄(제목 + 오른쪽 보조), 아래 내용
export function Panel({
  id,
  label,
  aside,
  className = "",
  headClassName = "",
  asideClassName = "flex items-center gap-2",
  bodyClassName = "",
  children,
}: {
  id: string;
  label: React.ReactNode;
  aside?: React.ReactNode;
  className?: string;
  /** 제목 줄에 더할 클래스 (예: 좁은 화면에서 두 줄로 flex-wrap) */
  headClassName?: string;
  /** 오른쪽 보조 영역의 배치 (기본: 한 줄 가로 배치) */
  asideClassName?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={`panel flex min-w-0 flex-col ${className}`}>
      <div className={`flex min-h-10 items-center justify-between gap-3 bg-panel-head px-3 ${headClassName}`}>
        <h2 id={id} className="label shrink-0 whitespace-nowrap">
          {label}
        </h2>
        {aside && <div className={`text-[12px] text-text-2 ${asideClassName}`}>{aside}</div>}
      </div>
      <div className={`min-h-0 flex-1 ${bodyClassName}`}>{children}</div>
    </section>
  );
}

// 빈 상태: 무엇을 하면 되는지 한 줄로
export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-3 py-6 text-center text-[13px] text-text-2">{children}</p>;
}
