// Study Loop Kit — behaviour of the word_order, transform and compare components (contract §4, §7), with a tiny DOM
// stub. Imported by tests/run.mjs. What it pins:
//   transform: ة ≠ ه and ى ≠ ي count by default (the rule is the point), hamza forms only with strict: true,
//     strict: false forgives them all; a kept-letter slip is "near" (one more try), then wrong; a base that is
//     already its result is refused.
//   word_order: the mixed tiles are never in a right order; any listed order is right; the first place takes the
//     capital back in French/English; response "produced" only with 4+ tiles per sentence.
//   compare: tiles placed in the right cells score every cell; typed cells use the forgiving comparison.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const plain = (v) => JSON.parse(JSON.stringify(v));

class El {
  constructor(tag, doc) {
    this.tagName = String(tag).toUpperCase(); this.ownerDocument = doc; this.children = []; this.attrs = {};
    this.listeners = {}; this._text = ""; this.hidden = false; this.disabled = false; this.readOnly = false;
    this.className = ""; this.value = ""; this.parentNode = null;
    const self = this;
    this.classList = {
      add: (...c) => c.forEach((x) => { if (!self.classList.contains(x)) self.className = (self.className + " " + x).trim(); }),
      remove: (...c) => c.forEach((x) => { self.className = self.className.split(" ").filter((y) => y && y !== x).join(" "); }),
      toggle: (x, on) => { if (on === undefined) on = !self.classList.contains(x); if (on) self.classList.add(x); else self.classList.remove(x); return on; },
      contains: (x) => self.className.split(" ").includes(x)
    };
  }
  get firstChild() { return this.children[0] || null; }
  appendChild(c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); return c; }
  insertBefore(c, ref) {
    if (c.parentNode) c.parentNode.removeChild(c);
    c.parentNode = this; const i = ref ? this.children.indexOf(ref) : -1;
    this.children.splice(i < 0 ? this.children.length : i, 0, c); return c;
  }
  removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; }
  set textContent(v) { this.children = []; this._text = String(v); }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(""); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  fire(t, e) { (this.listeners[t] || []).forEach((f) => f(Object.assign({ preventDefault() {} }, e || {}))); }
  click() { this.fire("click"); }
  write(s) { this.value = s; this.fire("input"); }
  focus() {}
  all(pred) { const out = []; const walk = (n) => n.children.forEach((c) => { if (pred(c)) out.push(c); walk(c); }); walk(this); return out; }
  byClass(cls) { return this.all((c) => c.classList && c.classList.contains(cls)); }
}

function load() {
  const ctx = vm.createContext({ console });
  const core = ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js"].map((f) => path.join(ROOT, "app", "core", f));
  for (const f of core.concat([path.join(ROOT, "app", "ui", "i18n.js")])) vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
  for (const c of ["word_order", "transform", "compare"]) {
    const dir = path.join(ROOT, "components", c);
    ctx.__spec = JSON.parse(fs.readFileSync(path.join(dir, "component.json"), "utf8"));
    vm.runInContext(`SLK.specs[${JSON.stringify(c)}] = __spec;`, ctx);
    for (const f of ["sample.js", "paper.js", "play.js"]) vm.runInContext(fs.readFileSync(path.join(dir, f), "utf8"), ctx, { filename: f });
  }
  return ctx.SLK;
}

const S = load();
const CTX = (o = {}) => S.kit.ctx(Object.assign({ lang: "ar", dir: "rtl", digits: "western" }, o));

function mount(item, seed, ctxOpts) {
  const doc = { createElement: (t) => new El(t, doc), createTextNode: (s) => { const n = new El("#text", doc); n.textContent = s; return n; } };
  const host = new El("div", doc), reports = [];
  const v = S.kit.variant(item, seed || "t001");
  S.components[item.type].play.mount(host, v, CTX(ctxOpts), (r) => reports.push(plain(r)));
  return { host, v, reports, check: host.byClass(item.type === "word_order" ? "wor-check" : item.type === "transform" ? "trf-check" : "cmp-check")[0] };
}

// ------------------------------------------------------------------ transform

const TR = S.components.transform;
const fem = { id: "t1", skill: "S1", type: "transform", from: "المُذَكَّر", to: "المُؤَنَّث", show: 4,
  pairs: [["مُعَلِّم", "مُعَلِّمَة"], ["تِلْميذ", "تِلْميذَة"], ["طَبيب", "طَبيبَة"], ["مُسْتَشْفى", "{مُسْتَشْفَيان|مُسْتَشْفَيَيْن}"]] };

test("transform: ة ≠ ه and ى ≠ ي by default; vowel marks and hamza forms are forgiven", () => {
  const v = { strict: undefined };
  assert.equal(TR.match("معلمة", ["مُعَلِّمَة"], v), "exact");
  assert.equal(TR.match("مُعَلِّمَةٌ", ["مُعَلِّمَة"], v), "exact");
  assert.equal(TR.match("معلمه", ["مُعَلِّمَة"], v), "near", "ه for ة: right once folded, so one more look");
  assert.equal(TR.match("قطه", ["قِطَّة"], v), "near", "short words too");
  assert.equal(TR.match("مستشفيان", ["مُسْتَشْفَيان"], v), "exact");
  assert.equal(TR.match("على", ["علي"], v), "near", "ى for ي");
  assert.equal(TR.match("يقرا", ["يَقْرَأُ"], v), "exact", "hamza forgiven by default");
  assert.equal(TR.match("كاتب", ["مُعَلِّمَة"], v), "wrong");
});

test("transform: an ordinary one-letter typo in a short word with ة is near, as in cloze; ه for ة never becomes right (F8, O17)", () => {
  const m = (g, a, v) => TR.match(g, S.compare.alternatives(a), v, { lang: "ar" });
  assert.equal(m("نَمْبَة", "نَمْلَة", {}), "near");
  assert.equal(m("نَمْبَه", "نَمْلَة", {}), "wrong", "a typo and ه for ة: two slips");
  assert.equal(m("مُعَلِّمَه", "مُعَلِّمَة", {}), "near");
  assert.equal(TR.letterSlip("مُعَلِّمَه", ["مُعَلِّمَة"], {}, { lang: "ar" }), true);
  assert.equal(TR.letterSlip("نَمْبَة", ["نَمْلَة"], {}, { lang: "ar" }), false);
  assert.equal(m("سال", "سَأَلَ", { strict: true }), "near");
});

test("transform: strict: true keeps hamza forms; strict: false forgives ة/ه, hamza and French accents", () => {
  assert.equal(TR.match("يقرا", ["يَقْرَأُ"], { strict: true }), "near");
  assert.equal(TR.match("يقرأ", ["يَقْرَأُ"], { strict: true }), "exact");
  assert.equal(TR.match("يسال", ["يَسْأَلُ"], { strict: true }), "near");
  assert.equal(TR.match("معلمه", ["مُعَلِّمَة"], { strict: false }), "exact");
  assert.equal(TR.match("mange", ["mangé"], {}), "near", "French accents count by default");
  assert.equal(TR.match("mange", ["mangé"], { strict: false }), "exact");
  assert.equal(TR.match("Je mange.", ["je mange."], {}), "exact", "capitals are forgiven");
});

test("transform play: ه for ة gets one more try, then is wrong; the right letters are right", () => {
  const m = mount(fem, "aa11");
  const rows = m.v.rows;
  const inputs = m.host.all((c) => c.tagName === "INPUT");
  assert.equal(inputs.length, 4);
  rows.forEach((r, k) => inputs[k].write(r.alts[0].replace(/ة/g, "ه")));
  m.check.click();
  assert.equal(m.reports.length, 0, "first check with a near answer: nothing reported");
  assert.ok(m.host.byClass("trf-near").length >= 3);
  m.check.click();
  assert.equal(m.reports.length, 1);
  const r = m.reports[0];
  assert.equal(r.response, "produced");
  assert.equal(r.max, 4);
  const withTa = rows.filter((x) => x.alts[0].includes("ة")).length;
  assert.equal(r.score, 4 - withTa, "only the rows without ة are right");
  assert.equal(r.correct, false);
  // a second mount: the right letters
  const m2 = mount(fem, "aa11");
  m2.host.all((c) => c.tagName === "INPUT").forEach((inp, k) => inp.write(m2.v.rows[k].alts[0]));
  m2.check.click();
  assert.deepEqual([m2.reports[0].score, m2.reports[0].correct], [4, true]);
});

test("transform: a base that is already its result (vowel marks aside) is refused; ة vs ه is a real change", () => {
  const bad = Object.assign({}, fem, { pairs: [["كِتاب", "كِتابٌ"], ["قَلَم", "أَقْلام"]] });
  assert.match(S.kit.variant(bad, "x").problem, /already its own result/);
  const ok = Object.assign({}, fem, { pairs: [["غُرْفَه", "غُرْفَة"], ["قَلَم", "أَقْلام"]] });
  assert.equal(S.kit.variant(ok, "x").problem, undefined);
  const r = S.lesson.load({ slk: 1, kind: "lesson", id: "xx/1/t/u", version: "1.0.0", title: "t", lang: "ar", dir: "rtl",
    skills: [{ id: "S1", name: "s" }], items: [bad] }, S.specs, { check: S.kit.check });
  assert.equal(r.rejected.length, 1);
});

// ------------------------------------------------------------------ word_order

const WO = S.components.word_order;

test("word_order: tiles are never in a right order; ' / ' keeps words together; end mark apart", () => {
  const item = { id: "w1", skill: "S1", type: "word_order", show: 1, sentences: ["Le petit chat / dort / sur le lit."] };
  for (const seed of ["a", "b", "c", "d", "e", "f", "g", "h"]) {
    const l = S.kit.variant(item, seed).lines[0];
    assert.deepEqual(plain(l.tiles).sort(), ["dort", "le petit chat", "sur le lit"]);
    assert.equal(l.end, ".");
    assert.equal(l.cap, true);
    assert.equal(WO.right(l, l.tiles), false);
    assert.equal(l.sentence, "Le petit chat dort sur le lit.");
  }
});

test("word_order: problems for short, long and mismatched sentences", () => {
  const one = (s) => S.kit.variant({ id: "w", skill: "S1", type: "word_order", sentences: [s] }, "z").problem || "";
  assert.match(one("الشَّمْسُ ساطِعَةٌ."), /fewer than 3/);
  assert.match(one("a b c d e f g h i j k l m."), /more than 12/);
  assert.match(one("ذَهَبَ الوَلَدُ إِلى السّوقِ. | ذَهَبَ الأَبُ إِلى السّوقِ."), /same words/);
  assert.match(one("le le le."), /every order/);
  assert.equal(one("ذَهَبَ الوَلَدُ إِلى السّوقِ. | الوَلَدُ ذَهَبَ إِلى السّوقِ."), "");
});

test("word_order play (Arabic): any listed order is right, vowel marks forgiven; 4+ tiles = produced", () => {
  const item = { id: "w2", skill: "S1", type: "word_order", sentences: ["ذَهَبَ الوَلَدُ إِلى السّوقِ. | الوَلَدُ ذَهَبَ إِلى السّوقِ."] };
  const m = mount(item, "k7f2");
  const l = m.v.lines[0];
  assert.equal(l.dir, "rtl");
  const want = ["الوَلَدُ", "ذَهَبَ", "إِلى", "السّوقِ"];
  assert.equal(m.check.disabled, true);
  const tray = m.host.byClass("wor-tray")[0].children;
  want.forEach((w) => tray[l.tiles.indexOf(w)].click());
  assert.equal(m.check.disabled, false);
  m.check.click();
  assert.deepEqual([m.reports[0].correct, m.reports[0].response], [true, "produced"]);
});

test("word_order play (French): the first place takes the capital; a wrong order shows the sentence", () => {
  const item = { id: "w3", skill: "S1", type: "word_order", sentences: ["Le chat dort."] };
  const m = mount(item, "q1", { lang: "fr", dir: "ltr" });
  const l = m.v.lines[0];
  assert.ok(l.tiles.includes("le"), "the capital is taken off its tile");
  const tray = m.host.byClass("wor-tray")[0].children;
  ["dort", "le", "chat"].forEach((w) => tray[l.tiles.indexOf(w)].click());
  const ans = m.host.byClass("wor-ans")[0];
  assert.equal(ans.children[0].textContent, "Dort");
  // take "Dort" back: the next word moves to the first place and takes the capital
  ans.children[0].click();
  assert.equal(m.host.byClass("wor-ans")[0].children[0].textContent, "Le");
  m.host.byClass("wor-ans")[0].children[1].click(); // "chat" back too: "Le"
  ["dort", "chat"].forEach((w) => tray[l.tiles.indexOf(w)].click()); // "Le dort chat."
  m.check.click();
  assert.deepEqual([m.reports[0].correct, m.reports[0].response], [false, "selected"], "3 tiles: a guess is too easy to count as produced");
  assert.ok(m.host.byClass("wor-fix")[0].textContent.includes("Le chat dort."));
  // hide_capital: false keeps the capital on its tile
  assert.ok(S.kit.variant(Object.assign({}, item, { hide_capital: false }), "q1").lines[0].tiles.includes("Le"));
  assert.ok(S.kit.variant({ id: "w4", skill: "S1", type: "word_order", sentences: ["I like green apples."] }, "q").lines[0].tiles.includes("I"));
});

// ------------------------------------------------------------------ compare

test("compare play (tiles): every cell filled from the bank, scored cell by cell", () => {
  const item = JSON.parse(fs.readFileSync(path.join(ROOT, "components", "compare", "component.json"), "utf8")).example;
  const m = mount(item, "k7f2");
  const tiles = m.v.tiles, slots = m.host.byClass("cmp-slot"), bank = m.host.byClass("cmp-bank")[0].children;
  assert.equal(slots.length, m.v.table.length * 2);
  const used = new Set();
  m.v.table.forEach((r) => r.cells.forEach((c) => {
    const i = tiles.findIndex((t, k) => !used.has(k) && t === c[0]);
    used.add(i);
    bank[i].click();
  }));
  assert.equal(m.check.disabled, false);
  m.check.click();
  assert.deepEqual([m.reports[0].score, m.reports[0].max, m.reports[0].response], [8, 8, "selected"]);
});

test("compare: same answer in both columns is refused; typed cells forgive vowel marks", () => {
  const bad = { id: "k", skill: "S1", type: "compare", things: ["أ", "ب"], rows: [["x", "ريش", "رِيش"], ["y", "a", "b"]] };
  assert.match(S.kit.variant(bad, "z").problem, /same answer/);
  const item = { id: "k2", skill: "S1", type: "compare", typed: true, things: ["الثَّدْيِيّات", "الطُّيور"],
    rows: [["الغِطاء", "شَعْر", "ريش"], ["التَّكاثُر", "تَلِد", "تَبيض"]] };
  const m = mount(item, "k");
  assert.equal(m.v.tiles, undefined);
  const inputs = m.host.all((c) => c.tagName === "INPUT");
  m.v.table.forEach((r, i) => r.cells.forEach((c, j) => inputs[i * 2 + j].write(c[0].replace(/[ً-ْ]/g, ""))));
  m.check.click();
  assert.deepEqual([m.reports[0].score, m.reports[0].correct, m.reports[0].response], [4, true, "produced"]);
});
