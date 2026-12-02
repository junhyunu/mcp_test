import Link from "next/link";
import { DashboardPreview, Inert, Logo } from "@/components/landing/preview";
import { dueSoon, myToday, teamCounts } from "@/lib/dashboard";
import { SAMPLE, SAMPLE_ME, SAMPLE_PROJECTS } from "@/lib/sample";

const SIGNUP = "/login?mode=signup";

/** 주 버튼 (히어로 · 닫는 곳에 같은 이름으로 두 번) */
export function StartButton() {
  return (
    <Link href={SIGNUP} className="btn-primary min-h-12 rounded-md px-[22px] text-[15px] transition-[background-color,scale] duration-150 ease-out active:scale-[0.97]">
      무료로 시작하기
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
            로그인
          </Link>
          <Link href={SIGNUP} className="btn-primary h-11 min-h-11 px-3.5 text-[14px] transition-[background-color,scale] duration-150 ease-out active:scale-[0.97] sm:h-10 sm:min-h-10">
            시작하기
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
  const label = `예시 화면: ${SAMPLE_PROJECTS[0].name} 프로젝트 대시보드. 내 할 일 ${open.length}개, 팀 진행률 ${pct}%, 7일 안 마감 ${due}개, 팀 최근 기록이 한 화면에 보여요.`;

  return (
    <section
      aria-labelledby="hero-title"
      className="overflow-hidden border-b border-line-2 bg-[linear-gradient(180deg,var(--panel)_0%,var(--bg)_100%)]"
    >
      <div className="mx-auto grid max-w-[1120px] gap-10 px-4 pb-16 pt-10 sm:px-8 md:pt-16 lg:grid-cols-[5fr_7fr] lg:items-center lg:gap-12 lg:pb-24">
        {/* 한 줄로 쌓이는 화면(lg 미만)에서는 가운데, 나란히 놓이는 PC 에서는 왼쪽 */}
        <div className="text-center lg:text-left">
          <h1
            id="hero-title"
            className="text-balance text-[32px] font-extrabold leading-[1.25] tracking-[-0.035em] sm:text-[44px] sm:leading-[1.18] lg:text-[40px] xl:text-[46px]"
          >
            팀이 오늘 한 일,
            <br />
            프로젝트마다 한눈에
          </h1>
          <p className="mx-auto mt-[18px] max-w-[26em] text-balance text-[15px] lg:mx-0 lg:max-w-[34em] lg:text-wrap leading-[1.6] text-text-2 sm:text-[17px]">
            할 일 · 진행률 · 작업 기록을 프로젝트별 공간에 모아요. 팀원은 링크 하나로 들어와요.
          </p>
          <div className="mt-8 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-center lg:justify-start">
            <StartButton />
            <Link
              href="/login"
              className="inline-flex min-h-12 items-center justify-center rounded-md px-[18px] text-[15px] font-semibold text-text-2 transition-colors duration-150 hover:bg-panel-hover hover:text-text"
            >
              로그인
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
