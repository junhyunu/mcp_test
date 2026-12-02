import Link from "next/link";
import { loadProjects } from "@/lib/data";
import { requireMember } from "@/lib/guard";
import { TopBar } from "@/components/top-bar";

export const metadata = { title: "내 프로젝트" };

// 임시 목록 (카드 · 프로젝트 추가 · 받은 초대는 Task 8)
export default async function ProjectsPage() {
  const viewer = await requireMember("/projects");
  const projects = await loadProjects();

  return (
    <>
      <TopBar viewer={viewer} projects={projects} />
      <main className="mx-auto max-w-[960px] px-4 pb-16 pt-5 sm:px-6">
        <header className="mb-4">
          <h1 className="text-[22px] font-semibold tracking-tight">내 프로젝트</h1>
        </header>
        {projects.length === 0 ? (
          <p className="panel px-4 py-6 text-[13px] text-text-2">아직 프로젝트가 없어요. 초대 링크를 받았다면 그 링크를 열어 주세요.</p>
        ) : (
          <ul className="panel" aria-label="내 프로젝트">
            {projects.map((p) => (
              <li key={p.slug} className="row-line">
                <Link href={`/p/${p.slug}`} title={p.name} className="row-hover block truncate px-4 py-3 text-[14px] font-medium">
                  {p.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
