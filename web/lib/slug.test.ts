// 프로젝트 주소(slug) 테스트. 실행: node --test lib/slug.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidSlug, suggestSlug } from "./slug.ts";

test("valid_slug", () => {
  assert.equal(isValidSlug("abc"), true);
  assert.equal(isValidSlug("my-app-2"), true);
  assert.equal(isValidSlug("a".repeat(30)), true);
});

test("invalid_slug", () => {
  for (const s of ["ab", "-ab", "ab-", "Abc", "a b", "a".repeat(31)]) {
    assert.equal(isValidSlug(s), false, s);
  }
});

test("suggest_slug", () => {
  const r = () => "ab12cd";
  assert.equal(suggestSlug("My App!", r), "my-app");
  assert.equal(suggestSlug("졸업작품", () => "ab12cd"), "p-ab12cd");
  assert.equal(suggestSlug("a", () => "ab12cd"), "p-ab12cd");
  // 40자 영문 → 30자 이하로 자르고, 잘린 끝이 - 로 끝나지 않는다
  for (const name of ["Abcdefghij".repeat(4), "a".repeat(29) + " bcdefghij"]) {
    assert.equal(name.length >= 39, true);
    const s = suggestSlug(name, r);
    assert.ok(s.length <= 30, s);
    assert.equal(isValidSlug(s), true, s);
  }
});
