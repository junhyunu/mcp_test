// 색 토큰 글자 대비 검사 (WCAG AA 4.5:1). 실행: node --test scripts/contrast.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");

/** 선택자 블록 안의 --이름: #hex; 를 읽는다 */
function tokens(selector) {
  const start = css.indexOf(selector);
  assert.notEqual(start, -1, `${selector} 블록이 없습니다`);
  const body = css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map((m) => [m[1], m[2]]));
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT = ["text", "text-2", "text-3", "accent", "st-doing", "st-done", "danger"];
const SURFACES = ["panel", "bg", "fill"];

for (const [mode, selector] of [
  ["light", ':root[data-theme="light"]'],
  ["dark", ':root[data-theme="dark"]'],
]) {
  test(`text_on_panel_${mode}`, () => {
    const t = tokens(selector);
    for (const s of SURFACES) {
      for (const f of TEXT) {
        assert.ok(t[f] && t[s], `${mode}: --${f} 또는 --${s} 없음`);
        const r = ratio(t[f], t[s]);
        assert.ok(r >= 4.5, `${mode}: --${f} ${t[f]} on --${s} ${t[s]} = ${r.toFixed(2)} (< 4.5)`);
      }
    }
  });

  // 파란 버튼(.btn-primary) 흰 글자
  test(`white_on_accent_button_${mode}`, () => {
    const t = tokens(selector);
    assert.ok(t["accent-bg"], `${mode}: --accent-bg 없음`);
    const r = ratio("#ffffff", t["accent-bg"]);
    assert.ok(r >= 4.5, `${mode}: #fff on --accent-bg ${t["accent-bg"]} = ${r.toFixed(2)} (< 4.5)`);
  });
}

// 자동 다크(@media 안)와 수동 다크([data-theme="dark"])가 같은 값인지
test("auto_dark_matches_manual_dark", () => {
  assert.deepEqual(tokens(':root:not([data-theme="light"])'), tokens(':root[data-theme="dark"]'));
});
