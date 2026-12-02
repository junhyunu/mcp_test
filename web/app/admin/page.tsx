import { redirect } from "next/navigation";

// 관리자 화면은 프로젝트 안(/p/<slug>/admin)으로 옮겨 간다 (Task 10)
export default function AdminPage() {
  redirect("/projects");
}
