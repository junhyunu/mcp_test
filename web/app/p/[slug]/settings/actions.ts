"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, ROLE_LIST } from "@/lib/ui";
import { isValidSlug } from "@/lib/slug";
import { PROJECT_NAME_MAX, PROJECT_DESC_MAX, sameProjectName } from "@/lib/project-settings";
import type { FormState } from "@/app/actions";

// 프로젝트 설정의 쓰기. 첫 인자는 항상 slug 이고, 프로젝트 id 는 화면에서 받지 않는다.
// slug → 프로젝트는 RLS 가 걸린 select 로 찾으므로 내 프로젝트가 아니면 여기서 멈춘다.
// 관리자인지 · 마지막 관리자인지는 DB(RLS · 함수)가 다시 본다. 화면이 버튼을 숨기는 것은 편의일 뿐이다.

const NO_PROJECT = "프로젝트가 없거나 내 프로젝트가 아니에요. 새로고침해 주세요.";
const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

async function findProject(slug: string) {
  if (typeof slug !== "string" || !isValidSlug(slug)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").select("id,name").eq("slug", slug).maybeSingle();
  if (error || !data) return null;
  return { supabase, id: data.id as number, name: String(data.name) };
}

/** 이름 · 설명 · 직군이 바뀌면 상단 바(전환기) · 대시보드 · 내 프로젝트 카드가 모두 다시 그려져야 한다 */
function refreshProject(slug: string) {
  revalidatePath(`/p/${slug}`, "layout");
  revalidatePath("/projects");
}

// ---------- 프로젝트 정보 (관리자) ----------

export async function updateProject(slug: string, _: FormState, form: FormData): Promise<FormState> {
  const name = str(form, "name");
  const description = str(form, "description");
  const values = { name, description };
  if (!name) return { error: "프로젝트 이름을 적어 주세요.", field: "name", values };
  if (Array.from(name).length > PROJECT_NAME_MAX)
    return { error: `프로젝트 이름은 ${PROJECT_NAME_MAX}자까지 적을 수 있어요.`, field: "name", values };
  if (Array.from(description).length > PROJECT_DESC_MAX)
    return { error: `설명은 ${PROJECT_DESC_MAX}자까지 적을 수 있어요.`, field: "description", values };

  const p = await findProject(slug);
  if (!p) return { error: NO_PROJECT, values };
  // RLS: 그 프로젝트 관리자만 바뀐다. 관리자가 아니면 0줄이 바뀐다
  const { data, error } = await p.supabase
    .from("projects")
    .update({ name, description: description || null })
    .eq("id", p.id)
    .select("id");
  if (error) {
    const message = friendlyError(error);
    return { error: message, field: message.includes("설명") ? "description" : message.includes("이름") ? "name" : undefined, values };
  }
  if (!data?.length) return { error: "관리자만 프로젝트 정보를 바꿀 수 있어요.", values };
  refreshProject(slug);
  return { ok: "저장했어요.", values };
}

// ---------- 내 직군 ----------

export async function setMyRole(slug: string, role: string): Promise<FormState> {
  if (typeof role !== "string" || !(ROLE_LIST as readonly string[]).includes(role))
    return { error: "직군은 개발 · 디자인 · PO · 마케팅 중에서 골라 주세요." };
  if (typeof slug !== "string" || !isValidSlug(slug)) return { error: NO_PROJECT };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_my_role", { p_project: slug, p_role: role });
  if (error) return { error: friendlyError(error) };
  // 내 할 일의 직군도 따라 바뀐다 (대시보드 직군별 진행률 · 팀원 화면)
  refreshProject(slug);
  return { ok: `이 프로젝트에서 내 직군을 ${role}${role === "디자인" || role === "마케팅" ? "으로" : "로"} 바꿨어요.` };
}

// ---------- 나가기 · 삭제 ----------

export async function leaveProject(slug: string): Promise<FormState> {
  if (typeof slug !== "string" || !isValidSlug(slug)) return { error: NO_PROJECT };
  const supabase = await createClient();
  const { error } = await supabase.rpc("leave_project", { p_project: slug });
  if (error) return { error: friendlyError(error) };
  refreshProject(slug);
  // 알림 문구는 /projects 가 정해 둔 것만 보여 준다 (주소로 다른 글자를 띄울 수 없다)
  redirect("/projects?done=left");
}

/** 폼의 confirm 값이 프로젝트 이름과 (앞뒤 공백을 빼고) 똑같아야 지운다. 화면의 버튼 잠금과 같은 조건을 여기서 다시 본다 */
export async function deleteProject(slug: string, _: FormState, form: FormData): Promise<FormState> {
  const confirm = String(form.get("confirm") ?? "");
  const values = { confirm };
  const p = await findProject(slug);
  if (!p) return { error: NO_PROJECT, values };
  if (!sameProjectName(confirm, p.name)) {
    return { error: "프로젝트 이름이 맞지 않아요. 위에 보이는 이름을 그대로 적어 주세요.", field: "confirm", values };
  }
  const { error } = await p.supabase.rpc("delete_project", { p_project: slug });
  if (error) return { error: friendlyError(error), values };
  refreshProject(slug);
  redirect("/projects?done=deleted");
}
