// Study Loop Kit — play shell behaviour with a tiny DOM stub (contract §4, §5). Imported by tests/run.mjs.
// What it pins: the record keeps a component's by "parent_tap" / support "oral_only" (a spoken fact card judged by
// the adult is not an alone written answer), the help the shell saw wins over it, a lesson without an id still saves
// its answers, item pictures (media) are drawn or described, and an item that cannot be drawn is skipped.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const plain = (v) => JSON.parse(JSON.stringify(v));

class Node {
  constructor(tag, doc) {
    this.tagName = String(tag).toUpperCase(); this.ownerDocument = doc; this.children = []; this.attrs = {};
    this.listeners = {}; this.style = {}; this._text = ""; this.hidden = false; this.disabled = false; this.className = "";
  }
  appendChild(c) { if (c.parent) c.parent.removeChild(c); c.parent = this; this.children.push(c); return c; }
  insertBefore(c, ref) {
    if (c.parent) c.parent.removeChild(c);
    c.parent = this; const i = this.children.indexOf(ref);
    this.children.splice(i < 0 ? this.children.length : i, 0, c); return c;
  }
  removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parent = null; return c; }
  set textContent(v) { this.children = []; this._text = String(v); }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(""); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  click() { (this.listeners.click || []).forEach((f) => f({})); }
  focus() {}
  all(pred) { const out = []; const walk = (n) => n.children.forEach((c) => { if (pred(c)) out.push(c); walk(c); }); walk(this); return out; }
  querySelectorAll(sel) { return this.all((c) => c.tagName === sel.toUpperCase()); }
  byClass(cls) { return this.all((c) => (" " + c.className + " ").includes(" " + cls + " ")); }
}

function load(more) {
  const ctx = { console };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  const core = ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js"].concat(more || []).map((f) => path.join(ROOT, "app", "core", f));
  const ui = ["i18n.js", "play.js"].map((f) => path.join(ROOT, "app", "ui", f));
  for (const f of core.concat(ui)) vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
  return ctx.SLK;
}

function setup(lesson, variants, comp, opts, more) {
  const S = load(more);
  const doc = { createElement: (t) => new Node(t, doc) };
  const host = new Node("main", doc);
  const saved = [];
  S.components.fk = comp;
  const run = S.play.run(host, Object.assign({
    lesson, variants, g: null,
    sink: { add: (evs) => { saved.push(...evs); return Promise.resolve({ saved: evs.length }); } }
  }, opts || {}));
  return { S, host, run, saved };
}

const LESSON = { id: "xx/1/test/u1", lang: "ar", dir: "rtl", digits: "western", skills: [{ id: "S1", name: "s" }] };
const V = (id, extra) => Object.assign({ id: id + "#k7f2", item: id, type: "fk", skill: "S1" }, extra || {});

// a component that reports what the test asks, when the test says so
function reporter() {
  const box = { report: null };
  box.mount = (el, v, ctx, report) => { box.report = report; box.ctx = ctx; return { destroy() {} }; };
  return { comp: { play: { mount: (...a) => box.mount(...a) } }, box };
}

test("play shell: a fact card judged by the adult keeps by parent_tap and support oral_only (not alone)", () => {
  const { comp, box } = reporter();
  const { run, saved, host } = setup(LESSON, [V("f1")], comp);
  box.report({ correct: true, score: 1, max: 1, response: "produced", by: "parent_tap", support: "oral_only" });
  const ev = plain(run.results.records[0]);
  assert.equal(ev.by, "parent_tap");
  assert.equal(ev.support, "oral_only");
  assert.equal(ev.lesson, "xx/1/test/u1");
  assert.equal(saved.length, 1);
  assert.deepEqual([run.results.alone, run.results.help], [0, 1]);
  host.byClass("play-next")[0].click();
  assert.match(host.byClass("end-help")[0].textContent, /: 0 · .*: 1$/);
});

test("play shell: the help the shell saw wins; unknown by values become auto; hint from a component is ignored", () => {
  const { comp, box } = reporter();
  const { run, host } = setup(LESSON, [V("f1"), V("f2")], comp);
  host.byClass("help-read")[0].click(); // "An adult read it to me"
  box.report({ score: 1, max: 1, by: "parent_tap", support: "oral_only" });
  host.byClass("play-next")[0].click();
  box.report({ score: 0, max: 2, by: "assistant", support: "hint", response: "selected" });
  const evs = plain(run.results.records);
  assert.deepEqual(evs.map((e) => [e.support, e.by]), [["read_aloud", "parent_tap"], ["none", "auto"]]);
  // a second report for the same item is ignored (first attempt only)
  box.report({ score: 2, max: 2 });
  assert.equal(run.results.records.length, 2);
});

test("play shell: a lesson without an id still saves its answers under a stable stand-in id", () => {
  const { comp, box } = reporter();
  const { S, run, saved } = setup(Object.assign({}, LESSON, { id: undefined, title: "درس" }), [V("a")], comp);
  box.report({ correct: true, score: 1, max: 1, response: "selected" });
  assert.equal(run.results.problems.length, 0);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].lesson, S.kit.lessonKey({ title: "درس" }));
  assert.match(saved[0].lesson, /^local\/untitled\//);
});

test("play shell: item pictures are drawn through assetUrl, else described; never a lesson address as is", () => {
  const { comp } = reporter();
  const media = { image: "assets/map.png", alt: "خريطة ٣" };
  let a = setup(LESSON, [V("m", { media })], comp, { assetUrl: () => null });
  const fig = a.host.byClass("play-media-alt")[0];
  assert.ok(fig, "a description frame");
  assert.ok(fig.textContent.includes("خريطة 3") && fig.textContent.startsWith("صورَة"));
  assert.equal(a.host.querySelectorAll("img").length, 0);
  const asked = [];
  a = setup(LESSON, [V("m", { media })], comp, { assetUrl: (p) => { asked.push(p); return "data:image/png;base64,AAAA"; } });
  const img = a.host.querySelectorAll("img")[0];
  assert.deepEqual(asked, ["assets/map.png"]);
  assert.equal(img.src, "data:image/png;base64,AAAA");
  assert.equal(img.alt, "خريطة 3");
  // the component gets the same function as ctx.assetUrl
  const { comp: c2, box } = reporter();
  setup(LESSON, [V("n")], c2, { assetUrl: () => "x" });
  assert.equal(box.ctx.assetUrl("p"), "x");
});

test("play shell: an item whose component throws is skipped and listed; nothing is recorded for it", () => {
  const comp = { play: { mount: () => { throw new Error("choice z1#k7f2: the answer \"x\" is not one of the options"); } } };
  const { run, host, saved } = setup(LESSON, [V("z1")], comp);
  assert.equal(run.results.total, 0);
  assert.equal(run.results.problems.length, 1);
  assert.equal(saved.length, 0);
  assert.equal(host.byClass("play-skip").length, 1);
});

test("D1 play shell: a wrong answer keeps what the child answered in its note (the page for the assistant shows it)", () => {
  const { comp, box } = reporter();
  const { run, host } = setup(LESSON, [V("c1"), V("c2")], comp, {}, ["exchange.js"]);
  box.report({ score: 0, max: 1, response: "produced", detail: { blanks: [{ given: "الحاضر", expected: ["الماضي"], result: "wrong" }] } });
  host.byClass("play-next")[0].click();
  box.report({ score: 1, max: 1, response: "produced", detail: { blanks: [{ given: "الماضي", expected: ["الماضي"], result: "exact" }] } });
  const evs = plain(run.results.records);
  assert.equal(evs[0].note, "wrote «الحاضر» for «الماضي»");
  assert.equal(evs[1].note, undefined, "a right answer carries no note");
});
