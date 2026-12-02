// 로그인 · 등록 뒤 돌아갈 주소(next=)를 검사한다. 서버 · 클라이언트 · node --test 어디서나 실행
// 우리 사이트 안의 경로만 받고, 다른 사이트 · 로그인 화면 자신은 fallback 으로 바꾼다.

const BLOCKED = ["/login", "/auth"];

export function safeNext(raw: string | null | undefined, fallback = "/projects"): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return fallback;
  // 줄바꿈 · 제어 문자 · 역슬래시는 브라우저마다 다르게 읽혀 다른 사이트로 샐 수 있다
  for (const ch of raw) if (ch < " " || ch === "\\" || ch === "\u007f") return fallback;

  let url: URL;
  try {
    url = new URL(raw, "http://dayline.local");
  } catch {
    return fallback;
  }
  if (url.origin !== "http://dayline.local") return fallback;
  if (BLOCKED.some((p) => url.pathname === p || url.pathname.startsWith(`${p}/`))) return fallback;
  return `${url.pathname}${url.search}${url.hash}`;
}
