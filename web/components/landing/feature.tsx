import { ChatFragment, Inert, InviteFragment, ProjectMenuFragment } from "@/components/landing/preview";
import { Lines } from "@/components/landing/hero";
import { REVEAL } from "@/components/landing/reveal-class";
import { LANDING } from "@/lib/landing-copy";

// 기능 세 구간의 오른쪽 예시 화면. 글(제목 · 설명 · alt)은 landing-copy.ts 의 features 와 순서대로 짝을 이룬다
const FRAGS = [<ProjectMenuFragment key="menu" />, <InviteFragment key="invite" />, <ChatFragment key="chat" />];

/** 기능 세 줄: 왼쪽 제목과 설명 · 오른쪽 실제 화면 조각. 줄 사이는 선 없이 여백만.
 *  PC(lg)는 세 줄 높이를 가장 큰 조각(내 프로젝트 메뉴)에 맞추고(globals.css 의 --landing-row-fit) 글과 조각을 세로 가운데에 둔다.
 *  한 줄로 쌓이는 화면(lg 미만)에서는 글은 가운데, 화면 조각은 블록째 가운데 (조각 안 정렬은 그대로) */
export function Features() {
  return (
    <section aria-labelledby="features-title">
      <h2 id="features-title" className="sr-only">
        {LANDING.featuresHeading}
      </h2>
      <div className="mx-auto grid max-w-[1120px] gap-[var(--landing-row-gap-sm)] px-4 sm:px-8 lg:pt-[var(--landing-features-top)] md:gap-[var(--landing-row-gap-md)] lg:auto-rows-[var(--landing-row-fit)] lg:gap-[var(--landing-row-gap)]">
        {LANDING.features.map((f, i) => (
          <article
            key={f.title}
            data-reveal
            className={`${REVEAL} grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center lg:gap-16`}
          >
            <div className="text-center lg:text-left">
              <h3 className="text-[length:var(--landing-section-title-size-sm)] font-bold leading-[1.3] tracking-[-0.02em] md:text-[length:var(--landing-section-title-size)] md:leading-[1.25]">{f.title}</h3>
              <p className="mx-auto mt-2 max-w-[324px] text-[length:var(--landing-feature-body-size-sm)] leading-[1.6] text-text-2 md:mt-3 md:max-w-[36ch] md:text-[length:var(--landing-body-size)] lg:mx-0">
                <Lines lines={f.desc} />
              </p>
            </div>
            <Inert label={f.alt} className="mx-auto w-full max-w-[460px] lg:mx-0 lg:max-w-none">
              {FRAGS[i]}
            </Inert>
          </article>
        ))}
      </div>
    </section>
  );
}
