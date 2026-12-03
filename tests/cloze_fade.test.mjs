// Study Loop Kit — cloze fading word box (plan v2 §6). Imported by tests/run.mjs.
// What it pins: the stage comes from the child's own answers (SLK.kit.variant's env), replayed per item (right alone
// -> one stage on, right typed -> typed only, wrong alone -> one back, help -> nothing), from the skill when the item
// was never answered alone; fade:false and env.stage; without env nothing changes (old items and goldens); the
// paper sheet prints the same stage and keeps its response for the marks; the play view mixes tiles and typed boxes
// and reports "selected" while a tile is left, "produced" when every blank is typed.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

function load() {
  const ctx = vm.createContext({ console });
  const run = (f) => vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
  ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js"].forEach((f) => run(path.join(ROOT, "app", "core", f)));
  vm.runInContext("SLK.components = {}; SLK.specs = {};", ctx);
  const dir = path.join(ROOT, "components", "cloze");
  ctx.__s = JSON.parse(fs.readFileSync(path.join(dir, "component.json"), "utf8"));
  vm.runInContext("SLK.specs.cloze = __s;", ctx);
  fs.readdirSync(dir).filter((f) => f.endsWith(".js")).sort().forEach((f) => run(path.join(dir, f)));
  ["i18n.js", "paper.js"].forEach((f) => run(path.join(ROOT, "app", "ui", f)));
  return ctx.SLK;
}
const S = load();
const C = S.components.cloze;
const LESSON = { id: "xx/1/test/u1", lang: "ar", dir: "rtl", items: [] };
const ITEM = { id: "c1", skill: "S1", type: "cloze", text: "الزَّمانُ: {الماضي} ثُمَّ {الحاضِر} ثُمَّ {المُسْتَقْبَل} وَ{الأَمْس}.", bank: ["غَدًا", "اليَوْم"] };
let n = 0;
// each new event is one minute after the one before
const ev = (o) => Object.assign({ id: "e-" + (n++), t: new Date(Date.UTC(2026, 10, 1, 10, n)).toISOString(), lesson: LESSON.id, skill: "S1", item: "c1#ab12",
  component: "cloze", score: 4, max: 4, support: "none", response: "selected", where: "app", by: "auto", status: "final" }, o);
const env = (events, more) => Object.assign({ lesson: LESSON, events }, more || {});
const draw = (events, more, item) => plain(S.kit.variant(item || ITEM, "k7f2", events === null ? undefined : env(events, more)));
const typed = (v) => v.parts.filter((p) => p.blank && p.hide && p.typed).length;

test("cloze fade: without env the variant is the old one (no stage, no response)", () => {
  const v = draw(null);
  assert.equal(v.stage, undefined);
  assert.equal(v.response, undefined);
  assert.equal(typed(v), 0);
  assert.equal(v.tiles.length, 6);
});

test("cloze fade: no answers yet = stage 0, the same tiles in the same order as without env", () => {
  const a = draw(null), b = draw([]);
  assert.equal(b.stage, 0);
  assert.equal(b.response, "selected");
  assert.deepEqual(b.tiles, a.tiles);
  assert.deepEqual(b.parts, a.parts);
});

test("cloze fade: one right alone answer = stage 1 (half typed, every wrong tile kept), two = typed only", () => {
  n = 0;
  const one = draw([ev({})]);
  assert.equal(one.stage, 1);
  assert.equal(typed(one), 2, "4 blanks: 2 typed");
  assert.equal(one.response, "selected");
  // 2 answer tiles left + both wrong ones (F20: the tiles left are never a free answer)
  assert.equal(one.tiles.length, 4);
  const left = one.parts.filter((p) => p.blank && p.hide && !p.typed).map((p) => p.blank[0]);
  left.forEach((w) => assert.ok(one.tiles.includes(w), "the tapped blanks keep their tile"));
  one.parts.filter((p) => p.typed).forEach((p) => assert.ok(!one.tiles.includes(p.blank[0]), "a typed blank has no tile"));
  const two = draw([ev({}), ev({})]);
  assert.equal(two.stage, 2);
  assert.equal(two.tiles, undefined);
  assert.equal(two.response, "produced");
  assert.equal(typed(two), 0, "no tiles at all: the plain typed view");
});

test("cloze fade: a right typed answer goes straight to typed; a wrong alone answer steps back; help changes nothing", () => {
  assert.equal(draw([ev({ response: "produced" })]).stage, 2);
  assert.equal(draw([ev({ response: "produced" }), ev({ score: 1, response: "produced" })]).stage, 1);
  assert.equal(draw([ev({}), ev({ score: 0 })]).stage, 0);
  assert.equal(draw([ev({}), ev({ support: "read_aloud" }), ev({ support: "hint", score: 0 })]).stage, 1);
  // 3 of 4 right is right (score/max >= 0.75, contract §5)
  assert.equal(draw([ev({ score: 3 })]).stage, 1);
});

test("cloze fade: corrections, other lessons, waiting marks and other items", () => {
  const first = ev({ t: "2026-11-01T10:00:00Z" });
  const wrong = ev({ t: "2026-11-02T10:00:00Z", score: 0 });
  const fix = ev({ t: "2026-11-02T10:01:00Z", id: "e-fix", replaces: wrong.id, by: "parent_override" });
  assert.equal(draw([first, wrong]).stage, 0);
  assert.equal(draw([first, wrong, fix]).stage, 2, "the correction hides the wrong answer and counts as right");
  assert.equal(draw([ev({ lesson: "xx/1/test/other" })]).stage, 0, "another lesson's answers do not count");
  assert.equal(draw([ev({ status: "waiting" })]).stage, 0, "a photographed sheet not marked yet does not count");
  // order is by time, not by position in the list
  assert.equal(draw([ev({ t: "2026-11-09T10:00:00Z", score: 0 }), ev({ t: "2026-11-01T10:00:00Z", response: "produced" })]).stage, 1);
});

test("cloze fade: an item never answered alone starts from its skill's last alone answer", () => {
  assert.equal(draw([ev({ item: "b3#zz11", component: "choice" })]).stage, 1);
  assert.equal(draw([ev({ item: "b3#zz11", component: "choice", score: 0 })]).stage, 0);
  assert.equal(draw([ev({ item: "b3#zz11", skill: "S2" })]).stage, 0, "another skill does not count");
});

test("cloze fade: fade:false keeps every tile; env.stage forces a stage; a typed item stays typed", () => {
  const keep = draw([ev({}), ev({})], null, Object.assign({}, ITEM, { fade: false }));
  assert.equal(keep.stage, 0);
  assert.equal(keep.tiles.length, 6);
  assert.equal(draw([], { stage: 2 }).response, "produced");
  assert.equal(draw([ev({}), ev({})], { stage: 0 }).tiles.length, 6);
  const plainItem = { id: "c2", skill: "S1", type: "cloze", text: "{أ} و {ب}" };
  const v = draw([], null, plainItem);
  assert.equal(v.response, "produced");
  assert.equal(v.tiles, undefined);
});

test("cloze fade: one blank with a bank keeps its tile and the wrong ones at stage 1, typed at stage 2", () => {
  const one = { id: "c3", skill: "S1", type: "cloze", text: "الماضي هُوَ {الأَمْس}.", bank: ["الغَد", "اليَوْم"] };
  const s1 = draw([ev({ item: "c3#x" })], null, one);
  assert.equal(s1.stage, 1);
  assert.equal(s1.tiles.length, 3);
  assert.ok(s1.tiles.includes("الأَمْس"));
  // FR, two blanks and one wrong word: the blank still tapped has its tile and the wrong one, never its tile alone
  const fr = { id: "c5", skill: "S1", type: "cloze", text: "Le chat {dort} sur le {lit}.", bank: ["mange"] };
  const f1 = draw([ev({ item: "c5#x" })], null, fr);
  assert.equal(f1.tiles.length, 2);
  assert.ok(f1.tiles.includes("mange"));
  assert.equal(draw([ev({ item: "c3#x" }), ev({ item: "c3#x" })], null, one).tiles, undefined);
});

test("cloze fade: the same blank word twice keeps one tile per blank still tapped", () => {
  const twice = { id: "c4", skill: "S1", type: "cloze", text: "{ثُمَّ} أ {ثُمَّ} ب {ج} د {هـ}", bank: true };
  const v = draw([ev({ item: "c4#x" })], null, twice);
  const tapped = v.parts.filter((p) => p.blank && p.hide && !p.typed).map((p) => p.blank[0]).sort();
  assert.deepEqual(v.tiles.slice().sort(), tapped);
});

test("cloze fade: paper prints the stage (mixed instruction, smaller box) and the sheet record keeps the response", () => {
  n = 0;
  const ctx = S.kit.ctx({ lang: "ar", dir: "rtl" });
  const v = S.kit.variant(ITEM, "k7f2", env([ev({})]));
  const html = C.paper.render(v, ctx);
  assert.ok(html.includes("بَعْضُ الكَلِماتِ في الصُّنْدوق"), html);
  assert.equal((html.match(/class="cz-bw"/g) || []).length, 4);
  assert.equal((html.match(/class="cz-line/g) || []).length, 4, "every hidden blank is a line to write on");
  assert.equal(C.paper.points(v), 4);
  const rec = S.paper.record([{ lesson: LESSON.id }], [v], { recipe: "review" });
  assert.equal(rec.items[0].response, "selected");
  const typedOnly = S.kit.variant(ITEM, "k7f2", env([ev({}), ev({})]));
  assert.equal(S.paper.record([{}], [typedOnly], {}).items[0].response, "produced");
  assert.ok(!C.paper.render(typedOnly, ctx).includes("cz-bank"));
  // an old variant (no env) leaves the record as before: the store falls back to the component's answer kind
  assert.equal(S.paper.record([{}], [S.kit.variant(ITEM, "k7f2")], {}).items[0].response, undefined);
  // the key is the same at every stage (the marking card re-draws without the history)
  assert.equal(C.paper.key(v, ctx), C.paper.key(S.kit.variant(ITEM, "k7f2"), ctx));
});

// ------------------------------------------------------------------ play, with a tiny DOM stub

class El {
  constructor(tag, doc) {
    this.tagName = tag.toUpperCase(); this.ownerDocument = doc; this.children = []; this.attrs = {}; this.on = {};
    this._t = ""; this.className = ""; this.hidden = false; this.disabled = false; this.readOnly = false; this.value = "";
    const self = this;
    this.classList = {
      has: (c) => self.className.split(/\s+/).includes(c),
      add: (...cs) => cs.forEach((c) => { if (!self.classList.has(c)) self.className = (self.className + " " + c).trim(); }),
      remove: (...cs) => cs.forEach((c) => { self.className = self.className.split(/\s+/).filter((x) => x && x !== c).join(" "); }),
      toggle: (c, f) => { const want = f === undefined ? !self.classList.has(c) : !!f; if (want) self.classList.add(c); else self.classList.remove(c); return want; },
      contains: (c) => self.classList.has(c)
    };
  }
  get parentNode() { return this.parent || null; }
  get nextSibling() { const p = this.parent; if (!p) return null; return p.children[p.children.indexOf(this) + 1] || null; }
  appendChild(c) { if (c.parent) c.parent.removeChild(c); c.parent = this; this.children.push(c); return c; }
  insertBefore(c, ref) { if (c.parent) c.parent.removeChild(c); c.parent = this; const i = ref ? this.children.indexOf(ref) : -1; this.children.splice(i < 0 ? this.children.length : i, 0, c); return c; }
  removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parent = null; return c; }
  set textContent(v) { this.children = []; this._t = String(v); }
  get textContent() { return this._t + this.children.map((c) => c.textContent).join(""); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  addEventListener(t, f) { (this.on[t] = this.on[t] || []).push(f); }
  fire(t, e) { (this.on[t] || []).forEach((f) => f(e || { key: "", preventDefault() {} })); }
  click() { this.fire("click"); }
  focus() {}
  all(pred) { const out = []; const walk = (x) => x.children.forEach((c) => { if (pred(c)) out.push(c); walk(c); }); walk(this); return out; }
  cls(c) { return this.all((x) => x.classList.has(c)); }
}
export function mount(comp, v, ctx) {
  const doc = { createElement: (t) => new El(t, doc) };
  const host = new El("div", doc), got = [];
  comp.play.mount(host, v, Object.assign({ t: (k) => k }, ctx), (r) => got.push(r));
  return { host, got };
}

test("cloze fade: play mixes tiles and typed boxes; tiles go only to the tapped blanks; response selected", () => {
  n = 0;
  const v = S.kit.variant(ITEM, "k7f2", env([ev({})]));
  const { host, got } = mount(C, v, { lang: "ar", dir: "rtl", digits: "western" });
  const slots = host.cls("cz-slot"), inputs = host.cls("cz-in"), tiles = host.cls("cz-tile");
  assert.equal(slots.length, 2);
  assert.equal(inputs.length, 2);
  assert.equal(tiles.length, 4);
  assert.ok(host.textContent.includes("بَعْضُ الكَلِماتِ في الصُّنْدوق"));
  const hidden = v.parts.filter((p) => p.blank && p.hide);
  // tap the right tile for each tapped blank, in order; type the right word in each box
  const want = hidden.filter((p) => !p.typed).map((p) => p.blank[0]);
  want.forEach((w) => tiles.find((t) => t.textContent === w).click());
  const check = host.cls("cz-check")[0];
  assert.equal(check.disabled, false, "every tapped blank is filled; typed boxes may still be empty");
  hidden.filter((p) => p.typed).forEach((p, k) => { inputs[k].value = p.blank[0]; inputs[k].fire("input"); });
  check.click();
  assert.equal(got.length, 1);
  assert.equal(got[0].correct, true);
  assert.equal(got[0].score, 4);
  assert.equal(got[0].response, "selected");
  assert.equal(got[0].detail.stage, 1);
  assert.deepEqual(got[0].detail.blanks.map((b) => b.typed), hidden.map((p) => !!p.typed));
});

test("cloze fade: a typed box one letter off gets one more try; a wrong tile never does", () => {
  n = 0;
  const v = S.kit.variant(ITEM, "k7f2", env([ev({})]));
  const { host, got } = mount(C, v, { lang: "ar", dir: "rtl" });
  const hidden = v.parts.filter((p) => p.blank && p.hide);
  const tiles = host.cls("cz-tile");
  hidden.filter((p) => !p.typed).forEach(() => tiles.find((t) => !t.disabled).click());
  const inputs = host.cls("cz-in");
  hidden.filter((p) => p.typed).forEach((p, k) => { inputs[k].value = k === 0 ? p.blank[0].slice(0, -1) + "ك" : p.blank[0]; inputs[k].fire("input"); });
  host.cls("cz-check")[0].click();
  assert.equal(got.length, 0, "near: nothing reported yet");
  host.cls("cz-check")[0].click();
  assert.equal(got.length, 1);
  assert.equal(got[0].detail.tries, 2);
});

test("cloze fade: at stage 2 the play view is the typed one and reports produced", () => {
  n = 0;
  const v = S.kit.variant(ITEM, "k7f2", env([ev({}), ev({})]));
  const { host, got } = mount(C, v, { lang: "fr", dir: "ltr" });
  assert.equal(host.cls("cz-tile").length, 0);
  const inputs = host.cls("cz-in");
  assert.equal(inputs.length, 4);
  v.parts.filter((p) => p.blank && p.hide).forEach((p, k) => { inputs[k].value = p.blank[0]; inputs[k].fire("input"); });
  host.cls("cz-check")[0].click();
  assert.equal(got[0].response, "produced");
  assert.equal(got[0].correct, true);
});
