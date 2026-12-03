// Study Loop Kit — behaviour of label_image, chain, copy_text and read_aloud that the goldens cannot show (contract
// §4, §5): what each play view reports (with a tiny DOM stub), link scoring, the copy help stage from the child's
// answers, Quran text kept exactly as written, read-aloud numbers, and a picture that is missing.
// Imported by tests/run.mjs (every tests/*.test.mjs).

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const NAMES = ["label_image", "chain", "copy_text", "read_aloud"];
const plain = (v) => JSON.parse(JSON.stringify(v));

function load() {
  const ctx = vm.createContext({ console });
  const run = (f) => vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
  for (const f of ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js"]) run(path.join(ROOT, "app", "core", f));
  vm.runInContext("SLK.components = SLK.components || {}; SLK.specs = SLK.specs || {};", ctx);
  for (const n of NAMES) {
    const dir = path.join(ROOT, "components", n);
    ctx.__spec = JSON.parse(fs.readFileSync(path.join(dir, "component.json"), "utf8"));
    vm.runInContext(`SLK.specs[${JSON.stringify(n)}] = __spec;`, ctx);
    for (const f of ["sample.js", "paper.js", "play.js"]) run(path.join(dir, f));
  }
  ctx.__now = 1000;
  vm.runInContext("Date.now = function () { return __now; };", ctx);
  return ctx;
}

// ---- a DOM just big enough for the play views
class El {
  constructor(tag, doc) {
    this.tagName = String(tag).toUpperCase(); this.ownerDocument = doc; this.childNodes = []; this.attrs = {};
    this.listeners = {}; this.style = {}; this._text = ""; this.hidden = false; this.disabled = false; this.className = "";
    this.parentNode = null; this.offsetWidth = 100;
    const self = this;
    this.classList = {
      add: (...c) => c.forEach((x) => { if (!self.classList.contains(x)) self.className = (self.className + " " + x).trim(); }),
      remove: (...c) => { self.className = self.className.split(/\s+/).filter((x) => x && !c.includes(x)).join(" "); },
      toggle: (c, on) => { const has = self.classList.contains(c); if (on === undefined) on = !has; if (on) self.classList.add(c); else self.classList.remove(c); return on; },
      contains: (c) => (" " + self.className + " ").includes(" " + c + " ")
    };
  }
  get firstChild() { return this.childNodes[0] || null; }
  appendChild(c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.childNodes.push(c); return c; }
  insertBefore(c, ref) {
    if (c.parentNode) c.parentNode.removeChild(c);
    c.parentNode = this; const i = this.childNodes.indexOf(ref);
    this.childNodes.splice(i < 0 ? this.childNodes.length : i, 0, c); return c;
  }
  removeChild(c) { const i = this.childNodes.indexOf(c); if (i >= 0) this.childNodes.splice(i, 1); c.parentNode = null; return c; }
  set textContent(v) { this.childNodes = []; this._text = String(v); }
  get textContent() { return this._text + this.childNodes.map((c) => c.textContent).join(""); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  click() { if (!this.disabled) (this.listeners.click || []).forEach((f) => f({ stopPropagation() {}, preventDefault() {} })); }
  focus() {}
  setPointerCapture() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 300, height: 100 }; }
  getContext() { return null; }
  all(pred) { const out = []; const walk = (n) => (n.childNodes || []).forEach((c) => { if (pred(c)) out.push(c); walk(c); }); walk(this); return out; }
  byClass(cls) { return this.all((c) => c.classList && c.classList.contains(cls)); }
}
class Txt { constructor(t) { this.textContent = String(t); this.parentNode = null; } }
function dom() {
  const timers = [];
  const doc = {
    createElement: (t) => new El(t, doc), createTextNode: (t) => new Txt(t),
    defaultView: { devicePixelRatio: 1, setInterval: (f) => { timers.push(f); return timers.length; }, clearInterval: () => {}, setTimeout: () => 0 }
  };
  return { doc, host: new El("div", doc), timers };
}

function mount(S, name, item, seed, opts = {}) {
  const v = S.SLK.kit.variant(item, seed, opts.env);
  const { doc, host } = dom();
  const ctx = S.SLK.kit.ctx({ lang: opts.lang || "ar", dir: opts.dir, digits: "western", assetUrl: opts.assetUrl });
  const reports = [];
  S.SLK.components[name].play.mount(host, v, ctx, (r) => reports.push(plain(r)));
  return { v, host, reports };
}

const S = load();
const C = (n) => S.SLK.components[n];
const spec = (n) => S.SLK.specs[n];

// ------------------------------------------------------------------ label_image

test("label_image: spots are numbered top to bottom; only PNG/JPG/WebP/GIF pictures; close spots are refused", () => {
  const ex = spec("label_image").example;
  const v = S.SLK.kit.variant(ex, "a1b2");
  assert.deepEqual(plain(v.spots.map((s) => s.n)), [1, 2, 3, 4]);
  assert.deepEqual(plain(v.spots.map((s) => s.text)), ["الزَّهْرَة", "الوَرَقَة", "السّاق", "الجُذور"]);
  assert.equal(v.spots.filter((s) => s.ask).length, 3);
  assert.equal(v.problem, undefined);
  assert.match(S.SLK.kit.variant(Object.assign({}, ex, { image: "assets/plant.svg" }), "a1b2").problem, /SVG/);
  assert.match(S.SLK.kit.variant(Object.assign({}, ex, { labels: { a: [10, 10], b: [12, 13] } }), "a1b2").problem, /same spot/);
  // the loader's extra check refuses them, so the fix request lists them
  assert.equal(S.SLK.kit.check(Object.assign({}, ex, { image: "assets/x.svg" }), "items[0]").length, 1);
});

test("label_image: no picture address -> play throws (the shell skips it), the sheet says so plainly", () => {
  const ex = spec("label_image").example;
  assert.throws(() => mount(S, "label_image", ex, "a1b2"), /not on this device/);
  assert.throws(() => mount(S, "label_image", ex, "a1b2", { assetUrl: () => null }), /not on this device/);
  const v = S.SLK.kit.variant(ex, "a1b2");
  const html = C("label_image").paper.render(v, S.SLK.kit.ctx({ lang: "fr" }));
  assert.ok(html.includes("L’image n’est pas là"), html.slice(0, 300));
  const withPic = C("label_image").paper.render(v, S.SLK.kit.ctx({ lang: "ar", assetUrl: (p) => "data/" + p }));
  assert.ok(withPic.includes("<img src=\"data/assets/plant.png\"") && withPic.includes("left:69%;top:46%"), withPic.slice(0, 400));
});

test("label_image: tap a name, then its number; check reports placed names by number", () => {
  const ex = spec("label_image").example;
  const { v, host, reports } = mount(S, "label_image", ex, "a1b2", { assetUrl: (p) => "data/" + p });
  const tiles = host.byClass("lbl-tile"), rows = host.byClass("lbl-row").filter((r) => r.tagName === "BUTTON");
  const check = host.byClass("lbl-check")[0];
  assert.equal(rows.length, 3);
  assert.ok(host.byClass("lbl-mk").every((m) => m.style.left.startsWith("clamp(22px,")), "the 44 px number stays inside the picture");
  assert.equal(check.disabled, true);
  const asked = v.spots.filter((s) => s.ask);
  // put every name on its own number, except swap the first two
  const tileOf = (text) => tiles.find((t) => t.textContent === text);
  tileOf(asked[1].text).click(); rows[0].click();
  tileOf(asked[0].text).click(); rows[1].click();
  tileOf(asked[2].text).click(); host.byClass("lbl-mk").filter((m) => m.getAttribute("data-spot") === String(v.spots.indexOf(asked[2])))[0].click();
  assert.equal(check.disabled, false);
  check.click();
  assert.equal(reports.length, 1);
  assert.equal(reports[0].score, 1);
  assert.equal(reports[0].max, 3);
  assert.equal(reports[0].response, "selected");
  assert.deepEqual(reports[0].detail.placed.map((p) => p.right), [false, false, true]);
  assert.equal(reports[0].detail.placed[0].card, asked[1].text);
  check.click();
  assert.equal(reports.length, 1, "one report only");
});

// ------------------------------------------------------------------ chain

test("chain: a run of consecutive steps; extra cards that equal a step are dropped; duplicates refused", () => {
  const item = { id: "h9", skill: "S1", type: "chain", steps: ["a1", "a2", "a3", "a4", "a5", "a6", "a7"], show: 4, extra: ["x", "A3"] };
  for (const seed of ["s1", "s2", "s3", "s4"]) {
    const v = S.SLK.kit.variant(item, seed);
    const i = item.steps.indexOf(v.steps[0]);
    assert.deepEqual(plain(v.steps), item.steps.slice(i, i + 4));
    assert.deepEqual(plain(v.cards.slice().sort()), v.steps.slice(1).concat(["x"]).sort());
  }
  assert.match(S.SLK.kit.variant({ id: "h8", skill: "S1", type: "chain", steps: ["grass", "rabbit", "Grass"] }, "s1").problem, /same/);
});

test("chain: scored link by link, so a shifted chain keeps the links it got right", () => {
  const item = { id: "h7", skill: "S1", type: "chain", steps: ["A", "B", "C", "D", "E"], extra: ["X"] };
  const { v, host, reports } = mount(S, "chain", item, "k1", { lang: "en" });
  const card = (t) => host.byClass("chn-card").find((b) => b.textContent === t);
  // A given; the child places X, B, C, D: links A→X ✗, X→B ✗, B→C ✓, C→D ✓
  ["X", "B", "C", "D"].forEach((t) => card(t).click());
  const check = host.byClass("chn-check")[0];
  assert.equal(check.disabled, false);
  check.click();
  assert.equal(reports.length, 1);
  assert.equal(reports[0].score, 2);
  assert.equal(reports[0].max, 4);
  assert.deepEqual(reports[0].detail.links.map((l) => [l.first, l.second, l.right]),
    [["A", "X", false], ["X", "B", false], ["B", "C", true], ["C", "D", true]]);
  assert.equal(C("chain").paper.points(v), 4);
  // a tap on a filled box takes its card back
  const again = mount(S, "chain", item, "k1", { lang: "en" });
  const c2 = (t) => again.host.byClass("chn-card").find((b) => b.textContent === t);
  c2("B").click();
  assert.equal(c2("B").disabled, true);
  again.host.byClass("chn-slot").filter((s) => s.tagName === "BUTTON")[0].click();
  assert.equal(c2("B").disabled, false);
});

// ------------------------------------------------------------------ copy_text

const IKHLAS = "قُلْ هُوَ اللَّهُ أَحَدٌ\nاللَّهُ الصَّمَدُ\nلَمْ يَلِدْ وَلَمْ يُولَدْ\nوَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ";

test("copy_text: the help stage follows the child's answers on the item (env, as for cloze fading)", () => {
  const item = { id: "t5", skill: "S1", type: "copy_text", text: "abc def" };
  const lesson = { id: "xx/1/test/u1" };
  const ev = (k, score, support, extra = {}) => Object.assign({ id: "e" + k, t: "2026-12-0" + k + "T10:00:00Z", lesson: lesson.id,
    item: "t5#s" + k, skill: "S1", component: "copy_text", score, max: 1, support, status: "final" }, extra);
  const stage = (events, more = {}) => S.SLK.kit.variant(item, "q", Object.assign({ lesson, events }, more)).stage;
  assert.equal(S.SLK.kit.variant(item, "q").stage, undefined, "no env: no stage (the views use 0)");
  assert.equal(stage([]), 0);
  assert.equal(stage([ev(1, 1, "unknown")]), 1);
  assert.equal(stage([ev(1, 1, "unknown"), ev(2, 1, "unknown")]), 2);
  assert.equal(stage([ev(1, 1, "unknown"), ev(2, 1, "unknown"), ev(3, 0, "unknown")]), 1);
  assert.equal(stage([ev(1, 1, "none")]), 3, "right alone: stays alone");
  assert.equal(stage([ev(1, 1, "none"), ev(2, 0, "none")]), 2);
  assert.equal(stage([ev(1, 1, "unknown", { status: "waiting" })]), 0, "a waiting mark does not count");
  assert.equal(stage([ev(1, 1, "unknown", { lesson: "other/1/x/y" })]), 0, "another lesson's answer does not count");
  assert.equal(stage([ev(1, 0, "unknown"), ev(2, 1, "unknown", { replaces: "e1", by: "parent_override" })]), 1);
  assert.equal(stage([], { stage: 9 }), 3);
});

test("copy_text: Quran text is shown exactly as written at every stage; the hints keep each first letter's marks", () => {
  const item = { id: "t6", skill: "S1", type: "copy_text", text: IKHLAS, quran: true };
  for (const st of [0, 1, 3]) {
    const v = S.SLK.kit.variant(item, "q", { lesson: {}, events: [], stage: st });
    const ctx = S.SLK.kit.ctx({ lang: "ar", digits: "eastern" });
    const key = C("copy_text").paper.key(v, ctx), paper = C("copy_text").paper.render(v, ctx);
    for (const line of IKHLAS.split("\n")) {
      assert.ok(key.includes(">" + line + "<"), "key line exact: " + line);
      assert.equal(paper.includes(">" + line + "<"), st !== 3, "sheet line at stage " + st);
    }
    const { host } = mount(S, "copy_text", item, "q", { env: { lesson: {}, events: [], stage: st } });
    const shown = host.byClass("cpy-l").map((l) => l.textContent).join("\n");
    if (st === 1) assert.ok(shown === IKHLAS, "play shows the exact text");
    if (st === 0) assert.ok(shown === IKHLAS.split("\n")[0], "the trace shows one verse at a time, exactly");
  }
  const w = plain(C("copy_text").words("لَمْ يَكُن لَّهُ"));
  assert.deepEqual(w.filter((x) => x.word).map((x) => [x.head, x.rest]), [["لَ", 1], ["يَ", 2], ["لَّ", 1]]);
  // a number in Quran text is refused (the loader would have changed ١ to 1)
  assert.match(S.SLK.kit.variant(Object.assign({}, item, { text: "قُلْ هُوَ اللَّهُ أَحَدٌ 1" }), "q").problem, /verse numbers/);
});

// the adult's press and hold (F22): pointerdown, time passes, pointerup
function hold(btn, ms) {
  (btn.listeners.pointerdown || []).forEach((f) => f({ preventDefault() {} }));
  S.__now += ms;
  (btn.listeners.pointerup || []).forEach((f) => f({}));
}

test("copy_text: trace and copy report as not alone; on my own reports alone; only the adult's hold shows the verdict", () => {
  const item = spec("copy_text").example;
  for (const [st, support] of [[0, "unknown"], [2, "unknown"], [3, undefined]]) {
    const { host, reports } = mount(S, "copy_text", item, "q", { env: { lesson: {}, events: [], stage: st } });
    host.byClass("cpy-done-btn")[0].click();
    assert.equal(host.byClass("cpy-reveal").length, st >= 2 ? 1 : 0, "the whole text is shown after finishing at stages 2-3");
    assert.equal(host.byClass("cpy-row")[0].hidden, true, "Right / Not yet wait for the adult");
    host.byClass("cpy-yes")[0].click();
    assert.equal(reports.length, 0, "a tap before the adult's hold does not judge");
    hold(host.byClass("cpy-hold")[0], 200);
    host.byClass("cpy-yes")[0].click();
    assert.equal(reports.length, 0, "a short press is not the adult's hold");
    hold(host.byClass("cpy-hold")[0], 900);
    assert.equal(host.byClass("cpy-row")[0].hidden, false);
    host.byClass("cpy-yes")[0].click();
    assert.equal(reports.length, 1);
    assert.equal(reports[0].by, "parent_tap");
    assert.equal(reports[0].response, "produced");
    assert.equal(reports[0].support, support);
    assert.equal(reports[0].detail.stage, st);
  }
});

test("copy_text: opening a lower stage during the attempt is never an alone answer (F14)", () => {
  const item = spec("copy_text").example;
  const { host, reports } = mount(S, "copy_text", item, "q", { env: { lesson: {}, events: [], stage: 3 } });
  const chips = host.byClass("cpy-stage");
  chips[1].click(); // shows the text
  chips[3].click(); // back to on my own
  host.byClass("cpy-done-btn")[0].click();
  hold(host.byClass("cpy-hold")[0], 900);
  host.byClass("cpy-yes")[0].click();
  assert.equal(reports[0].support, "unknown");
  assert.equal(reports[0].detail.stage, 1);
  // the stage that follows from it is not "alone" (3 only comes from support none)
  const ev = { id: "e1", t: "2026-01-01T10:00:00Z", lesson: "local/untitled/x", item: item.id + "#q", score: 1, max: 1, support: "unknown", status: "final" };
  assert.equal(C("copy_text").stage(item, { events: [ev] }), 1);
});

test("copy_text: the trace stage shows one piece at a time, so the drawing layer never covers a long text (F15)", () => {
  const words = Array.from({ length: 20 }, (_, i) => "w" + i).join(" ");
  const item = { id: "t7", skill: "S1", type: "copy_text", text: words + "\nshort line" };
  assert.deepEqual(plain(C("copy_text").chunks(S.SLK.kit.variant(item, "q"))),
    ["w0 w1 w2 w3 w4 w5 w6 w7", "w8 w9 w10 w11 w12 w13 w14 w15", "w16 w17 w18 w19", "short line"]);
  const { host } = mount(S, "copy_text", item, "q", { env: { lesson: {}, events: [], stage: 0 } });
  assert.equal(host.byClass("cpy-l").map((l) => l.textContent).join("|"), "w0 w1 w2 w3 w4 w5 w6 w7");
  assert.equal(host.byClass("cpy-at")[0].textContent, "1 / 4");
  host.byClass("cpy-navb")[1].click();
  assert.equal(host.byClass("cpy-l").map((l) => l.textContent).join("|"), "w8 w9 w10 w11 w12 w13 w14 w15");
  // limits on the card and in the app: 60 words, 8 lines
  const long = { id: "t8", skill: "S1", type: "copy_text", text: Array.from({ length: 61 }, () => "كَلِمَة").join(" ") };
  assert.match(S.SLK.kit.variant(long, "q").problem, /60 words/);
  assert.match(S.SLK.kit.variant({ id: "t9", skill: "S1", type: "copy_text", text: "أ\nب\nج\nد\nه\nو\nز\nح\nط" }, "q").problem, /8 lines/);
});

test("copy_text: the hint keeps the article and the next letter (الْمـ…, وَالْآ…), never a lone «ا» (F21)", () => {
  const heads = (line) => C("copy_text").words(line).filter((w) => w.word).map((w) => w.head + "|" + w.rest);
  assert.deepEqual(plain(heads("الماضي وَالآثار بِالقَلَمِ لِلْمَدْرَسَةِ أَكَلَ")),
    ["الم|3", "وَالآ|3", "بِالقَ|2", "لِلْمَ|4", "أَ|2"]);
  assert.deepEqual(plain(heads("ال الف")), ["ا|1", "ا|2"], "nothing left to hide: one letter only");
  assert.deepEqual(plain(heads("Le chat")), ["L|1", "c|3"]);
});

// ------------------------------------------------------------------ read_aloud

test("read_aloud: words exclude dashes; right words per minute; the adult taps mistakes and the end", () => {
  const R = C("read_aloud");
  assert.equal(R.count({ text: "Le chat – dort.\nIl rêve." }), 5);
  assert.deepEqual(plain(R.result({ words: 40, read: 40, wrong: 2, seconds: 60, goal: 40 })),
    { read: 40, wrong: 2, right: 38, seconds: 60, wcpm: 38, wpm: 40, accuracy: 0.95, met: false });
  assert.equal(R.result({ words: 10, read: 10, wrong: 0, seconds: 0.5 }).wcpm, null);

  const TEXT = "one two three four five six seven eight nine ten " + Array.from({ length: 20 }, (_, i) => "w" + i).join(" ");
  const item = { id: "r9", skill: "S1", type: "read_aloud", text: TEXT, wpm: 30 };
  const { host, reports, } = mount(S, "read_aloud", item, "q", { lang: "en" });
  const words = host.byClass("rda-word"), go = host.byClass("rda-go")[0], save = host.byClass("rda-save")[0];
  assert.equal(words.length, 30);
  assert.equal(save.hidden, true);
  words[2].click(); // before Start: nothing
  assert.equal(words[2].classList.contains("rda-wrong"), false);
  // a slip: Start then Stop after 2 s is not counted (F23)
  go.click(); S.__now += 2000; go.click();
  assert.equal(save.hidden, true);
  assert.equal(host.byClass("rda-short")[0].hidden, false);
  go.click();
  words[2].click(); words[5].click(); words[5].click(); // 5 tapped twice = undone
  S.__now += 20600;
  go.click(); // stop after 20.6 s
  assert.equal(host.byClass("rda-clock")[0].textContent, "0:20", "the big clock and the result agree");
  host.byClass("rda-mode")[1].click(); // last word read
  words[7].click(); // stopped after the 8th word
  assert.equal(words[9].classList.contains("rda-after"), true);
  assert.equal(save.hidden, false);
  save.click();
  assert.equal(reports.length, 0, "a tap does not save: the adult presses and holds");
  hold(save, 900);
  assert.equal(reports.length, 1);
  const r = reports[0];
  assert.equal(r.by, "parent_tap");
  assert.equal(r.support, "oral_only");
  assert.equal(r.response, "produced");
  assert.equal(r.score, 7);
  assert.equal(r.max, 8, "out of the words read");
  assert.equal(r.correct, false);
  assert.deepEqual(r.detail, { seconds: 20, words: 30, read: 8, wrong: 1, wcpm: 20, goal: 30, misread: ["three"] });
  assert.equal(host.byClass("rda-kind")[0].textContent, C("read_aloud").text({ lang: "en" }).notYet);
  // a whole minute that meets the goal is right even if the text was not finished
  const m2 = mount(S, "read_aloud", item, "q", { lang: "en" });
  m2.host.byClass("rda-go")[0].click(); S.__now += 30000; m2.host.byClass("rda-go")[0].click();
  m2.host.byClass("rda-mode")[1].click(); m2.host.byClass("rda-word")[19].click();
  hold(m2.host.byClass("rda-save")[0], 900);
  assert.equal(m2.reports[0].correct, true);
  assert.equal(m2.reports[0].detail.wcpm, 40);
});

test("read_aloud: the app refuses texts under 30 or over 150 words; the Arabic adult lines speak to the adult (F28, F37)", () => {
  const R = C("read_aloud");
  assert.match(S.SLK.kit.variant({ id: "r2", skill: "S1", type: "read_aloud", text: "one two three four five" }, "q").problem, /30-150/);
  assert.match(S.SLK.kit.variant({ id: "r3", skill: "S1", type: "read_aloud", text: Array(151).fill("w").join(" ") }, "q").problem, /150/);
  assert.equal(R.count(spec("read_aloud").example) >= 30, true, "the card's example is long enough");
  const ar = R.text({ lang: "ar" });
  assert.ok(!/أَلْمِسُ|أَخْتارُ|أَقيسُ/.test(ar.adult + ar.endHelp + ar.paperHow.n), "no first person in the adult's lines");
  assert.match(R.paperHow({ lang: "ar", g: "f" }), /التِّلْميذَةُ/);
  assert.match(R.paperHow({ lang: "ar", g: "m" }), /التِّلْميذُ/);
  assert.match(R.paperHow({ lang: "ar" }), /التِّلْميذ\(ة\)/);
  assert.equal(spec("read_aloud").listen, false, "the shell hides its Listen button");
});

test("the four components: each example is valid for the Python twin's card, and play refuses a broken item", () => {
  for (const n of NAMES) {
    const sp = spec(n);
    const r = S.SLK.lesson.load({ slk: 1, kind: "lesson", id: "xx/1/test/u1", version: "1.0.0", title: "t", lang: "ar",
      skills: [{ id: "S1", name: "a" }, { id: "S2", name: "b" }], items: [sp.example] }, { [n]: sp }, { check: S.SLK.kit.check });
    assert.deepEqual(plain(r.rejected), [], n);
  }
  assert.throws(() => mount(S, "chain", { id: "h1", skill: "S1", type: "chain", steps: ["a", "b", "A"] }, "q"), /same/);
  assert.throws(() => mount(S, "read_aloud", { id: "r1", skill: "S1", type: "read_aloud", text: "too short" }, "q"), /30-150/);
});
