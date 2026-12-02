// 서버 · 클라이언트 양쪽에서 쓰는 화면용 상수 (server-only 아님)
import { BAD_DATE } from "./admin-input.ts";

export const STATUS_LIST = ["할 일", "진행 중", "완료"] as const;
export type StatusName = (typeof STATUS_LIST)[number];

/** 상태 점 · 막대 · 행 왼쪽 띠 색 */
export const STATUS_DOT: Record<StatusName, string> = {
  "할 일": "bg-text-3",
  "진행 중": "bg-st-doing",
  완료: "bg-st-done",
};

export const STATUS_TEXT: Record<StatusName, string> = {
  "할 일": "text-text-2",
  "진행 중": "text-st-doing",
  완료: "text-st-done",
};

// 직군별 아바타 색 (iOS 시스템 컬러)
export const ROLE_TINT: Record<string, string> = {
  개발: "bg-[#5856d6]",   // systemIndigo
  디자인: "bg-[#ff2d55]", // systemPink
  PO: "bg-[#30b0c7]",     // systemTeal
  마케팅: "bg-[#ff9500]", // systemOrange
};

export const ROLE_LIST = ["개발", "디자인", "PO", "마케팅"] as const;

/** 이름 뒤에 나감 · 내보냄 표시 */
export function displayName(
  m: { name: string; left: boolean; removed?: boolean } | undefined,
  fallback = "담당자 없음",
): string {
  if (!m) return fallback;
  if (m.removed) return `${m.name} (내보냄)`;
  return m.left ? `${m.name} (나감)` : m.name;
}

/** DB 함수가 직접 낸 오류(P0001) → 화면 문구 (~요 체, 무엇을 하면 되는지까지) */
const DB_MESSAGES: Record<string, string> = {
  "이미 쓰는 주소입니다": "이미 쓰는 주소예요. 다른 주소를 적어 주세요.",
  "주소는 영문 소문자 · 숫자 · - 로 3~30자여야 합니다": "주소는 영문 소문자, 숫자, 하이픈(-)으로 3~30자를 적어 주세요.",
  "프로젝트 이름은 1~40자로 적어 주세요": "프로젝트 이름은 1~40자로 적어 주세요.",
  "설명은 120자까지 적을 수 있습니다": "설명은 120자까지 적을 수 있어요.",
  "직군은 개발 · 디자인 · PO · 마케팅 중 하나여야 합니다": "직군은 개발 · 디자인 · PO · 마케팅 중에서 골라 주세요.",
  "프로필을 먼저 등록해 주세요": "프로필을 먼저 등록해 주세요.",
  "로그인이 필요합니다": "로그인이 풀렸어요. 다시 로그인해 주세요.",
  "이미 쓰는 아이디입니다": "이미 쓰는 아이디예요. 다른 아이디를 적어 주세요.",
  "이미 프로필을 등록한 계정입니다": "이미 프로필을 등록한 계정이에요.",
  "깃허브 아이디를 적어 주세요": "깃허브 아이디를 적어 주세요.",
  "이름을 적어 주세요": "이름을 적어 주세요.",
  "깃허브 아이디에는 @ 나 공백을 쓸 수 없습니다": "깃허브 아이디에는 @ 나 띄어쓰기를 쓸 수 없어요.",
  "깃허브 아이디는 39자까지 쓸 수 있습니다": "깃허브 아이디는 39자까지 쓸 수 있어요.",
  "이름은 40자까지 쓸 수 있습니다": "이름은 40자까지 쓸 수 있어요.",
  "없거나 내 초대가 아닙니다": "이 초대는 취소됐거나 이미 처리됐어요. 새로고침해 주세요.",
  "이미 처리된 초대입니다": "이미 처리된 초대예요. 새로고침해 주세요.",
  "없거나 내 프로젝트가 아닙니다": "프로젝트가 없거나 내 프로젝트가 아니에요. 새로고침해 주세요.",
  "이 프로젝트의 팀원이 아닙니다": "이 프로젝트의 팀원이 아니에요. 새로고침해 주세요.",
  "이미 이 프로젝트의 팀원입니다": "이미 이 프로젝트의 팀원이에요.",
  "관리자만 할 수 있습니다": "관리자만 할 수 있어요.",
  "관리자가 다시 초대해야 참여할 수 있습니다": "관리자가 다시 초대해야 참여할 수 있어요.",
  "이 초대 링크는 더 이상 쓸 수 없습니다": "이 초대 링크는 더 이상 쓸 수 없어요. 초대한 분께 새 링크를 부탁해 보세요.",
  "마지막 관리자는 나가거나 내려놓을 수 없습니다": "마지막 관리자는 나가거나 관리자를 내려놓을 수 없어요. 다른 팀원을 먼저 관리자로 지정해 주세요.",
  "나 자신은 내보낼 수 없습니다. 프로젝트 나가기를 쓰세요": "나 자신은 내보낼 수 없어요. 프로젝트 나가기를 써 주세요.",
  "초대할 아이디나 이메일을 적어 주세요": "초대할 깃허브 아이디나 이메일을 적어 주세요.",
  "기간은 1일 · 7일 · 30일 중에서 고르세요": "기간은 1일 · 7일 · 30일 중에서 골라 주세요.",
  "프로젝트는 바꿀 수 없습니다": "할 일 · 기록의 프로젝트는 바꿀 수 없어요.",
};

/** DB 함수가 낸 오류 문구를 비교용으로 다듬는다 (앞뒤 공백 · 끝 마침표 제거). 어느 칸 오류인지 고를 때 쓴다 */
export const dbMessage = (e: { message: string }) => e.message.trim().replace(/\.$/, "");

/** Postgres 오류를 화면 문구로. 모르는 문구는 그대로 둔다 */
export function friendlyError(e: { code?: string; message: string }): string {
  const known = DB_MESSAGES[dbMessage(e)];
  if (known) return known;
  if (e.code === "23505") return "이미 쓰는 아이디예요. 다른 아이디를 적어 주세요."; // 직접 바꾸는 표 중 고유 칸은 members.github_id 뿐
  if (e.code === "23514") {
    // projects 표의 칸 검사 (이름 · 설명 수정)
    if (e.message.includes("projects_name_check")) return DB_MESSAGES["프로젝트 이름은 1~40자로 적어 주세요"];
    if (e.message.includes("projects_description_check")) return DB_MESSAGES["설명은 120자까지 적을 수 있습니다"];
    return "빈 칸이나 허용되지 않는 값이 있어요.";
  }
  // 날짜 칸에 없는 날짜 · 잘못된 모양 (화면 · 액션이 먼저 거르지만 혹시 DB 까지 가면)
  if (e.code === "22008" || e.code === "22007") return BAD_DATE;
  if (e.code === "23503") return "연결된 항목이 없어요. 새로고침한 뒤 다시 해 주세요.";
  if (e.code === "42501") return "권한이 없어요.";
  return e.message;
}

/** 2026-11-20 → 11/20 */
export const shortDate = (ymd: string) => `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))}`;

/** 프로젝트 안 번호 4 → #04 (tasks.no. 내부 키 tasks.id 는 화면에 쓰지 않는다) */
export const taskNo = (no: number) => `#${String(no).padStart(2, "0")}`;
