// 프로젝트 설정 규칙 테스트. 실행: node --test lib/project-settings.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { charCount, daylineJson, doneNotice, leaveBlock, sameProjectName } from "./project-settings.ts";
import { friendlyError } from "./ui.ts";

test("delete_confirm_must_match_name_exactly", () => {
  assert.equal(sameProjectName("졸업작품", "졸업작품"), true);
  assert.equal(sameProjectName("  졸업작품 ", "졸업작품"), true); // 앞뒤 공백만 봐준다
  assert.equal(sameProjectName("졸업작품1", "졸업작품"), false); // 한 글자 더
  assert.equal(sameProjectName("졸업작", "졸업작품"), false); // 한 글자 덜
  assert.equal(sameProjectName("졸업 작품", "졸업작품"), false); // 가운데 공백
  assert.equal(sameProjectName("dayline", "dayLine"), false); // 대소문자
  assert.equal(sameProjectName("", ""), false);
  assert.equal(sameProjectName("   ", "   "), false);
});

test("dayline_json_is_the_spec_shape", () => {
  assert.deepEqual(JSON.parse(daylineJson("dayline")), { project: "dayline" });
  assert.equal(daylineJson("p-ab12cd").trim(), '{ "project": "p-ab12cd" }');
});

test("leave_block_reasons", () => {
  const me = { github_id: "a", is_admin: true };
  const a = { github_id: "a", is_admin: true, left: false };
  const b = { github_id: "b", is_admin: false, left: false };
  const bAdmin = { ...b, is_admin: true };
  const cLeftAdmin = { github_id: "c", is_admin: true, left: true };
  assert.equal(leaveBlock(me, [a]), "alone");
  assert.equal(leaveBlock(me, [a, b]), "last-admin");
  assert.equal(leaveBlock(me, [a, b, cLeftAdmin]), "last-admin"); // 나간 관리자는 세지 않는다
  assert.equal(leaveBlock(me, [a, bAdmin]), null);
  assert.equal(leaveBlock({ github_id: "b", is_admin: false }, [a, b]), null); // 관리자가 아니면 언제든
});

test("done_notice_only_known_values", () => {
  assert.match(doneNotice("deleted") ?? "", /삭제했어요/);
  assert.match(doneNotice("left") ?? "", /나왔어요/);
  assert.match(doneNotice("password") ?? "", /비밀번호를 바꿨어요/);
  assert.equal(doneNotice("<b>해킹</b>"), null);
  assert.equal(doneNotice("toString"), null); // 객체 기본 속성 이름도 거른다
  assert.equal(doneNotice(["deleted", "left"]), null);
  assert.equal(doneNotice(undefined), null);
});

test("char_count_uses_code_points", () => {
  assert.equal(charCount("가나다"), 3);
  assert.equal(charCount("👍🏽"), 2); // DB char_length 와 같게
});

test("friendly_last_admin_message", () => {
  assert.match(friendlyError({ message: "마지막 관리자는 나가거나 내려놓을 수 없습니다" }), /다른 팀원을 먼저 관리자로/);
});

test("friendly_project_check_violations", () => {
  const name = friendlyError({ code: "23514", message: 'new row for relation "projects" violates check constraint "projects_name_check"' });
  assert.match(name, /1~40자/);
  const desc = friendlyError({ code: "23514", message: 'new row for relation "projects" violates check constraint "projects_description_check"' });
  assert.match(desc, /120자/);
});
