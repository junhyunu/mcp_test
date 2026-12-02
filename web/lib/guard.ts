import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { loadProject, loadViewer, type Viewer } from "@/lib/data";
import { PATH_HEADER, safeNext } from "@/lib/next-path";

/** 지금 요청 주소(경로 + 쿼리). proxy.ts 가 넣어 준 헤더를 쓰고, 없으면 fallback */
export async function currentPath(fallback: string): Promise<string> {
  return safeNext((await headers()).get(PATH_HEADER), fallback);
}

/**
 * 프로필까지 있는 사람만 통과. 로그인 전이면 로그인으로, 프로필이 없으면 등록으로 보낸 뒤 next 로 돌아온다.
 * next 는 우리 사이트 안 경로만 (safeNext).
 */
export async function requireMember(next: string): Promise<Extract<Viewer, { kind: "member" }>> {
  const viewer = await loadViewer();
  if (viewer.kind !== "member") {
    const back = encodeURIComponent(safeNext(next));
    redirect(viewer.kind === "guest" ? `/login?next=${back}` : `/welcome?next=${back}`);
  }
  return viewer;
}

/**
 * /p/<slug> 아래 모든 화면의 문. 없는 프로젝트와 내 프로젝트가 아닌 것은 똑같이 찾을 수 없음.
 * next: 로그인 뒤 돌아올 주소 (하위 경로 · 쿼리 포함). 화면이 자기 주소를 넘긴다
 */
export async function requireProject(slug: string, next?: string) {
  const viewer = await requireMember(next ?? `/p/${slug}`);
  const data = await loadProject(slug);
  if (!data) notFound();
  return { viewer, ...data };
}
