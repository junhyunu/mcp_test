// 로그인 뒤 돌아갈 주소 검사 테스트. 실행: node --test lib/next-path.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { safeNext } from "./next-path.ts";

test("safe_next_keeps_internal_paths", () => {
  assert.equal(safeNext("/p/a"), "/p/a");
  assert.equal(safeNext("/join/Ab3?x=1"), "/join/Ab3?x=1");
});

test("safe_next_rejects_outside_or_loops", () => {
  for (const raw of [null, undefined, "", "p/a", "//evil.com", "/\\evil.com", "/p/a\nx", "https://evil.com", "/login", "/auth/callback"]) {
    assert.equal(safeNext(raw), "/projects", String(raw));
  }
});

test("safe_next_fallback", () => {
  assert.equal(safeNext(null, "/p/x"), "/p/x");
});
