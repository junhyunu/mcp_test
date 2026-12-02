import { ChatFragment, Inert, InviteFragment, ProjectMenuFragment } from "@/components/landing/preview";
import { REVEAL } from "@/components/landing/reveal-class";
import { SAMPLE_PROJECTS } from "@/lib/sample";

const FEATURES = [
  {
    label: "공간",
    title: "프로젝트마다 한 공간",
    desc: "프로젝트를 만들면 그 팀만 쓰는 공간이 생겨요. 다른 프로젝트 기록과 섞이지 않아요.",
    alt: `예시 화면: 내 프로젝트 메뉴. ${SAMPLE_PROJECTS.map((p) => p.name).join(", ")} 중 하나로 바로 옮겨 가고, 프로젝트를 더 만들 수 있어요.`,
    frag: <ProjectMenuFragment />,
  },
  {
    label: "초대",
    title: "링크 하나로 초대",
    desc: "링크를 보내면 팀원이 바로 들어와요. 깃허브 아이디나 이메일로도 초대할 수 있어요.",
    alt: "예시 화면: 초대 링크를 복사한 모습. 12월 9일까지 쓸 수 있고 2명이 참여했어요.",
    frag: <InviteFragment />,
  },
  {
    label: "기록",
    title: "Claude 가 대신 기록",
    desc: "코드 폴더에서 “기록해 줘”라고 말하면 Claude 가 맞는 프로젝트를 찾아 남겨요.",
    alt: `예시 화면: "로그인 화면 다 했어. 기록해 줘"라고 말하자 ${SAMPLE_PROJECTS[0].name}에 기록되고, 할 일이 완료로 바뀐 모습.`,
    frag: <ChatFragment />,
  },
];

/** 기능 세 줄: 왼쪽 작은 라벨 · 가운데 제목과 설명 · 오른쪽 실제 화면 조각, 줄 사이 얇은 선.
 *  한 줄로 쌓이는 화면(lg 미만)에서는 글은 가운데, 화면 조각은 블록째 가운데 (조각 안 정렬은 그대로) */
export function Features() {
  return (
    <section aria-labelledby="features-title" className="pb-8 pt-12 md:pb-14 md:pt-[72px]">
      <h2 id="features-title" className="sr-only">
        dayLine 으로 하는 일
      </h2>
      <div className="mx-auto max-w-[1120px] px-4 sm:px-8">
        {FEATURES.map((f) => (
          <article
            key={f.label}
            data-reveal
            className={`${REVEAL} grid items-start gap-4 border-t border-panel-line py-8 md:py-12 lg:grid-cols-[200px_1fr_1fr] lg:gap-10`}
          >
            <p className="text-[13px] font-semibold leading-[1.45] text-center text-text-2 lg:pt-1.5 lg:text-left">{f.label}</p>
            <div className="text-center lg:text-left">
              <h3 className="text-[22px] font-bold leading-[1.3] tracking-[-0.02em] md:text-[28px] md:leading-[1.25]">{f.title}</h3>
              <p className="mx-auto mt-2 max-w-[36ch] text-[15px] lg:mx-0 leading-[1.6] text-text-2">{f.desc}</p>
            </div>
            <Inert label={f.alt} className="mx-auto w-full max-w-[460px] pt-2 lg:mx-0 lg:max-w-none lg:pt-0">
              {f.frag}
            </Inert>
          </article>
        ))}
      </div>
    </section>
  );
}
