// Study Loop Kit — the film's looks and effects (film/README.md, contract §8.10): discovery (every folder is in
// app/filmkit.js), each module's goldens, determinism (same p -> same output, in two fresh contexts), the rest at
// p = 1, hostile text, light mode (a heavy effect becomes a fade), unknown names (never a crash), Arabic shaping
// (kashida joints, whole words), the outline checks against tests/fixtures/filmkit/ (Python parity:
// tests/test_filmkit.py) and composing every effect over every item of the shared lessons. Imported by tests/run.mjs.
//
//   SLK_UPDATE_GOLDEN=film node tests/run.mjs        rewrite every film module's golden outputs (or =<module name>)

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const FILM = path.join(ROOT, "film");
const FIX = path.join(ROOT, "tests", "fixtures", "filmkit");
const CORE = ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "voice.js", "film.js", "filmstage.js", "filmscene.js"];
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const UPDATE = process.env.SLK_UPDATE_GOLDEN || "";

export function loadKit(extra = {}) {
  const ctx = vm.createContext(Object.assign({ console }, extra));
  for (const f of CORE) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "core", f), "utf8"), ctx, { filename: f });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "components.js"), "utf8"), ctx, { filename: "components.js" });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "filmkit.js"), "utf8"), ctx, { filename: "filmkit.js" });
  return ctx.SLK;
}
const S = loadKit();
const folders = (kind, file) => fs.existsSync(path.join(FILM, kind)) ? fs.readdirSync(path.join(FILM, kind))
  .filter((n) => !/^[._]/.test(n) && fs.existsSync(path.join(FILM, kind, n, file))).sort() : [];
const STYLES = folders("styles", "style.json"), EFFECTS = folders("effects", "effect.json");

const lessonCache = {};
function lessonAt(rel, SLK = S) {
  const key = rel + (SLK === S ? "" : "#2");
  if (!lessonCache[key]) {
    const r = SLK.lesson.load(fs.readFileSync(path.join(ROOT, rel), "utf8"), SLK.specs);
    lessonCache[key] = Object.assign({}, r.lesson, { items: r.lesson.items.filter((it) => r.accepted.includes(it.id)) });
  }
  return lessonCache[key];
}
const ctxOf = (SLK, lang) => ({ lang, dir: lang === "ar" ? "rtl" : "ltr", digits: "western" });
const PS = [0, 0.05, 0.25, 0.3, 0.31, 0.5, 0.75, 0.9, 0.99, 1];
const TEXT = { ar: "الحَدَثُ وَالمَكانُ وَالزَّمان", fr: "Les repères du temps" };

test("film modules: every folder of film/ is in app/filmkit.js, under its own name, with its css", () => {
  assert.ok(STYLES.length >= 4 && EFFECTS.length >= 9, "the first looks and effects");
  assert.deepEqual(plain(Object.keys(S.filmkit.styles).sort()), STYLES);
  assert.deepEqual(plain(Object.keys(S.filmkit.effects).sort()), EFFECTS);
  for (const n of STYLES) {
    assert.equal(S.filmkit.styles[n].name, n);
    assert.equal(typeof S.filmStyles[n].css, "string");
    assert.ok(S.filmStyles[n].css.includes(".fs-" + n), n + " css uses its own class");
    for (const l of ["ar", "fr", "en"]) assert.ok(S.filmkit.styles[n].label[l], n + " label " + l);
  }
  for (const n of EFFECTS) {
    const sp = S.filmkit.effects[n];
    assert.equal(typeof S.filmfx[n], "function", n + ": SLK.filmfx." + n);
    assert.equal(S.filmfx[n].spec, sp);
    assert.ok(["entrance", "emphasis", "transition", "camera"].includes(sp.kind), n);
    assert.ok(["text", "stage"].includes(sp.target), n);
    assert.ok(sp.window[0] < sp.window[1], n + " window");
    for (const [k, p] of Object.entries(sp.params.properties)) assert.ok("default" in p, n + "." + k + " default");
    const src = fs.readFileSync(path.join(FILM, "effects", n, "effect.js"), "utf8");
    for (const bad of ["Math.random", "Date.now", "new Date", "setTimeout", "requestAnimationFrame", "document.", "innerHTML"]) {
      assert.ok(!src.includes(bad), n + "/effect.js must not use " + bad);
    }
  }
  assert.equal(S.film.look("chalkboard"), "chalkboard");
  assert.equal(S.film.look("nope"), "clean");
});

// ------------------------------------------------------------------ goldens

function effectCases(name) {
  const dir = path.join(FILM, "effects", name, "golden");
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".json") && !f.endsWith(".out.json")).sort() : [];
}
function runEffect(SLK, name, c) {
  const ctx = Object.assign(ctxOf(SLK, c.lang), { text: c.text || "", parts: c.parts || [], light: !!c.light, seed: "golden" }, c.ctx || {});
  if (c.p !== undefined && !Array.isArray(c.p)) throw new Error(name + ": golden \"p\" must be a list of values 0..1, e.g. [0, 0.5, 1] (got " + JSON.stringify(c.p) + ")");
  return (c.p || PS).map((p) => plain(SLK.film.fxRun(name, p, c.params || {}, ctx)));
}
function styleCases(name) {
  const dir = path.join(FILM, "styles", name, "golden");
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".json") && !f.endsWith(".out.json")).sort() : [];
}
function runStyle(SLK, name, c) {
  const lesson = lessonAt(c.lesson, SLK), ctx = SLK.film.ctx(lesson);
  return (c.times || [0, 2.5]).map((time) => SLK.film.stageHtml(SLK.film.compose(c.beat, lesson, ctx, c.t === undefined ? 1 : c.t,
    { title: lesson.title, style: name, time, light: !!c.light })));
}
const wants = (name) => UPDATE === "1" || UPDATE === "film" || UPDATE.split(",").includes(name);

for (const name of EFFECTS) {
  test(`effect ${name}: goldens, a pure function of p, rest at p = 1, escaped, light mode`, () => {
    const cases = effectCases(name);
    if (!cases.length && !wants(name)) assert.fail(name + ": add golden/<case>.json (SLK_UPDATE_GOLDEN=" + name + ")");
    const S2 = loadKit(), sp = S.filmkit.effects[name];
    for (const f of cases) {
      const c = readJson(path.join(FILM, "effects", name, "golden", f)), out = runEffect(S, name, c);
      const gold = path.join(FILM, "effects", name, "golden", f.replace(/\.json$/, ".out.json"));
      if (wants(name)) fs.writeFileSync(gold, JSON.stringify({ p: c.p || PS, out }, null, 1) + "\n");
      assert.deepEqual(out, readJson(gold).out, name + "/" + f + " golden");
      assert.deepEqual(runEffect(S2, name, c), out, name + "/" + f + ": another context, the same output");
    }
    for (const lang of ["ar", "fr"]) {
      const ctx = Object.assign(ctxOf(S, lang), { text: TEXT[lang], parts: [], seed: "x" });
      let rest = null;
      for (const p of PS.concat([1.4, -0.3])) {
        const a = S.film.fxRun(name, p, {}, ctx), b = S.film.fxRun(name, p, {}, Object.assign({}, ctx));
        assert.deepEqual(plain(a), plain(b), `${name} ${lang} p=${p}: same p, same output`);
        const all = a.html + a.style + a.bg;
        assert.ok(!/NaN|undefined|Infinity|\[object/.test(all), `${name} ${lang} p=${p}: ${all.slice(0, 200)}`);
        if (p === 1) rest = plain(a);
      }
      // at p = 1 the effect rests: the same for any later p, nothing half-shown, no blur
      assert.deepEqual(plain(S.film.fxRun(name, 1.4, {}, ctx)), rest, name + " rests at p = 1");
      const r = rest.html + rest.style;
      assert.ok(!/blur\(|opacity:0[.;"]|opacity:0$|visibility:hidden|fx-[a-z_]+-h\b|clip-path/.test(r), `${name} ${lang} at p = 1 is plain: ${r.slice(0, 300)}`);
      if (sp.kind === "entrance" && sp.target === "text") assert.equal(rest.html, S.kit.esc(TEXT[lang]), name + ": an entrance ends on the plain text");
      if (sp.kind === "transition") assert.equal(rest.html, "", name + ": a transition leaves nothing at p = 1");
      // light mode: a heavy effect is only a fade of its rest (its start, for a transition); no blur, no 3D
      const lctx = Object.assign({}, ctx, { light: true });
      for (const p of [0.2, 0.5, 0.8]) {
        const l = S.film.fxRun(name, p, {}, lctx), all = l.html + l.style + l.bg;
        if (sp.heavy) {
          assert.ok(!/blur\(|rotateY|perspective\(/.test(l.style + l.bg), `${name} light p=${p}: ${all.slice(0, 200)}`);
          assert.ok(/opacity:/.test(all) || l.html === "", `${name} light p=${p} fades`);
          const ref = S.film.fxRun(name, sp.kind === "transition" ? 0 : 1, {}, ctx);
          if (sp.target === "text") assert.equal(l.html, ref.html, name + " light: the rest's text, faded");
        }
      }
    }
  });

  test(`effect ${name}: hostile text and params are escaped`, () => {
    const evil = "<img src=x onerror=alert(1)> \"quote\" 'single' & <b>bold</b> 1954";
    const props = S.filmkit.effects[name].params.properties, params = {};
    for (const [k, p] of Object.entries(props)) {
      if (p.type === "string" && !p.enum) params[k] = evil.slice(0, p.maxLength || 40);
      if (p.type === "array") params[k] = [evil, "<script>x</script>", "a\"b"];
    }
    for (const lang of ["ar", "fr"]) {
      const ctx = Object.assign(ctxOf(S, lang), { text: evil, parts: [evil, "<svg onload=1>"], seed: "<x>" });
      for (const p of [0, 0.3, 0.5, 1]) {
        for (const prm of [{}, params]) {
          const o = S.film.fxRun(name, p, prm, ctx), all = o.html + o.style + o.bg;
          assert.ok(!/<img|<script|<svg onload|<b>bold/i.test(all), `${name} ${lang} p=${p}: ${all.slice(0, 300)}`);
          assert.ok(!/style="[^"]*</.test(all), "nothing unescaped inside an attribute");
          assert.ok(!/["<>]/.test(o.style), "the style holds no quote or bracket");
        }
      }
    }
  });
}

for (const name of STYLES) {
  test(`look ${name}: goldens, a pure function of time, its own class, light mode`, () => {
    const cases = styleCases(name);
    if (!cases.length && !wants(name)) assert.fail(name + ": add golden/<case>.json (SLK_UPDATE_GOLDEN=" + name + ")");
    const S2 = loadKit();
    for (const f of cases) {
      const c = readJson(path.join(FILM, "styles", name, "golden", f)), out = runStyle(S, name, c);
      const gold = path.join(FILM, "styles", name, "golden", f.replace(/\.json$/, ".out.json"));
      if (wants(name)) fs.writeFileSync(gold, JSON.stringify({ out }, null, 1) + "\n");
      assert.deepEqual(out, readJson(gold).out, name + "/" + f + " golden");
      assert.deepEqual(runStyle(S2, name, c), out, name + "/" + f + ": another context, the same frame");
    }
    const bg = S.filmStyles[name].bg;
    if (typeof bg === "function") {
      for (const dir of ["rtl", "ltr"]) for (const time of [0, 1.23, 60]) {
        const c = { lang: dir === "rtl" ? "ar" : "fr", dir, light: false, w: 1280, h: 720, fx: S.film.fx };
        const a = bg(time, c);
        assert.equal(a, bg(time, Object.assign({}, c)), "same time, same background");
        assert.ok(!/NaN|undefined/.test(a), a.slice(0, 200));
        // light mode: one still background whatever the time
        const l = Object.assign({}, c, { light: true });
        assert.equal(bg(time, l), bg(0, l), name + ": light mode does not move");
      }
    }
    const css = S.filmStyles[name].css;
    assert.ok(css.includes(".fs-" + name + ".fs-light"), name + " has light-mode rules");
  });
}

// ------------------------------------------------------------------ composing frames

// the board's content inside its area (app/core/filmscene.js): what compose wraps the frame in
const inArea = (h) => { const m = /^<div class="fs-area"[^>]*>([\s\S]*)<\/div>$/.exec(h); return m ? m[1] : h; };
test("compose: unknown look and effect fall back (never a crash); the board is then the plain frame", () => {
  const lesson = lessonAt("packs/dz/3ap/history/t1-d1/lesson.json"), ctx = S.film.ctx(lesson);
  const beat = { id: "b", items: ["a7"] }, plainFrame = S.film.frame(beat, lesson, ctx, 0.5, "t");
  for (const opts of [{ style: "nope" }, { style: 7 }, {}]) {
    const c = S.film.compose(Object.assign({ effect: "no_such" }, beat), lesson, ctx, 0.5, Object.assign({ title: "t" }, opts));
    assert.equal(c.style, "clean");
    assert.equal(inArea(c.board.html), plainFrame);
    assert.match(c.board.html, /^<div class="fs-area" style="left:56px;top:78px;width:1168px;height:496px">/, "the frame in the board's area");
    assert.equal(c.effect, null);
    assert.equal(c.over, null);
  }
  // an effect that throws draws nothing, and the frame still shows
  const S2 = loadKit();
  S2.filmfx.stamp = () => { throw new Error("broken"); };
  S2.filmfx.stamp.spec = S2.filmkit.effects.stamp;
  const L2 = lessonAt("packs/dz/3ap/history/t1-d1/lesson.json", S2);
  const c2 = S2.film.compose({ id: "b", items: ["a7"], effect: "stamp" }, L2, S2.film.ctx(L2), 0.8, {});
  assert.ok(c2.board.html.length > 40 && c2.over === null);
  // "custom" (creative mode) is not drawn yet: the plain frame
  const c3 = S.film.compose({ id: "b", items: ["a7"], effect: "custom", custom: { any: 1 } }, lesson, ctx, 0.5, { title: "t" });
  assert.equal(inArea(c3.board.html), plainFrame);
  // the hook a later script fills: SLK.film.custom gets the beat and gives layers; a throw leaves the plain frame
  const S3 = loadKit(), L3 = lessonAt("packs/dz/3ap/history/t1-d1/lesson.json", S3);
  S3.film.custom = (b, l, c, t) => ({ over: { html: "<i class=\"my\">" + S3.kit.esc(b.custom.any) + "</i>", style: "opacity:" + t, cls: "Bad Class!" } });
  const c4 = S3.film.compose({ id: "b", items: ["a7"], effect: "custom", custom: { any: "<x>" } }, L3, S3.film.ctx(L3), 0.5, {});
  assert.equal(c4.effect, "custom");
  assert.equal(c4.over.html, "<i class=\"my\">&lt;x&gt;</i>");
  assert.equal(c4.over.cls, "", "a class with other characters is dropped");
  assert.ok(c4.board.html.length > 40, "the beat's own frame stays under it");
  S3.film.custom = () => { throw new Error("x"); };
  assert.equal(S3.film.compose({ id: "b", items: ["a7"], effect: "custom" }, L3, S3.film.ctx(L3), 0.5, {}).over, null);
});

test("compose: every effect over every item of the shared lessons, in every look, at several t: escaped, no NaN", () => {
  const files = [];
  (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (f === "lesson.json") files.push(p); } })(path.join(ROOT, "packs"));
  let n = 0;
  for (const f of files) {
    const lesson = lessonAt(path.relative(ROOT, f)), ctx = S.film.ctx(lesson);
    const items = lesson.items.map((x) => x.id);
    for (const name of EFFECTS) {
      const beats = [{ id: "t", items: [] }].concat(items.slice(0, 40).map((id) => ({ id: "x" + id, items: [id] })));
      beats.forEach((b, i) => {
        const look = STYLES[i % STYLES.length];
        for (const t of [0, 0.4, 0.7, 1]) {
          const html = S.film.stageHtml(S.film.compose(Object.assign({ effect: name }, b), lesson, ctx, t, { title: "<b>x</b>", style: look, time: t * 9, index: i }));
          assert.ok(!/NaN|undefined|\[object/.test(html), `${lesson.id} ${b.id} ${name} t=${t}: ${html.slice(0, 200)}`);
          assert.ok(!/<b>x<\/b>/.test(html), "the title is escaped");
          n++;
        }
      });
    }
  }
  assert.ok(n > 100, "frames drawn: " + n);
});

test("compose: text effects draw the title, else the slide's heading, else params.text in the band", () => {
  const lesson = lessonAt("film/gallery/sample-ar.lesson.json"), ctx = S.film.ctx(lesson);
  const title = S.film.compose({ id: "t", items: [], effect: "typewriter" }, lesson, ctx, 0.1, { title: lesson.title });
  assert.match(title.board.html, /sl-title-main fs-fxtext fx-typewriter/);
  assert.equal(title.band, null);
  const head = S.film.compose({ id: "c", items: ["c1"], effect: "boxed", params: { word: "الأَقْدَمَ" } }, lesson, ctx, 1, {});
  assert.match(head.board.html, /class="sl-head [^"]*fs-fxtext fx-boxed"/);
  assert.match(head.board.html, /fx-boxed-w[^>]*><span class="fx-boxed-t">الأَقْدَمَ<\/span>/, "the word is boxed whole");
  const band = S.film.compose({ id: "c", items: ["c1"], effect: "kashida", params: { text: "الزَّمان طَويل" } }, lesson, ctx, 1, {});
  assert.ok(band.band && /fs-band-in/.test(band.band.html));
  assert.equal(band.board.cls, "", "the band's room is cut from the board's area: the board is not scaled");
  assert.match(band.board.html, /^<div class="fs-area" style="left:56px;top:182px;width:1168px;height:392px">/);
  // a train of dates takes the sequence's own steps, oldest first, with the lesson's digits
  const tr = S.film.compose({ id: "s", items: ["s1"], effect: "timeline_train" }, lesson, ctx, 1, {});
  assert.match(tr.over.html, /<b>1945<\/b>/);
  const order = [...tr.over.html.matchAll(/<b>(\d{4})<\/b>/g)].map((m) => m[1]);
  assert.deepEqual(order, ["1962", "1956", "1954", "1945"], "in Arabic the oldest car is the last one, on the right (slots left to right)");
  const fr = lessonAt("film/gallery/sample-fr.lesson.json");
  const trf = S.film.compose({ id: "s", items: ["s1"], effect: "timeline_train" }, fr, S.film.ctx(fr), 1, {});
  const left = (y) => +new RegExp("left:(\\d+)px;width:\\d+px\"><div class=\"fx-timeline_train-card[^\"]*\"><b>" + y).exec(trf.over.html)[1];
  assert.ok(left("1450") < left("1969"), "in French the oldest car is on the left");
  const lar = (y) => +new RegExp("left:(\\d+)px;width:\\d+px\"><div class=\"fx-timeline_train-card[^\"]*\"><b>" + y).exec(tr.over.html)[1];
  assert.ok(lar("1945") > lar("1962"), "in Arabic the oldest car is on the right");
});

test("light mode: the player's slow-frame switch reaches the effects (heavy ones fade, no blur)", () => {
  const lesson = lessonAt("film/gallery/sample-ar.lesson.json"), ctx = S.film.ctx(lesson);
  for (const name of EFFECTS.filter((n) => S.filmkit.effects[n].heavy)) {
    const c = S.film.compose({ id: "f", items: ["f1"], effect: name }, lesson, ctx, 0.3, { light: true, style: "chalkboard", time: 3 });
    const all = S.film.stageHtml(c);
    assert.ok(!/blur\(|rotateY/.test(all), name + ": " + all.slice(0, 200));
    assert.match(c.cls, /fs-light/);
  }
  assert.equal(S.film.compose({ id: "f", items: ["f1"] }, lesson, ctx, 0.3, { light: true, style: "museum", time: 1 }).bg.html,
    S.film.compose({ id: "f", items: ["f1"] }, lesson, ctx, 0.3, { light: true, style: "museum", time: 50 }).bg.html, "a still background");
});

// ------------------------------------------------------------------ Arabic: joined letters stay joined

test("kashida: a tatweel goes after the letter's vowel marks, at a joint, never inside lam-alef", () => {
  const X = S.film.fx;
  assert.equal(X.kashida("الزَّمان", 3), "الزَّمـــان", "after mim: the joint before the last alef");
  assert.equal(X.kashida("سَهْل", 2), "سَــهْل", "after seen (with its fatha)");
  assert.equal(X.kashida("دار", 2), null, "dal, alef, ra never join forward");
  assert.equal(X.kashida("لا", 2), null, "lam-alef is never broken");
  assert.equal(X.kashida("كِتاب", 0), "كِتاب");
  for (const w of ["الحَدَثُ", "وَالمَكانُ", "مُسْتَشْفَى", "الاِسْتِقْلال", "بِالسُّؤالِ"]) {
    const k = X.kashida(w, 4);
    if (k === null) continue;
    assert.equal(k.replace(/ـ/g, ""), w, "only tatweels are added");
    const i = k.indexOf("ـ"), before = k.slice(0, i);
    assert.ok(!/[ً-ٰٟ]$/.test(k.slice(i + 4, i + 5)), "no vowel mark left after the stretch: " + k);
    assert.ok(!/ل$/.test(before) || !/^ـ+[اأإآ]/.test(k.slice(i)), "lam-alef kept: " + k);
  }
});

test("typewriter and chalk_write never cut an Arabic word: each word stays one text, uncovered by a clip", () => {
  const text = "الحَدَثُ وَالمَكانُ وَالزَّمانُ في سَنَةِ 1954";
  const words = text.split(" ");
  for (const name of ["typewriter", "chalk_write"]) {
    for (const p of [0.1, 0.23, 0.37, 0.5, 0.64, 0.8]) {
      const o = S.film.fxRun(name, p, {}, { lang: "ar", dir: "rtl", text, seed: "s" });
      const texts = o.html.replace(/<i [^>]*><\/i>|<i [^>]*>.*?<\/i>/g, "").split(/<[^>]+>/).map((s) => s.trim()).filter(Boolean);
      for (const t of texts) for (const piece of t.split(/\s+/)) {
        if (/[؀-ۿ]/.test(piece)) assert.ok(words.includes(piece), `${name} p=${p}: «${piece}» is a whole word (${o.html.slice(0, 200)})`);
      }
    }
  }
  // French: letters appear one by one, in reading order
  const a = S.film.fxRun("typewriter", 0.2, {}, { lang: "fr", dir: "ltr", text: "Les repères du temps" });
  assert.match(a.html, /^Les/);
  assert.match(a.html, /fx-typewriter-h/);
});

test("clusters: a letter keeps its vowel marks, emoji joiners stay together", () => {
  const X = S.film.fx;
  assert.deepEqual(plain(X.clusters("الزَّمان")), ["ا", "ل", "زَّ", "م", "ا", "ن"]);
  assert.deepEqual(plain(X.clusters("été")).length, 3);
  assert.deepEqual(plain(X.clusters("ét")), ["é", "t"]);
});

// ------------------------------------------------------------------ the outline (JS side of the parity)

export function kitResults(SLK = S) {
  const out = {};
  for (const f of fs.readdirSync(FIX).filter((x) => x.endsWith(".json")).sort()) {
    const c = readJson(path.join(FIX, f));
    const lesson = c.lesson ? lessonAt(c.lesson, SLK) : null;
    const r = SLK.film.outline(c.input, { lesson, registry: SLK.specs });
    out[f] = { result: plain(r), plan: r.outline && lesson ? plain(SLK.film.plan(r.outline, lesson)) : null };
  }
  return out;
}

test("outline: style, effect and params against tests/fixtures/filmkit (warnings, never a rejection)", () => {
  const got = kitResults();
  for (const f of Object.keys(got)) {
    const c = readJson(path.join(FIX, f)), r = got[f].result;
    if (!c.expect) continue;
    assert.equal(r.ok, c.expect.ok, f + " ok");
    assert.deepEqual(r.accepted, c.expect.accepted, f + " accepted");
    assert.equal(r.warnings.length, c.expect.warnings, f + " warnings: " + JSON.stringify(r.warnings, null, 1));
    if (c.expect.outline) assert.deepEqual(r.outline, c.expect.outline, f + " outline");
  }
  const w = got["02-looks-unknown.json"].result.warnings.map((x) => x.path + ": " + x.note).join("\n");
  assert.match(w, /^style: unknown style «sepia» dropped: the clean look is used \(styles: chalkboard, clean, museum, notebook/m);
  assert.match(w, /unknown effect «zoom_blur» dropped: the beat plays without one \(effects: answer_reveal, balance, boxed, /);
  assert.match(w, /params dropped: the beat has no effect/);
  // the film keeps effect and params on its beats, in the narration's order
  const o = got["01-looks-ok.json"].result.outline;
  const film = S.film.film(o, { beats: [{ id: "b2", text: "x" }, { id: "b1", text: "y" }] });
  assert.deepEqual(plain(film.map((b) => [b.id, b.effect || null])), [["b2", "push_in"], ["b1", "kashida"]]);
  assert.deepEqual(plain(film[1].params), { word: "الزَّمان" });
});

test("outline: without a kit every look and effect name is dropped with a warning; the outline still loads", () => {
  const r = S.film.outline({ lesson: "x/y/z/w", style: "museum", beats: [{ id: "b1", intent: "i", effect: "stamp", params: { text: "a" } }] }, { kit: { styles: {}, effects: {} } });
  assert.ok(r.ok);
  assert.equal(r.outline.style, undefined);
  assert.equal(r.outline.beats[0].effect, undefined);
  assert.equal(r.warnings.length, 3);
});
