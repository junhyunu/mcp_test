// 대시보드를 불러오는 동안: 같은 자리에 같은 모양의 흐린 패널
function Bar({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`block rounded-sm bg-fill ${className}`} />;
}

function Ghost({ className = "", rows = 4 }: { className?: string; rows?: number }) {
  return (
    <section aria-hidden className={`panel flex min-w-0 flex-col ${className}`}>
      <div className="flex min-h-10 items-center bg-panel-head px-3">
        <Bar className="h-3 w-20" />
      </div>
      <div className="flex flex-col gap-3 p-3">
        {Array.from({ length: rows }, (_, i) => (
          <Bar key={i} className={`h-3 ${i % 2 ? "w-2/3" : "w-full"}`} />
        ))}
      </div>
    </section>
  );
}

export default function Loading() {
  return (
    <>
      <div className="nav-material sticky top-0 z-20 h-14 border-b border-panel-line sm:h-12" />
      <main
        aria-busy="true"
        className="mx-auto max-w-[1440px] px-4 pb-16 pt-5 motion-safe:animate-pulse sm:px-6"
      >
        <p className="sr-only" role="status">
          프로젝트를 불러오는 중
        </p>
        <header className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <Bar className="h-6 w-48" />
          <Bar className="h-3.5 w-56" />
        </header>
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-12">
          <Ghost className="border-t-2 border-t-accent md:col-span-2 lg:col-span-5 lg:row-span-2" rows={8} />
          <Ghost className="lg:col-span-3 lg:row-span-2" rows={5} />
          <Ghost className="lg:col-span-4 lg:row-span-2" rows={5} />
          <Ghost className="md:col-span-2 lg:col-span-8" rows={8} />
          <Ghost className="md:col-span-2 lg:col-span-4" rows={8} />
        </div>
      </main>
    </>
  );
}
