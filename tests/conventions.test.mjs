// Study Loop Kit — local conventions as data (conventions/<country>.json, SLK.conventions). The shared cases in
// tests/fixtures/conventions/cases.json are also run by the Python twin (tests/test_conventions.py). The sequence
// component draws a time line the country's way; with the neutral default its output is unchanged (goldens).
// Imported by tests/run.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const CASES = JSON.parse(fs.readFileSync(path.join(ROOT, "tests", "fixtures", "conventions", "cases.json"), "utf8"));
const plain = (v) => JSON.parse(JSON.stringify(v));

function load(withBundle = true) {
  const ctx = vm.createContext({ console });
  for (const f of ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "voice.js", "film.js"]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "core", f), "utf8"), ctx, { filename: f });
  }
  if (withBundle) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "components.js"), "utf8"), ctx, { filename: "components.js" });
  return ctx.SLK;
}
const S = load();
const C = S.conventions;

test("conventions: the bundle holds every conventions/*.json and the curricula's countries", () => {
  const files = fs.readdirSync(path.join(ROOT, "conventions")).filter((f) => f.endsWith(".json") && f !== "default.json");
  assert.deepEqual(Object.keys(C.data.countries).sort(), files.map((f) => f.slice(0, -5)).sort());
  assert.equal(C.data.default.id, "default");
  assert.equal(C.data.curricula["dz-primary"], "dz");
  for (const f of files) {
    const v = JSON.parse(fs.readFileSync(path.join(ROOT, "conventions", f), "utf8"));
    assert.equal(v.kind, "conventions", f);
    assert.equal(v.country, f.slice(0, -5), f + ": country = the file name");
    assert.ok(["rtl", "ltr", "reading"].includes(v.timeline_dir || "reading"), f);
  }
});

test("conventions: resolve, countryOf, timelineDir (the twin cases)", () => {
  for (const c of CASES.resolve) {
    const got = plain(C.resolve(c.country, c.lang));
    for (const [k, v] of Object.entries(c.want)) assert.deepEqual(got[k], v, JSON.stringify(c) + " " + k);
    assert.equal(got.lang, undefined, "the language parts are merged, not kept");
  }
  for (const c of CASES.country_of) assert.equal(C.countryOf(c.lesson), c.want, JSON.stringify(c.lesson));
  for (const c of CASES.timeline_dir) assert.equal(C.timelineDir({ conventions: c.conventions, dir: c.dir }), c.want, JSON.stringify(c));
});

test("conventions: SLK.kit.ctx puts the lesson's country conventions in ctx", () => {
  const ar = S.kit.ctx({ lang: "ar", lesson: { id: "dz/3ap/history/t1-d1", curriculum: "dz-primary" } });
  assert.equal(ar.conventions.country, "dz");
  assert.equal(ar.conventions.timeline_dir, "rtl");
  assert.equal(S.kit.ctx({ lang: "fr", country: "dz" }).conventions.timeline_dir, "ltr");
  assert.equal(S.kit.ctx({ lang: "en" }).conventions.country, null, "no country: the neutral default");
  const bare = load(false);  // a page without components.js: no conventions, no crash
  assert.equal(bare.kit.ctx({ lang: "ar" }).conventions, null);
});

test("conventions: a sequence time line runs the country's way; the default keeps the reading way", () => {
  const item = { id: "q1", skill: "S1", type: "sequence", timeline: true, prompt: "رتّب",
    steps: ["أ", "ب", "ج"], ends: ["الأقدم", "الأحدث"] };
  const v = S.kit.variant(item, "s1");
  const P = S.components.sequence.paper, SL = S.components.sequence.slide;
  const dz = S.kit.ctx({ lang: "ar", lesson: { id: "dz/3ap/history/t1", curriculum: "dz-primary" } });
  const plainAr = S.kit.ctx({ lang: "ar" });
  const dzHtml = P.render(v, dz);
  assert.equal(dzHtml, P.render(v, plainAr), "Algeria in Arabic = the reading way: the same sheet");
  assert.ok(dzHtml.includes("◀") && !dzHtml.includes("sq-line\" dir="), dzHtml);
  // a country whose Arabic time lines run left to right (oldest on the left)
  const ltr = S.kit.ctx({ lang: "ar", conventions: { timeline_dir: "ltr" } });
  const html = P.render(v, ltr);
  assert.ok(html.includes("▶"), "the arrow points to the newest, on the right");
  assert.ok(html.includes("<div class=\"sq-line\" dir=\"ltr\">"), html);
  const slide = SL.render(v, Object.assign(ltr, { film: true }), 0.5);
  assert.ok(slide.includes("class=\"ssq-tl\" dir=\"ltr\"") && slide.includes("transform-origin:0 50%"), "the bar grows from the oldest");
  assert.ok(SL.render(v, Object.assign(dz, { film: true }), 0.5).includes("transform-origin:100% 50%"));
});
