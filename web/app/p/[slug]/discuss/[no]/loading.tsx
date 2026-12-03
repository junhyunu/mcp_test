// 논의를 불러오는 동안: 자세히 보기와 같은 2칸 모양의 흐린 틀
function Bar({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`block rounded-sm bg-fill ${className}`} />;
}

export default function Loading() {
  return (
    <>
      <div className="nav-material sticky top-0 z-20 h-14 border-b border-panel-line" />
      <main aria-busy="true" className="mx-auto max-w-[1200px] px-4 pb-16 pt-2 motion-safe:animate-pulse sm:px-6 sm:pt-4">
        <p className="sr-only" role="status">
          불러오는 중
        </p>
        <div className="flex h-11 items-center sm:h-10">
          <Bar className="h-3 w-20" />
        </div>
        <div aria-hidden className="mt-1 grid grid-cols-1 items-start gap-3 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="panel flex flex-col gap-3 px-5 py-5">
            <Bar className="h-3 w-24" />
            <Bar className="h-6 w-2/3" />
            <Bar className="h-3 w-48" />
            <Bar className="mt-2 h-3 w-full" />
            <Bar className="h-3 w-5/6" />
            <div className="mt-3 flex flex-col gap-1.5 border-t border-line-2 pt-4">
              {Array.from({ length: 3 }, (_, i) => (
                <span key={i} className="block h-11 rounded-md shadow-[inset_0_0_0_1px_var(--panel-line)]" />
              ))}
            </div>
          </div>
          <div className="panel hidden flex-col lg:flex">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="flex h-10 items-center justify-between border-b border-line-3 px-4">
                <Bar className="h-3 w-14" />
                <Bar className="h-3 w-20" />
              </div>
            ))}
          </div>
        </div>
      </main>
    </>
  );
}
