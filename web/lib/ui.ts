// 서버 · 클라이언트 양쪽에서 쓰는 화면용 상수 (server-only 아님)
export const STATUS_LIST = ["할 일", "진행 중", "완료"] as const;
export type StatusName = (typeof STATUS_LIST)[number];

export const STATUS_DOT: Record<StatusName, string> = {
  "할 일": "bg-gray3",
  "진행 중": "bg-orange",
  완료: "bg-green",
};

export const STATUS_TEXT: Record<StatusName, string> = {
  "할 일": "text-label-2",
  "진행 중": "text-orange",
  완료: "text-green",
};

// 직군별 아바타 색 (iOS 시스템 컬러)
export const ROLE_TINT: Record<string, string> = {
  개발: "bg-[#5856d6]",   // systemIndigo
  디자인: "bg-[#ff2d55]", // systemPink
  PO: "bg-[#30b0c7]",     // systemTeal
  마케팅: "bg-[#ff9500]", // systemOrange
};
