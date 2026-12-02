// 프로필(깃허브 아이디 · 이름) 규칙. 서버 액션이 DB 에 보내기 전에 먼저 거른다 (순수 함수, node --test 로 실행)
// DB 규칙과 같다: supabase/2026-12-03_multi_project_5_invite_fix.sql 의 _members_check_profile()

/** 깃허브 아이디 최대 길이 (깃허브와 같다) */
export const GITHUB_ID_MAX = 39;
/** 이름 최대 길이 */
export const NAME_MAX = 40;

/**
 * 새로 정하거나 바꾸는 깃허브 아이디 검사. 통과하면 null.
 * `@` 를 막는 이유: 아이디를 남의 이메일 주소로 정해 그 사람에게 간 이메일 초대를 받는 일이 없게
 */
export function githubIdError(id: string): string | null {
  if (!id.trim()) return "깃허브 아이디를 적어 주세요.";
  if (/[@\s]/.test(id)) return "깃허브 아이디에는 @ 나 띄어쓰기를 쓸 수 없어요.";
  if ([...id].length > GITHUB_ID_MAX) return `깃허브 아이디는 ${GITHUB_ID_MAX}자까지 쓸 수 있어요.`;
  return null;
}

/** 이름 검사 (앞뒤 공백을 뺀 1~40자). 통과하면 null */
export function nameError(name: string): string | null {
  const n = [...name.trim()].length;
  if (!n) return "이름을 적어 주세요.";
  if (n > NAME_MAX) return `이름은 ${NAME_MAX}자까지 쓸 수 있어요.`;
  return null;
}

/** DB 가 내는 프로필 오류 문구(끝 마침표 없이) → 그 오류를 보일 칸 */
const PROFILE_ERROR_FIELDS: Record<string, string> = {
  "이미 쓰는 아이디입니다": "github_id",
  "깃허브 아이디를 적어 주세요": "github_id",
  "깃허브 아이디에는 @ 나 공백을 쓸 수 없습니다": "github_id",
  "깃허브 아이디는 39자까지 쓸 수 있습니다": "github_id",
  "이름을 적어 주세요": "name",
  "이름은 40자까지 쓸 수 있습니다": "name",
  "직군은 개발 · 디자인 · PO · 마케팅 중 하나여야 합니다": "role",
};

/** 프로필 등록 · 수정이 DB 에서 실패했을 때 오류를 보일 칸. 고유 칸 충돌(23505)은 members.github_id 뿐이다 */
export function profileErrorField(e: { code?: string; message: string }): string | undefined {
  if (e.code === "23505") return "github_id";
  return PROFILE_ERROR_FIELDS[e.message.trim().replace(/\.$/, "")];
}
