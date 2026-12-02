// 프로젝트 주소(slug): 영문 소문자 · 숫자 · -, 3~30자, 처음과 끝은 - 가 아님 (DB 규칙과 같음)

const SLUG = /^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/;

export function isValidSlug(s: string): boolean {
  return SLUG.test(s);
}

/** 이름에서 주소를 제안한다. 영문이면 소문자 · - 로, 쓸 만한 글자가 없으면 p- + 무작위 */
export function suggestSlug(name: string, rand: () => string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30)
    .replace(/-+$/, "");
  return isValidSlug(base) ? base : `p-${rand()}`;
}
