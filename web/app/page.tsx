import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { loadViewer } from "@/lib/data";
import { LANDING } from "@/lib/landing-copy";
import { Hero, LandingNav } from "@/components/landing/hero";
import { Features } from "@/components/landing/feature";
import { Closing, LandingFooter, Steps } from "@/components/landing/steps";
import { Reveal } from "@/components/landing/reveal";

export const metadata: Metadata = {
  title: { absolute: LANDING.meta.title },
  description: LANDING.meta.description,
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
