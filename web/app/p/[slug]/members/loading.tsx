// 팀원 화면을 불러오는 동안: 같은 자리에 같은 모양의 흐린 표
function Bar({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`block rounded-sm bg-fill ${className}`} />;
}

export default function Loading() {
  return (
    <>
      <div className="nav-material sticky top-0 z-20 h-14 border-b border-panel-line" />
      <main aria-busy="true" className="mx-auto max-w-[1200px] px-4 pb-16 pt-4 motion-safe:animate-pulse sm:px-6 sm:pt-6">
        <p className="sr-only" role="status">
          팀원 목록을 불러오는 중
        </p>
        <header className="flex min-h-11 items-center">
          <Bar className="h-6 w-24" />
        </header>
        <section aria-hidden className="panel mt-4">
          <div className="flex min-h-10 items-center bg-panel-head px-3">
            <Bar className="h-3 w-16" />
          </div>
          <div className="h-9 border-b border-panel-line" />
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="flex h-12 items-center gap-2.5 border-b border-line-3 px-3 last:border-b-0">
              <span className="size-7 shrink-0 rounded-full bg-fill" />
              <Bar className={`h-3 ${i % 2 ? "w-28" : "w-40"}`} />
              <Bar className="ml-auto hidden h-3 w-24 md:block" />
              <Bar className="h-3 w-14" />
            </div>
          ))}
        </section>
      </main>
    </>
  );
}
