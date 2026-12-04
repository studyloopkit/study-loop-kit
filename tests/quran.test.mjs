// Study Loop Kit — the quran component's twins and its lesson check (contract §4; tools/slk_quran.py is the Python
// twin, tests/test_quran.py runs the same fixtures): the letters' skeleton, the bundled verses found in a typed text,
// the lint SLK.kit.check runs on every item, the bundled text itself and the variant's words.
// Imported by tests/run.mjs (every tests/*.test.mjs).

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const FIX = JSON.parse(fs.readFileSync(path.join(ROOT, "tests", "fixtures", "quran", "cases.json"), "utf8"));
const plain = (v) => JSON.parse(JSON.stringify(v));

function load() {
  const ctx = vm.createContext({ console });
  const run = (f) => vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
  for (const f of ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js"]) run(path.join(ROOT, "app", "core", f));
  run(path.join(ROOT, "app", "components.js"));
  return ctx.SLK;
}
const S = load();
const Q = S.components.quran;

test("quran: the skeleton twin gives the fixtures' letters", () => {
  for (const c of FIX.skeleton) assert.equal(Q.skeleton(c.text), c.skeleton, c.text);
  assert.equal(Q.skeleton("أَلْهَىٰكُمُ ٱلتَّكَاثُرُ"), Q.skeleton("أَلْهاكُمُ التَّكاثُرُ"), "Uthmani and common spelling");
});

test("quran: find gives the fixtures' verses (twin of slk_quran.find)", () => {
  for (const c of FIX.find) assert.deepEqual(plain(Q.find(c.text)), c.find, c.about);
});

test("quran: lint refuses the fixtures' items, and kit.check rejects them in a lesson", () => {
  for (const c of FIX.lint) assert.equal(Q.lint(c.item) !== null, c.refused, c.about);
  const lesson = { slk: 1, kind: "lesson", id: "xx/1/islamic/u1", version: "1.0.0", title: "t", lang: "ar", dir: "rtl",
    skills: [{ id: "S1", name: "s" }], items: FIX.lint.map((c) => c.item) };
  const r = S.lesson.load(lesson, S.specs, { check: S.kit.check });
  const rejected = plain(r.rejected).map((x) => x.id).sort();
  assert.deepEqual(rejected, FIX.lint.filter((c) => c.refused).map((c) => c.item.id).sort());
  const msg = plain(r.rejected).find((x) => x.id === "c1").errors[0];
  assert.equal(msg.rule, "component");
  assert.match(msg.fix, /"type": "quran", "surah": 102, "from": 1, "to": 2/);
});

test("quran: the bundled text: al-Fatiha and Juz' 'Amma, 571 verses, credited, never with a digit", () => {
  const d = Q.data;
  assert.deepEqual(plain(Q.bundled()), [1].concat(Array.from({ length: 37 }, (_, i) => 78 + i)));
  const n = Q.bundled().reduce((a, s) => a + d.surahs[String(s)].verses.length, 0);
  assert.equal(n, 571);
  assert.match(d.source.name, /Tanzil/);
  assert.equal(d.source.license, "Creative Commons Attribution 3.0");
  for (const s of Q.bundled()) for (const v of d.surahs[String(s)].verses) assert.ok(!/[0-9٠-٩]/.test(v));
  const src = fs.readFileSync(path.join(ROOT, "components", "quran", "data.js"), "utf8");
  assert.match(src, /CHANGING IT IS NOT ALLOWED/, "the Tanzil notice is kept in the file");
});

test("quran: the variant: verses exactly as bundled, the basmala as a heading, problems for what is not bundled", () => {
  const v = plain(S.kit.variant({ id: "q1", skill: "S1", type: "quran", surah: 102, from: 1, to: 8, task: "write" }, "s1"));
  assert.equal(v.verses.length, 8);
  assert.equal(v.basmala, Q.data.surahs["1"].verses[0], "the basmala, exactly as al-Fatiha's verse 1");
  assert.equal(Q.skeleton(v.verses[0].text), Q.skeleton("أَلْهاكُمُ التَّكاثُرُ"));
  assert.equal(v.basmala + " " + v.verses[0].text, Q.data.surahs["102"].verses[0], "nothing changed, only cut");
  const f = plain(S.kit.variant({ id: "q2", skill: "S1", type: "quran", surah: 1 }, "s1"));
  assert.equal(f.basmala, "", "al-Fatiha: the basmala is its verse 1");
  assert.equal(f.verses.length, 7);
  const bad = (it) => plain(S.kit.variant(Object.assign({ id: "q", skill: "S1", type: "quran" }, it), "s1")).problem;
  assert.match(bad({ surah: 2 }), /not in the kit's verified text/);
  assert.match(bad({ surah: 112, to: 9 }), /has 4 verses/);
  assert.match(bad({ surah: 78, task: "write" }), /10 verses at most/);
  assert.match(bad({ surah: 108, media: { image: "sources/p.jpg" } }), /never shows a book picture/);
});

test("quran: complete hides real words (never a small linking word or the name of Allah), deterministic", () => {
  for (const seed of ["a1", "b2", "c3", "d4", "e5"]) {
    const v = plain(S.kit.variant({ id: "q", skill: "S1", type: "quran", surah: 112, task: "complete", blanks: 3 }, seed));
    const hidden = Q.blanks(v);
    assert.equal(hidden.length, 3);
    for (const w of hidden) {
      assert.ok(Q.skeleton(w).length >= 3, w);
      assert.notEqual(Q.skeleton(w), "لله", "never the name of Allah");
    }
    assert.deepEqual(plain(S.kit.variant({ id: "q", skill: "S1", type: "quran", surah: 112, task: "complete", blanks: 3 }, seed)), v);
  }
  assert.ok(Q.same("يلد", "يَلِدْ") && Q.same("التكاثر", "ٱلتَّكَاثُرُ") && !Q.same("", "يَلِدْ"));
});

test("quran: the paper keeps the verse numbers in the lesson's digits and never changes a verse", () => {
  const v = S.kit.variant({ id: "q", skill: "S1", type: "quran", surah: 103, task: "write" }, "s1");
  const ctx = S.kit.ctx({ lang: "ar", dir: "rtl", digits: "eastern" });
  const html = Q.paper.render(v, ctx);
  assert.match(html, /qr-n" dir="ltr">٣</);
  for (const x of v.verses) assert.ok(html.includes(S.kit.esc(x.text)), x.text);
  assert.ok(Q.paper.key(v, ctx).includes("tanzil.net"), "the key credits the text's source");
});
