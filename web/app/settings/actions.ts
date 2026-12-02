"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { friendlyError, ROLE_LIST } from "@/lib/ui";
import { githubIdError, nameError, profileErrorField } from "@/lib/profile";
import type { FormState } from "@/app/actions";

// ---------- 내 정보 ----------

export async function updateMyInfo(_: FormState, form: FormData): Promise<FormState> {
  const github_id = String(form.get("github_id") ?? "").trim();
  const name = String(form.get("name") ?? "").trim();
  const role = String(form.get("role") ?? "");
  const values = { github_id, name, role };
  if (!github_id) return { error: "깃허브 아이디를 적어 주세요.", field: "github_id", values };
  const badName = nameError(name);
  if (badName) return { error: badName, field: "name", values };
  if (!(ROLE_LIST as readonly string[]).includes(role)) return { error: "기본 직군을 골라 주세요.", field: "role", values };

  const supabase = await createClient();
  const { data: me } = await supabase.rpc("current_member");
  if (!me) return { error: "프로필을 등록한 계정이 아니에요.", values };
  // 아이디 규칙은 아이디를 바꿀 때만 본다 (규칙 전에 만든 아이디는 그대로 두고 이름 · 직군을 고칠 수 있다). DB 도 같다
  if (github_id !== me) {
    const badId = githubIdError(github_id);
    if (badId) return { error: badId, field: "github_id", values };
  }

  // 아이디를 바꾸면 할 일 · 기록 · 키의 아이디도 DB 가 함께 바꾼다
  const { data, error } = await supabase
    .from("members")
    .update({ github_id, name, role })
    .eq("github_id", me)
    .select("github_id");
  if (error) return { error: friendlyError(error), field: profileErrorField(error), values };
  if (!data?.length) return { error: "내 정보만 고칠 수 있어요.", values };
  revalidatePath("/", "layout");
  return { ok: "저장했어요." };
}

// ---------- Claude 연결 키 ----------

export type KeyState = (FormState & { key?: string }) | undefined;

/** 새 키 발급. 원문은 이 응답에서 한 번만 돌려주고 어디에도 저장 · 기록하지 않는다 */
export async function createKey(_: KeyState, form: FormData): Promise<KeyState> {
  const label = String(form.get("label") ?? "").trim().slice(0, 40);
  if (!label) return { error: "키 이름을 적어 주세요. 예: 집 노트북" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_api_key", { p_label: label });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/settings/keys");
  return { ok: "키를 만들었습니다. 지금 복사해 두세요. 이 화면을 벗어나면 다시 볼 수 없습니다.", key: data as string };
}

export async function revokeKey(id: number): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_api_key", { p_id: id });
  if (error) return { error: friendlyError(error) };
  revalidatePath("/settings/keys");
  return { ok: "폐기했습니다." };
}
