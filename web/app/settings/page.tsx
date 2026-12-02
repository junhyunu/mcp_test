import { loadProjects } from "@/lib/data";
import { requireMember } from "@/lib/guard";
import { SettingsView } from "@/components/settings/settings-view";

export const metadata = { title: "내 정보" };

// 내 계정: 프로필(이름 · 깃허브 아이디 · 기본 직군) · 내 활동 · Claude 연결 키.
// 프로젝트 나가기 · 프로젝트별 직군은 각 프로젝트 설정(/p/<slug>/settings)에서 한다
export default async function SettingsPage() {
  const viewer = await requireMember("/settings");
  const projects = await loadProjects();
  return <SettingsView viewer={viewer} projects={projects} />;
}
