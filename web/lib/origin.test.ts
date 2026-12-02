// 요청이 들어온 사이트 주소 정하기 테스트. 실행: node --test lib/origin.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { originFrom } from "./origin.ts";

test("Origin 헤더가 있으면 그대로 쓴다", () => {
  assert.equal(originFrom({ origin: "https://dayline.app", host: "localhost:3000" }), "https://dayline.app");
});

test('Origin 이 글자 그대로 "null" 이면 없는 것으로 보고 host 로 만든다', () => {
  assert.equal(originFrom({ origin: "null", host: "localhost:3000" }), "http://localhost:3000");
  assert.equal(originFrom({ origin: "null", host: "dayline.app" }), "https://dayline.app");
});

test("내 컴퓨터 주소는 forwarded proto 가 없으면 http", () => {
  for (const host of ["localhost:3000", "localhost", "127.0.0.1:3000", "127.0.0.1", "[::1]:3000", "[::1]"]) {
    assert.equal(originFrom({ host }), `http://${host}`, host);
  }
});

test("그 밖의 주소(내 컴퓨터처럼 보이는 다른 사이트 포함)는 https", () => {
  for (const host of ["example.com", "localhost.evil.com", "127.0.0.1.evil.com", "127x0x0x1", "1", ":", "localhost:d", "localhost:3000x"]) {
    assert.equal(originFrom({ host }), `https://${host}`, host);
  }
});

test("x-forwarded-host · x-forwarded-proto 가 있으면 그 값이 이긴다", () => {
  assert.equal(originFrom({ host: "localhost:3000", forwardedProto: "https" }), "https://localhost:3000");
  assert.equal(originFrom({ host: "example.com", forwardedProto: "http" }), "http://example.com");
  assert.equal(originFrom({ host: "internal:8080", forwardedHost: "dayline.app" }), "https://dayline.app");
});

test("host 를 모르면 localhost:3000", () => {
  assert.equal(originFrom({}), "http://localhost:3000");
});
