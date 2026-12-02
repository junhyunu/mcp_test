// 프로필 규칙 테스트. 실행: node --test lib/profile.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { GITHUB_ID_MAX, githubIdError, NAME_MAX, nameError, profileErrorField } from "./profile.ts";
import { friendlyError } from "./ui.ts";

test("github_id_ok", () => {
  for (const id of ["honggildong", "Hong-Gil_dong9", "a", "a".repeat(GITHUB_ID_MAX)]) {
    assert.equal(githubIdError(id), null, id);
  }
});

test("github_id_rejects_at_sign_and_whitespace", () => {
  for (const id of ["minji@example.com", "@minji", "hong gildong", "hong\tgildong", " hong", "hong\u00a0gildong"]) {
    assert.match(githubIdError(id) ?? "", /@ 나 띄어쓰기/, JSON.stringify(id));
  }
});

test("github_id_rejects_empty_and_too_long", () => {
  assert.match(githubIdError("") ?? "", /적어 주세요/);
  assert.match(githubIdError("   ") ?? "", /적어 주세요/);
  assert.match(githubIdError("a".repeat(GITHUB_ID_MAX + 1)) ?? "", /39자까지/);
});

test("name_length_counts_trimmed_characters", () => {
  assert.equal(nameError("민지"), null);
  assert.equal(nameError("가".repeat(NAME_MAX)), null);
  assert.equal(nameError(`  ${"가".repeat(NAME_MAX)}  `), null);
  assert.match(nameError("가".repeat(NAME_MAX + 1)) ?? "", /40자까지/);
  assert.match(nameError("") ?? "", /적어 주세요/);
  assert.match(nameError("   ") ?? "", /적어 주세요/);
});

test("db_profile_errors_map_to_fields_and_friendly_copy", () => {
  const cases: [string, string, RegExp][] = [
    ["깃허브 아이디에는 @ 나 공백을 쓸 수 없습니다", "github_id", /@ 나 띄어쓰기를 쓸 수 없어요/],
    ["깃허브 아이디는 39자까지 쓸 수 있습니다", "github_id", /39자까지 쓸 수 있어요/],
    ["이미 쓰는 아이디입니다", "github_id", /이미 쓰는 아이디예요/],
    ["깃허브 아이디를 적어 주세요", "github_id", /적어 주세요/],
    ["이름은 40자까지 쓸 수 있습니다", "name", /40자까지 쓸 수 있어요/],
    ["이름을 적어 주세요", "name", /적어 주세요/],
  ];
  for (const [message, field, copy] of cases) {
    assert.equal(profileErrorField({ code: "P0001", message }), field, message);
    assert.match(friendlyError({ code: "P0001", message }), copy, message);
  }
  assert.equal(profileErrorField({ code: "23505", message: "duplicate key value" }), "github_id");
  assert.equal(profileErrorField({ code: "42501", message: "permission denied" }), undefined);
});

test("validator_copy_matches_db_copy", () => {
  // 먼저 거르는 문구와 DB 까지 갔을 때의 문구가 같다
  assert.equal(githubIdError("a@b"), friendlyError({ message: "깃허브 아이디에는 @ 나 공백을 쓸 수 없습니다" }));
  assert.equal(githubIdError("a".repeat(40)), friendlyError({ message: "깃허브 아이디는 39자까지 쓸 수 있습니다" }));
  assert.equal(nameError("가".repeat(41)), friendlyError({ message: "이름은 40자까지 쓸 수 있습니다" }));
});
