import Link from "next/link";
import { loadViewer } from "@/lib/data";
import { TopBar } from "@/components/top-bar";

// 개인정보처리방침 · 서비스 약관 공통 틀: 로그인 없이 보는 한 단(최대 68자) 문서
export const LEGAL_UPDATED = "2026년 12월 3일";
export const ISSUES_URL = "https://github.com/junhyunu/mcp_test/issues";

export async function LegalPage({
  title,
  other,
  children,
}: {
  title: string;
  /** 아래쪽에 함께 거는 다른 문서 */
  other: { href: string; label: string };
  children: React.ReactNode;
}) {
  const viewer = await loadViewer();
  return (
    <div className="break-keep">
      <TopBar viewer={viewer} />
      <main className="mx-auto max-w-[68ch] px-4 pb-16 pt-10 sm:px-6 md:pt-14">
        <article aria-labelledby="legal-title" className="text-[15px] leading-[1.75]">
          <h1 id="legal-title" className="text-balance text-[26px] font-extrabold leading-[1.3] tracking-[-0.03em] md:text-[30px]">
            {title}
          </h1>
          <p className="mt-2 text-[13px] text-text-2">
            최종 수정일 <time dateTime="2026-12-03">{LEGAL_UPDATED}</time>
          </p>
          <div className="mt-8 space-y-8">{children}</div>
        </article>
        <nav aria-label="관련 문서" className="mt-12 flex flex-wrap items-center gap-x-1 border-t border-panel-line pt-4 text-[13px] text-text-2">
          <Link href={other.href} className="-ml-2 inline-flex min-h-11 items-center rounded px-2 hover:text-text sm:min-h-10">
            {other.label}
          </Link>
          <span aria-hidden>·</span>
          <Link href="/" className="inline-flex min-h-11 items-center rounded px-2 hover:text-text sm:min-h-10">
            dayLine 처음으로
          </Link>
        </nav>
      </main>
    </div>
  );
}

/** 문서 안 한 절: 제목 + 본문 */
export function LegalSection({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="text-[18px] font-bold tracking-[-0.01em]">
        {title}
      </h2>
      <div className="mt-2 space-y-3 [&_li]:pl-1 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5 [&_a]:text-accent [&_a]:underline [&_a]:underline-offset-2 [&_strong]:font-semibold">
        {children}
      </div>
    </section>
  );
}

/** 문의 링크 (깃허브 이슈, 새 창) */
export function IssuesLink() {
  return (
    <a href={ISSUES_URL} target="_blank" rel="noopener noreferrer">
      깃허브 이슈 페이지<span className="sr-only"> (새 창)</span>
    </a>
  );
}
