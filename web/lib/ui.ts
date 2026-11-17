// 서버 · 클라이언트 양쪽에서 쓰는 화면용 상수 (server-only 아님)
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

/** 이름 뒤에 탈퇴 표시 */
export function displayName(m: { name: string; left: boolean } | undefined, fallback = "담당자 없음"): string {
  if (!m) return fallback;
  return m.left ? `${m.name} (탈퇴)` : m.name;
}

/** Postgres 오류를 화면 문구로 */
export function friendlyError(e: { code?: string; message: string }): string {
  if (e.code === "23505") return "이미 쓰는 아이디입니다.";
  if (e.code === "23514") return "빈 칸이나 허용되지 않는 값이 있습니다.";
  if (e.code === "23503") return "연결된 항목이 없습니다. 새로고침 후 다시 해 주세요.";
  if (e.code === "42501") return "권한이 없습니다.";
  return e.message;
}

/** 2026-11-20 → 11/20 */
export const shortDate = (ymd: string) => `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))}`;

/** 4 → #04 */
export const taskNo = (id: number) => `#${String(id).padStart(2, "0")}`;
