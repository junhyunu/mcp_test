// 프로젝트 설정 화면의 규칙 (서버 · 클라이언트 · node --test 어디서나 실행)

export const PROJECT_NAME_MAX = 40;
export const PROJECT_DESC_MAX = 120;

/** 글자 수 (DB 의 char_length 와 같게 코드 포인트로 센다: 이모지도 1자) */
export const charCount = (s: string) => Array.from(s).length;

/** 삭제 확인: 입력한 값이 프로젝트 이름과 (앞뒤 공백만 빼고) 똑같은가. 대소문자 · 가운데 공백도 같아야 한다 */
export function sameProjectName(typed: string, name: string): boolean {
  const t = typed.trim();
  return t.length > 0 && t === name.trim();
}

/** 코드 폴더 맨 위에 둘 .dayline.json 내용 */
export function daylineJson(slug: string): string {
  return `{ "project": ${JSON.stringify(slug)} }\n`;
}

/** 나가기를 막는 이유. 나갈 수 있으면 null */
export type LeaveBlock = "alone" | "last-admin" | null;

export function leaveBlock(
  me: { github_id: string; is_admin: boolean },
  members: { github_id: string; is_admin: boolean; left: boolean }[],
): LeaveBlock {
  if (!me.is_admin) return null;
  const active = members.filter((m) => !m.left);
  const otherAdmins = active.filter((m) => m.is_admin && m.github_id !== me.github_id).length;
  if (otherAdmins > 0) return null;
  return active.length <= 1 ? "alone" : "last-admin";
}

/** /projects?done=… 로 돌아왔을 때(나가기 · 삭제 · 비밀번호 재설정 뒤) 한 번 보여 줄 문구. 정해 둔 값만 받는다 (주소로 다른 글자를 띄울 수 없게) */
const DONE_NOTICES = {
  left: "프로젝트에서 나왔어요. 다시 들어가려면 초대 링크를 받거나 관리자에게 초대를 부탁해 주세요.",
  deleted: "프로젝트를 삭제했어요. 할 일 · 기록 · 팀원 · 초대가 모두 지워졌어요.",
  password: "비밀번호를 바꿨어요. 다음에 로그인할 때 새 비밀번호를 써 주세요.",
} as const;

export function doneNotice(raw: string | string[] | undefined): string | null {
  if (typeof raw !== "string") return null;
  return Object.hasOwn(DONE_NOTICES, raw) ? DONE_NOTICES[raw as keyof typeof DONE_NOTICES] : null;
}
