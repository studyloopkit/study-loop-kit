// Study Loop Kit — the kit's brand mark (contract §8.9 printing, §8.10 frames): SLK.kit.brand / brandUrl on the shared
// cases (tests/fixtures/brand/cases.json, the same as tools/slk_registry.brand in tests/test_brand.py), the paper's
// marks (the footer host, no watermark) and the film's mark layer, present with a site and absent with pages "".
// Imported by tests/run.mjs.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const CASES = JSON.parse(fs.readFileSync(path.join(ROOT, "tests", "fixtures", "brand", "cases.json"), "utf8")).cases;
const CORE = ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "voice.js", "film.js", "filmstage.js", "filmscene.js"];
const SITE = "https://studyloopkit.org/";

// the film's and the paper's scripts, as the pages load them; pages: the site address app/config.js would hold
// (undefined: no config.js at all)
function load(pages) {
  const ctx = vm.createContext({ console });
  const run = (rel) => vm.runInContext(fs.readFileSync(path.join(ROOT, rel), "utf8"), ctx, { filename: rel });
  for (const f of CORE) run("app/core/" + f);
  if (pages !== undefined) {
    run("app/config.js");
    ctx.SLK.config.pages = pages;
  }
  for (const rel of ["app/components.js", "app/filmkit.js", "app/ui/i18n.js", "app/ui/paper.js"]) run(rel);
  return ctx.SLK;
}

test("brand: SLK.kit.brand and brandUrl on every shared case (twin: slk_registry.brand)", () => {
  const S = load(undefined);
  assert.ok(CASES.length >= 20);
  for (const c of CASES) {
    assert.equal(S.kit.brand(c.pages), c.host, "brand " + JSON.stringify(c.pages));
    assert.equal(S.kit.brandUrl(c.pages), c.url, "brandUrl " + JSON.stringify(c.pages));
    assert.ok(/^[a-z0-9.-]*$/.test(c.host), "a host is plain letters, digits, dots and hyphens");
  }
});

test("brand: with no argument it reads SLK.config.pages when called (config.js may load after kit.js)", () => {
  assert.equal(load(undefined).kit.brand(), "", "no config.js: no mark");
  const S = load(SITE);
  assert.equal(S.kit.brand(), "studyloopkit.org");
  assert.equal(S.kit.brandUrl(), SITE);
  S.config.pages = "";
  assert.equal(S.kit.brand(), "", "pages \"\": no mark");
  assert.equal(S.kit.brandUrl(), "");
  S.config.pages = "https://my-org.github.io/study-loop-kit/";
  assert.equal(S.kit.brand(), "my-org.github.io", "a fork with its own site shows its own host");
  S.config = null;
  assert.equal(S.kit.brand(), "");
  // the kit's own app/config.js holds a site that gives a mark (or "" in a fork without one: then no mark)
  const K = load(undefined), c2 = vm.createContext({ console });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "config.js"), "utf8"), c2);
  assert.equal(typeof c2.SLK.config.pages, "string");
  assert.ok(/^[a-z0-9.-]*$/.test(K.kit.brand(c2.SLK.config.pages)));
});

test("brand on paper: the footer host only (no watermark), escaped, none with pages \"\"", () => {
  const S = load(SITE), m = S.paper.marks();
  assert.equal(m.foot, "<span class=\"p-brand\" dir=\"ltr\">studyloopkit.org</span>");
  assert.deepEqual(Object.keys(m), ["foot"], "a footnote only: nothing over the content");
  assert.ok(S.paper.marks("a<b").foot.includes("a&lt;b"), "escaped even when called with any text");
  assert.equal(S.paper.marks(""), null);
  assert.equal(load("").paper.marks(), null, "pages \"\": no mark on paper");
  assert.equal(load(undefined).paper.marks(), null, "no config.js: no mark on paper");
  // the host goes in the footer, never in the measured flow; no watermark anywhere
  const src = fs.readFileSync(path.join(ROOT, "app", "ui", "paper.js"), "utf8");
  assert.ok(!/flow\.[a-zA-Z]+\([^)]*mk\./.test(src), "never in .page-flow (it would move the breaks)");
  assert.ok(!/p-wm|mk\.wm/.test(src), "no diagonal watermark");
  const css = fs.readFileSync(path.join(ROOT, "app", "app.css"), "utf8");
  const rule = (sel) => { const r = new RegExp(sel.replace(/[.*]/g, "\\$&") + "\\s*\\{([^}]*)\\}").exec(css); return r ? r[1] : ""; };
  assert.ok(!/\.p-wm/.test(css), "no watermark style left");
  assert.ok(/white-space: nowrap/.test(rule(".p-branded .p-code")), "the footer stays one line: the measured flow keeps its height");
});

test("brand on films: a mark layer on every frame of every look (rtl: left, ltr: right), none with pages \"\"", () => {
  const S = load(SITE), N = load(""), U = load(undefined);
  const lessonOf = (SLK, rel) => {
    const r = SLK.lesson.load(fs.readFileSync(path.join(ROOT, rel), "utf8"), SLK.specs);
    return Object.assign({}, r.lesson, { items: r.lesson.items.filter((it) => r.accepted.includes(it.id)) });
  };
  const rel = "packs/dz/3ap/history/t1-d1/lesson.json";
  const looks = Object.keys(S.filmkit.styles).sort(), effects = Object.keys(S.filmkit.effects).sort();
  assert.ok(looks.length >= 4);
  for (const [SLK, has] of [[S, true], [N, false], [U, false]]) {
    const lesson = lessonOf(SLK, rel), item = lesson.items[0].id;
    for (const dir of ["rtl", "ltr"]) {
      const ctx = Object.assign({}, SLK.film.ctx(lesson), { dir });
      for (const look of looks) {
        const beats = [{ id: "t", items: [] }, { id: "s", items: [item] }, { id: "r", items: [], recap: true }]
          .concat(effects.map((e) => ({ id: "e-" + e, items: [item], effect: e })));
        for (const b of beats) for (const t of [0, 0.5, 1]) {
          const c = SLK.film.compose(b, lesson, ctx, t, { title: lesson.title, style: look, time: 3, light: t === 0.5 });
          const html = SLK.film.stageHtml(c);
          if (has) {
            const side = dir === "rtl" ? "l" : "r";
            assert.deepEqual(JSON.parse(JSON.stringify(c.mark)), { html: "<span class=\"fs-mark-in fs-mark-" + side + "\" dir=\"ltr\">studyloopkit.org</span>", style: "", cls: "" });
            assert.ok(html.endsWith("<div class=\"fs-mark\">" + c.mark.html + "</div></div>"), look + " " + b.id + ": the mark is the top layer");
          } else {
            assert.equal(c.mark, null);
            assert.ok(!html.includes("fs-mark"), look + " " + b.id + ": no mark without a site");
          }
        }
      }
    }
  }
  // without a site the frames are exactly what they were (the looks' and effects' goldens hold)
  const lesson = lessonOf(N, rel), ctx = N.film.ctx(lesson);
  const a = N.film.stageHtml(N.film.compose({ id: "s", items: [lesson.items[0].id] }, lesson, ctx, 1, { style: "chalkboard" }));
  const b = U.film.stageHtml(U.film.compose({ id: "s", items: [lesson.items[0].id] }, lesson, U.film.ctx(lessonOf(U, rel)), 1, { style: "chalkboard" }));
  assert.equal(a, b);
  // in the slides' bottom margin (.sl: 44 px), small and muted, never catching a tap
  const css = S.film.stageCss;
  assert.ok(/\.fs-mark\{pointer-events:none\}/.test(css));
  const m = /\.fs-mark-in\{([^}]*)\}/.exec(css)[1];
  const bottom = +/bottom:(\d+)px/.exec(m)[1], size = +/font-size:(\d+)px/.exec(m)[1];
  assert.ok(bottom + size <= 40, "inside the 44 px under the slides");
  assert.ok(size <= 16 && /color:var\(--fs-muted/.test(m), "small, in the look's muted colour (light and dark looks)");
});
