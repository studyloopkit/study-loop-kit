// Study Loop Kit — films (plan §9, contract §8.7): the outline and narration checks against tests/fixtures/film/
// (Python parity: tests/test_film.py), the storyboard estimate and result lines, captions and timing, and every
// component's slide.js: a pure function of t (same t -> same HTML, in two fresh contexts), escaped (hostile text),
// RTL/LTR, and the paper fallback for a component without slide.js. Imported by tests/run.mjs.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const FIX = path.join(ROOT, "tests", "fixtures", "film");
const COMP = path.join(ROOT, "components");
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const CORE = ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "voice.js", "film.js"];

export function loadFilm() {
  const ctx = vm.createContext({ console });
  for (const f of CORE) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "core", f), "utf8"), ctx, { filename: f });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "components.js"), "utf8"), ctx, { filename: "components.js" });
  return ctx.SLK;
}

const S = loadFilm();
const LESSONS = {};
function lessonAt(rel) {
  if (!rel) return null;
  if (!LESSONS[rel]) {
    const r = S.lesson.load(fs.readFileSync(path.join(ROOT, rel), "utf8"), S.specs);
    LESSONS[rel] = Object.assign({}, r.lesson, { items: r.lesson.items.filter((it) => r.accepted.includes(it.id)) });
  }
  return LESSONS[rel];
}

// the JS results of every fixture (tests/test_film.py runs the same and compares with Python)
export function filmResults(SLK = S) {
  const out = {};
  const reg = SLK.specs;
  for (const f of fs.readdirSync(FIX).filter((x) => x.endsWith(".json")).sort()) {
    const c = readJson(path.join(FIX, f));
    if (c.kind === "words") { out[f] = c.cases.map((s) => SLK.film.words(s)); continue; }
    if (c.kind === "sentences") { out[f] = c.cases.map((s) => SLK.film.sentences(s)); continue; }
    if (c.kind === "gender") { out[f] = ["f", "m", null].map((g) => c.cases.map((s) => SLK.film.gendered(s, g))); continue; }
    const lesson = c.lesson ? lessonAt(c.lesson) : null;
    const r = c.kind === "outline" ? SLK.film.outline(c.input, { lesson, registry: reg }) : SLK.film.narration(c.input, { outline: c.outline });
    const res = { result: plain(r) };
    if (c.kind === "outline" && r.outline && lesson) res.plan = plain(SLK.film.plan(r.outline, lesson));
    out[f] = res;
  }
  return out;
}

test("film fixtures: outline and narration checks give what each fixture expects", () => {
  const got = filmResults();
  for (const f of Object.keys(got)) {
    const c = readJson(path.join(FIX, f));
    if (!c.expect) continue;
    if (c.kind === "sentences") { assert.deepEqual(JSON.parse(JSON.stringify(got[f])), c.expect, f); continue; }
    if (c.kind === "gender") { assert.deepEqual(JSON.parse(JSON.stringify(got[f])), [c.expect.f, c.expect.m, c.expect.n], f); continue; }
    const r = got[f].result, e = c.expect;
    assert.equal(r.ok, e.ok, f + " ok");
    assert.deepEqual(r.accepted, e.accepted, f + " accepted");
    assert.deepEqual(r.rejected.map((x) => x.id), e.rejected, f + " rejected ids");
    assert.deepEqual(r.errors.map((x) => x.rule), e.errors, f + " error rules");
    assert.equal(r.warnings.length, e.warnings, f + " warnings: " + JSON.stringify(r.warnings));
    for (const rej of r.rejected) for (const er of rej.errors) {
      assert.ok(er.fix && er.expected && er.got, f + ": every message says what to fix");
    }
  }
});

test("film outline: repairs are listed, the cleaned outline has only known fields", () => {
  const got = filmResults()["02-outline-repairs.json"].result;
  const kinds = got.repairs.map((r) => r.kind);
  for (const k of ["unwrapped", "added", "auto_id", "id_text", "items_list", "one_line", "bidi", "digits", "duplicate", "trimmed"]) {
    assert.ok(kinds.includes(k), "repair " + k + " in " + kinds.join());
  }
  const o = got.outline;
  assert.deepEqual(Object.keys(o), ["slk", "kind", "lesson", "title", "beats"]);
  assert.equal(o.title, "الحَدَثُ وَالزَّمان");
  const b = o.beats.find((x) => x.id === "3");
  assert.deepEqual(b.items, ["a1", "c1"]);
  assert.equal(b.intent, "the four kinds of events");
  assert.equal(o.beats.find((x) => x.id === "b5").component, "classify", "an alias resolves");
  assert.equal(o.beats.find((x) => x.id === "b6").component, undefined, "a component that cannot draw the item is dropped");
  assert.deepEqual(o.beats.find((x) => x.id === "b4").items, ["a6"], "Eastern digits, then the duplicate");
});

test("film: film() keeps the narration's order and only narrated beats", () => {
  const all = filmResults();
  const o = all["01-outline-ok.json"].result.outline;
  const n = all["12-narration-repairs.json"].result.narration;
  const f = S.film.film(o, n);
  assert.deepEqual(plain(f.map((b) => b.id)), ["b3", "b1"]);
  assert.equal(f[0].text, "النص الثالث.");
  assert.deepEqual(plain(f[0].items), ["a1"]);
});

test("film storyboard: estimate and the parent's result lines", () => {
  const lesson = lessonAt("packs/dz/3ap/history/t1-d1/lesson.json");
  const o = filmResults()["01-outline-ok.json"].result.outline;
  const p = S.film.plan(o, lesson);
  assert.equal(p.beats.length, 9);
  assert.equal(p.beats[0].seconds, 7, "a title beat: the time to say a short line");
  assert.equal(p.total, p.beats.reduce((s, b) => s + b.seconds, 0));
  assert.ok(p.total > 60 && p.total < 600, "a few minutes: " + p.total);
  assert.equal(S.film.minutes(133, "ar"), "نَحْوَ 2 د وَ13 ث");
  assert.equal(S.film.minutes(60, "fr"), "environ 1 min");
  assert.equal(S.film.minutes(7, "en"), "about 7 s");
  const st = { order: ["b2", "b1", "b3", "b4", "b5", "b6", "b7", "b8", "b9", "zz"], removed: { b4: true }, long: { b6: true, b4: true },
    notes: { b2: "  مِثال\nآخَر  ", b4: "why" }, approved: true };
  const text = S.film.result(o, lesson, st);
  const lines = text.split("\n");
  assert.ok(lines.length <= 8, text);
  assert.ok(lines.some((l) => /^Words per beat, to keep the length the parent saw: b2 \d+, b1 \d+/.test(l)), "the narration keeps the approved length");
  assert.match(lines[0], /^FILM STORYBOARD for lesson dz\/3ap\/history\/t1-d1 «الحَدَثُ وَالمَكانُ وَالزَّمان»: APPROVED/);
  assert.match(lines[1], /^Keep, in this order: b2, b1, b3, b5, b6, b7, b8, b9 \(8 of 9 beats, about /);
  assert.ok(lines.includes("Removed: b4."));
  assert.ok(lines.includes("Too long, keep their narration short: b6."), "a removed beat is not listed as too long");
  assert.ok(lines.includes("Comment on b2: مِثال آخَر"));
  assert.ok(lines.includes("Comment on b4: why"));
  assert.match(lines[lines.length - 1], /narration for the kept beats only/);
  const none = S.film.result(o, lesson, { removed: Object.fromEntries(o.beats.map((b) => [b.id, true])) });
  assert.match(none, /parent asks for changes/);
  assert.match(none, /\(no beat\)/);
  assert.match(none, /a new outline/);
});

test("film timing: captions, reading time, timeline with clip lengths", () => {
  const F = S.film;
  const chunks = F.captions("الجُمْلَةُ الأولى قَصيرَة. وَهذِهِ جُمْلَةٌ ثانِيَةٌ أَطْوَلُ قَليلًا مِنَ الأولى، فيها كَلِماتٌ كَثيرَةٌ لِلتَّجْرِبَة؟ نَعَم!");
  assert.ok(chunks.length >= 2 && chunks.every((c) => Array.from(c).length <= 130), JSON.stringify(chunks));
  assert.equal(F.captionAt(chunks, 0), chunks[0]);
  assert.equal(F.captionAt(chunks, 1), chunks[chunks.length - 1]);
  assert.equal(F.captions("").length, 0);
  const long = F.captions("word ".repeat(80));
  assert.ok(long.every((c) => c.length <= 130));
  assert.equal(F.readSeconds("one two"), 4);
  assert.equal(F.readSeconds("w ".repeat(22)), 11.5);
  // a beat with a 1.5 s clip lasts 2.4 s (0.3 s before, 0.6 s after); one without: its reading time
  const tl = F.timeline([1.5 + 0.9, F.readSeconds("a b c"), 2 + 0.9]);
  assert.deepEqual(plain(tl.starts), [0, 2.4, 6.4]);
  assert.ok(Math.abs(tl.total - 9.3) < 1e-9);
  assert.deepEqual(plain(F.at(tl, 0)), { index: 0, t: 0 });
  assert.deepEqual(plain(F.at(tl, 1.2)), { index: 0, t: 0.5 });
  assert.equal(F.at(tl, 2.4).index, 1);
  assert.deepEqual(plain(F.at(tl, 99)), { index: 2, t: 1 });
});

// ------------------------------------------------------------------ slides

const withSlide = fs.readdirSync(COMP).filter((d) => fs.existsSync(path.join(COMP, d, "slide.js"))).sort();
const ctxOf = (SLK, lang, dir, digits) => Object.assign(SLK.film.ctx({ lang, dir, digits: digits || "western" }), {});
const TS = [0, 0.05, 0.2, 0.33, 0.5, 0.71, 0.9, 1];

function itemsOf(name) {
  const spec = S.specs[name], out = [spec.example];
  const g = path.join(COMP, name, "golden");
  if (fs.existsSync(g)) {
    for (const f of fs.readdirSync(g).filter((x) => x.endsWith(".json") && !x.endsWith(".variant.json")).sort()) {
      const c = readJson(path.join(g, f));
      if (!c.refused) out.push(Object.assign({ _lang: c.lang, _dir: c.dir, _digits: c.digits }, c.item));
    }
  }
  return out;
}

// a top-level field whose schema has an "enum" (a fixed word such as "add" or "hours", never lesson text) keeps its
// value, as in tests/components.test.mjs, so the generators' items stay valid
function hostile(item, spec) {
  const props = (spec && spec.schema && spec.schema.properties) || {};
  let n = 0;
  const memo = new Map();
  const evil = (orig) => {
    if (memo.has(orig)) return memo.get(orig);
    let s = `<img src=x onerror=alert(${n++})>"'&`;
    if (/\{[^{}]*\S[^{}]*\}/.test(orig)) s += ` {${s}}`;
    memo.set(orig, s);
    return s;
  };
  const walk = (v) => (typeof v === "string" ? evil(v) : Array.isArray(v) ? v.map(walk)
    : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).map((k) => [evil(k), walk(v[k])])) : v);
  const out = {};
  for (const k of Object.keys(item)) out[k] = ["id", "skill", "type"].includes(k) || (props[k] && Array.isArray(props[k].enum)) ? item[k] : walk(item[k]);
  return out;
}

test("slides: the 8 first components have a slide.js with render and css", () => {
  for (const n of ["classify", "sequence", "match", "truefalse", "choice", "cloze", "passage", "fact"]) {
    assert.ok(withSlide.includes(n), n + "/slide.js");
    assert.equal(typeof S.components[n].slide.render, "function");
    assert.equal(typeof S.components[n].slide.css, "string");
  }
});

for (const name of withSlide) {
  test(`${name}: slide.render is a pure function of t (two fresh contexts, every golden item)`, () => {
    const S2 = loadFilm();
    for (const item of itemsOf(name)) {
      const lang = item._lang || "ar", dir = item._dir || (lang === "ar" ? "rtl" : "ltr");
      const clean = Object.fromEntries(Object.entries(item).filter(([k]) => !k.startsWith("_")));
      const v1 = S.film.variant(clean), v2 = S2.film.variant(clean);
      const c1 = ctxOf(S, lang, dir, item._digits), c2 = ctxOf(S2, lang, dir, item._digits);
      let last = null;
      for (const t of TS) {
        const a = S.components[name].slide.render(v1, c1, t);
        assert.equal(a, S.components[name].slide.render(v1, c1, t), "same t, same HTML");
        assert.equal(a, S2.components[name].slide.render(v2, c2, t), "another context, same HTML");
        assert.ok(!/NaN|undefined|\[object/.test(a), `no NaN/undefined at t=${t}: ${a.slice(0, 200)}`);
        assert.ok(a.includes(`dir="${dir}"`) && a.includes(`lang="${lang}"`), "direction and language on the slide");
        last = a;
      }
      // at t = 1 everything is shown: no hidden part is left
      assert.ok(!/opacity:0[;"]/.test(last), "t = 1 shows everything: " + last.slice(0, 300));
      // the variant is not changed by drawing it
      assert.deepEqual(plain(v1), plain(S.film.variant(clean)));
    }
  });

  test(`${name}: slide.render escapes every lesson text (hostile item)`, () => {
    const evil = hostile(S.specs[name].example, S.specs[name]);
    const r = S.lesson.load({ slk: 1, kind: "lesson", id: "xx/1/t/u", version: "1.0.0", title: "t", lang: "ar",
      skills: [{ id: "S1", name: "s" }, { id: "S2", name: "s2" }], items: [evil] }, { [name]: S.specs[name] });
    assert.deepEqual(plain(r.rejected), [], "the hostile item is valid");
    const v = S.film.variant(r.lesson.items[0]);
    for (const lang of ["ar", "fr", "en"]) {
      for (const t of [0.4, 1]) {
        const html = S.components[name].slide.render(v, ctxOf(S, lang, lang === "ar" ? "rtl" : "ltr"), t);
        assert.ok(!/<img/i.test(html), "no raw <img: " + html.slice(0, 300));
        assert.ok(!/<script/i.test(html));
        assert.ok(/&lt;img/.test(html), "the text is shown, escaped");
        assert.ok(!/="[^"]*<[^"]*"/.test(html), "no lesson text in an attribute unescaped");
      }
    }
  });
}

test("film frame: every item of every shared lesson draws at every t; a beat of two items shows one at a time", () => {
  const packs = path.join(ROOT, "packs");
  const files = [];
  (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (f === "lesson.json") files.push(p); } })(packs);
  assert.ok(files.length >= 1);
  for (const f of files) {
    const lesson = lessonAt(path.relative(ROOT, f));
    const ctx = S.film.ctx(lesson);
    for (const it of lesson.items) {
      for (const t of [0, 0.5, 1]) {
        const h = S.film.frame({ id: "b", items: [it.id] }, lesson, ctx, t, "x");
        assert.ok(h.length > 40 && !/NaN|undefined/.test(h), `${lesson.id} ${it.id} t=${t}`);
      }
    }
    const two = lesson.items.slice(0, 2).map((x) => x.id);
    const a = S.film.frame({ id: "b", items: two }, lesson, ctx, 0.25, ""), b = S.film.frame({ id: "b", items: two }, lesson, ctx, 0.75, "");
    assert.ok(/sl-dots/.test(a) && a !== b);
  }
  // a beat with no items: the title card, escaped
  const lesson = lessonAt("packs/dz/3ap/history/t1-d1/lesson.json");
  const h = S.film.frame({ id: "b1", items: [] }, lesson, S.film.ctx(lesson), 1, "<b>title</b>");
  assert.match(h, /sl-title/);
  assert.ok(h.includes("&lt;b&gt;title&lt;/b&gt;"));
});

test("film slide: a component without slide.js plays from its paper view, with the key from t = 0.65", () => {
  const S2 = loadFilm();
  S2.specs.zz_demo = { name: "zz_demo", version: 1, schema: { type: "object", required: ["text"], properties: { text: { type: "string" } } } };
  S2.components.zz_demo = {
    css: ".c-zz{color:red}",
    paper: { render: (v, ctx) => "<p class=\"c-zz\">" + S2.kit.show(v.text, ctx) + "</p>", key: (v, ctx) => "<p>key " + S2.kit.show(v.text, ctx) + "</p>" },
    play: { mount() {} }
  };
  const ctx = S2.film.ctx({ lang: "fr" });
  const v = { id: "z1#film", item: "z1", type: "zz_demo", text: "<img src=x>" };
  const early = S2.film.slide(v, ctx, 0.3), late = S2.film.slide(v, ctx, 1);
  assert.match(early, /sl-paper/);
  assert.match(early, /sl-paper-key" style="opacity:0"/, "the key is hidden before 0.65");
  assert.ok(!/<img/.test(late) && /&lt;img/.test(late));
  assert.match(late, /<div class="sl-paper-key"><b>Réponse<\/b><p>key/);
  // a paper view that throws still gives a frame (its read-aloud lines)
  S2.components.zz_demo.paper.render = () => { throw new Error("broken"); };
  assert.match(S2.film.slide(v, ctx, 1), /sl-paper/);
});

test("film css: the stage, every slide's css, and light mode rules", () => {
  assert.match(S.film.css, /\.slk-stage\{/);
  assert.match(S.film.css, /\.slk-light/);
  for (const n of withSlide) assert.ok(S.components[n].slide.css.length > 20, n);
});

test("film words on screen: ui/film.js has ar, fr, en for every key, first person for the child's buttons", () => {
  const ctx = vm.createContext({ console });
  for (const f of CORE) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "core", f), "utf8"), ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "ui", "film.js"), "utf8"), ctx);
  const W = ctx.SLK.filmUi.words;
  const keys = Object.keys(W.en);
  for (const l of ["ar", "fr"]) assert.deepEqual(plain(Object.keys(W[l]).sort()), plain(keys.slice().sort()), l);
  assert.equal(W.ar.play, "أُشاهِد");
  assert.equal(W.fr.next, "J’avance d’une scène");
  const bad = /component|variant|support|evidence|barrier|JSON|outline|narration/i;
  for (const l of ["ar", "fr", "en"]) for (const k of keys) assert.ok(!bad.test(W[l][k]), `${l}.${k}: ${W[l][k]}`);
});

test("split: one sentence per part cuts the beat at the sentences (the picture shows while its sentence is said)", () => {
  const F = S.film, lesson = lessonAt("packs/dz/3ap/history/t1-d1/lesson.json");
  const beat = { id: "b2", items: ["a7"], media: [{ image: "sources/p21.jpg" }], text: "هذا مَوْقِعُ تيغَنِّيف. وَهذِهِ حَقيقَةٌ طَويلَةٌ جِدًّا عَنِ الدَّرْس." };
  const sp = F.split(beat, lesson, 0);
  assert.equal(sp.n, 2);
  assert.equal(sp.synced, true);
  const ss = F.sentences(beat.text), all = Array.from(ss.join(" ")).length;
  assert.ok(Math.abs(sp.cuts[1] - Array.from(ss[0] + " ").length / all) < 1e-9);
  assert.equal(F.split(beat, lesson, sp.cuts[1] - 0.001).k, 0);
  assert.equal(F.split(beat, lesson, sp.cuts[1] + 0.001).k, 1);
  const two = Object.assign({}, beat, { text: "جُمْلَةٌ واحِدَة." });
  assert.equal(F.split(two, lesson, 0).synced, false);
});

test("recap lines are cut at a space, never inside a word", () => {
  const F = S.film, s = "مُنْذُ حَوالَيْ مِلْيونَيْ سَنَةٍ عاشَ الإِنْسانُ في الكُهوف ".repeat(4);
  const h = F.headWords(s, 110);
  assert.ok(h.endsWith("…"));
  assert.ok(s.startsWith(h.slice(0, -1)));
  assert.equal(s[h.length - 1], " ", "the cut falls on a space");
  assert.equal(F.headWords("قَصير", 110), "قَصير");
});
