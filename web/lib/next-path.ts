// 로그인 · 등록 뒤 돌아갈 주소(next=)를 검사한다. 서버 · 클라이언트 · node --test 어디서나 실행
// 우리 사이트 안의 경로만 받고, 다른 사이트 · 로그인 화면 자신은 fallback 으로 바꾼다.
// 들어온 값과 돌려줄 값(점 경로 · %2e 를 정리한 뒤) 둘 다 검사한다.

const BASE = "http://dayline.local";
const BLOCKED = ["/login", "/auth"];

/** 브라우저가 다른 사이트로 읽을 수 없는, 우리 사이트 안의 평범한 경로인가 */
function isPlainPath(s: string): boolean {
  if (!s.startsWith("/") || s.startsWith("//") || s.startsWith("/\\")) return false;
  // 줄바꿈 · 제어 문자 · 역슬래시는 브라우저마다 다르게 읽혀 다른 사이트로 샐 수 있다
  for (const ch of s) if (ch < " " || ch === "\\" || ch === "\u007f") return false;
  return true;
}

export function safeNext(raw: string | null | undefined, fallback = "/projects"): string {
  if (!raw || !isPlainPath(raw)) return fallback;

  let url: URL;
  try {
    url = new URL(raw, BASE);
  } catch {
    return fallback;
  }
  if (url.origin !== BASE) return fallback;

  // 정리된 경로로 판단한다: "/p/../login" 은 /login, "/.//evil.com" 은 //evil.com
  if (BLOCKED.some((p) => url.pathname === p || url.pathname.startsWith(`${p}/`))) return fallback;
  const out = `${url.pathname}${url.search}${url.hash}`;
  if (!isPlainPath(out)) return fallback;

  // 정리한 값이 다시 정리해도 같은지 (한 번만 거르는 곳에서도 그대로 안전해야 한다)
  if (new URL(out, BASE).href !== url.href) return fallback;
  return out;
}

/** proxy.ts 가 요청마다 덮어써 넣는 "지금 주소(경로 + 쿼리)" 요청 헤더. 레이아웃처럼 주소를 모르는 곳에서 쓴다 */
export const PATH_HEADER = "x-dayline-path";

/** 경로 + 페이지가 받은 searchParams → "/p/x?due=7". 값이 여러 개면 모두 붙인다 */
export function pathWithQuery(path: string, query: Record<string, string | string[] | undefined> = {}): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined) continue;
    for (const one of Array.isArray(v) ? v : [v]) qs.append(k, one);
  }
  const s = qs.toString();
  return s ? `${path}?${s}` : path;
}

/** 로그인해야 볼 수 있는 화면인가 (proxy.ts 가 로그인 안 한 요청을 /login 으로 보낼 때 쓴다). 정리된 pathname 을 받는다 */
const LOGIN_REQUIRED = ["/projects", "/p", "/settings", "/welcome"];
export function needsLogin(pathname: string): boolean {
  return LOGIN_REQUIRED.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** 로그인 화면 주소. 돌아올 곳(next)은 safeNext 를 거친 값만 싣는다 */
export function loginPath(next?: string | null, extra: Record<string, string> = {}): string {
  const qs = new URLSearchParams(extra);
  if (next) qs.set("next", safeNext(next));
  const s = qs.toString();
  return s ? `/login?${s}` : "/login";
}
