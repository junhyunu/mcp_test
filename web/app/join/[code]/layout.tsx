import { requireMember } from "@/lib/guard";

// 초대 링크는 proxy.ts 가 막지 않는다. 여기서 직접: 로그인 전이면 로그인으로, 프로필이 없으면 등록으로 보낸 뒤
// 이 링크로 돌아온다. loading.tsx 의 스트리밍보다 먼저 해서 로그인 전 방문자에게 진짜 307 을 준다.
export default async function JoinLayout({ children, params }: LayoutProps<"/join/[code]">) {
  const { code } = await params;
  await requireMember(`/join/${encodeURIComponent(code)}`);
  return children;
}
