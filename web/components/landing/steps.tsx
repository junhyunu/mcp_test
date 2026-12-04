import Link from "next/link";
import { Logo } from "@/components/landing/preview";
import { StartButton } from "@/components/landing/hero";
import { REVEAL } from "@/components/landing/reveal-class";
import { LANDING } from "@/lib/landing-copy";

// 단계 사이 선: 휴대폰은 동그라미 아래 세로선, PC 는 동그라미 사이만 가로선 (양쪽 8px 띄움)
const LINE =
  "not-last:after:absolute not-last:after:left-4 not-last:after:top-10 not-last:after:-bottom-4 not-last:after:w-px not-last:after:bg-panel-line md:not-last:after:inset-x-auto md:not-last:after:left-[calc(50%+24px)] md:not-last:after:right-[calc(16px-50%)] md:not-last:after:top-4 md:not-last:after:bottom-auto md:not-last:after:h-px md:not-last:after:w-auto";

/** 시작하는 순서: PC 는 가운데 네 칸(동그라미 사이만 선), 휴대폰은 위아래로 (제목 · 목록을 내용 폭만큼의 블록으로 가운데 두고 안은 왼쪽 정렬) */
export function Steps() {
  return (
    <section aria-labelledby="steps-title" data-reveal className={`${REVEAL} pb-[var(--landing-steps-end-sm)] pt-[var(--landing-section-gap-sm)] md:py-[var(--landing-section-gap-md)] lg:py-[var(--landing-section-gap)]`}>
      {/* 휴대폰: 제목과 목록을 내용 폭만큼의 한 블록으로 가운데 두고, 제목은 목록 왼쪽 끝에 맞춘다(피그마). md 이상은 제목 가운데 */}
      <div className="mx-auto w-fit max-w-full px-4 sm:px-8 md:w-auto md:max-w-[1120px]">
        <h2 id="steps-title" className="mb-6 text-balance text-left text-[length:var(--landing-steps-title-size-sm)] font-extrabold leading-[1.3] tracking-[-0.03em] md:mb-10 md:text-center md:text-[length:var(--landing-steps-title-size)]">
          {LANDING.steps.heading}
        </h2>
        <ol className="mx-auto grid w-fit max-w-[960px] gap-4 md:w-auto md:grid-cols-4 md:gap-2">
          {LANDING.steps.items.map(({ title, desc }, i) => (
            <li key={title} className={`relative grid grid-cols-[32px_1fr] gap-x-3.5 md:block md:text-center ${LINE}`}>
              <span className="num relative z-[1] row-span-2 grid size-8 place-items-center rounded-full bg-panel text-[14px] font-semibold text-accent shadow-[0_0_0_1px_var(--panel-line)] md:mx-auto">
                {i + 1}
              </span>
              <p className="mt-1 text-[16px] font-bold tracking-[-0.01em] md:mt-3.5">{title}</p>
              <p className="col-start-2 mt-0.5 text-[14px] text-text-2 md:mt-1">{desc}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** 닫는 곳: 화면 끝까지 이어지는 띠(기본 패널 색, globals.css 의 --landing-band-bg). 안쪽은 다른 구간과 같은 폭.
 *  md 이상은 한 줄 (왼쪽 제목과 설명 · 오른쪽 주 버튼과 로그인 줄), 휴대폰은 가운데로 쌓는다. 띠 바로 아래가 바닥글 */
export function Closing() {
  return (
    <section aria-labelledby="close-title" className="bg-[var(--landing-band-bg)]">
      <div
        data-reveal
        className={`${REVEAL} mx-auto flex max-w-[1120px] flex-col items-center gap-8 px-4 py-[var(--landing-band-pad-sm)] text-center sm:px-8 md:flex-row md:justify-between md:gap-10 md:py-[var(--landing-band-pad-md)] md:text-left lg:py-[var(--landing-band-pad)]`}
      >
        <div>
          <h2 id="close-title" className="text-balance text-[length:var(--landing-closing-title-size-sm)] font-extrabold leading-[1.3] tracking-[-0.03em] md:text-[length:var(--landing-closing-title-size)]">
            {LANDING.closing.heading}
          </h2>
          <p className="mt-2 text-balance text-[length:var(--landing-body-size-sm)] leading-[1.6] text-text-2 md:text-[length:var(--landing-body-size)]">{LANDING.closing.subline}</p>
        </div>
        <div className="flex w-full shrink-0 flex-col items-stretch md:w-auto md:items-end">
          <StartButton label={LANDING.closing.cta} />
          <p className="mt-2 text-[14px] text-text-2">
            {LANDING.closing.haveAccount}{" "}
            <Link
              href="/login"
              className="-mr-1 inline-flex min-h-11 items-center rounded px-1 font-semibold text-accent underline-offset-2 hover:underline sm:min-h-10"
            >
              {LANDING.closing.login}
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}

const REPO = "https://github.com/junhyunu/mcp_test";

export function LandingFooter() {
  return (
    <footer className="border-t border-panel-line">
      <div className="mx-auto flex max-w-[1120px] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-4 text-[13px] text-text-2 sm:h-[72px] sm:px-8 sm:py-0">
        <Logo className="text-[14px]" />
        <span>{LANDING.footer.tagline}</span>
        <nav aria-label="약관" className="flex items-center sm:ml-auto">
          <Link href="/privacy" className="-ml-2 inline-flex min-h-11 items-center rounded px-2 transition-colors duration-150 hover:text-text sm:min-h-10">
            {LANDING.footer.privacy}
          </Link>
          <span aria-hidden>·</span>
          <Link href="/terms" className="inline-flex min-h-11 items-center rounded px-2 transition-colors duration-150 hover:text-text sm:min-h-10">
            {LANDING.footer.terms}
          </Link>
        </nav>
        <a
          href={REPO}
          target="_blank"
          rel="noopener noreferrer"
          className="-mr-2 inline-flex min-h-11 items-center gap-1.5 rounded px-2 transition-colors duration-150 hover:text-text sm:min-h-10"
        >
          <svg aria-hidden viewBox="0 0 16 16" width="16" height="16" fill="currentColor">
            <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38v-1.33c-2.23.48-2.7-1.07-2.7-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.06-.49.06-.49.8.06 1.23.83 1.23.83.71 1.22 1.87.87 2.33.66.07-.52.28-.87.5-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
          </svg>
          {LANDING.footer.github}
          <span className="sr-only">{LANDING.footer.newWindow}</span>
        </a>
      </div>
    </footer>
  );
}
