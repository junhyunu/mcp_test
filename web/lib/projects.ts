// 내 프로젝트 화면 계산 (순수 함수, 서버 · 클라이언트 · node --test 어디서나 실행)
import { kstDate } from "./dashboard.ts";

/** 진행률 문구: 완료 / 전체, 소수 1자리 + %. 할 일이 없으면 "—" */
export function progressLabel(done: number, total: number): string {
  if (!total || total <= 0) return "—";
  const d = Math.min(Math.max(done, 0), total);
  const pct = Math.round((d / total) * 1000) / 10;
  // 반올림으로 다 끝나지 않았는데 100.0% 로 보이지 않게 (0 도 마찬가지)
  if (d < total && pct >= 100) return "99.9%";
  if (d > 0 && pct <= 0) return "0.1%";
  return `${pct.toFixed(1)}%`;
}

/** 진행률 막대 너비 (0~100) */
export function progressWidth(done: number, total: number): number {
  if (!total || total <= 0) return 0;
  return Math.min(100, Math.max(0, (done / total) * 100));
}

/**
 * 진행률 막대 두 구간 너비 (0~100): 완료 → 진행 중 순서.
 * 둘을 더해도 100 을 넘지 않는다 (진행 중은 남은 칸 안에서만). 할 일이 없으면 둘 다 0
 */
export function progressSegments(done: number, doing: number, total: number): { done: number; doing: number } {
  if (!total || total <= 0) return { done: 0, doing: 0 };
  const d = progressWidth(done, total);
  const g = Math.min(100 - d, Math.max(0, (doing / total) * 100));
  return { done: d, doing: g };
}

/**
 * 지난 시각을 짧게 (한국 시간 기준):
 * 1분 안 "방금" · 1시간 안 "N분 전" · 오늘 "N시간 전" · 어제 "어제" · 7일 안 "N일 전" · 그 전 "11/16" · 다른 해 "2025/11/16"
 */
export function relativeTime(iso: string, now: Date = new Date()): string {
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return "";
  const diff = now.getTime() - then.getTime();
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "방금";
  if (min < 60) return `${min}분 전`;

  const today = kstDate(now);
  const day = kstDate(then);
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / 86_400_000);
  if (days <= 0) return `${Math.floor(min / 60)}시간 전`;
  if (days === 1) return "어제";
  if (days < 7) return `${days}일 전`;
  const md = `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`;
  return day.slice(0, 4) === today.slice(0, 4) ? md : `${day.slice(0, 4)}/${md}`;
}

/** 주소 형식 안내 (칸 바로 아래 오류) */
export const SLUG_RULE = "주소는 영문 소문자, 숫자, 하이픈(-)으로 3~30자를 적어 주세요. 처음과 끝에는 하이픈을 쓸 수 없어요.";

const ALNUM = "abcdefghijklmnopqrstuvwxyz0123456789";

/** 한글 이름일 때 주소 뒤에 붙일 무작위 6자 [a-z0-9] */
export function randomSlugTail(len = 6): string {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  // 36 으로 나눈 나머지는 약간 치우치지만, 주소 제안용이라 괜찮다
  return Array.from(bytes, (b) => ALNUM[b % ALNUM.length]).join("");
}
