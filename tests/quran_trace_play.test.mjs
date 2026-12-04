// Study Loop Kit — what the quran and trace_write play views report (with a tiny DOM stub, the same as
// tests/order_write_oral.test.mjs): the adult's verdict for a recitation and a writing, the typed words of "complete".
// Imported by tests/run.mjs (every tests/*.test.mjs).

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const plain = (v) => JSON.parse(JSON.stringify(v));

function load() {
  const ctx = vm.createContext({ console });
  const run = (f) => vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
  for (const f of ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js"]) run(path.join(ROOT, "app", "core", f));
  run(path.join(ROOT, "app", "components.js"));
  run(path.join(ROOT, "app", "ui", "i18n.js"));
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
  const ctx = S.SLK.kit.ctx({ lang: opts.lang || "ar", dir: opts.dir, digits: "western" });
  const reports = [];
  S.SLK.components[name].play.mount(host, v, ctx, (r) => reports.push(plain(r)));
  return { v, host, reports };
}

const S = load();
const btn = (host, text) => host.all((c) => c.tagName === "BUTTON" && c.textContent.indexOf(text) >= 0)[0];

test("quran play: recite hides the verses until the adult shows them, then one verdict (oral, by the adult)", () => {
  const { host, reports } = mount(S, "quran", { id: "q", skill: "S1", type: "quran", surah: 108 }, "p1");
  assert.equal(host.byClass("qr-v").length, 0, "the verses are hidden at first");
  btn(host, "أُظْهِرُ").click();
  assert.equal(host.byClass("qr-v").length, 3);
  btn(host, "صَحيح").click();
  btn(host, "لَيْسَ").click();
  assert.equal(reports.length, 1);
  assert.deepEqual([reports[0].score, reports[0].max, reports[0].support, reports[0].by], [1, 1, "oral_only", "parent_tap"]);
});

test("quran play: complete compares the typed words on their letters (no vowel marks needed)", () => {
  const { v, host, reports } = mount(S, "quran", { id: "q", skill: "S1", type: "quran", surah: 112, task: "complete", blanks: 2 }, "p2");
  const inputs = host.all((c) => c.tagName === "INPUT");
  assert.equal(inputs.length, 2);
  const words = S.SLK.components.quran.blanks(v);
  inputs[0].value = S.SLK.components.quran.skeleton(words[0]) ? words[0].replace(/[\u064b-\u0652\u0670]/g, "") : "";
  inputs[1].value = "خطأ";
  btn(host, "أَتَحَقَّقُ").click();
  assert.equal(reports.length, 1);
  assert.deepEqual([reports[0].score, reports[0].max, reports[0].correct], [1, 2, false]);
});

test("trace_write play: the model lines, the checklist, the adult's verdict once", () => {
  const { host, reports } = mount(S, "trace_write", { id: "w", skill: "S1", type: "trace_write", text: "سَطْرٌ أَوَّل\nسَطْرٌ ثانٍ" }, "p3", { lang: "ar", dir: "rtl" });
  assert.equal(host.byClass("tw-model").length, 2);
  const boxes = host.all((c) => c.tagName === "INPUT");
  assert.equal(boxes.length, 4, "the default checklist");
  boxes[0].checked = true;
  btn(host, "لَيْسَ").click();
  btn(host, "صَحيح").click();
  assert.equal(reports.length, 1);
  assert.deepEqual([reports[0].score, reports[0].support, reports[0].detail.ticked], [0, "unknown", 1]);
});
