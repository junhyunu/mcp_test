import Link from "next/link";
import { Logo } from "@/components/landing/preview";
import { StartButton } from "@/components/landing/hero";
import { REVEAL } from "@/components/landing/reveal-class";

const STEPS = [
  ["가입하기", "이메일이나 구글 계정으로"],
  ["프로젝트 만들기", "이름만 적으면 돼요"],
  ["팀원 초대", "링크를 보내요"],
  ["폴더에서 “기록해 줘”", "Claude 가 대신 적어요"],
] as const;

// 단계 사이 선: 휴대폰은 동그라미 아래 세로선, PC 는 동그라미 사이만 가로선 (양쪽 8px 띄움)
const LINE =
  "not-last:after:absolute not-last:after:left-4 not-last:after:top-10 not-last:after:-bottom-4 not-last:after:w-px not-last:after:bg-panel-line md:not-last:after:inset-x-auto md:not-last:after:left-[calc(50%+24px)] md:not-last:after:right-[calc(16px-50%)] md:not-last:after:top-4 md:not-last:after:bottom-auto md:not-last:after:h-px md:not-last:after:w-auto";

/** 시작하는 순서: PC 는 가운데 네 칸(동그라미 사이만 선), 휴대폰은 위아래로 (제목은 가운데, 목록은 내용 폭만큼의 블록을 가운데 두고 안은 왼쪽 정렬) */
export function Steps() {
  return (
    <section aria-labelledby="steps-title" data-reveal className={`${REVEAL} py-[72px] md:py-24 lg:py-[120px]`}>
      <div className="mx-auto max-w-[1120px] px-4 sm:px-8">
        <h2 id="steps-title" className="mb-8 text-balance text-[24px] font-extrabold leading-[1.3] tracking-[-0.03em] text-center md:mb-10 md:text-[32px]">
          시작하는 순서
        </h2>
        <ol className="mx-auto grid w-fit max-w-[960px] md:w-auto gap-5 md:grid-cols-4 md:gap-2">
          {STEPS.map(([title, sub], i) => (
            <li key={title} className={`relative grid grid-cols-[32px_1fr] gap-x-3.5 md:block md:text-center ${LINE}`}>
              <span className="num relative z-[1] row-span-2 grid size-8 place-items-center rounded-full bg-panel text-[14px] font-semibold text-accent shadow-[0_0_0_1px_var(--panel-line)] md:mx-auto">
                {i + 1}
              </span>
              <p className="mt-1 text-[16px] font-bold tracking-[-0.01em] md:mt-3.5">{title}</p>
              <p className="col-start-2 mt-1 text-[14px] text-text-2">{sub}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** 닫는 곳: 화면 끝까지 이어지는 띠(패널 색). 안쪽은 다른 구간과 같은 폭.
 *  md 이상은 한 줄 (왼쪽 제목과 설명 · 오른쪽 주 버튼과 로그인 줄), 휴대폰은 가운데로 쌓는다. 띠 바로 아래가 바닥글 */
export function Closing() {
  return (
    <section aria-labelledby="close-title" className="bg-panel">
      <div
        data-reveal
        className={`${REVEAL} mx-auto flex max-w-[1120px] flex-col items-center gap-8 px-4 py-14 text-center sm:px-8 md:flex-row md:justify-between md:gap-10 md:py-16 md:text-left lg:py-20`}
      >
        <div>
          <h2 id="close-title" className="text-balance text-[24px] font-extrabold leading-[1.3] tracking-[-0.03em] md:text-[28px]">
            지금 프로젝트를 만들어 보세요
          </h2>
          <p className="mt-2 text-balance text-[15px] leading-[1.6] text-text-2 md:text-[16px]">가입하고 이름만 적으면 바로 시작해요</p>
        </div>
        <div className="flex w-full shrink-0 flex-col items-stretch md:w-auto md:items-end">
          <StartButton />
          <p className="mt-2 text-[14px] text-text-2">
            이미 계정이 있나요?{" "}
            <Link
              href="/login"
              className="-mr-1 inline-flex min-h-11 items-center rounded px-1 font-semibold text-accent underline-offset-2 hover:underline sm:min-h-10"
            >
              로그인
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
        <span>팀의 할 일과 작업 기록</span>
        <nav aria-label="약관" className="flex items-center sm:ml-auto">
          <Link href="/privacy" className="-ml-2 inline-flex min-h-11 items-center rounded px-2 transition-colors duration-150 hover:text-text sm:min-h-10">
            개인정보처리방침
          </Link>
          <span aria-hidden>·</span>
          <Link href="/terms" className="inline-flex min-h-11 items-center rounded px-2 transition-colors duration-150 hover:text-text sm:min-h-10">
            서비스 약관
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
          깃허브
          <span className="sr-only">(새 창)</span>
        </a>
      </div>
    </footer>
  );
}
