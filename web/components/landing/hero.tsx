import { Fragment } from "react";
import Link from "next/link";
import { DashboardPreview, Inert, Logo } from "@/components/landing/preview";
import { dueSoon, myToday, teamCounts } from "@/lib/dashboard";
import { LANDING } from "@/lib/landing-copy";
import { SAMPLE, SAMPLE_ME, SAMPLE_PROJECTS } from "@/lib/sample";

const SIGNUP = "/login?mode=signup";

/** 글 배열을 줄마다 끊어 보여 준다 (landing-copy.ts 에서 ["첫 줄", "둘째 줄"] 로 나눈 자리) */
export function Lines({ lines }: { lines: readonly string[] }) {
  return lines.map((line, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {line}
    </Fragment>
  ));
}

/** 주 버튼 (히어로 · 닫는 곳에 두 번. 글은 landing-copy.ts) */
export function StartButton({ label }: { label: string }) {
  return (
    <Link href={SIGNUP} className="btn-primary min-h-12 rounded-md px-[22px] text-[15px] transition-[background-color,scale] duration-150 ease-out active:scale-[0.97]">
      {label}
    </Link>
  );
}

/** 맨 위 줄: 로고 · 로그인 · 시작하기 (56px) */
export function LandingNav() {
  return (
    <header className="bg-panel">
      <div className="mx-auto flex h-14 max-w-[1120px] items-center gap-1 px-4 sm:gap-2 sm:px-8">
        <Logo className="text-[15px]" />
        <nav aria-label="계정" className="ml-auto flex items-center gap-1 sm:gap-2">
          <Link
            href="/login"
            className="inline-flex h-11 items-center rounded px-3 text-[14px] font-medium text-text-2 transition-colors duration-150 hover:bg-panel-hover hover:text-text sm:h-10"
          >
            {LANDING.nav.login}
          </Link>
          <Link href={SIGNUP} className="btn-primary h-11 min-h-11 px-3.5 text-[14px] transition-[background-color,scale] duration-150 ease-out active:scale-[0.97] sm:h-10 sm:min-h-10">
            {LANDING.nav.start}
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function Hero() {
  const { open } = myToday(SAMPLE.tasks, SAMPLE_ME, SAMPLE.today);
  const pct = teamCounts(SAMPLE.tasks).pct;
  const due = dueSoon(SAMPLE.tasks, SAMPLE.today, SAMPLE_ME).total;
  const label = LANDING.hero.previewAlt({ project: SAMPLE_PROJECTS[0].name, open: open.length, pct, due });

  return (
    <section
      aria-labelledby="hero-title"
      className="overflow-hidden bg-[linear-gradient(180deg,var(--panel)_0%,var(--bg)_100%)]"
    >
      <div className="mx-auto grid max-w-[1120px] gap-10 px-4 pb-[var(--landing-section-gap-sm)] pt-10 sm:px-8 md:pb-[var(--landing-section-gap-md)] md:pt-16 lg:grid-cols-[5fr_7fr] lg:items-center lg:gap-12 lg:pb-[var(--landing-section-gap)]">
        {/* 한 줄로 쌓이는 화면(lg 미만)에서는 가운데, 나란히 놓이는 PC 에서는 왼쪽 */}
        <div className="text-center lg:text-left">
          <h1
            id="hero-title"
            className="text-balance text-[length:var(--landing-hero-title-size-sm)] font-bold leading-[1.25] lg:font-semibold tracking-[-0.035em] sm:text-[length:var(--landing-hero-title-size-md)] sm:leading-[1.18] lg:text-[length:var(--landing-hero-title-size-lg)] xl:text-[length:var(--landing-hero-title-size)]"
          >
            <Lines lines={LANDING.hero.titleLines} />
          </h1>
          <p className="mx-auto mt-3 max-w-[26em] text-balance text-[length:var(--landing-hero-sub-size-sm)] lg:mx-0 lg:max-w-[34em] lg:text-wrap leading-[1.6] text-text-2 sm:text-[length:var(--landing-hero-sub-size)]">
            <Lines lines={LANDING.hero.subline} />
          </p>
          <div className="mt-5 flex flex-col items-stretch gap-2 sm:mt-8 sm:flex-row sm:items-center sm:justify-center lg:justify-start">
            <StartButton label={LANDING.hero.primary} />
            <Link
              href="/login"
              className="inline-flex min-h-12 items-center justify-center rounded-md px-[18px] text-[15px] font-semibold text-text-2 transition-colors duration-150 hover:bg-panel-hover hover:text-text"
            >
              {LANDING.hero.secondary}
            </Link>
          </div>
        </div>
        {/* 한 줄로 쌓이는 화면(lg 미만)에서는 내용 폭에 맞춰 가운데 (최대 820px),
            PC 에서는 오른쪽 화면 밖으로 이어진다 (히어로가 overflow-hidden 이라 가로 스크롤은 생기지 않는다) */}
        <Inert label={label} className="min-w-0 lg:-mr-[180px]">
          <div className="mx-auto w-full max-w-[820px] lg:mx-0 lg:w-[820px]">
            <DashboardPreview />
          </div>
        </Inert>
      </div>
    </section>
  );
}
