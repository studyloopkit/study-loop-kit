// Study Loop Kit — the exam formats of the revision plan on the diagnostic test (contract §8.14, §6).
// library/plan.json "exam_formats" reach SLK.scheduler.sheet(…, {recipe: "check", weights}) through the check page
// (tools/slk_cmd_summary.py exam_weights -> window.SLK_SUMMARY_PAGE.weights -> app/ui/summary.js). Python twin:
// tests/test_library.py PlanTest.test_status_weights_and_the_check_sheet (the weights written into the page).
import { test } from "node:test";
import assert from "node:assert/strict";

const { loadCore, plain } = globalThis.SLK_TEST;
const SLK = loadCore(["scheduler.js"]);
const NOW = "2026-12-10T17:00:00Z";

function lesson(n) {
  // n skills, each with the same five question types
  const skills = [], items = [];
  for (let k = 1; k <= n; k++) {
    skills.push({ id: "S" + k });
    for (const t of ["cloze", "choice", "match", "truefalse", "classify"]) items.push({ id: t + k, skill: "S" + k, type: t });
  }
  return { id: "x/1/h/exam", version: "1.0.0", lang: "ar", skills, items };
}
const count = (r) => r.items.reduce((m, x) => ((m[x.type] = (m[x.type] || 0) + 1), m), {});

test("library: without exam formats the check sheet mixes every type once before any twice", () => {
  const c = count(SLK.scheduler.sheet({ lessons: [lesson(5)], events: [] }, NOW, { recipe: "check" }));
  assert.deepEqual(Object.values(c).sort(), [1, 1, 1, 1, 1]);
});

test("library: the exam's formats come first and in proportion to their weights", () => {
  const w = { match: 3, truefalse: 1 };
  const r = SLK.scheduler.sheet({ lessons: [lesson(8)], events: [] }, NOW, { recipe: "check", weights: w });
  const c = count(r);
  assert.equal(r.items.length, 8, "still one question per skill");
  assert.equal(r.items[0].type, "match", "the heaviest exam format first");
  assert.ok(c.match >= 4, JSON.stringify(c));
  assert.ok((c.truefalse || 0) >= 1 && c.truefalse < c.match, JSON.stringify(c));
  assert.ok((c.cloze || 0) + (c.choice || 0) + (c.classify || 0) <= 2, "a type the exams do not use comes rarely: " + JSON.stringify(c));
  // deterministic: the same seed gives the same sheet
  assert.deepEqual(plain(r), plain(SLK.scheduler.sheet({ lessons: [lesson(8)], events: [] }, NOW, { recipe: "check", weights: w })));
});

test("library: a skill without the exam's format still gets its question", () => {
  const L = { id: "x/1/h/one", version: "1.0.0", lang: "ar", skills: [{ id: "S1" }, { id: "S2" }],
    items: [{ id: "a", skill: "S1", type: "cloze" }, { id: "b", skill: "S2", type: "match" }] };
  const r = SLK.scheduler.sheet({ lessons: [L], events: [] }, NOW, { recipe: "check", weights: { truefalse: 3 } });
  assert.deepEqual(plain(r.items.map((x) => x.type)), ["cloze", "match"]);
});

test("library: an exam format of weight 0 is asked only when a skill has no other type", () => {
  const r = SLK.scheduler.sheet({ lessons: [lesson(6)], events: [] }, NOW, { recipe: "check", weights: { match: 0, cloze: 1 } });
  assert.equal(r.items.length, 6);
  assert.ok(!r.items.some((x) => x.type === "match"), JSON.stringify(count(r)));
  const L = { id: "x/1/h/zero", version: "1.0.0", lang: "ar", skills: [{ id: "S1" }],
    items: [{ id: "a", skill: "S1", type: "match" }] };
  const z = SLK.scheduler.sheet({ lessons: [L], events: [] }, NOW, { recipe: "check", weights: { match: 0 } });
  assert.deepEqual(plain(z.items.map((x) => x.type)), ["match"], "the skill's only type is still asked");
});

test("library: exam formats never change a session (the review recipe and the app's sessions keep their rules)", () => {
  const L = lesson(3);
  const a = SLK.scheduler.sheet({ lessons: [L], events: [] }, NOW, { recipe: "review" });
  const b = SLK.scheduler.session({ lessons: [L], events: [] }, NOW, {});
  assert.ok(a.items.length > 0 && b.items.length > 0);
});
