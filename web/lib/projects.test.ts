// 내 프로젝트 화면 계산 · 오류 문구 테스트. 실행: node --test lib/projects.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { progressLabel, progressSegments, progressWidth, randomSlugTail, relativeTime } from "./projects.ts";
import { friendlyError } from "./ui.ts";
import { isValidSlug, suggestSlug } from "./slug.ts";

test("progress_label", () => {
  assert.equal(progressLabel(0, 0), "—"); // 할 일 0개
  assert.equal(progressLabel(4, 10), "40.0%");
  assert.equal(progressLabel(1, 8), "12.5%");
  assert.equal(progressLabel(2, 3), "66.7%");
  assert.equal(progressLabel(10, 10), "100.0%");
  assert.equal(progressLabel(12, 10), "100.0%"); // 넘쳐도 100
  assert.equal(progressLabel(12344, 12345), "99.9%"); // 다 안 끝났으면 100.0% 가 아니다
  assert.equal(progressLabel(1, 20000), "0.1%"); // 하나라도 했으면 0.0% 가 아니다
});

test("progress_width", () => {
  assert.equal(progressWidth(0, 0), 0);
  assert.equal(progressWidth(1, 4), 25);
  assert.equal(progressWidth(9, 4), 100);
});

test("progress_segments", () => {
  assert.deepEqual(progressSegments(0, 0, 0), { done: 0, doing: 0 }); // 할 일 0개 → 빈 막대
  assert.deepEqual(progressSegments(3, 5, 0), { done: 0, doing: 0 });
  assert.deepEqual(progressSegments(4, 2, 10), { done: 40, doing: 20 });
  assert.deepEqual(progressSegments(0, 3, 4), { done: 0, doing: 75 });
  assert.deepEqual(progressSegments(6, 4, 10), { done: 60, doing: 40 }); // 완료 + 진행 중 = 전체 → 꽉 찬 막대
  assert.deepEqual(progressSegments(10, 0, 10), { done: 100, doing: 0 });
  assert.deepEqual(progressSegments(9, 5, 10), { done: 90, doing: 10 }); // 넘치는 값은 남은 칸까지만
  assert.deepEqual(progressSegments(-1, -2, 10), { done: 0, doing: 0 });
  // 나누어 떨어지지 않아도 두 구간 합이 100 을 넘지 않는다
  for (let total = 1; total <= 60; total++) {
    for (let done = 0; done <= total; done++) {
      const s = progressSegments(done, total - done, total);
      assert.ok(s.done + s.doing <= 100, `${done}+${total - done}/${total}`);
      assert.ok(s.done + s.doing > 99.999, `${done}+${total - done}/${total} 꽉 참`);
    }
  }
});

test("relative_time", () => {
  const now = new Date("2026-12-02T06:00:00Z"); // 한국 15:00
  assert.equal(relativeTime("2026-12-02T05:59:40Z", now), "방금");
  assert.equal(relativeTime("2026-12-02T05:15:00Z", now), "45분 전");
  assert.equal(relativeTime("2026-12-02T04:00:00Z", now), "2시간 전");
  assert.equal(relativeTime("2026-12-01T15:30:00Z", now), "14시간 전"); // 한국 12/2 00:30 (같은 날)
  assert.equal(relativeTime("2026-12-01T14:59:00Z", now), "어제"); // 한국 12/1 23:59 (15시간 전이지만 어제)
  assert.equal(relativeTime("2026-12-01T03:00:00Z", now), "어제");
  assert.equal(relativeTime("2026-11-29T03:00:00Z", now), "3일 전");
  assert.equal(relativeTime("2026-11-16T03:00:00Z", now), "11/16");
  assert.equal(relativeTime("2025-11-16T03:00:00Z", now), "2025/11/16");
  assert.equal(relativeTime("not a date", now), "");
});

test("random_slug_tail", () => {
  for (let i = 0; i < 50; i++) {
    const t = randomSlugTail();
    assert.match(t, /^[a-z0-9]{6}$/);
    assert.equal(isValidSlug(suggestSlug("졸업작품", () => t)), true);
  }
});

test("friendly_error_db_messages", () => {
  assert.equal(friendlyError({ code: "P0001", message: "이미 쓰는 주소입니다" }), "이미 쓰는 주소예요. 다른 주소를 적어 주세요.");
  assert.equal(friendlyError({ code: "P0001", message: "프로필을 먼저 등록해 주세요" }), "프로필을 먼저 등록해 주세요.");
  assert.equal(friendlyError({ message: "없거나 내 초대가 아닙니다" }), "이 초대는 취소됐거나 이미 처리됐어요. 새로고침해 주세요.");
  // 모르는 문구는 그대로
  assert.equal(friendlyError({ code: "P0001", message: "처음 보는 오류" }), "처음 보는 오류");
  assert.equal(friendlyError({ code: "42501", message: "permission denied" }), "권한이 없어요.");
});
