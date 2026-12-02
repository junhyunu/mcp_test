// 관리 화면 입력 검사 (서버 · node --test 에서 실행)

/** "2026-02-28" 처럼 모양도 맞고 달력에 실제로 있는 날짜인가 (2026-13-45 · 2026-02-30 은 거절) */
export function isRealDate(ymd: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 1) return false;
  const t = new Date(Date.UTC(y, mo - 1, d));
  // 넘치는 값(13월, 2월 30일)은 Date 가 다음 달로 넘겨 버리므로 되돌려 비교한다. 0~99년은 Date.UTC 가 1900년대로 바꾸므로 따로 맞춘다
  t.setUTCFullYear(y);
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

export const BAD_DATE = "없는 날짜예요. 다시 골라 주세요.";
