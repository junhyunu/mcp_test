import { redirect } from "next/navigation";

// 옛 주소. 관리 화면은 프로젝트마다 /p/<slug>/members (관리자는 관리 탭)에 있으므로 내 프로젝트로 보낸다 (로그인 전이면 거기서 로그인으로)
export default function AdminPage() {
  redirect("/projects");
}
