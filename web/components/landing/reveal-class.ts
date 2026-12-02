// 등장 효과 클래스. 서버 컴포넌트(기능 · 단계)가 쓰는 문자열이라 클라이언트 모듈(reveal.tsx) 밖에 둔다

/** 등장 효과를 받을 요소에 붙이는 클래스 (data-reveal 과 같이, reveal.tsx 가 reveal-wait 를 붙였다 뗀다). 200ms · opacity · translate 만 */
export const REVEAL =
  "transition-[opacity,translate] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] [&.reveal-wait]:translate-y-3 [&.reveal-wait]:opacity-0 motion-reduce:[&.reveal-wait]:translate-y-0 motion-reduce:[&.reveal-wait]:opacity-100";
