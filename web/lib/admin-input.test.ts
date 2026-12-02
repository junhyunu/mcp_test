// 관리 화면 입력 검사 테스트. 실행: node --test lib/admin-input.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { isRealDate } from "./admin-input.ts";
import { friendlyError } from "./ui.ts";

test("real_dates_pass", () => {
  assert.equal(isRealDate("2026-12-03"), true);
  assert.equal(isRealDate("2028-02-29"), true); // 윤년
  assert.equal(isRealDate("2026-01-31"), true);
  assert.equal(isRealDate("2026-12-31"), true);
});

test("impossible_dates_fail", () => {
  assert.equal(isRealDate("2026-13-45"), false);
  assert.equal(isRealDate("2026-02-29"), false); // 윤년 아님
  assert.equal(isRealDate("2026-02-30"), false);
  assert.equal(isRealDate("2026-04-31"), false);
  assert.equal(isRealDate("2026-00-10"), false);
  assert.equal(isRealDate("2026-01-00"), false);
  assert.equal(isRealDate("0000-01-01"), false);
});

test("wrong_shapes_fail", () => {
  assert.equal(isRealDate(""), false);
  assert.equal(isRealDate("2026-1-5"), false);
  assert.equal(isRealDate("2026/01/05"), false);
  assert.equal(isRealDate("2026-01-05T00:00"), false);
  assert.equal(isRealDate(" 2026-01-05"), false);
});

test("friendly_date_errors", () => {
  assert.match(friendlyError({ code: "22008", message: 'date/time field value out of range: "2026-13-45"' }), /없는 날짜예요/);
  assert.match(friendlyError({ code: "22007", message: 'invalid input syntax for type date: "x"' }), /없는 날짜예요/);
});
