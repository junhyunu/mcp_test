// 로그인 뒤 돌아갈 주소 검사 테스트. 실행: node --test lib/next-path.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { loginPath, needsLogin, pathWithQuery, safeNext } from "./next-path.ts";

const KEEP: [string, string][] = [
  ["/p/a", "/p/a"],
  ["/join/Ab3?x=1", "/join/Ab3?x=1"],
  ["/p/a?due=7", "/p/a?due=7"],
  ["/p/a/members", "/p/a/members"],
];

const REJECT = [
  null,
  undefined,
  "",
  "p/a",
  "//evil.com",
  "/\\evil.com",
  "/p/a\nx",
  "https://evil.com",
  "/login",
  "/auth/callback",
  // 점 경로가 정리되면서 // 로 바뀌는 것
  "/.//evil.com",
  "/..//evil.com",
  "/p/..//evil.com",
  "/%2e%2e//evil.com",
  // 정리하면 로그인 화면이 되는 것
  "/p/../login",
  "/p/%2e%2e/auth/callback",
];

test("safe_next_keeps_internal_paths", () => {
  for (const [raw, want] of KEEP) assert.equal(safeNext(raw), want, raw);
});

test("safe_next_rejects_outside_or_loops", () => {
  for (const raw of REJECT) assert.equal(safeNext(raw), "/projects", String(raw));
});

test("safe_next_idempotent", () => {
  // 돌려준 값을 한 번 더 넣어도 같아야 한다 (한 번만 거르는 곳에서도 안전)
  for (const raw of [...KEEP.map(([r]) => r), ...REJECT]) {
    const once = safeNext(raw);
    assert.equal(safeNext(once), once, String(raw));
  }
});

test("safe_next_fallback", () => {
  assert.equal(safeNext(null, "/p/x"), "/p/x");
});

test("path_with_query", () => {
  assert.equal(pathWithQuery("/p/x"), "/p/x");
  assert.equal(pathWithQuery("/p/x", { due: "7" }), "/p/x?due=7");
  assert.equal(pathWithQuery("/p/x", { a: ["1", "2"], b: undefined }), "/p/x?a=1&a=2");
  assert.equal(safeNext(pathWithQuery("/p/x", { due: "7" })), "/p/x?due=7");
});

test("needsLogin: 로그인해야 하는 화면만", () => {
  for (const p of ["/projects", "/projects/", "/p/dayline", "/p/a/members", "/settings", "/settings/keys", "/welcome"]) {
    assert.equal(needsLogin(p), true, p);
  }
  for (const p of ["/", "/login", "/auth/callback", "/join/Ab3", "/pricing", "/p", "/projectsx", "/welcomex", "/settingsx"]) {
    assert.equal(needsLogin(p), p === "/p", p);
  }
});

test("loginPath: next 는 safeNext 를 거쳐 인코딩된다", () => {
  assert.equal(loginPath(), "/login");
  assert.equal(loginPath("/p/dayline?due=7"), "/login?next=%2Fp%2Fdayline%3Fdue%3D7");
  assert.equal(loginPath("//evil.com"), "/login?next=%2Fprojects");
  assert.equal(loginPath("/login"), "/login?next=%2Fprojects");
  assert.equal(loginPath("/p/a", { error: "oauth" }), "/login?error=oauth&next=%2Fp%2Fa");
});
