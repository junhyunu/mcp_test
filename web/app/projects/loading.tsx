// 내 프로젝트를 불러오는 동안: 같은 자리에 같은 모양의 흐린 카드
function Bar({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`block rounded-sm bg-fill ${className}`} />;
}

function GhostCard() {
  return (
    <li aria-hidden className="panel flex min-h-[168px] flex-col">
      <div className="flex min-h-10 items-center bg-panel-head px-3">
        <Bar className="h-3.5 w-28" />
      </div>
      <div className="flex flex-1 flex-col gap-2.5 px-3 pb-3 pt-2.5">
        <div className="flex items-center justify-between">
          <Bar className="h-3 w-10" />
          <Bar className="h-3.5 w-12" />
        </div>
        <Bar className="h-1.5 w-full" />
        <div className="mt-auto flex flex-col gap-2 border-t border-line-3 pt-2.5">
          <Bar className="h-3 w-full" />
          <Bar className="h-3 w-4/5" />
          <Bar className="h-3 w-2/3" />
        </div>
      </div>
    </li>
  );
}

export default function Loading() {
  return (
    <>
      <div className="nav-material sticky top-0 z-20 h-12 border-b border-panel-line" />
      <main aria-busy="true" className="mx-auto max-w-[1200px] px-4 pb-16 pt-4 motion-safe:animate-pulse sm:px-6 sm:pt-6">
        <p className="sr-only" role="status">
          내 프로젝트를 불러오는 중
        </p>
        <header className="flex min-h-11 items-center">
          <Bar className="h-6 w-36" />
          <Bar className="ml-auto h-10 w-32 rounded" />
        </header>
        <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <GhostCard />
          <GhostCard />
          <GhostCard />
          <GhostCard />
        </ul>
      </main>
    </>
  );
}
