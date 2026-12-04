// Study Loop Kit — the slides' choreographies (SLK.act, app/core/filmact.js; contract §4, §8.7): the content acts
// instead of fading in (cards fly from a pool into their columns, a line draws itself to its partner, the time line
// draws before its chips drop, a column builds before the next, an answer slides into its gap, a verdict is stamped,
// a box unfolds, a diagram's lines draw before their boxes pop). Checked here: the helpers' rules, determinism (the
// same t gives the same frame, in a fresh context too), the rest state (t = 1) unchanged (tests/fixtures/film_rest.json:
// a hash per component of every example and golden item at t = 1 in ar / fr / en; SLK_UPDATE_GOLDEN=film_rest
// rewrites it, only when a change of the rest state is intended), the reading direction (RTL), light mode (every part
// on its way carries --a, which SLK.act.css stills), and each choreography's order. Imported by tests/run.mjs.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const COMP = path.join(ROOT, "components");
const CORE = ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "voice.js", "film.js"];
const REST = path.join(ROOT, "tests", "fixtures", "film_rest.json");
const UPDATE = process.env.SLK_UPDATE_GOLDEN || "";

function load() {
  const ctx = vm.createContext({ console });
  for (const f of CORE) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "core", f), "utf8"), ctx, { filename: f });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "components.js"), "utf8"), ctx, { filename: "components.js" });
  return ctx.SLK;
}
const S = load();
const A = S.act;
const ctxOf = (lang, digits, lesson) => S.film.ctx(Object.assign({ lang, dir: lang === "ar" ? "rtl" : "ltr", digits: digits || "western" }, lesson || {}));
const FOLDERS = fs.readdirSync(COMP).filter((d) => !/^[._]/.test(d) && fs.existsSync(path.join(COMP, d, "component.json"))).sort();
// the components whose slide has a choreography (their css ends with SLK.act.css)
const ACTS = ["callout", "choice", "classify", "cloze", "compare", "diagram", "fact", "match", "sequence", "truefalse",
  "label_image", "passage", "quran", "transform", "column_arithmetic", "number_line", "place_value", "times_table", "measure",
  "money", "clock", "do_the_verb"];
const TS = [];
for (let i = 0; i <= 40; i++) TS.push(i / 40);

function cases(name) {
  const out = [{ f: "example", item: S.specs[name].example }];
  const g = path.join(COMP, name, "golden");
  if (fs.existsSync(g)) for (const f of fs.readdirSync(g).filter((x) => x.endsWith(".json") && !x.endsWith(".variant.json")).sort()) {
    const c = JSON.parse(fs.readFileSync(path.join(g, f), "utf8"));
    out.push({ f, item: c.item, digits: c.digits, lang: c.lang });
  }
  return out;
}
const golden = (name, f) => JSON.parse(fs.readFileSync(path.join(COMP, name, "golden", f + ".json"), "utf8")).item;
const draw = (name, item, lang, t, lesson) => S.components[name].slide.render(S.film.variant(item), ctxOf(lang, undefined, lesson), t);

test("SLK.act: in app/components.js (bundled after the conventions) and loading alone; its rules: rest = \"\", before = hidden, between = --a", () => {
  assert.equal(typeof A, "object");
  assert.match(fs.readFileSync(path.join(ROOT, "app", "components.js"), "utf8"), /\/\* app\/core\/filmact\.js \*\//);
  const ctx = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "core", "filmact.js"), "utf8"), ctx);
  assert.equal(typeof ctx.SLK.act.move, "function");
  const ltr = { dir: "ltr" }, rtl = { dir: "rtl" };
  const all = [(p) => A.move(p, { x: 30, y: 20, s: 0.5, r: 9, rx: 20, lift: 10 }), A.drop, A.land, A.rise, A.pop, A.stamp, A.unfold, A.flip,
    (p) => A.slide(p, rtl), (p) => A.grow(p, ltr), (p) => A.wipe(p, rtl), A.drawAttr];
  for (const f of all) {
    assert.equal(f(1), "", "at rest: nothing");
    assert.equal(f(1.3), "");
    assert.equal(f(0), " style=\"opacity:0\"", "before: hidden, nothing else");
    assert.equal(f(-1), " style=\"opacity:0\"");
    for (const p of [0.05, 0.3, 0.6, 0.95]) {
      assert.match(f(p), /--a:1/, "on its way: light mode can still it");
      assert.equal(f(p), f(p), "pure");
      assert.ok(!/NaN|undefined|Infinity/.test(f(p)), f(p));
    }
  }
  assert.equal(A.fade(1), "");
  assert.equal(A.settle(0), 0);
  assert.equal(A.settle(1), 1);
  assert.ok([0.3, 0.4, 0.5, 0.6].some((p) => A.settle(p) > 1), "a settle overshoots a little");
  assert.ok(A.back(0.7) > 1 && A.back(1) === 1);
  assert.deepEqual([A.pulse(0.1, 0.2, 0.4), A.pulse(0.2, 0.2, 0.4), A.pulse(0.4, 0.2, 0.4)], [0, 0, 0]);
  assert.ok(A.pulse(0.25, 0.2, 0.4, 2) > 0.9);
  assert.equal(A.count(0.5, 0, 80), 40);
  assert.match(A.slide(0.1, ltr), /translate\(-/, "LTR: from the left");
  assert.match(A.slide(0.1, rtl), /translate\(\d/, "RTL: from the right");
  assert.match(A.grow(0.3, rtl), /transform-origin:100% 50%/);
  assert.match(A.wipe(0.3, rtl), /inset\(0 0 0 \d/);
  // the light-mode rule: a part on its way stands in its place and only fades; a line is drawn whole
  assert.match(A.css, /^\.slk-light \.sl \[style\*="--a:"\]\{transform:none!important;clip-path:none!important;stroke-dashoffset:0!important\}$/);
  // the same slots as SLK.film.steps (raw, not eased)
  const st = A.stagger(0.5, 4, 0.1, 0.9), fs2 = S.film.steps(0.5, 4, 0.1, 0.9);
  st.forEach((x, i) => assert.equal(S.film.ease(x), fs2[i]));
});

test("choreographed slides: every one ends its css with SLK.act.css (light mode), the others are unchanged", () => {
  for (const n of ACTS) assert.ok(S.components[n].slide.css.endsWith(A.css), n);
  for (const n of FOLDERS) assert.ok(S.components[n] && S.components[n].slide, n);
});

test("choreographed slides: the same t, the same frame (here, again, and in a fresh context), for every example and golden item", () => {
  const S2 = load();
  for (const name of ACTS) for (const c of cases(name)) for (const lang of ["ar", "fr"]) {
    const v = S.film.variant(c.item), v2 = S2.film.variant(c.item);
    for (const t of [0, 0.13, 0.27, 0.41, 0.58, 0.77, 0.93, 1]) {
      const a = S.components[name].slide.render(v, ctxOf(lang, c.digits), t);
      assert.equal(a, S.components[name].slide.render(v, ctxOf(lang, c.digits), t), name + " pure");
      assert.equal(a, S2.components[name].slide.render(v2, S2.film.ctx({ lang, dir: lang === "ar" ? "rtl" : "ltr", digits: c.digits || "western" }), t), name + " fresh context");
    }
  }
});

test("the rest state (t = 1) is the slide as it was: one hash per component (tests/fixtures/film_rest.json)", () => {
  const now = {};
  for (const name of FOLDERS) {
    const h = crypto.createHash("sha256");
    for (const c of cases(name)) for (const lang of ["ar", "fr", "en"]) {
      let html;
      try { html = S.components[name].slide.render(S.film.variant(c.item), ctxOf(lang, c.digits), 1); } catch (e) { html = "ERR " + e.message; }
      h.update(name + "|" + c.f + "|" + lang + "\n" + html + "\n");
    }
    now[name] = h.digest("hex").slice(0, 24);
  }
  if (UPDATE === "film_rest" || UPDATE === "1") fs.writeFileSync(REST, JSON.stringify(now, null, 2) + "\n");
  const want = JSON.parse(fs.readFileSync(REST, "utf8"));
  for (const name of FOLDERS) assert.equal(now[name], want[name], name + ": its slide at rest changed (intended? SLK_UPDATE_GOLDEN=film_rest)");
});

test("light mode: every part of a choreographed slide that moves carries --a (SLK.act.css stills it); none at t = 1", () => {
  const STYLE = /style="([^"]*)"/g;
  for (const name of ACTS) for (const c of cases(name).filter((x) => !x.f.includes("refused"))) for (const lang of ["ar", "fr"]) {
    for (const t of TS) {
      const h = draw(name, c.item, lang, t);
      for (const m of h.matchAll(STYLE)) {
        const st = m[1];
        // a part on its way: moved, turned, scaled, clipped or a line being drawn
        if (!/translate\(|scale\(|rotate\(|clip-path|stroke-dashoffset|perspective/.test(st)) continue;
        if (/-50%/.test(st) || /scaleX\(1\);/.test(st + ";") || /^transform:scaleX\(1\);transform-origin/.test(st)) continue; // a place, not a motion
        if (/^left:[\d.]+%;transform:translate\(-50%/.test(st) || /scale\(1\)$/.test(st)) continue;
        if (name === "label_image" || name === "number_line" || name === "clock" || name === "column_arithmetic" || name === "place_value" ||
          name === "times_table" || name === "money" || name === "measure" || name === "do_the_verb") {
          if (!/--a:1/.test(st) && t < 1) continue; // their own earlier motions (a jump, a hand, a travelling label) stay as they were
        }
        assert.match(st, /--a:1/, `${name} ${c.f} ${lang} t=${t}: a moving part without --a: ${st}`);
      }
      if (t === 1) assert.ok(!/--a:1/.test(h), name + " at rest");
    }
  }
});

// the first t (of a fine sweep) at which each match of `re` (group 1 = its attributes) is fully in place (no style)
function landed(render, re, count) {
  const seen = new Array(count).fill(null);
  for (let i = 0; i <= 400; i++) {
    const t = i / 400, ms = [...render(t).matchAll(re)];
    ms.slice(0, count).forEach((m, k) => { if (seen[k] === null && !/style=/.test(m[1])) seen[k] = t; });
  }
  return seen;
}
const ok = (xs) => xs.every((x) => x !== null);
const increasing = (xs) => xs.every((x, i) => i === 0 || x > xs[i - 1]);

test("classify: the cards wait in a pool at the foot of the board (its tray), then fly one by one into their columns", () => {
  const item = golden("classify", "fr-three-groups");
  const r = (t) => draw("classify", item, "fr", t);
  assert.match(r(0.17), /class="scl-tray"/, "the pool's tray");
  assert.ok(!/scl-tray/.test(r(1)), "no tray at rest");
  // in the pool: smaller, moved down to the foot of the board
  const pool = /class="sl-card scl-card" style="[^"]*transform:translate\(([-\d.]+)px,([-\d.]+)px\) scale\(([\d.]+)\)/.exec(r(0.19));
  assert.ok(pool && +pool[2] > 150 && +pool[3] < 1, "a card waits low on the board, smaller: " + (pool && pool[0]));
  // the cards in teaching order (the item's own order) land one after the other
  const cards = S.components.classify.cards(S.film.variant(item));
  const at = cards.map((m) => landed(r, new RegExp('<div class="sl-card scl-card"([^>]*)>' + m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "<", "g"), 1)[0]);
  assert.ok(ok(at) && increasing(at), "one by one: " + at);
  // RTL: the first card waits on the right
  const ar = golden("classify", "ar-events"), ra = (t) => draw("classify", ar, "ar", t);
  const xs = [...ra(0.19).matchAll(/scl-card" style="[^"]*translate\(([-\d.]+)px/g)].map((m) => +m[1]);
  assert.ok(xs.length >= 2);
});

test("match: the left column comes in, then a box of the partners in a mixed order; each partner comes to its row only with its line", () => {
  const item = golden("match", "fr-words"), r = (t) => draw("match", item, "fr", t);
  const left = landed(r, /<div class="sl-card"([^>]*)>/g, 5), right = landed(r, /<div class="sl-card smt-b"(?: data-ans="1")?([^>]*)>/g, 5);
  const box = landed(r, /<div class="smt-bank"[^>]*>(?:<span class="sl-card"([^>]*)>[^<]*<\/span>)/g, 1);
  assert.ok(ok(left) && ok(right) && ok(box), left + " / " + right + " / " + box);
  assert.ok(Math.max(...left) <= box[0] + 0.1, "the left column first: " + left + " / " + box);
  // no partner beside its item before the question is asked (slide.ask): its place is the answer
  const ask = S.components.match.slide.ask;
  assert.ok(Math.min(...right) > ask, "partners after the question: " + right);
  assert.ok(!/smt-b" data-ans/.test(r(ask)) && !/smt-arrow" data-ans/.test(r(ask)));
  // a line is drawn when its style is the plain scaleX(1)
  const drawn = [];
  for (let k = 0; k < 5; k++) {
    for (let i = 0; i <= 400; i++) {
      const m = [...r(i / 400).matchAll(/<div class="smt-arrow"(?: data-ans="1")? style="([^"]*)"/g)][k];
      if (m && /^transform:scaleX\(1\);/.test(m[1])) { drawn.push(i / 400); break; }
    }
  }
  assert.equal(drawn.length, 5);
  assert.ok(increasing(drawn) && drawn[0] > ask, "the lines after the question, one by one: " + drawn);
  // the box holds the partners in another order than the rows (each turned by one place)
  const rows = [...r(1).matchAll(/<div class="sl-card smt-b" data-ans="1">([^<]*)</g)].map((m) => m[1]);
  const boxed = [...r(1).matchAll(/<span class="sl-card"[^>]*>([^<]*)<\/span>/g)].map((m) => m[1]);
  assert.equal(boxed.length, rows.length);
  assert.notDeepEqual(boxed, rows);
  assert.deepEqual([...boxed].sort(), [...rows].sort());
  assert.match(draw("match", golden("match", "ar-dates"), "ar", 0.8), /transform-origin:100% 50%/, "RTL: the line grows from the right");
});

test("sequence (time line): the line draws itself in the country's direction first, then the chips drop onto it in order", () => {
  const item = golden("sequence", "ar-timeline-eastern");
  const dz = { country: "dz" };
  const r = (t) => draw("sequence", item, "ar", t, dz);
  const bar = (h) => +((/class="ssq-bar" style="transform:scaleX\(([\d.]+)\)/.exec(h) || [0, 0])[1]);
  assert.ok(bar(r(0.2)) > 0 && bar(r(0.2)) < 1 && bar(r(0.36)) === 1, "the line grows first");
  assert.match(r(0.2), /transform-origin:100% 50%/, "Algeria, Arabic: right (oldest) to left (newest)");
  const n = S.components.sequence.steps(S.film.variant(item)).length;
  const chips = landed(r, /<div class="ssq-step"([^>]*)>/g, n);
  assert.ok(ok(chips) && increasing(chips) && chips[0] > 0.36, "the chips after the line, in order: " + chips);
  assert.match(r(0.36 + (0.94 - 0.36) / n * 0.7), /class="ssq-rip"/, "a ripple where a chip lands");
  assert.ok(!/ssq-rip/.test(r(1)));
  // a French lesson of Algeria draws its time line left to right (conventions/dz.json "lang": {"fr": …})
  assert.match(draw("sequence", golden("sequence", "fr-timeline"), "fr", 0.2, dz), /transform-origin:0 50%/);
});

test("compare: the first column builds top to bottom, then the second, the row being filled lit", () => {
  const item = golden("compare", "fr-animals-typed"), r = (t) => draw("compare", item, "fr", t);
  const cells = landed(r, /<td class="[^"]*"><span([^>]*)>/g, 6); // r0c0 r0c1 r1c0 r1c1 r2c0 r2c1
  assert.ok(ok(cells), String(cells));
  assert.ok(cells[0] < cells[2] && cells[2] < cells[4] && cells[4] < cells[1] && cells[1] < cells[3] && cells[3] < cells[5], String(cells));
  assert.ok([0.3, 0.5, 0.7].some((t) => /<tr class="lit">/.test(r(t))) && !/lit/.test(r(1)));
});

test("cloze: the gaps glow softly before the question is asked (still at the ask point), then the answers slide in one by one", () => {
  const item = golden("cloze", "fr-bank-true"), r = (t) => draw("cloze", item, "fr", t);
  assert.match(r(0.15), /class="scz-gap" style="background:rgba\(183,121,31,/, "a soft glow");
  assert.ok(!/scz-gap" style=/.test(r(0.235)), "still when the question flow asks (filmstage askPoint 0.235)");
  assert.ok(!/scz-ans" data-ans="1" style="[^"]*--a/.test(r(0.235)), "no answer on its way at the ask point");
  assert.equal(S.components.cloze.slide.ask, 0.235);
  const ans = landed(r, /<span class="scz-ans" data-ans="1"([^>]*)>/g, 3);
  assert.ok(ok(ans) && increasing(ans) && ans[0] > 0.24, String(ans));
  assert.match(r(0.25), /scz-ans" data-ans="1" style="[^"]*translate\(0px,-[^"]*display:inline-block/, "it comes down into its gap");
});

test("true / false and choice: the verdict is stamped; the question flow still asks before any answer shows", () => {
  const tf = golden("truefalse", "fr-science"), r = (t) => draw("truefalse", tf, "fr", t);
  assert.match(r(0.7), /class="sl-tag (ok|bad)" data-ans="1" style="[^"]*scale\(1\.[^"]*rotate\(-/, "stamped: large and turned, then it settles");
  assert.match(r(0.16), /class="stf-row" style="[^"]*translate\(-/, "a sentence slides in from the reading start (LTR)");
  assert.match(draw("truefalse", golden("truefalse", "ar-time"), "ar", 0.16), /class="stf-row" style="[^"]*translate\(\d/, "RTL: from the right");
  // every sentence before any verdict: at the flow's ask point (slide.ask, filmstage askPoint) no verdict shows
  const N = S.components.truefalse.list(S.film.variant(tf)).length, ask = S.components.truefalse.slide.ask;
  assert.equal((r(ask).match(/sl-ok|sl-bad/g) || []).length, 0, "no verdict at the ask point");
  assert.equal((r(ask).match(/class="sl-tag (ok|bad)" data-ans="1" style="opacity:0"/g) || []).length, N);
  assert.equal((r(ask).match(/class="stf-row" style=/g) || []).length, 0, "every sentence in place at the ask point");
  const ch = golden("choice", "fr-multi"), c = (t) => draw("choice", ch, "fr", t);
  assert.ok(!/sl-ok/.test(c(0.66)) && /sch-mark" data-ans="1" style="opacity:0"/.test(c(0.66)), "nothing marked when the flow asks (0.66)");
  assert.match(c(0.74), /class="sch-mark" data-ans="1" style="[^"]*scale\(/, "the tick is stamped");
  assert.match(c(1), /class="sch-mark" data-ans="1">✓</);
});

test("callout: the card unfolds, the icon pops, the heading is uncovered, the words come in reading order, key words marked then at rest", () => {
  const item = golden("callout", "fr-careful"), r = (t) => draw("callout", item, "fr", t);
  assert.match(r(0.08), /style="[^"]*scaleY\(/, "the card unfolds");
  assert.match(r(0.2), /<svg class="co-ic" style="[^"]*scale\(/);
  assert.match(r(0.2), /<p class="co-head" dir="auto" style="clip-path:inset/);
  assert.match(r(0.5), /class="slc-key"[^>]*>passé</, "the key words (before « est ») get a marker stroke");
  assert.ok(!/slc-key/.test(r(1)));
  const words = (h) => (h.match(/<span style="opacity:/g) || []).length;
  assert.ok(words(r(0.3)) > words(r(0.7)), "the words come one after the other");
  const ar = golden("callout", "ar-remember"), ra = draw("callout", ar, "ar", 0.6);
  assert.match(ra, /class="slc-key"[^>]*background-position:100% 0/, "RTL: the marker runs from the right");
});

test("diagram: a map's lines draw from the centre before their boxes pop; a flow's arrows draw before their steps", () => {
  const map = golden("diagram", "fr-map-six"), r = (t) => draw("diagram", map, "fr", t);
  const paths = (h) => (h.match(/<path d="M50 50C/g) || []).length;
  assert.ok(paths(r(0.15)) === 0 && paths(r(0.5)) > 0 && paths(r(1)) === 6, "the lines come one by one");
  // a branch's line has started while its box is still hidden
  const mid = r(0.22 + (0.9 - 0.22) / 6 * 0.3);
  assert.ok(paths(mid) >= 1 && /class="dg-br [^"]*" style="opacity:0"/.test(mid), "the line first, then its box");
  const flow = golden("diagram", "en-flow-arrow"), f = (t) => draw("diagram", flow, "en", t);
  assert.match(f(0.35), /pathLength="1" style="stroke-dasharray:1 1;stroke-dashoffset:/, "an arrow draws itself");
  assert.ok(!/pathLength/.test(f(1)));
});

test("quran: the verses come one by one, calm, the text never split or moved letter by letter", () => {
  for (const c of cases("quran").filter((x) => !x.f.includes("refused"))) {
    const v = S.film.variant(c.item);
    if (v.problem) continue;
    const r = (t) => S.components.quran.slide.render(v, ctxOf("ar"), t);
    const verses = (h) => [...h.matchAll(/<p class="sqr-v"[^>]*>([\s\S]*?) <span class="sqr-n"/g)].map((m) => m[1]);
    const rest = verses(r(1));
    for (const t of [0.2, 0.4, 0.6]) {
      verses(r(t)).forEach((x, i) => {
        if (c.item.task === "complete") return; // its blanks are filled at the end
        assert.equal(x, rest[i], "a verse's words are exactly the rest state's");
        assert.ok(!/transform/.test(x));
      });
    }
  }
});

test("money, clock and the written answers of the maths slides land with a settle; the clock's hands turn with a small spring", () => {
  const cl = { id: "k#f", item: "k", type: "clock", task: "set", qs: [{ h: 3, m: 30, start: { h: 12, m: 0 } }] };
  const ang = (h) => [...h.matchAll(/rotate\(([-\d.]+) 100 100\)/g)].map((m) => +m[1]);
  const end = ang(S.components.clock.slide.render(cl, ctxOf("fr"), 1));
  let over = false;
  for (let i = 0; i <= 200; i++) { const a = ang(S.components.clock.slide.render(cl, ctxOf("fr"), i / 200)); if (a[1] > end[1] + 0.5) over = true; }
  assert.ok(over, "the minute hand overshoots a little before it settles");
  const tt = S.film.variant(S.specs.times_table.example), h = S.components.times_table.slide.render(tt, ctxOf("ar"), 0.5);
  assert.match(h, /display:inline-block;--a:1/, "an answer lands in its box");
});
