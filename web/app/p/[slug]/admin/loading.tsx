// 관리 화면을 불러오는 동안: 같은 자리에 같은 모양의 흐린 표
function Bar({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`block rounded-sm bg-fill ${className}`} />;
}

export default function Loading() {
  return (
    <>
      <div className="nav-material sticky top-0 z-20 h-14 border-b border-panel-line" />
      <main aria-busy="true" className="mx-auto max-w-[1200px] px-4 pb-16 pt-4 motion-safe:animate-pulse sm:px-6 sm:pt-6">
        <p className="sr-only" role="status">
          관리 표를 불러오는 중
        </p>
        <header className="flex min-h-11 items-center gap-3">
          <Bar className="h-6 w-16" />
          <Bar className="hidden h-3.5 w-72 sm:block" />
        </header>
        <section aria-hidden className="panel mt-4">
          <div className="flex h-[52px] items-center gap-2 border-b border-panel-line bg-panel-head px-2">
            <Bar className="h-8 w-20" />
            <Bar className="h-8 w-24" />
          </div>
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex h-14 items-center gap-2 border-b border-line-3 px-3 last:border-b-0">
              <Bar className="h-3 w-8" />
              <Bar className={`h-9 ${i % 2 ? "w-1/3" : "w-1/2"}`} />
              <Bar className="ml-auto hidden h-9 w-36 lg:block" />
              <Bar className="hidden h-9 w-24 lg:block" />
              <Bar className="h-9 w-16" />
            </div>
          ))}
        </section>
      </main>
    </>
  );
}
