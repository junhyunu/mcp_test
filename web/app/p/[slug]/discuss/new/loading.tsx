// 올리기 폼을 여는 동안: 같은 자리에 흐린 폼
function Bar({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`block rounded-sm bg-fill ${className}`} />;
}

export default function Loading() {
  return (
    <>
      <div className="nav-material sticky top-0 z-20 h-14 border-b border-panel-line" />
      <main aria-busy="true" className="mx-auto max-w-[720px] px-4 pb-16 pt-2 motion-safe:animate-pulse sm:px-6 sm:pt-4">
        <p className="sr-only" role="status">
          불러오는 중
        </p>
        <div className="flex h-11 items-center sm:h-10">
          <Bar className="h-3 w-20" />
        </div>
        <Bar className="mt-1 h-6 w-28" />
        <div aria-hidden className="panel mt-6 flex flex-col gap-5 px-6 py-6">
          {["w-10", "w-10", "w-16", "w-12"].map((w, i) => (
            <div key={i} className="flex flex-col gap-2">
              <Bar className={`h-3 ${w}`} />
              <span className={`block rounded ${i === 1 ? "h-24" : "h-10"} shadow-[inset_0_0_0_1px_var(--panel-line)]`} />
            </div>
          ))}
        </div>
      </main>
    </>
  );
}
