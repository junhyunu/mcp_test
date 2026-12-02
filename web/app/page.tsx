import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { loadViewer } from "@/lib/data";
import { Hero, LandingNav } from "@/components/landing/hero";
import { Features } from "@/components/landing/feature";
import { Closing, LandingFooter, Steps } from "@/components/landing/steps";
import { Reveal } from "@/components/landing/reveal";

export const metadata: Metadata = {
  title: { absolute: "dayLine — 팀이 오늘 한 일, 프로젝트마다 한눈에" },
  description:
    "할 일 · 진행률 · 작업 기록을 프로젝트별 공간에 모으고, 팀원은 링크 하나로 초대해요. 코드 폴더에서 “기록해 줘”라고 하면 Claude 가 대신 기록해요.",
};

// 로그인 전 첫 화면(랜딩). 로그인한 사람은 내 프로젝트로 보낸다
export default async function Home() {
  const viewer = await loadViewer();
  if (viewer.kind !== "guest") redirect("/projects");

  return (
    <div className="break-keep">
      <LandingNav />
      <main>
        <Hero />
        <Features />
        <Steps />
        <Closing />
      </main>
      <LandingFooter />
      <Reveal />
    </div>
  );
}
