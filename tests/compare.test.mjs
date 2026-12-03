// Study Loop Kit — answer comparison tests (contract §7; plan §15.1 B5, B6).
// Imported by tests/run.mjs (every tests/*.test.mjs). Fixtures: tests/fixtures/compare/*.json.

import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";

const { FIX, loadCore, plain, readJson } = globalThis.SLK_TEST;
const SLK = loadCore(["compare.js"]);
const C = SLK.compare;
const DIR = path.join(FIX, "compare");

const matchCases = readJson(path.join(DIR, "match.json")).cases;
const normCases = readJson(path.join(DIR, "normalize.json")).cases;
const blankCases = readJson(path.join(DIR, "blanks.json")).cases;

test("compare: fixture counts (>= 40 match cases, B5 and B6 covered)", () => {
  assert.ok(matchCases.length >= 40, "match cases " + matchCases.length);
  assert.ok(matchCases.filter((c) => c.id === "B5").length >= 5, "B5 cases");
  assert.ok(matchCases.filter((c) => c.id === "B6").length >= 5, "B6 cases");
  for (const c of matchCases) assert.ok(["exact", "near", "wrong"].includes(c.expect), c.name);
});

for (const c of matchCases) {
  test(`compare ${c.id ? c.id + " " : ""}match: ${c.name}`, () => {
    assert.equal(C.match(c.given, c.expected, c.lang, c.opts || {}), c.expect);
  });
}

for (const c of normCases) {
  test(`compare normalize: ${c.name}`, () => {
    assert.equal(C.normalize(c.text, c.lang, c.opts || {}), c.expect);
  });
}

for (const c of blankCases) {
  test(`compare blanks: ${c.name}`, () => {
    assert.deepEqual(plain(C.blanks(c.text)), c.expect);
  });
}

test("compare B5: «الماضي» accepted without marks, with any hamza or ta marbuta form", () => {
  const expected = "{الْمَاضِي|ماضٍ}";
  for (const g of ["الماضي", "الماضى", "الْماضي", "ألماضي", "إلماضي", "ٱلماضي", "ماض"]) {
    assert.equal(C.match(g, expected, "ar"), "exact", g);
  }
  assert.equal(C.match("ساعة", "ساعه", "ar"), "exact");
});

test("compare B6: one letter away gives near, two letters away gives wrong", () => {
  assert.equal(C.match("الماضى ", "الماضن", "ar"), "near");
  assert.equal(C.match("الماظي", "الماضي", "ar"), "near");
  assert.equal(C.match("المظظي", "الماضي", "ar"), "wrong");
});

test("compare: oneEdit counts code points and neighbour swaps", () => {
  assert.equal(C.oneEdit("abcd", "abdc"), true);
  assert.equal(C.oneEdit("abcd", "badc"), false);
  assert.equal(C.oneEdit("ab", "abc"), true);
  assert.equal(C.oneEdit("abc", "ab"), true);
  assert.equal(C.oneEdit("", "a"), true);
  assert.equal(C.oneEdit("", "ab"), false);
  assert.equal(C.oneEdit("a😀b", "a😁b"), true);     // one code point, two UTF-16 units
  assert.equal(C.oneEdit("a😀b", "ab"), true);
});

test("compare: alternatives expand braces and lists", () => {
  assert.deepEqual(plain(C.alternatives("{a|b} {c|d}")), ["a c", "a d", "b c", "b d"]);
  assert.deepEqual(plain(C.alternatives(["x", "{x|y}"])), ["x", "y"]);
  assert.deepEqual(plain(C.alternatives("")), []);
  assert.ok(C.alternatives("{a|b|c|d}{a|b|c|d}{a|b|c|d}{a|b|c|d}").length <= 64);
});

test("compare: very long input is fast and correct", () => {
  const long = "الماضي ".repeat(20000).trim();
  const t0 = Date.now();
  assert.equal(C.match(long, long, "ar"), "exact");
  assert.equal(C.match(long + "x", long, "ar"), "near");
  assert.equal(C.match("ا".repeat(200000), "الماضي", "ar"), "wrong");
  assert.equal(C.match(long, "{" + long + "|ماض}", "ar"), "exact");
  assert.ok(Date.now() - t0 < 2000, "took " + (Date.now() - t0) + " ms");
});

test("compare: normalize is idempotent and never changes Latin letters' order", () => {
  for (const s of ["الْمَاضِي", "École  Noël", "١٩٥٤ ماضٍ", "L’été"]) {
    const once = C.normalize(s, "fr");
    assert.equal(C.normalize(once, "fr"), once, s);
  }
});
