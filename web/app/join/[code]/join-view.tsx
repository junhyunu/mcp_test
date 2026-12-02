import Link from "next/link";
import { JoinForm } from "@/app/join/[code]/join-form";

// 초대 링크 화면의 두 모양: 참여 확인 패널 · 쓸 수 없는 링크 안내
export function JoinPanel({ name, count, code, defaultRole }: { name: string; count: number; code: string; defaultRole: string }) {
  return (
    <section aria-labelledby="join-title" className="panel border-t-2 border-t-accent">
      <div className="flex min-h-10 items-center bg-panel-head px-5">
        <p className="label">초대 링크</p>
      </div>
      <div className="flex flex-col gap-5 px-5 pb-5 pt-4">
        <div>
          <h1 id="join-title" className="text-[18px] font-semibold leading-7 [overflow-wrap:anywhere]">
            <strong dir="auto" className="font-bold">
              {name}
            </strong>{" "}
            프로젝트에 참여할까요?
          </h1>
          <p className="mt-1 text-[13px] text-text-2">
            팀원 <span className="num">{count}</span>명
          </p>
        </div>
        <JoinForm code={code} defaultRole={defaultRole} />
        <Link href="/projects" className="-my-1 inline-flex h-11 items-center self-center rounded px-2 text-[13px] text-text-2 hover:text-text sm:h-10">
          참여하지 않고 내 프로젝트로
        </Link>
      </div>
    </section>
  );
}

export function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby="join-title" className="panel px-5 py-6">
      <svg aria-hidden viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.6" className="mb-3 text-text-2">
        <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" strokeLinecap="round" />
        <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" strokeLinecap="round" />
        <path d="M4 4l16 16" strokeLinecap="round" />
      </svg>
      <h1 id="join-title" className="text-[18px] font-semibold leading-7">
        {title}
      </h1>
      <p className="mt-1.5 text-[13px] text-text-2">{children}</p>
      <Link href="/projects" className="btn-primary mt-5 h-11 min-h-11 sm:h-10 sm:min-h-10">
        내 프로젝트로
      </Link>
    </section>
  );
}
