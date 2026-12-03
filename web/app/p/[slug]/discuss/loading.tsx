// 논의 목록을 불러오는 동안: 같은 자리에 같은 모양의 흐린 목록
function Bar({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`block rounded-sm bg-fill ${className}`} />;
}

export default function Loading() {
  return (
    <>
      <div className="nav-material sticky top-0 z-20 h-14 border-b border-panel-line" />
      <main aria-busy="true" className="mx-auto max-w-[1200px] px-4 pb-16 pt-4 motion-safe:animate-pulse sm:px-6 sm:pt-6">
        <p className="sr-only" role="status">
          불러오는 중
        </p>
        <header className="flex min-h-11 items-center">
          <Bar className="h-6 w-16" />
          <Bar className="ml-auto h-10 w-28 rounded" />
        </header>
        <section aria-hidden className="panel mt-4">
          <div className="flex h-11 items-center gap-2 border-b border-panel-line bg-panel-head px-3 sm:h-10">
            <Bar className="h-6 w-20 rounded" />
            <Bar className="h-3 w-14" />
            <Bar className="h-3 w-10" />
          </div>
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex min-h-16 items-center gap-4 border-b border-line-3 px-3 py-3 last:border-b-0">
              <span className="flex min-w-0 flex-1 flex-col gap-2">
                <Bar className={`h-3.5 ${i % 2 ? "w-56" : "w-72"} max-w-full`} />
                <Bar className="h-3 w-32" />
              </span>
              <Bar className="hidden h-3 w-28 md:block" />
              <Bar className="hidden h-3 w-16 md:block" />
              <Bar className="h-3 w-14" />
            </div>
          ))}
        </section>
      </main>
    </>
  );
}
