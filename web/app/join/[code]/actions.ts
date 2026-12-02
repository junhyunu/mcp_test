"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, ROLE_LIST } from "@/lib/ui";
import { isValidSlug } from "@/lib/slug";
import { safeNext } from "@/lib/next-path";
import { isValidInviteCode } from "@/lib/members";
import type { FormState } from "@/app/actions";

const GONE = "이 초대 링크는 더 이상 쓸 수 없어요. 초대한 분께 새 링크를 부탁해 보세요.";

/** 초대 링크로 참여. 성공하면 그 프로젝트 대시보드로 간다. 코드는 기록하지 않는다 */
export async function joinByLink(code: string, _: FormState, form: FormData): Promise<FormState> {
  const role = String(form.get("role") ?? "");
  const values = { role };
  if (!isValidInviteCode(code)) return { error: GONE, values };
  if (!(ROLE_LIST as readonly string[]).includes(role)) {
    return { error: "이 프로젝트에서 맡을 직군을 골라 주세요.", field: "role", values };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("join_by_link", { p_code: code, p_role: role });
  if (error) return { error: friendlyError(error), values };

  revalidatePath("/projects");
  const slug = typeof data === "string" && isValidSlug(data) ? data : null;
  if (!slug) redirect("/projects");
  revalidatePath(`/p/${slug}`);
  revalidatePath(`/p/${slug}/members`);
  redirect(safeNext(`/p/${slug}`));
}
