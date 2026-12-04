"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { dbMessage, friendlyError, ROLE_LIST } from "@/lib/ui";
import { isValidSlug } from "@/lib/slug";
import { isLinkDays, isMemberId, normalizeInvitee, toRemovalCounts, type RemovalCounts } from "@/lib/members";
import type { FormState } from "@/app/actions";

// 팀원 · 초대 화면의 쓰기. 첫 인자는 항상 slug 이고, 프로젝트 id 는 화면에서 받지 않는다.
// 권한(관리자인지 · 내 프로젝트인지)은 DB 함수가 모두 다시 본다. 화면이 버튼을 숨기는 것은 편의일 뿐이다.
// 초대 링크 코드는 돌려주지도 기록하지도 않는다 (화면은 다시 읽은 페이지에서 받는다).

const NO_PROJECT = "프로젝트가 없거나 내 프로젝트가 아니에요. 새로고침해 주세요.";
const isId = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n > 0;
const isRole = (r: unknown): r is string => typeof r === "string" && (ROLE_LIST as readonly string[]).includes(r);

function refresh(slug: string, opts: { dashboard?: boolean; projects?: boolean } = {}) {
  revalidatePath(`/p/${slug}/members`);
  if (opts.dashboard) revalidatePath(`/p/${slug}`);
  if (opts.projects) revalidatePath("/projects");
}

// ---------- 초대 링크 ----------

export async function createInviteLink(slug: string, days: number): Promise<FormState> {
  if (!isValidSlug(slug)) return { error: NO_PROJECT };
  if (!isLinkDays(days)) return { error: "기간은 1일 · 7일 · 30일 중에서 골라 주세요." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_invite_link", { p_project: slug, p_days: days });
  if (error) return { error: friendlyError(error) };
  refresh(slug);
  return { ok: "초대 링크를 만들었어요." };
}

export async function revokeInviteLink(slug: string): Promise<FormState> {
  if (!isValidSlug(slug)) return { error: NO_PROJECT };
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_invite_link", { p_project: slug });
  if (error) return { error: friendlyError(error) };
  refresh(slug);
  return { ok: "초대 링크를 폐기했어요. 이제 이 링크로는 참여할 수 없어요." };
}

// ---------- 지정 초대 ----------

/** invite_member 가 내는 오류 중 초대 칸에 붙일 것 (나머지는 칸 아래가 아니라 폼 전체 오류) */
const INVITEE_FIELD_ERRORS = new Set(["초대할 아이디나 이메일을 적어 주세요", "이미 이 프로젝트의 팀원입니다"]);

/** 응답은 상대가 가입했는지와 상관없이 같다 */
export async function inviteMember(slug: string, _: FormState, form: FormData): Promise<FormState> {
  const raw = String(form.get("invitee") ?? "");
  const { value, error: invalid } = normalizeInvitee(raw);
  const values = { invitee: raw.trim() };
  if (invalid) return { error: invalid, field: "invitee", values };
  if (!isValidSlug(slug)) return { error: NO_PROJECT, values };

  const supabase = await createClient();
  const { error } = await supabase.rpc("invite_member", { p_project: slug, p_invitee: value });
  if (error) {
    const field = INVITEE_FIELD_ERRORS.has(dbMessage(error)) ? "invitee" : undefined;
    return { error: friendlyError(error), field, values };
  }
  refresh(slug);
  return { ok: "초대를 보냈어요. 상대가 DayLine 에 가입돼 있으면 초대가 보여요. 메일은 보내지 않아요." };
}

export async function cancelInvitation(slug: string, id: number): Promise<FormState> {
  if (!isValidSlug(slug)) return { error: NO_PROJECT };
  if (!isId(id)) return { error: "초대를 찾지 못했어요. 새로고침해 주세요." };
  const supabase = await createClient();
  // 이 주소의 프로젝트에 딸린 초대인지 먼저 본다 (RLS 로 관리자에게만 보인다)
  const { data: project } = await supabase.from("projects").select("id").eq("slug", slug).maybeSingle();
  if (!project) return { error: NO_PROJECT };
  const { data: inv } = await supabase
    .from("invitations")
    .select("id")
    .eq("id", id)
    .eq("project_id", project.id)
    .maybeSingle();
  if (!inv) return { error: "초대를 찾지 못했어요. 새로고침해 주세요." };

  const { error } = await supabase.rpc("cancel_invitation", { p_id: id });
  if (error) return { error: friendlyError(error) };
  refresh(slug);
  return { ok: "초대를 취소했어요." };
}

// ---------- 팀원 ----------

export async function previewRemoval(
  slug: string,
  member: string,
): Promise<{ counts?: RemovalCounts; error?: string }> {
  if (!isValidSlug(slug)) return { error: NO_PROJECT };
  if (!isMemberId(member)) return { error: "팀원을 찾지 못했어요. 새로고침해 주세요." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("remove_member_preview", { p_project: slug, p_member: member });
  if (error) return { error: friendlyError(error) };
  const counts = toRemovalCounts(data);
  if (!counts) return { error: "지울 개수를 계산하지 못했어요. 다시 시도해 주세요." };
  return { counts };
}

export async function removeMember(slug: string, member: string, deleteData: boolean): Promise<FormState> {
  if (!isValidSlug(slug)) return { error: NO_PROJECT };
  if (!isMemberId(member)) return { error: "팀원을 찾지 못했어요. 새로고침해 주세요." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("remove_member", {
    p_project: slug,
    p_member: member,
    p_delete_data: deleteData === true,
  });
  if (error) return { error: friendlyError(error) };
  refresh(slug, { dashboard: true, projects: true });
  const counts = toRemovalCounts(data);
  if (deleteData === true && counts) {
    return {
      ok: `내보냈어요. 할 일 ${counts.deletedTasks}개 · 기록 ${counts.deletedLogs}개를 지웠고, 할 일 ${counts.unassignedTasks}개는 담당자 없이 남았어요.`,
    };
  }
  return { ok: "내보냈어요. 할 일 · 기록은 그대로 남아 있어요." };
}

export async function setMemberAdmin(slug: string, member: string, on: boolean): Promise<FormState> {
  if (!isValidSlug(slug)) return { error: NO_PROJECT };
  if (!isMemberId(member)) return { error: "팀원을 찾지 못했어요. 새로고침해 주세요." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_member_admin", { p_project: slug, p_member: member, p_on: on === true });
  if (error) return { error: friendlyError(error) };
  // 관리자 여부는 상단 바 · 대시보드 · 내 프로젝트 카드에도 보인다
  refresh(slug, { dashboard: true, projects: true });
  return { ok: on === true ? "관리자로 지정했어요." : "관리자를 내려놓았어요." };
}

export async function setMemberRole(slug: string, member: string, role: string): Promise<FormState> {
  if (!isValidSlug(slug)) return { error: NO_PROJECT };
  if (!isMemberId(member)) return { error: "팀원을 찾지 못했어요. 새로고침해 주세요." };
  if (!isRole(role)) return { error: "직군은 개발 · 디자인 · PO · 마케팅 중에서 골라 주세요." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_member_role", { p_project: slug, p_member: member, p_role: role });
  if (error) return { error: friendlyError(error) };
  // 그 사람의 할 일 직군도 따라 바뀐다 (대시보드 직군별 진행률)
  refresh(slug, { dashboard: true });
  return { ok: `직군을 ${role}${role === "디자인" || role === "마케팅" ? "으로" : "로"} 바꿨어요.` };
}
