// 초대 링크를 확인하는 동안: 확인 패널 모양 그대로 흐리게
function Bar({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`block rounded-sm bg-fill ${className}`} />;
}

export default function Loading() {
  return (
    <>
      <div className="nav-material sticky top-0 z-20 h-14 border-b border-panel-line" />
      <main
        aria-busy="true"
        className="mx-auto flex min-h-[calc(100dvh-56px)] max-w-[440px] flex-col justify-center px-4 py-10 motion-safe:animate-pulse"
      >
        <p className="sr-only" role="status">
          초대 링크를 확인하는 중
        </p>
        <section aria-hidden className="panel border-t-2 border-t-accent">
          <div className="flex min-h-10 items-center bg-panel-head px-5">
            <Bar className="h-3 w-16" />
          </div>
          <div className="flex flex-col gap-4 px-5 pb-6 pt-4">
            <Bar className="h-5 w-4/5" />
            <Bar className="h-3 w-16" />
            <Bar className="mt-2 h-3 w-28" />
            <Bar className="h-10 w-full rounded" />
            <Bar className="h-11 w-full rounded" />
          </div>
        </section>
      </main>
    </>
  );
}
