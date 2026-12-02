import { redirect } from "next/navigation";

// 임시: 첫 화면은 내 프로젝트로 (랜딩은 Task 11)
export default function Home() {
  redirect("/projects");
}
