// iOS inset grouped 섹션: 위에 작은 제목, 둥근 리스트, 아래 설명
export function Section({
  title,
  id,
  aside,
  footer,
  children,
  className = "",
}: {
  title: string;
  id: string;
  aside?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section aria-labelledby={id} className={className}>
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2 px-5 pb-2">
        <h2 id={id} className="t-title2">
          {title}
        </h2>
        {aside && <div className="t-subhead text-label-2">{aside}</div>}
      </div>
      <div className="group">{children}</div>
      {footer && <p className="t-footnote px-5 pt-2 text-label-2">{footer}</p>}
    </section>
  );
}

export function Avatar({ name, tint }: { name: string; tint: string }) {
  return (
    <span
      aria-hidden
      className={`grid size-10 shrink-0 place-items-center rounded-full text-[15px] font-semibold text-white ${tint}`}
    >
      {name.slice(-2)}
    </span>
  );
}
