// Study Loop Kit — the front page's "Copy" buttons (assets/home/home.js, button[data-copy]). Imported by tests/run.mjs.
// home.js runs in a vm with a small fake page: a click copies the named element's text, the button says
// data-done for two seconds, then its own label comes back, even after a second click while it said "copied".

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const { ROOT } = globalThis.SLK_TEST;

function fakePage() {
  const timers = [];
  let now = 0;
  const attrs = (init) => {
    const a = Object.assign({}, init);
    return {
      getAttribute: (k) => (k in a ? a[k] : null), setAttribute: (k, v) => { a[k] = String(v); },
      removeAttribute: (k) => { delete a[k]; }, hasAttribute: (k) => k in a,
    };
  };
  const handlers = [];
  const button = Object.assign(attrs({ "data-copy": "en-say", "data-done": "Copied ✓" }), {
    textContent: "Copy", addEventListener: (ev, f) => { if (ev === "click") handlers.push(f); },
  });
  const say = { textContent: "Make a lesson for my child\n   from the photos in inbox/" };
  const html = Object.assign(attrs({}), { lang: "", dir: "", classList: { add() {}, remove() {} } });
  const document = {
    readyState: "complete", documentElement: html, title: "",
    querySelector: () => null,
    querySelectorAll: (sel) => (sel === "button[data-copy]" ? [button] : []),
    getElementById: (id) => (id === "en-say" ? say : null),
    addEventListener() {},
  };
  const copied = [];
  const win = {
    document, location: { search: "?lang=en", hash: "" }, history: null,
    navigator: { languages: ["en"], clipboard: { writeText: (t) => { copied.push(t); return Promise.resolve(); } } },
    localStorage: null, addEventListener() {},
    setTimeout: (f, ms) => { timers.push({ f, at: now + (ms || 0) }); return timers.length; },
    clearTimeout: (id) => { if (timers[id - 1]) timers[id - 1].f = null; },
  };
  win.globalThis = win;
  const tick = (ms) => {
    now += ms;
    for (const t of timers) if (t.f && t.at <= now) { const f = t.f; t.f = null; f(); }
  };
  return { win, button, copied, click: () => handlers.forEach((f) => f()), tick };
}

test("home.js: the copy button copies the text and keeps its own label after two quick clicks", async () => {
  const p = fakePage();
  const src = fs.readFileSync(path.join(ROOT, "assets", "home", "home.js"), "utf8");
  vm.runInContext(src, vm.createContext(p.win), { filename: "home.js" });
  p.click();
  await Promise.resolve(); await Promise.resolve();
  assert.equal(p.copied[0], "Make a lesson for my child from the photos in inbox/");
  assert.equal(p.button.textContent, "Copied ✓");
  p.tick(1000);
  p.click();  // again, while it still says "Copied ✓"
  await Promise.resolve(); await Promise.resolve();
  assert.equal(p.button.textContent, "Copied ✓");
  p.tick(1500);  // the first click's timer would have fired here; it was replaced
  assert.equal(p.button.textContent, "Copied ✓");
  p.tick(600);
  assert.equal(p.button.textContent, "Copy");
  assert.equal(p.button.getAttribute("data-copied"), null);
});
