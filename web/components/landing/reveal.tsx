"use client";

import { useEffect } from "react";

// 숨길 때의 모양은 reveal-class.ts 의 REVEAL (서버 컴포넌트가 쓰는 문자열이라 여기 두지 않는다)
/**
 * 등장 효과 (점진적 향상): 서버가 그린 내용은 처음부터 보인다.
 * 자바스크립트가 돌면 아직 화면 아래에 있는 [data-reveal] 만 잠깐 숨겼다가, 화면에 들어올 때 한 번 나타낸다.
 * 움직임 줄이기 설정이면 아무것도 하지 않는다.
 */
export function Reveal() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const below = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]")).filter(
      (el) => el.getBoundingClientRect().top > window.innerHeight,
    );
    if (below.length === 0) return;

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.remove("reveal-wait");
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    below.forEach((el) => {
      el.classList.add("reveal-wait");
      io.observe(el);
    });
    return () => {
      io.disconnect();
      below.forEach((el) => el.classList.remove("reveal-wait"));
    };
  }, []);

  return null;
}
