"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, ROLE_LIST } from "@/lib/ui";
import { isValidSlug } from "@/lib/slug";
import { safeNext } from "@/lib/next-path";
import { SLUG_RULE } from "@/lib/projects";
import type { FormState } from "@/app/actions";

// 내 프로젝트 화면의 쓰기: 프로젝트 만들기 · 받은 초대 답하기.
// 프로젝트 id 는 화면에서 받지 않는다 (만들 때는 주소만, 초대는 초대 번호 — 내 초대인지는 DB 함수가 본다)

const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const isRole = (r: unknown): r is string => typeof r === "string" && (ROLE_LIST as readonly string[]).includes(r);
const isId = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n > 0;

/** 오류 문구가 어느 칸 때문인지 */
function fieldOf(message: string): string | undefined {
  if (message.includes("주소")) return "slug";
  if (message.includes("이름")) return "name";
  if (message.includes("설명")) return "description";
  if (message.includes("직군")) return "role";
  return undefined;
}

export async function createProject(_: FormState, form: FormData): Promise<FormState> {
  const name = str(form, "name");
  const slug = str(form, "slug").toLowerCase();
  const description = str(form, "description");
  const role = str(form, "role");
  const values = { name, slug, description, role };

  if (!name) return { error: "프로젝트 이름을 적어 주세요.", field: "name", values };
  if (name.length > 40) return { error: "프로젝트 이름은 40자까지 적을 수 있어요.", field: "name", values };
  if (!isValidSlug(slug)) return { error: SLUG_RULE, field: "slug", values };
  if (description.length > 120) return { error: "설명은 120자까지 적을 수 있어요.", field: "description", values };
  if (!isRole(role)) return { error: "이 프로젝트에서 맡을 직군을 골라 주세요.", field: "role", values };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_project", {
    p_slug: slug,
    p_name: name,
    p_description: description,
    p_role: role,
  });
  if (error) {
    const message = friendlyError(error);
    return { error: message, field: fieldOf(message), values };
  }

  revalidatePath("/projects");
  const created = typeof data === "string" && isValidSlug(data) ? data : slug;
  redirect(safeNext(`/p/${created}`));
}

/** 받은 초대에 답한다. 수락하면 그 프로젝트로 이동, 거절하면 짧은 확인 문구 */
export async function answerInvitation(id: number, accept: boolean, role: string): Promise<FormState> {
  if (!isId(id)) return { error: "초대를 찾지 못했어요. 새로고침해 주세요." };
  if (accept && !isRole(role)) return { error: "이 프로젝트에서 맡을 직군을 골라 주세요." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("answer_invitation", {
    p_id: id,
    p_accept: accept === true,
    p_role: accept ? role : null,
  });
  if (error) return { error: friendlyError(error) };

  revalidatePath("/projects");
  if (accept) {
    redirect(typeof data === "string" && isValidSlug(data) ? safeNext(`/p/${data}`) : "/projects");
  }
  return { ok: "초대를 거절했어요." };
}
