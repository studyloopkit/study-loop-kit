// Study Loop Kit — teach, then ask (contract §8.18; imported by tests/run.mjs). What it pins: the film page's measure
// of a crop that cuts through lines of text (SLK.filmUi.edgeCut: film-check's cut_text) on drawn pages — text lines
// cut by an edge are found, a crop in the white margin or inside a photograph is never called a cut; a word said to
// the child in both forms on a film made outside make; no sound under a recitation (JS side; parity in
// tests/test_filmsfx.py). Python side: tests/test_teach.py.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

function load() {
  const ctx = vm.createContext({ console, setTimeout, clearTimeout });
  const run = (f) => vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
  const core = path.join(ROOT, "app", "core"), base = ["slk.js", "schema.js", "lesson.js", "evidence.js"];
  base.concat(fs.readdirSync(core).filter((f) => f.endsWith(".js") && !base.includes(f)).sort()).forEach((f) => run(path.join(core, f)));
  run(path.join(ROOT, "app", "components.js"));
  run(path.join(ROOT, "app", "filmkit.js"));
  run(path.join(ROOT, "app", "ui", "film.js"));
  return ctx.SLK;
}
const S = load();

// a page W x H of paper (240) with lines of "text": short dark strokes (30) in rows, and a photograph (mid tones)
function page(W, H) {
  const g = new Uint8Array(W * H).fill(240);
  for (let row = 0; row < 8; row++) {
    const y0 = 40 + row * 30;
    for (let x = 40; x < W - 40; x++) {
      if ((x * 7 + row * 3) % 11 < 2) for (let y = y0 + ((x * 5) % 7); y < y0 + 11; y++) g[y * W + x] = 30; // strokes
      if (x % 37 > 4) for (let y = y0 + 9; y < y0 + 11; y++) g[y * W + x] = 30; // the joined letters' baseline
    }
  }
  // a photograph below the text: smooth mid tones in a thin dark frame
  for (let y = 320; y < 520; y++) for (let x = 60; x < W - 60; x++) {
    g[y * W + x] = 110 + Math.round(60 * Math.sin(x / 23) * Math.cos(y / 31));
  }
  return g;
}
const W = 600, H = 600, P = page(W, H), pct = (x, y, w, h) => [x / W * 100, y / H * 100, w / W * 100, h / H * 100];

test("edgeCut: a crop whose edges cut through lines of text is found (film-check cut_text)", () => {
  const r = S.filmUi.edgeCut(P, W, H, pct(150, 60, 300, 140)); // left and right edges in the middle of the lines
  assert.equal(r.right, 2, JSON.stringify(r));
  assert.equal(r.top + r.bottom, 0, "the top and bottom edges sit between the lines");
  const r2 = S.filmUi.edgeCut(P, W, H, pct(20, 46, 560, 100)); // the top edge through a line of text
  assert.equal(r2.top, 2, JSON.stringify(r2));
});

test("edgeCut: a crop in the white margin around the text, or inside a photograph, is clean", () => {
  const margin = S.filmUi.edgeCut(P, W, H, pct(20, 25, 560, 270)); // around all the lines, in the paper
  assert.deepEqual(JSON.parse(JSON.stringify(margin)), { top: 0, bottom: 0, left: 0, right: 0 });
  const photo = S.filmUi.edgeCut(P, W, H, pct(80, 340, 400, 150)); // inside the photograph's frame
  assert.deepEqual(JSON.parse(JSON.stringify(photo)), { top: 0, bottom: 0, left: 0, right: 0 });
  const whole = S.filmUi.edgeCut(P, W, H, [0, 0, 100, 100]); // the whole photo: nothing outside it
  assert.deepEqual(JSON.parse(JSON.stringify(whole)), { top: 0, bottom: 0, left: 0, right: 0 });
  assert.deepEqual(JSON.parse(JSON.stringify(S.filmUi.edgeCut(null, 0, 0, [0, 0, 1, 1]))), { top: 0, bottom: 0, left: 0, right: 0 });
});

test("gendered: the child's form, in Arabic and French; a cloze blank is left alone", () => {
  assert.equal(S.film.gendered("{تَذَكَّري|تَذَكَّرْ|أَتَذَكَّرُ}: الأَقْدَمُ", "f"), "تَذَكَّري: الأَقْدَمُ");
  assert.equal(S.film.gendered("{تَذَكَّري|تَذَكَّرْ|أَتَذَكَّرُ}", null), "أَتَذَكَّرُ");
  assert.equal(S.film.gendered("Tu es {prête|prêt|prêt(e)}.", "m"), "Tu es prêt.");
  assert.equal(S.film.gendered("عِنْدَ {المِعْصَمِ}", "f"), "عِنْدَ {المِعْصَمِ}");
});

test("filmSfx: no cue under a beat that shows a Qur'an item or speaks of the adhan", () => {
  const lesson = { items: [{ id: "q1", type: "quran" }, { id: "k1", type: "callout" }] };
  assert.equal(S.filmSfx.hushed({ id: "a", items: ["q1"] }, lesson), true);
  assert.equal(S.filmSfx.hushed({ id: "a", items: ["k1"], text: "نَسْمَعُ الأَذانَ" }, lesson), true);
  assert.equal(S.filmSfx.hushed({ id: "a", items: ["k1"], text: "نَتَعَلَّمُ" }, lesson), false);
  const beats = [{ id: "t", items: [] }, { id: "q", items: ["q1"], text: "x" }, { id: "k", items: ["k1"], text: "y" }];
  const c = S.filmSfx.cues(beats, lesson, [4, 8, 6], {});
  assert.ok(!c.some((x) => x.beat === "q"), JSON.stringify(c));
  assert.ok(c.some((x) => x.beat === "k"));
});
