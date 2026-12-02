import "server-only";
import { notFound, redirect } from "next/navigation";
import { loadProject, loadViewer, type Viewer } from "@/lib/data";

/** 프로필까지 있는 사람만 통과. 로그인 전이면 로그인으로, 프로필이 없으면 등록으로 보낸 뒤 next 로 돌아온다 */
export async function requireMember(next: string): Promise<Extract<Viewer, { kind: "member" }>> {
  const viewer = await loadViewer();
  if (viewer.kind === "guest") redirect(`/login?next=${encodeURIComponent(next)}`);
  if (viewer.kind === "unlinked") redirect(`/welcome?next=${encodeURIComponent(next)}`);
  return viewer;
}

/** /p/<slug> 아래 모든 화면의 문. 없는 프로젝트와 내 프로젝트가 아닌 것은 똑같이 찾을 수 없음 */
export async function requireProject(slug: string) {
  const viewer = await requireMember(`/p/${slug}`);
  const data = await loadProject(slug);
  if (!data) notFound();
  return { viewer, ...data };
}
