"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { friendlyError } from "@/lib/ui";
import { isValidSlug } from "@/lib/slug";
import { DISCUSSION_MSG, TASK_NO_MAX, discussionFormValues, parseDiscussionForm } from "@/lib/discussions";
import type { FormState } from "@/app/actions";

// 논의 쓰기. 첫 인자는 항상 slug. DB 함수가 slug 로 프로젝트를 찾고 내가 그 팀원인지 · 권한이 있는지 검사하므로
// 여기서는 slug 모양과 숫자 · 길이를 먼저 거르고 그대로 부른다. DB 가 낸 문구(한국어)는 friendlyError 를 거쳐 화면에 간다.

const NO_PROJECT: FormState = { error: "프로젝트가 없거나 내 프로젝트가 아니에요. 새로고침해 주세요." };
const NO_DISCUSSION: FormState = { error: "논의를 찾지 못했어요. 새로고침해 주세요." };
const NO_COMMENT: FormState = { error: "댓글을 찾지 못했어요. 새로고침해 주세요." };

const INT_MAX = 2_147_483_647;
/** DB int 칸에 들어가는 양의 정수 (논의 번호) */
const isNo = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n > 0 && n <= INT_MAX;
/** DB bigint id (댓글 · 선택지). JS 에서 정확한 정수까지만 */
const isId = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n > 0;
const okSlug = (slug: unknown): slug is string => typeof slug === "string" && isValidSlug(slug);

/** 앞뒤 공백 제거. DB _disc_trim 처럼 줄바꿈 · 탭도 뺀다 */
const clean = (v: unknown) => (typeof v === "string" ? v.trim() : "");
/** 글자 수: DB char_length 처럼 코드 포인트로 센다 */
const len = (s: string) => [...s].length;

function isYmd(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

const MAX_OPTIONS = 8;
const COMMENT_MSG = "댓글은 1~1000자로 적어 주세요.";
const CONCLUSION_EMPTY = "결론을 적어 주세요.";
const CONCLUSION_LONG = "결론은 200자까지 적을 수 있어요.";

/** 목록 · 상세 · 상단 배지 · 대시보드 카드가 모두 /p/[slug] 아래라 레이아웃째 새로 읽는다 */
const refresh = (slug: string) => revalidatePath(`/p/${slug}`, "layout");
const detailPath = (slug: string, no: number) => `/p/${slug}/discuss/${no}`;

// ---------- 논의 ----------

/** 논의 올리기 (폼 칸은 parseDiscussionForm 참고). 성공하면 상세로 이동 */
export async function createDiscussion(slug: string, _: FormState, form: FormData): Promise<FormState> {
  const parsed = parseDiscussionForm(form);
  if (!parsed.ok) return { error: parsed.error, values: parsed.values };
  if (!okSlug(slug)) return { ...NO_PROJECT, values: discussionFormValues(form) };

  const v = parsed.value;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_discussion", {
    p_project: slug,
    p_title: v.title,
    p_body: v.body,
    p_kind: v.kind,
    p_options: v.options,
    p_due: v.due,
    p_task_no: v.taskNo,
    p_slack_url: v.slackUrl,
  });
  if (error) return { error: friendlyError(error), values: discussionFormValues(form) };
  const no = Number(data);
  refresh(slug);
  // redirect 는 오류를 던져 이동하므로 try 밖에서 부른다
  redirect(isNo(no) ? detailPath(slug, no) : `/p/${slug}/discuss`);
}

export type DiscussionPatch = {
  title?: string;
  body?: string;
  /** YYYY-MM-DD(한국 날짜) 또는 null = 마감 없앰 */
  due?: string | null;
  /** 하나 · 여러개, 표가 없을 때만 (DB 가 검사) */
  options?: string[];
  /** null = 할 일 연결 끊기 */
  task_no?: number | null;
  /** null · 빈 글자 = 링크 없앰 */
  slack_url?: string | null;
};

/** 논의 고치기: 올린 사람 · 관리자, 열려 있을 때만 (DB 가 검사). patch 에 있는 칸만 바꾼다 */
export async function updateDiscussion(slug: string, no: number, patch: DiscussionPatch): Promise<FormState> {
  if (!okSlug(slug)) return NO_PROJECT;
  if (!isNo(no)) return NO_DISCUSSION;
  if (patch === null || typeof patch !== "object" || Array.isArray(patch)) return { error: "고칠 내용이 올바르지 않아요. 새로고침한 뒤 다시 해 주세요." };

  const out: Record<string, unknown> = {};
  if (patch.title !== undefined) {
    const t = clean(patch.title);
    if (len(t) < 1 || len(t) > 100) return { error: DISCUSSION_MSG.title };
    out.title = t;
  }
  if (patch.body !== undefined) {
    const b = patch.body === null ? "" : clean(patch.body);
    if (len(b) > 1000) return { error: DISCUSSION_MSG.body };
    out.body = b;
  }
  if (patch.due !== undefined) {
    if (patch.due !== null && !isYmd(patch.due)) return { error: DISCUSSION_MSG.dueFormat };
    out.due = patch.due;
  }
  if (patch.options !== undefined) {
    if (!Array.isArray(patch.options)) return { error: DISCUSSION_MSG.optionCount };
    const opts = patch.options.map(clean).filter((o) => o !== "");
    if (opts.length < 2 || opts.length > MAX_OPTIONS) return { error: DISCUSSION_MSG.optionCount };
    if (opts.some((o) => len(o) > 40)) return { error: DISCUSSION_MSG.optionLength };
    out.options = opts;
  }
  if (patch.task_no !== undefined) {
    const t = patch.task_no;
    if (t !== null && !(typeof t === "number" && Number.isInteger(t) && t >= 1 && t <= TASK_NO_MAX)) {
      return { error: DISCUSSION_MSG.taskNo };
    }
    out.task_no = t;
  }
  if (patch.slack_url !== undefined) {
    const s = patch.slack_url === null ? "" : clean(patch.slack_url);
    if (len(s) > 500) return { error: DISCUSSION_MSG.slack };
    out.slack_url = s === "" ? null : s;
  }
  if (Object.keys(out).length === 0) return { ok: "바뀐 내용이 없어요." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_discussion", { p_project: slug, p_no: no, p_patch: out });
  if (error) return { error: friendlyError(error) };
  refresh(slug);
  return { ok: "고쳤어요." };
}

/** 투표: 내 표를 통째로 바꾼다. 빈 배열 = 내 표 취소 */
export async function voteDiscussion(slug: string, no: number, optionIds: number[]): Promise<FormState> {
  if (!okSlug(slug)) return NO_PROJECT;
  if (!isNo(no)) return NO_DISCUSSION;
  if (!Array.isArray(optionIds) || optionIds.length > MAX_OPTIONS || !optionIds.every(isId)) {
    return { error: "선택지가 올바르지 않아요. 새로고침해 주세요." };
  }
  const ids = [...new Set(optionIds)];

  const supabase = await createClient();
  const { error } = await supabase.rpc("vote_discussion", { p_project: slug, p_no: no, p_option_ids: ids });
  if (error) return { error: friendlyError(error) };
  refresh(slug);
  return { ok: ids.length ? "투표했어요." : "내 표를 취소했어요." };
}

/** 결론 적고 닫기 (폼 칸: conclusion). 올린 사람 · 관리자 */
export async function closeDiscussion(slug: string, no: number, _: FormState, form: FormData): Promise<FormState> {
  const raw = typeof form.get("conclusion") === "string" ? String(form.get("conclusion")) : "";
  const values = { conclusion: raw };
  const conclusion = raw.trim();
  if (!conclusion) return { error: CONCLUSION_EMPTY, values };
  if (len(conclusion) > 200) return { error: CONCLUSION_LONG, values };
  if (!okSlug(slug)) return { ...NO_PROJECT, values };
  if (!isNo(no)) return { ...NO_DISCUSSION, values };

  const supabase = await createClient();
  const { error } = await supabase.rpc("close_discussion", { p_project: slug, p_no: no, p_conclusion: conclusion });
  if (error) return { error: friendlyError(error), values };
  refresh(slug);
  return { ok: "결론을 적고 닫았어요." };
}

/**
 * 다시 열기. noDue = 마감 없앰, due = 새 마감(YYYY-MM-DD), 둘 다 없으면 마감 그대로
 * (그 마감이 이미 지났으면 DB 가 거절한다)
 */
export async function reopenDiscussion(slug: string, no: number, due: string | null, noDue: boolean): Promise<FormState> {
  if (!okSlug(slug)) return NO_PROJECT;
  if (!isNo(no)) return NO_DISCUSSION;
  if (due !== null && !isYmd(due)) return { error: DISCUSSION_MSG.dueFormat };
  const no_due = noDue === true;

  const supabase = await createClient();
  const { error } = await supabase.rpc("reopen_discussion", {
    p_project: slug,
    p_no: no,
    p_due: no_due ? null : due,
    p_no_due: no_due,
  });
  if (error) return { error: friendlyError(error) };
  refresh(slug);
  return { ok: "다시 열었어요." };
}

/** 논의 지우기: 관리자, 또는 올린 사람(남의 표 · 댓글이 없을 때). 성공하면 목록으로 이동 */
export async function removeDiscussion(slug: string, no: number): Promise<FormState> {
  if (!okSlug(slug)) return NO_PROJECT;
  if (!isNo(no)) return NO_DISCUSSION;

  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_discussion", { p_project: slug, p_no: no });
  if (error) return { error: friendlyError(error) };
  refresh(slug);
  redirect(`/p/${slug}/discuss`);
}

// ---------- 댓글 ----------

/** 댓글 달기 (폼 칸: body). 열려 있는 논의에만 */
export async function addComment(slug: string, no: number, _: FormState, form: FormData): Promise<FormState> {
  const raw = typeof form.get("body") === "string" ? String(form.get("body")) : "";
  const values = { body: raw };
  const body = raw.trim();
  if (len(body) < 1 || len(body) > 1000) return { error: COMMENT_MSG, values };
  if (!okSlug(slug)) return { ...NO_PROJECT, values };
  if (!isNo(no)) return { ...NO_DISCUSSION, values };

  const supabase = await createClient();
  const { error } = await supabase.rpc("comment_discussion", { p_project: slug, p_no: no, p_body: body });
  if (error) return { error: friendlyError(error), values };
  refresh(slug);
  return { ok: "댓글을 남겼어요." };
}

/** 내 댓글 고치기 */
export async function editComment(slug: string, id: number, body: string): Promise<FormState> {
  if (!okSlug(slug)) return NO_PROJECT;
  if (!isId(id)) return NO_COMMENT;
  const text = clean(body);
  if (len(text) < 1 || len(text) > 1000) return { error: COMMENT_MSG };

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_discussion_comment", { p_project: slug, p_id: id, p_body: text });
  if (error) return { error: friendlyError(error) };
  refresh(slug);
  return { ok: "고쳤어요." };
}

/** 댓글 지우기: 내 댓글 또는 관리자 */
export async function removeComment(slug: string, id: number): Promise<FormState> {
  if (!okSlug(slug)) return NO_PROJECT;
  if (!isId(id)) return NO_COMMENT;

  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_discussion_comment", { p_project: slug, p_id: id });
  if (error) return { error: friendlyError(error) };
  refresh(slug);
  return { ok: "댓글을 지웠어요." };
}
