// 프로젝트 설정을 불러오는 동안: 같은 자리에 같은 모양의 흐린 패널
function Bar({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`block rounded-sm bg-fill ${className}`} />;
}

function Ghost({ className = "", rows = 3 }: { className?: string; rows?: number }) {
  return (
    <section aria-hidden className={`panel flex min-w-0 flex-col ${className}`}>
      <div className="flex min-h-10 items-center bg-panel-head px-3">
        <Bar className="h-3 w-20" />
      </div>
      <div className="flex flex-col gap-4 p-4">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex flex-col gap-2">
            <Bar className="h-3 w-16" />
            <Bar className="h-10 w-full" />
          </div>
        ))}
      </div>
    </section>
  );
}

export default function Loading() {
  return (
    <>
      <div className="nav-material sticky top-0 z-20 h-14 border-b border-panel-line" />
      <main aria-busy="true" className="mx-auto max-w-[1040px] px-4 pb-16 pt-4 motion-safe:animate-pulse sm:px-6 sm:pt-6">
        <p className="sr-only" role="status">
          프로젝트 설정을 불러오는 중
        </p>
        <header className="flex min-h-11 items-center">
          <Bar className="h-6 w-36" />
        </header>
        <div className="mt-4 grid grid-cols-1 items-start gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
          <div className="flex flex-col gap-2">
            <Ghost rows={3} />
            <Ghost rows={1} />
          </div>
          <Ghost rows={2} />
          <Ghost className="md:col-span-2" rows={2} />
        </div>
      </main>
    </>
  );
}
