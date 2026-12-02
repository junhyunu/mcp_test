// 랜딩 예시 데이터 검사. 실행: node --test lib/sample.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { SAMPLE, SAMPLE_ME, SAMPLE_PROJECTS } from "./sample.ts";
import { dueSoon, myToday } from "./dashboard.ts";

test("팀원 4 · 할 일 9 · 기록 8", () => {
  assert.equal(SAMPLE.members.length, 4);
  assert.equal(SAMPLE.tasks.length, 9);
  assert.equal(SAMPLE.logs.length, 8);
});

test("할 일 번호는 1부터 겹치지 않고, 기록은 있는 할 일 · 팀원을 가리킨다", () => {
  assert.deepEqual(SAMPLE.tasks.map((t) => t.no).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const ids = new Set(SAMPLE.tasks.map((t) => t.id));
  const people = new Set(SAMPLE.members.map((m) => m.github_id));
  for (const l of SAMPLE.logs) {
    assert.ok(ids.has(l.task_id), `기록 ${l.id} 의 할 일`);
    assert.ok(people.has(l.member), `기록 ${l.id} 의 팀원`);
  }
  for (const t of SAMPLE.tasks) assert.ok(t.assignee && people.has(t.assignee), `할 일 ${t.no} 의 담당자`);
});

test("메뉴 조각의 '내 할 일 N' 이 미리보기와 맞는다", () => {
  assert.equal(myToday(SAMPLE.tasks, SAMPLE_ME, SAMPLE.today).open.length, SAMPLE_PROJECTS[0].myOpen);
});

test("마감 임박이 한 패널에 다 들어가 '더 보기' 링크가 생기지 않는다", () => {
  assert.equal(dueSoon(SAMPLE.tasks, SAMPLE.today, SAMPLE_ME).more, 0);
});

test("실제 서비스 이름 · 데이터를 쓰지 않는다", () => {
  const text = JSON.stringify({ SAMPLE, SAMPLE_PROJECTS }).toLowerCase();
  assert.ok(!text.includes("dayline"));
});
