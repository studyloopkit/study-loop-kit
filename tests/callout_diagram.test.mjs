// Study Loop Kit — the two display-only components (contract §4, §8.9): components/callout (remember, careful, tip,
// definition, did you know, example: a box to READ) and components/diagram (a concept map, an arrow flow, callouts on a
// book picture, all drawn by code), and the lesson map at the top of every summary (diagram's summary.top).
// What it pins: each kind's own word in ar/fr/en (careful and did-you-know follow the child's gender), where each box
// sits in the summary; the skills' traps drawn as careful boxes by the real component; the map's geometry (every line
// ends inside its box, the reading side first, RTL mirrored) with no style attribute; the flow's arrows and its way
// back; the picture through SLK.kit.callouts (media: true, never twice in the summary, no view without the picture);
// the loaders refuse a diagram without its kind's data; the lesson map's key words (no questions, no "is not" groups,
// at most 3, short); never on a sheet or in a session; the app's card (and the shell not drawing a picture diagram's
// picture twice); the film slides (pure, revealed, all shown at t = 1); one stylesheet for the box everywhere.
// Imported by tests/run.mjs.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const CORE = ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "voice.js", "scheduler.js", "exchange.js", "summary.js", "film.js"];

function load() {
  const ctx = { console };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  const run = (f) => vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
  for (const f of CORE) run(path.join(ROOT, "app", "core", f));
  run(path.join(ROOT, "app", "components.js"));
  for (const f of ["i18n.js", "paper.js", "play.js"]) run(path.join(ROOT, "app", "ui", f));
  return ctx.SLK;
}
const S = load();
const CO = S.components.callout, DG = S.components.diagram;
const url = (p) => "data:image/jpeg;base64," + String(p).replace(/[^a-z0-9]/gi, "");
const sctx = (o = {}) => S.summary.ctx({ lang: o.lang || "ar", dir: o.dir || (o.lang && o.lang !== "ar" ? "ltr" : "rtl"), digits: "western" },
  { screen: !!o.screen, assetUrl: o.assetUrl, g: o.g });
const MEDIA = { image: "sources/p2.jpg", alt: "a dig", crop: [4, 17, 88, 47], size: [910, 1287] };

function lesson(items, skills, extra = {}) {
  return Object.assign({ slk: 1, kind: "lesson", id: "xx/1/test/cd", version: "1.0.0", title: "أَنْواعُ الآثار", lang: "ar", dir: "rtl",
    skills: skills || [{ id: "S1", name: "الآثار", traps: ["لَيْسَتْ نَوْعًا واحِدًا"] }, { id: "S2", name: "الأَدَوات" }], items }, extra);
}

// ------------------------------------------------------------------ callout

test("callout: each kind's own word in ar / fr / en; careful and did-you-know follow the child's gender in Arabic", () => {
  assert.deepEqual(plain(CO.kinds), ["remember", "trick", "careful", "tip", "definition", "did_you_know", "example"]);
  assert.deepEqual(plain(S.specs.callout.schema.properties.kind.enum), plain(CO.kinds), "the schema and the drawing know the same kinds");
  for (const lang of ["ar", "fr", "en"]) {
    const words = CO.kinds.map((k) => CO.word(k, { lang }));
    assert.equal(new Set(words).size, 7, lang + ": seven different words");
  }
  assert.equal(CO.word("remember", { lang: "ar" }), "أَتَذَكَّرُ");
  assert.equal(CO.word("remember", { lang: "fr" }), "À retenir");
  assert.equal(CO.word("trick", { lang: "ar" }), "حيلَةٌ سَهْلَة", "the easy-trick card (yellow)");
  assert.equal(CO.word("trick", { lang: "fr" }), "Le truc facile");
  assert.equal(CO.word("careful", { lang: "ar", g: "m" }), "اِنْتَبِهْ");
  assert.equal(CO.word("careful", { lang: "ar", g: "f" }), "اِنْتَبِهي");
  assert.equal(CO.word("careful", { lang: "ar" }), "اِنْتِباه");
  assert.equal(CO.word("did_you_know", { lang: "ar", g: "f" }), "هَلْ تَعْلَمينَ؟");
  assert.equal(CO.head({ kind: "definition", title: " المُتْحَف " }, { lang: "ar" }), "المُتْحَف", "a definition's title is its term");
  const box = CO.box({ kind: "did_you_know", text: "x" }, S.kit.ctx({ lang: "en" }));
  assert.ok(box.includes('<b class="co-head" dir="auto">Did you know?</b>'), "no colon after a question mark");
  assert.ok(CO.box({ kind: "tip", text: "x" }, S.kit.ctx({ lang: "en" })).includes(">Tip:</b>"));
});

test("callout: where each box sits in the summary (remember/definition first, careful last, the small ones in a row)", () => {
  const items = [
    { id: "c1", skill: "S1", type: "callout", kind: "tip", text: "A tip." },
    { id: "c2", skill: "S1", type: "callout", kind: "example", text: "An example." },
    { id: "f1", skill: "S1", type: "fact", front: "Term", back: "Meaning." },
    { id: "c3", skill: "S1", type: "callout", kind: "remember", text: "Keep this." },
    { id: "c4", skill: "S1", type: "callout", kind: "careful", text: "Not that." },
    { id: "c5", skill: "S1", type: "callout", kind: "definition", title: "Word", text: "What it means." },
    { id: "q1", skill: "S1", type: "choice", question: "q", options: ["a", "b"], answer: "a" }];
  const L = lesson(items, [{ id: "S1", name: "One", traps: ["A trap."] }, { id: "S2", name: "Two" }], { lang: "en", dir: "ltr" });
  const d = S.summary.data(S.lesson.load(L, S.specs).lesson);
  assert.deepEqual(plain(d.skills[0].views.map((v) => v.item)), ["c1", "c2", "c3", "c4"], "always shown, up to 4 a skill");
  const html = S.summary.html(d);
  const sk = html.slice(html.indexOf('data-skill="S1"'));
  const at = (id) => sk.indexOf('data-item="' + id + '"');
  assert.ok(at("c3") < at("f1"), "remember before the facts");
  assert.ok(at("f1") < at("c1") && at("c1") < at("c2"), "tip and example after the facts");
  assert.match(sk, /<div class="sm-row"><div class="sm-view co-sm co-sm-tip sm-sz-s" data-item="c1">[\s\S]*?<div class="sm-view co-sm co-sm-example sm-sz-s" data-item="c2">/, "two small boxes share one row");
  assert.ok(at("c4") < at("S1-traps"), "the careful box comes before the skill's traps (one box for all of them)");
  assert.ok(sk.includes('<div class="sm-view co-sm co-sm-careful" data-item="S1-traps"><div class="c-callout co-k-careful">'), "the trap drawn by the real callout");
  assert.ok(sk.includes(">Watch out:</b> <span dir=\"auto\">A trap.</span>"));
  assert.ok(S.summary.speech(d, 0, "en").includes("Keep this."), "the device voice reads the boxes");
});

test("callout: a picture of the item sits small in its box (media: true), and the skill's picture strip does not repeat it", () => {
  const items = [{ id: "c1", skill: "S1", type: "callout", kind: "did_you_know", text: "Very old.", media: MEDIA },
    { id: "q1", skill: "S1", type: "choice", question: "q", options: ["a", "b"], answer: "a", media: MEDIA }];
  const d = S.summary.data(S.lesson.load(lesson(items), S.specs).lesson, { assetUrl: url });
  const html = S.summary.html(d, { assetUrl: url });
  assert.ok(html.includes('class="c-callout co-k-did_you_know co-has-pic"') && html.includes('<div class="co-pic"><span class="slk-pic"'));
  assert.ok(!html.includes("sm-fig"), "the same picture is not shown again in the strip");
  const none = S.summary.html(S.summary.data(S.lesson.load(lesson(items), S.specs).lesson));
  assert.ok(none.includes("co-k-did_you_know") && !none.includes("co-has-pic"), "no picture on the device: the box alone");
});

// ------------------------------------------------------------------ diagram: the drawings

const MAP = { id: "m1", skill: "S1", type: "diagram", kind: "map", title: "أَنْواعُ الآثار", centre: "الآثار",
  branches: { "أَدَوات": ["فُؤوس"], "عِظام": [], "نُقوش": ["رُسوم", "كُهوف"] } };

function geometry(html) {
  const lines = [...html.matchAll(/<path d="M50 50C([0-9.]+) 50 ([0-9.]+) ([0-9.]+) ([0-9.]+) ([0-9.]+)"/g)].map((m) => ({ y: +m[5], x: +m[4] }));
  const boxes = [...html.matchAll(/<div class="dg-br (dg-c[se]) dg-a(\d)/g)].map((m) => ({ col: m[1], a: +m[2] }));
  const h = +html.match(/dg-g dg-h(\d)/)[1];
  return { lines, boxes, h };
}

test("diagram map: 2-8 branches, the reading side first; every line ends at its box's centre (equal half-rows); RTL mirrored", () => {
  for (let n = 2; n <= 8; n++) {
    const branches = Array.from({ length: n }, (_, i) => ({ name: "b" + i, details: [] }));
    for (const dir of ["rtl", "ltr"]) {
      const html = DG.map({ centre: "c", branches }, S.kit.ctx({ lang: dir === "rtl" ? "ar" : "en", dir }));
      const g = geometry(html);
      assert.equal(g.h, 2 * Math.ceil(n / 2), "half-rows");
      assert.equal(g.lines.length, n);
      assert.equal(g.boxes.length, n);
      g.boxes.forEach((b, i) => {
        assert.ok(Math.abs(g.lines[i].y - (b.a / g.h) * 100) < 0.01, `n=${n} ${dir} branch ${i}: the line ends at the box's middle`);
        const startSide = b.col === "dg-cs";
        assert.equal(g.lines[i].x, (startSide === (dir === "ltr")) ? 17 : 83, "start column = right in RTL, left in LTR");
        assert.ok(b.a + 1 <= g.h, "inside the grid");
      });
      assert.equal(g.boxes.filter((b) => b.col === "dg-cs").length, Math.ceil(n / 2), "the reading side holds the extra branch");
      assert.ok(!/style=/.test(html), "no style attribute");
    }
  }
  assert.equal(DG.map({ centre: "c", branches: [] }, S.kit.ctx({})), "");
});

test("diagram flow: numbered steps, an arrow (with its word) before each step but the first, a cycle's way back last", () => {
  const ctx = S.kit.ctx({ lang: "ar", dir: "rtl" });
  const h = DG.flow({ steps: ["أ", "ب", "ج"], arrow: "ثُمَّ", cycle: true }, ctx);
  assert.equal((h.match(/class="dg-link"/g) || []).length, 3, "2 arrows + the way back");
  assert.equal((h.match(/<small dir="auto">ثُمَّ<\/small>/g) || []).length, 3);
  assert.match(h, /<span class="dg-step dg-back"><svg class="dg-loop"[^>]*>.*?<\/svg><b class="dg-sn">1<\/b><span dir="auto">أ<\/span>/);
  assert.match(h, /^<div class="dg dg-flow dg-cycle" dir="rtl">/, "the arrows turn with the direction (CSS on dir)");
  assert.ok(!/style=/.test(h));
  assert.ok(DG.flow({ steps: ["1", "2"] }, S.kit.ctx({ lang: "ar", digits: "eastern" })).includes('<b class="dg-sn">٢</b>'), "the lesson's digits");
});

test("diagram picture: SLK.kit.callouts on the item's media; media: true; no picture on the device: no summary view, a list elsewhere", () => {
  const it = { id: "p1", skill: "S1", type: "diagram", kind: "picture", title: "Tighennif", media: MEDIA,
    spots: { "<b>diggers</b>": [44, 62], "layers": [22, 48], "camp": [72, 22] } };
  const r = DG.summary.render(S.lesson.withDefaults(it, S.specs.diagram), sctx({ assetUrl: url }));
  assert.equal(r.media, true);
  assert.equal(r.size, "l");
  assert.equal(r.place, "start");
  assert.equal(r.caption, "Tighennif");
  assert.equal((r.html.match(/<line /g) || []).length, 3);
  assert.ok(r.html.includes("&lt;b&gt;diggers&lt;/b&gt;") && !r.html.includes("<b>diggers"));
  assert.equal(DG.summary.render(it, sctx()), null, "the picture is the point: no view without it");
  assert.ok(DG.paper.render(S.kit.variant(it, "x1"), S.kit.ctx({ lang: "en" })).includes('<ol class="dg-labels"><li dir="auto">&lt;b&gt;diggers&lt;/b&gt;</li>'));
  // in the summary: the picture once (no strip copy), even with another item showing the same picture
  const items = [it, { id: "q1", skill: "S1", type: "choice", question: "q", options: ["a", "b"], answer: "a", media: MEDIA }];
  const html = S.summary.html(S.summary.data(S.lesson.load(lesson(items), S.specs).lesson, { assetUrl: url }), { assetUrl: url });
  assert.equal((html.match(/sources\/p2|sourcesp2jpg/g) || []).length, 1, "the picture drawn once");
  assert.equal(DG.ownMedia(it), true);
  assert.equal(DG.ownMedia(MAP), false);
  // the film: labels written one by one, each keeping its place (blank before), every dot from the start
  const half = DG.picture(DG.view(it), S.kit.ctx({ lang: "en", assetUrl: url }), { shown: 1 });
  assert.equal((half.match(/<line /g) || []).length, 3);
  assert.ok(half.includes("&lt;b&gt;diggers&lt;/b&gt;") && !half.includes(">layers<") && half.includes(" "));
});

test("diagram: both loaders refuse a diagram that lacks its kind's data (the sample's problem); the example is ready", () => {
  const bad = [
    { id: "a", skill: "S1", type: "diagram", kind: "map", branches: { x: [], y: [] } },
    { id: "b", skill: "S1", type: "diagram", kind: "map", centre: "c", branches: { x: [] , y: [] , z: [], t: [], u: [], v: [], w: [], q: [], r: [] } },
    { id: "c", skill: "S1", type: "diagram", kind: "flow", steps: ["only"] },
    { id: "d", skill: "S1", type: "diagram", kind: "picture", spots: { x: [1, 1], y: [50, 50] } },
    { id: "e", skill: "S1", type: "diagram", kind: "picture", media: MEDIA, spots: { x: [1, 1] } }];
  const r = S.lesson.load(lesson(bad.concat([MAP, { id: "q", skill: "S1", type: "choice", question: "q", options: ["a", "b"], answer: "a" }])), S.specs, { check: S.kit.check });
  assert.deepEqual(plain(r.rejected.map((x) => x.id)).sort(), ["a", "b", "c", "d", "e"], JSON.stringify(plain(r.rejected)));
  assert.ok(plain(r.accepted).includes("m1"));
  // the schema says what it can (one step, one spot); the sample says the rest, in a sentence for the model
  for (const x of r.rejected.filter((x) => !["c", "e"].includes(x.id))) assert.ok(x.errors.some((e) => /diagram/.test(e.got)), JSON.stringify(plain(x)));
});

// ------------------------------------------------------------------ the lesson map (summary.top)

test("lesson map: the title in the centre, each skill a branch in its colour and number, up to 3 short key words", () => {
  const items = [
    { id: "f1", skill: "S1", type: "fact", front: "ما هِيَ الآثار؟", back: "مُخَلَّفاتُ الإِنْسان." },
    { id: "f2", skill: "S1", type: "fact", front: "الآثار", back: "مُخَلَّفاتُ الإِنْسانِ القَديم." },
    { id: "k1", skill: "S2", type: "classify", groups: { "آثارٌ قَديمَة": ["فَأْس", "عِظام"], "لَيْسَتْ آثارًا قَديمَة": ["هاتِف", "سَيّارَة"] } },
    { id: "c1", skill: "S2", type: "callout", kind: "definition", title: "النُّقوش", text: "رُسومٌ عَلى الصُّخور." },
    { id: "f3", skill: "S3", type: "fact", front: "اسْمٌ طَويلٌ جِدًّا لا يَصْلُحُ كَلِمَةً مِفْتاحِيَّةً في الخَريطَة", back: "x" }];
  const skills = [{ id: "S1", name: "أَعْرِفُ الآثار", traps: ["x"] }, { id: "S2", name: "أُصَنِّفُ" }, { id: "S3", name: "<أَخيرًا>" }];
  const d = S.summary.data(S.lesson.load(lesson(items, skills), S.specs).lesson);
  const blocks = S.summary.blocks(d, {});
  const top = blocks[1];
  assert.match(top, /^<section class="sm-top sm-top-diagram"><p class="dg-kicker">خَريطَةُ الدَّرْس<\/p><div class="dg dg-map dg-lesson" dir="rtl">/);
  assert.ok(top.includes('<div class="dg-centre" dir="auto">أَنْواعُ الآثار</div>'));
  assert.ok(top.includes('dg-br dg-cs dg-a1 sm-c0"><span class="dg-n">1</span><span class="dg-bn" dir="auto">أَعْرِفُ الآثار</span><span class="dg-bd"><span dir="auto">الآثار</span></span>'),
    "S1: its short fact term, not its question");
  assert.ok(top.includes('<span dir="auto">النُّقوش</span><span dir="auto">آثارٌ قَديمَة</span></span>'), "S2: a definition's term, a group name (not the 'is not' group)");
  assert.ok(top.includes('sm-c2"><span class="dg-n">3</span><span class="dg-bn" dir="auto">&lt;أَخيرًا&gt;</span></div>'), "S3: a long term is no key word; escaped");
  assert.ok(!/style=/.test(top));
  // one skill: no map; an empty summary: no map; French words
  const one = S.summary.blocks(S.summary.data(lesson([], [{ id: "S1", name: "x", traps: ["y"] }])), {});
  assert.ok(!one.some((b) => b.includes("sm-top-diagram")));
  const fr = S.summary.blocks(S.summary.data(lesson([], [{ id: "S1", name: "a", traps: ["t"] }, { id: "S2", name: "b", traps: ["t"] }], { lang: "fr", dir: "ltr" })), {});
  assert.ok(fr[1].includes("La leçon en un coup d’œil") && fr[1].includes('dir="ltr"'));
  // 9 skills: the first 8 on the map
  const nine = Array.from({ length: 9 }, (_, i) => ({ id: "S" + (i + 1), name: "s" + i, traps: ["t"] }));
  assert.equal((S.summary.blocks(S.summary.data(lesson([], nine)), {})[1].match(/class="dg-br /g) || []).length, 8);
});

// ------------------------------------------------------------------ display-only in the app, on sheets, in the film

test("callout and diagram: never in a session or on a sheet; the app's card shows them with no answer", () => {
  const items = [MAP, { id: "c1", skill: "S1", type: "callout", kind: "remember", text: "نَتَذَكَّرُ." },
    { id: "q1", skill: "S1", type: "choice", question: "q", options: ["a", "b"], answer: "a" },
    { id: "q2", skill: "S2", type: "choice", question: "r", options: ["c", "d"], answer: "c" }];
  const L = S.lesson.load(lesson(items), S.specs).lesson;
  assert.deepEqual(plain(L.items.map((x) => x.id)), ["m1", "c1", "q1", "q2"]);
  const state = { lessons: [L], events: [], profile: {} };
  for (const seed of ["a", "b", "c"]) {
    assert.ok(S.scheduler.session(state, "2026-12-04T18:00:00Z", { seed, size: 20 }).items.every((x) => !S.kit.display(x.type)));
    for (const recipe of ["check", "review"]) assert.ok(S.scheduler.sheet(state, "2026-12-04T18:00:00Z", { seed, recipe }).items.every((x) => !S.kit.display(x.type)));
  }
  const vs = L.items.map((it) => S.kit.variant(it, "s1"));
  const b = S.paper.build(L, vs, { seed: "s1" });
  assert.equal(b.total, 2, "only the two questions count");
  assert.ok(!b.sheet.join("").includes("c-callout") && !b.sheet.join("").includes("dg-map"));
});

class Node {
  constructor(tag, doc) { this.tagName = tag.toUpperCase(); this.ownerDocument = doc; this.children = []; this.attrs = {}; this.className = ""; this._text = ""; this._html = ""; this.listeners = {}; this.hidden = false; }
  appendChild(c) { c.parent = this; this.children.push(c); return c; }
  insertBefore(c, ref) { c.parent = this; const i = this.children.indexOf(ref); this.children.splice(i < 0 ? this.children.length : i, 0, c); return c; }
  removeChild(c) { this.children = this.children.filter((x) => x !== c); return c; }
  set textContent(v) { this.children = []; this._text = String(v); }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(""); }
  set innerHTML(v) { this.children = []; this._html = String(v); }
  get innerHTML() { return this._html; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  focus() {}
  all() { const out = []; const walk = (n) => n.children.forEach((c) => { out.push(c); walk(c); }); walk(this); return out; }
}

test("the app's card: callout and diagram mount; the shell shows Next and records nothing; a picture diagram's picture once", () => {
  const doc = { createElement: (t) => new Node(t, doc) };
  const pic = { id: "p1", skill: "S1", type: "diagram", kind: "picture", media: MEDIA, spots: { a: [20, 20], b: [70, 70] } };
  const L = S.lesson.load(lesson([{ id: "c1", skill: "S1", type: "callout", kind: "tip", text: "<b>x</b>" }, pic,
    { id: "q1", skill: "S1", type: "choice", question: "q", options: ["a", "b"], answer: "a" }]), S.specs).lesson;
  const host = new Node("main", doc), saved = [];
  const run = S.play.run(host, { lesson: L, variants: L.items.slice(0, 2).map((it) => S.kit.variant(it, "p1")), g: null, assetUrl: url,
    sink: { add: (evs) => { saved.push(...evs); return Promise.resolve({ saved: evs.length }); } } });
  const all = host.all();
  const card = all.find((n) => n.className === "co-play");
  assert.ok(card && card.innerHTML.includes("&lt;b&gt;x&lt;/b&gt;") && card.innerHTML.includes("co-k-tip co-block"));
  const next = all.find((n) => n.className === "play-next");
  assert.equal(next.hidden, false, "Next at once");
  assert.ok(all.find((n) => n.className === "play-help").hidden, "no help buttons");
  next.listeners.click[0]();
  const now = host.all();
  assert.ok(!now.some((n) => /play-media/.test(n.className)), "the shell does not draw the picture above: the diagram draws it with its labels");
  const fig = now.find((n) => n.className === "dg-play");
  assert.ok(fig && fig.children.some((c) => /slk-callouts dg-pic/.test(c.innerHTML)));
  assert.equal(saved.length, 0);
  assert.equal(run.results.records.length, 0);
});

test("film slides: pure in t, dir/lang on the root, revealed in reading order, everything shown at t = 1", () => {
  const cases = [["callout", { id: "c1", skill: "S1", type: "callout", kind: "careful", text: "لا أَخْلِطُ." }],
    ["diagram", MAP], ["diagram", { id: "f1", skill: "S1", type: "diagram", kind: "flow", steps: ["a", "b", "c"], cycle: true }],
    ["diagram", { id: "p1", skill: "S1", type: "diagram", kind: "picture", media: MEDIA, spots: { a: [20, 20], b: [70, 70] } }]];
  for (const [name, item] of cases) for (const lang of ["ar", "en"]) {
    const ctx = S.film.ctx({ lang, dir: lang === "ar" ? "rtl" : "ltr" }, lang, url);
    const v = S.film.variant(item), at = (t) => S.components[name].slide.render(v, ctx, t);
    for (const t of [0, 0.2, 0.5, 0.8, 1]) {
      assert.equal(at(t), at(t), "pure");
      assert.ok(at(t).includes('dir="' + ctx.dir + '"') && at(t).includes('lang="' + lang + '"'));
      assert.ok(!/NaN|undefined/.test(at(t)));
    }
    assert.ok(!/opacity:0[;"]/.test(at(1)) && !/ opacity="/.test(at(1)), name + ": nothing hidden at t = 1");
    assert.ok(/opacity/.test(at(0.15)) || item.kind === "picture", name + ": revealed step by step");
  }
  const pic = S.components.diagram.slide.render(S.film.variant(cases[3][1]), S.film.ctx({ lang: "en", dir: "ltr" }, "en", url), 0.3);
  // the labels come one by one (SLK.act through SLK.kit.callouts p): at 0.3 the first is on its way, the second not
  // there yet (its place kept), its leader line not drawn; at t = 1 both, as the summary draws them
  assert.match(pic, /opacity:0;[^"]*">b<\/span>/, "a picture's labels come one by one");
  assert.equal((pic.match(/<line /g) || []).length, 1, "the second leader line is not drawn yet");
  const rest = S.components.diagram.slide.render(S.film.variant(cases[3][1]), S.film.ctx({ lang: "en", dir: "ltr" }, "en", url), 1);
  assert.equal((rest.match(/<line /g) || []).length, 2);
  assert.ok(S.components.callout.slide.css.startsWith(S.components.callout.summaryCss), "the slide starts from the box's stylesheet");
  assert.ok(S.components.diagram.slide.css.startsWith(S.components.diagram.summaryCss));
});

test("one stylesheet for the box and the drawing: summary.css is also the app's css (play.js) and the slide's base", () => {
  for (const n of ["callout", "diagram"]) {
    const c = S.components[n];
    assert.ok(c.summaryCss.length > 200 && c.css.startsWith(c.summaryCss), n);
    assert.ok(S.paper.css().includes(c.summaryCss.slice(0, 80)), n + " in the app's styles");
    assert.ok(S.summary.styles().includes(c.summaryCss), n + " in the summary's styles");
    const own = fs.readFileSync(path.join(ROOT, "components", n, "style.css"), "utf8").trim();
    assert.ok(c.css.includes(own), n + ": style.css after it");
  }
  assert.match(S.components.diagram.summaryCss, /@media \(max-width:560px\)/, "the map stacks on a phone");
});
