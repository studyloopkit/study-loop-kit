// Study Loop Kit — book pictures (contract §8.13): SLK.kit.picture (the crop box drawn by CSS, against
// tests/fixtures/media/picture.golden.json; SLK_UPDATE_GOLDEN=media writes it), a beat's and an item's pictures in the
// film (parts, split, frame), the recap rule, the contact sheet's escaping, and the sheet/summary/play renderers.
// The loaders' crop rules are shared fixtures (tests/fixtures/lessons/32-*, tests/fixtures/film/09-*), checked against
// Python by tests/test_core.py and tests/test_film.py. Imported by tests/run.mjs.

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { loadFilm } from "./film.test.mjs";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const GOLDEN = path.join(ROOT, "tests", "fixtures", "media", "picture.golden.json");
const S = loadFilm();
const plain = (v) => JSON.parse(JSON.stringify(v));
const HISTORY = (() => {
  const r = S.lesson.load(fs.readFileSync(path.join(ROOT, "packs/dz/3ap/history/t1-d1/lesson.json"), "utf8"), S.specs);
  return Object.assign({}, r.lesson, { items: r.lesson.items.filter((it) => r.accepted.includes(it.id)) });
})();
const MEDIA = { image: "sources/p21.jpg", crop: [10, 20, 60, 35], alt: "أَدَواتٌ <b>حَجَرِيَّة</b>", size: [1240, 1754] };

const CASES = [
  ["crop in a box (the film)", MEDIA, "sources/p21.jpg", { box: [1160, 610] }],
  ["crop on paper (default 8cm)", MEDIA, "data:image/png;base64,AAAA", {}],
  ["crop, maxH and a class", MEDIA, "x.jpg", { maxH: "42mm", cls: "sm" }],
  ["whole photo with a size", { image: "p.jpg", size: [800, 600] }, "p.jpg", { box: [1160, 610] }],
  ["crop without a size: the whole photo", { image: "p.jpg", crop: [10, 10, 50, 50] }, "p.jpg", { box: [1160, 610] }],
  ["hostile url and alt", { image: "p.jpg", alt: "\"><script>x()</script>", crop: [0, 0, 100, 100], size: [10, 10] }, "p.jpg\"><img src=x onerror=1>", {}],
  ["no url", MEDIA, null, {}]
];

test("media: SLK.kit.picture draws the crop box with the photo's proportions (golden)", () => {
  const got = CASES.map(([about, m, url, o]) => ({ about, html: S.kit.picture(m, url, o) }));
  if (process.env.SLK_UPDATE_GOLDEN === "media") {
    fs.mkdirSync(path.dirname(GOLDEN), { recursive: true });
    fs.writeFileSync(GOLDEN, JSON.stringify(got, null, 1) + "\n");
  }
  assert.deepEqual(got, JSON.parse(fs.readFileSync(GOLDEN, "utf8")));
});

test("media: the crop box keeps the cropped part's proportions and places the photo inside it", () => {
  const html = S.kit.picture(MEDIA, "u.jpg", { box: [1000, 1000] });
  // the part shown: 60% of 1240 x 35% of 1754 = 744 x 613.9 px, fitted in 1000 x 1000 -> 1000 wide
  const m = /width:([0-9.]+)px;height:([0-9.]+)px/.exec(html);
  assert.ok(m, html);
  assert.ok(Math.abs(+m[1] / +m[2] - 744 / 613.9) < 0.01, html);
  assert.ok(html.includes("width:166.667%;height:285.714%;left:-16.667%;top:-57.143%"), html);
  assert.ok(!/<script|onerror=1>/.test(S.kit.picture(CASES[5][1], CASES[5][2], {})));
});

test("media: a beat's pictures show first, then each item with its own picture just before it, each picture once", () => {
  const L = JSON.parse(JSON.stringify(HISTORY));
  const a7 = L.items.find((i) => i.id === "a7");
  a7.media = { image: "sources/p22.jpg", crop: [5, 5, 50, 50], size: [1000, 1400] };
  const beat = { id: "b2", items: ["a7", "a8"], media: [MEDIA, { image: "sources/p22.jpg", crop: [5, 5, 50, 50] }] };
  const ps = S.film.parts(beat, L);
  assert.deepEqual(plain(ps.map((x) => x.kind + ":" + (x.id || x.media.image))), ["pic:sources/p21.jpg", "pic:sources/p22.jpg", "item:a7", "item:a8"]);
  const sp = S.film.split(beat, L, 0);
  assert.equal(sp.n, 4);
  assert.deepEqual(plain(sp.list), [null, null, "a7", "a8"]);
  const ctx = S.film.ctx(L, null, (p) => "pics/" + p);
  const first = S.film.frame(beat, L, ctx, 0.05, "t");
  assert.ok(first.includes("sl-pic") && first.includes("pics/sources/p21.jpg"), first);
  assert.ok(!first.includes("sl-title"));
  // without an address the picture's description shows, never an empty frame
  const noUrl = S.film.frame({ id: "x", items: [], media: MEDIA }, L, S.film.ctx(L), 1, "t");
  assert.ok(noUrl.includes("sl-pic-none") && noUrl.includes("&lt;b&gt;"), noUrl);
  // same t -> same HTML; the picture rests at t = 1
  assert.equal(S.film.frame(beat, L, ctx, 0.3, "t"), S.film.frame(beat, L, ctx, 0.3, "t"));
});

test("media: a last beat with a picture is a picture, not the recap; a picture beat is never the title card", () => {
  const o = { beats: [{ id: "b1", intent: "t", items: [] }, { id: "b2", intent: "p", items: [], media: [MEDIA] }] };
  const p = S.film.plan(o, HISTORY);
  assert.ok(!p.beats[1].recap);
  const ctx = S.film.ctx(HISTORY, null, (x) => x);
  if (S.film.compose) {
    const c = S.film.compose(p.beats[1], HISTORY, ctx, 1, { title: "t", style: "clean" });
    assert.ok(c.board.html.includes("sl-pic"), c.board.html);
  }
});

test("media: the summary draws a fact's crop box; without an address, nothing", () => {
  const L = JSON.parse(JSON.stringify(HISTORY));
  const a7 = L.items.find((i) => i.id === "a7");
  a7.media = { image: "sources/p21.jpg", crop: [10, 20, 60, 35], size: [1240, 1754], alt: "فَأْس" };
  const ctx = vm.createContext({ console });
  for (const f of ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "voice.js", "summary.js"]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "core", f), "utf8"), ctx, { filename: f });
  }
  const d = ctx.SLK.summary.data(L);
  const html = ctx.SLK.summary.html(d, { assetUrl: (p) => "data:" + p });
  assert.ok(html.includes("sm-pic") && html.includes("data:sources/p21.jpg") && html.includes("overflow:hidden"), html.slice(0, 400));
  assert.ok(!ctx.SLK.summary.html(d, {}).includes("sm-pic"));
});
