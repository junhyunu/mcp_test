import Link from "next/link";

/** 갓 만든 프로젝트의 대시보드: 관리자에게만, 팀원이 나 혼자일 때 팀 패널 자리에 보인다 */
export function InviteNudge({ slug }: { slug: string }) {
  return (
    <section aria-labelledby="invite-nudge" className="panel flex flex-col break-keep">
      <div className="flex flex-1 flex-col items-start gap-3 p-4">
        <div aria-hidden className="flex -space-x-2">
          <span className="grid size-8 place-items-center rounded-full bg-fill-2 text-[13px] font-semibold text-text ring-2 ring-panel">나</span>
          <span className="grid size-8 place-items-center rounded-full border border-dashed border-accent bg-panel text-[16px] leading-none text-accent ring-2 ring-panel">
            +
          </span>
        </div>
        <div>
          <h2 id="invite-nudge" className="text-[15px] font-semibold">
            팀원을 초대해 보세요
          </h2>
          <p className="mt-1 text-[13px] text-text-2">링크 하나를 보내거나 깃허브 아이디 · 이메일로 초대할 수 있어요.</p>
        </div>
        <Link href={`/p/${slug}/members?invite=1`} className="btn-primary h-11 min-h-11 sm:h-10 sm:min-h-10">
          초대하기
        </Link>
      </div>
    </section>
  );
}
