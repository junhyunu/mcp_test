import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "@/lib/guard";
import { safeNext } from "@/lib/next-path";
import { isValidSlug } from "@/lib/slug";
import { isValidInviteCode } from "@/lib/members";
import { TopBar } from "@/components/top-bar";
import { JoinPanel, Notice } from "@/app/join/[code]/join-view";

export const metadata = { title: "프로젝트 참여" };

type Peek = {
  valid: boolean;
  slug: string | null;
  project_name: string | null;
  member_count: number | null;
  already_member: boolean;
  blocked: boolean;
};

// 초대 링크 → 참여 확인. 코드는 화면에 다시 보여 주지 않는다
export default async function JoinPage({ params }: PageProps<"/join/[code]">) {
  const { code } = await params;
  const viewer = await requireMember(`/join/${encodeURIComponent(code)}`);

  // 모양이 틀린 코드는 DB 에 묻지 않고 "더 이상 쓸 수 없어요" 화면으로
  let peek: Peek | null = null;
  if (isValidInviteCode(code)) {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("peek_invite_link", { p_code: code });
    if (error) throw new Error("초대 링크를 확인하지 못했습니다");
    peek = data as Peek;
  }

  // 이미 팀원이면 바로 그 프로젝트로
  if (peek?.valid && peek.already_member && peek.slug && isValidSlug(peek.slug)) {
    redirect(safeNext(`/p/${peek.slug}`));
  }

  let body: React.ReactNode;
  if (!peek?.valid || !peek.slug || !peek.project_name) {
    body = <Notice title="이 초대 링크는 더 이상 쓸 수 없어요.">초대한 분께 새 링크를 부탁해 보세요.</Notice>;
  } else if (peek.blocked) {
    body = (
      <Notice title="관리자가 다시 초대해야 참여할 수 있어요">
        이 프로젝트에서 내보내진 계정은 초대 링크로 다시 들어올 수 없어요. 관리자에게 아이디나 이메일로 초대해 달라고 부탁해 보세요.
      </Notice>
    );
  } else {
    body = <JoinPanel name={peek.project_name} count={Number(peek.member_count ?? 0)} code={code} defaultRole={viewer.role} />;
  }

  return (
    <>
      <TopBar viewer={viewer} />
      <main className="mx-auto flex min-h-[calc(100dvh-56px)] max-w-[440px] flex-col justify-center break-keep px-4 py-10">
        {body}
      </main>
    </>
  );
}
