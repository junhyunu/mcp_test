import { requireMember } from "@/lib/guard";

// 로그인 · 프로필 검사를 loading.tsx 의 스트리밍보다 먼저 해서, 로그인 전 방문자에게 진짜 307 을 준다.
// (프로젝트 팀원인지는 각 화면의 requireProject 가 본다)
export default async function ProjectLayout({ children, params }: LayoutProps<"/p/[slug]">) {
  const { slug } = await params;
  await requireMember(`/p/${slug}`);
  return children;
}
