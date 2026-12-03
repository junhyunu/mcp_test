import Link from "next/link";
import { BackIcon } from "@/components/discuss/bits";
import { DiscussionForm, type TaskChoice } from "@/components/discuss/discussion-form";

/** 논의 올리기 화면 (데이터는 부르는 쪽이 준다) */
export function NewDiscussionView({ slug, tasks, today }: { slug: string; tasks: TaskChoice[]; today: string }) {
  return (
    <main className="mx-auto max-w-[720px] px-4 pb-16 pt-2 sm:px-6 sm:pt-4">
      <Link
        href={`/p/${slug}/discuss`}
        className="-ml-2 inline-flex h-11 items-center gap-1 rounded px-2 text-[13px] text-text-2 hover:bg-fill hover:text-text sm:h-10"
      >
        <BackIcon />
        논의 목록
      </Link>
      <h1 className="mt-1 text-[20px] font-bold leading-7 tracking-[-0.015em]">논의 올리기</h1>
      <p className="mt-1 text-[13px] text-text-2 break-keep">정할 거리를 올리면 팀원이 투표하고 댓글로 의견을 남겨요.</p>
      <section aria-label="논의 올리기 폼" className="panel mt-4 px-4 py-5 sm:px-6 sm:py-6">
        <DiscussionForm slug={slug} tasks={tasks} today={today} />
      </section>
    </main>
  );
}
