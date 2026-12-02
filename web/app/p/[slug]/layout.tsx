import { currentPath, requireMember } from "@/lib/guard";

// 로그인 · 프로필 검사를 loading.tsx 의 스트리밍보다 먼저 해서, 로그인 전 방문자에게 진짜 307 을 준다.
// 돌아올 주소는 proxy.ts 가 넣어 준 지금 주소(하위 경로 · 쿼리 포함).
// (프로젝트 팀원인지는 각 화면의 requireProject 가 본다 — 레이아웃은 화면 사이를 옮길 때 다시 그려지지 않는다)
export default async function ProjectLayout({ children, params }: LayoutProps<"/p/[slug]">) {
  const { slug } = await params;
  await requireMember(await currentPath(`/p/${slug}`));
  return children;
}
