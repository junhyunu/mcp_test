// 요청이 들어온 사이트 주소(origin)를 요청 헤더 값으로 정한다. 서버 · node --test 어디서나 실행

type OriginHeaders = {
  origin?: string | null;
  host?: string | null;
  forwardedHost?: string | null;
  forwardedProto?: string | null;
};

/** 내 컴퓨터 주소: localhost · 127.0.0.1 · [::1], 포트는 있어도 없어도 */
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/**
 * Origin 헤더가 있으면 그대로(글자 그대로 "null" 은 없는 것으로 본다).
 * 없으면 x-forwarded-host · host 로 만들고, 프로토콜은 x-forwarded-proto → 내 컴퓨터면 http → 그 밖은 https
 */
export function originFrom({ origin, host, forwardedHost, forwardedProto }: OriginHeaders): string {
  if (origin && origin !== "null") return origin;
  const h = forwardedHost || host || "localhost:3000";
  const proto = forwardedProto || (LOCAL_HOST.test(h) ? "http" : "https");
  return `${proto}://${h}`;
}
