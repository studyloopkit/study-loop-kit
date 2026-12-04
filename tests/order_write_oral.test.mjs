// Study Loop Kit — behaviour of order_write ("put in order, then write a paragraph") and of read_aloud's optional oral
// questions that the goldens cannot show: what each play view reports (with a tiny DOM stub), the sheet's points, the
// mixed order, the refusals.
// Imported by tests/run.mjs (every tests/*.test.mjs).

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const NAMES = ["order_write", "read_aloud"];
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
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".js") && x !== "slide.js" && x !== "summary.js").sort()) run(path.join(dir, f));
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
function hold(btn, ms) {
  (btn.listeners.pointerdown || []).forEach((f) => f({ preventDefault() {} }));
  S.__now += ms;
  (btn.listeners.pointerup || []).forEach((f) => f({}));
}
const ctxOf = (lang) => S.SLK.kit.ctx({ lang, digits: "western" });

// ------------------------------------------------------------------ order_write

const EVENTS = ["one", "two", "three", "four"];
const OW = { id: "ow9", skill: "S1", type: "order_write", events: EVENTS, write: "I write a paragraph about it.", model: "One, then two." };

test("order_write: the mixed order is never the right one and is the same for a seed; 2 points; refusals", () => {
  for (const seed of ["a", "b", "c", "d", "e", "f"]) {
    const v = S.SLK.kit.variant(OW, seed);
    assert.notDeepEqual(plain(v.order), EVENTS, "never already in order");
    assert.deepEqual(plain(v.order.slice().sort()), EVENTS.slice().sort());
    assert.deepEqual(plain(S.SLK.kit.variant(OW, seed).order), plain(v.order));
  }
  assert.equal(C("order_write").paper.points(S.SLK.kit.variant(OW, "a")), 2);
  assert.match(S.SLK.kit.variant(Object.assign({}, OW, { events: ["x", "y", "x"] }), "a").problem, /each event once/);
  assert.match(S.SLK.kit.variant(Object.assign({}, OW, { events: ["x", "x"] }), "a").problem, /at least 2/);
  assert.equal(S.SLK.kit.check(Object.assign({}, OW, { events: ["x", "x"] }), "items[0]").length, 1, "the app's loader refuses it");
  assert.throws(() => mount(S, "order_write", Object.assign({}, OW, { events: ["x", "x"] }), "a"), /at least 2/);
});

test("order_write: the sheet prints the mixed events, the instruction and the lines; the key the order and the model", () => {
  const v = S.SLK.kit.variant(Object.assign({}, OW, { lines: 6, timeline: true }), "a");
  const ctx = ctxOf("en");
  const html = C("order_write").paper.render(v, ctx), key = C("order_write").paper.key(v, ctx);
  assert.equal((html.match(/ow-wl/g) || []).length, 6);
  assert.equal((html.match(/ow-slot/g) || []).length, 4);
  assert.ok(html.indexOf(v.order[0]) < html.indexOf(v.order[1]), "the events in the mixed order");
  EVENTS.forEach((e, i) => { if (i) assert.ok(key.indexOf(EVENTS[i - 1]) < key.indexOf(e), "the key in the right order"); });
  assert.ok(key.includes("One, then two."));
  const noModel = C("order_write").paper.key(S.SLK.kit.variant(Object.assign({}, OW, { model: undefined }), "a"), ctx);
  assert.ok(noModel.includes(C("order_write").text(ctx).hint));
});

test("order_write: play reports once, order + paragraph out of 2, the paragraph judged by the adult after a hold", () => {
  const { host, reports, v } = mount(S, "order_write", OW, "a", { lang: "en" });
  const cards = host.byClass("ow-card"), check = host.byClass("ow-check")[0];
  assert.equal(check.disabled, true);
  // tap them in the right order
  EVENTS.forEach((e) => cards.find((b) => b.textContent === e).click());
  assert.equal(check.disabled, false);
  assert.equal(host.byClass("ow-part2")[0].hidden, true);
  check.click();
  assert.equal(host.byClass("ow-part2")[0].hidden, false);
  assert.equal(reports.length, 0, "nothing reported before the paragraph");
  host.byClass("ow-done-btn")[0].click();
  const yes = host.byClass("ow-yes")[0];
  yes.click();
  assert.equal(reports.length, 0, "the verdict waits for the adult's hold");
  hold(host.byClass("ow-gate")[0], 900);
  yes.click(); yes.click();
  assert.equal(reports.length, 1);
  assert.deepEqual([reports[0].score, reports[0].max, reports[0].correct, reports[0].response, reports[0].by], [2, 2, true, "produced", "parent_tap"]);
  assert.deepEqual(reports[0].detail.given, EVENTS);
  // a wrong order, the paragraph right: 1 of 2
  const m = mount(S, "order_write", OW, "a", { lang: "ar" });
  m.v.order.forEach((e) => m.host.byClass("ow-card").find((b) => b.textContent === e).click());
  m.host.byClass("ow-check")[0].click();
  assert.ok(m.host.byClass("ow-fix").length > 0, "the right event is shown where it was wrong");
  m.host.byClass("ow-done-btn")[0].click();
  hold(m.host.byClass("ow-gate")[0], 900);
  m.host.byClass("ow-no")[0].click();
  assert.deepEqual([m.reports[0].score, m.reports[0].max, m.reports[0].correct], [0, 2, false]);
});

// ------------------------------------------------------------------ read_aloud oral questions

const TEXT = Array.from({ length: 30 }, (_, i) => "w" + i).join(" ");
const RA = { id: "r7", skill: "S1", type: "read_aloud", text: TEXT,
  questions: { "Who is it?": "a cat", "Where is it?": "at home" } };

test("read_aloud: oral questions add a point each on the sheet, listed for the adult and answered in the key", () => {
  const R = C("read_aloud"), ctx = ctxOf("fr");
  const v = S.SLK.kit.variant(RA, "q");
  assert.equal(R.paper.points(v), 3);
  assert.equal(R.paper.points(S.SLK.kit.variant({ id: "r1", skill: "S1", type: "read_aloud", text: TEXT }, "q")), 1);
  const html = R.paper.render(v, ctx), key = R.paper.key(v, ctx);
  assert.ok(html.includes("Who is it?") && !html.includes("a cat"), "the sheet asks, never answers");
  assert.ok(key.includes("a cat") && key.includes("at home"));
  assert.ok(html.includes(R.text(ctx).oral));
  const six = {};
  for (let i = 0; i < 6; i++) six["q" + i] = "a" + i;
  assert.match(S.SLK.kit.variant(Object.assign({}, RA, { questions: six }), "q").problem, /5 oral questions/);
  assert.match(S.SLK.kit.variant(Object.assign({}, RA, { questions: { ["x".repeat(161)]: "a" } }), "q").problem, /160/);
  const r = S.SLK.lesson.load({ slk: 1, kind: "lesson", id: "a/b/c/d", version: "1.0.0", title: "t", skills: [{ id: "S1", name: "s" }],
    items: [Object.assign({}, RA, { questions: { "q": "" } })] }, S.SLK.specs);
  assert.equal(r.rejected.length, 1, "an empty expected answer is refused by the schema");
});

test("read_aloud: after the saved reading the adult judges each oral question; one report counts reading 1 + each question", () => {
  const { host, reports } = mount(S, "read_aloud", RA, "q", { lang: "en" });
  const go = host.byClass("rda-go")[0];
  go.click(); S.__now += 30000; go.click();
  hold(host.byClass("rda-save")[0], 900);
  assert.equal(reports.length, 0, "the questions come first");
  const orals = host.byClass("rda-orals")[0];
  assert.equal(orals.hidden, false);
  assert.ok(host.byClass("rda-oqtext")[0].textContent.includes("Who is it?"));
  assert.ok(host.byClass("rda-oqa")[0].textContent.includes("a cat"));
  host.byClass("rda-qyes")[0].click();
  assert.ok(host.byClass("rda-oqtext")[0].textContent.includes("Where is it?"));
  host.byClass("rda-qno")[0].click();
  assert.equal(reports.length, 1);
  const r = reports[0];
  assert.deepEqual([r.score, r.max, r.correct, r.by, r.support, r.response], [2, 3, false, "parent_tap", "oral_only", "produced"]);
  assert.deepEqual(r.detail.questions, ["right", "not_yet"]);
  assert.deepEqual(r.detail.reading, { correct: true, score: 30, max: 30 });
  assert.equal(r.detail.wcpm, 60);
  host.byClass("rda-qyes")[0].click();
  assert.equal(reports.length, 1, "one report only");
});
