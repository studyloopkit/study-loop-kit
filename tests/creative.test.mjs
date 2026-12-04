// Study Loop Kit — creative film mode (contract §8.11): the static scan on tests/fixtures/creative/ (Python parity:
// tests/test_creative.py), the time guard, the sandboxed frame (attributes, the srcdoc's policy, nonces, escaping),
// the message protocol (anything else ignored), prepare (off / no code / refused -> the plain slide), the estimate,
// the storyboard's copied lines, the hook SLK.film.custom, the example scenes and the reference's examples (pure
// functions of t: same t -> same output, still from t = 1). The frames themselves (storage, network, parent DOM,
// endless loops) are checked in headless Chrome: tests/creative_browser.test.mjs (SLK_BROWSER=1).
// Imported by tests/run.mjs.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const FIX = path.join(ROOT, "tests", "fixtures", "creative");
const EX = path.join(ROOT, "examples", "history-3ap-film");
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const CORE = ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "voice.js", "film.js", "filmstage.js", "filmscene.js", "creative.js"];

function load(extra = {}, ui = false) {
  const ctx = vm.createContext(Object.assign({ console }, extra));
  for (const f of CORE) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "core", f), "utf8"), ctx, { filename: f });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "components.js"), "utf8"), ctx, { filename: "components.js" });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "filmkit.js"), "utf8"), ctx, { filename: "filmkit.js" });
  if (ui) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "ui", "creative.js"), "utf8"), ctx, { filename: "ui/creative.js" });
  return ctx.SLK;
}
const S = load();
const C = S.creative;
const fixtures = fs.readdirSync(FIX).filter((f) => f.endsWith(".json")).sort();

// the twin of tools/slk_creative.read_scene: <style> blocks, the one <script>, the rest
export function readScene(text) {
  const css = [...text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)].map((m) => m[1].replace(/^\n+|\n+$/g, "")).join("\n");
  const js = [...text.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)].map((m) => m[1].replace(/^\n+|\n+$/g, "")).join("\n");
  const html = text.replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, "").replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "").trim();
  const out = { js };
  if (css.trim()) out.css = css;
  if (html) out.html = html;
  return out;
}

// a scene run the way the frame runs it (the guard, strict mode), with an api like the frame's (pure helpers)
function apiFor(lang) {
  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  return {
    w: 1280, h: 720, lang, dir: lang === "ar" ? "rtl" : "ltr", light: false, data: null, font: "sans-serif",
    palette: { bg: "#ece5d8", ink: "#2a2522", accent: "#8c3b2a", muted: "#6e6358", card: "#fbf8f1" },
    clamp, mix: (a, b, u) => a + (b - a) * u, phase: (t, a, b) => clamp((t - a) / ((b - a) || 1)),
    ease: (x) => 1 - Math.pow(1 - clamp(x), 3), easeIn: (x) => clamp(x) ** 3,
    easeInOut: (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; },
    smooth: (x) => { x = clamp(x); return x * x * (3 - 2 * x); }, spring: (u) => 1 - Math.exp(-6 * u),
    settle: (p) => (p >= 1 ? 1 : p <= 0 ? 0 : 1 - Math.pow(1 - p, 3)),
    rng: (seed) => { let a = [...String(seed)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7); return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; },
    num: (x) => String(x), esc: (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"),
    make: () => ({})
  };
}
function sceneFn(js, guardCalls = { n: 0 }) {
  const ctx = vm.createContext({ __g: () => { guardCalls.n++; } });
  vm.runInContext("var __out = (function (__slkG) { \"use strict\";\n" + C.guard(js) + "\n; return scene; })(__g);", ctx, { timeout: 2000 });
  return ctx.__out;
}

test("creative scan: every shared fixture gives its codes (tests/fixtures/creative)", () => {
  assert.ok(fixtures.length >= 20);
  for (const f of fixtures) {
    const c = readJson(path.join(FIX, f)), r = plain(C.scan(c.custom));
    const codes = [...new Set(r.problems.map((p) => p.code))];
    assert.deepEqual({ ok: r.ok, codes }, c.expect, f + " " + JSON.stringify(r.problems));
    for (const p of r.problems) assert.ok(C.CODES.includes(p.code), p.code);
  }
});

test("creative scan: the forbidden list names the network, storage, timers, the clock, randomness and the page around", () => {
  for (const w of ["fetch", "XMLHttpRequest", "WebSocket", "eval", "Function", "import", "setTimeout", "setInterval",
    "requestAnimationFrame", "Date", "performance", "localStorage", "indexedDB", "window", "document", "top", "parent", "location"]) {
    assert.ok(C.FORBID.includes(w), w);
  }
  const r = C.scan({ js: "function scene(t) { return Math.random(); }" });
  assert.deepEqual(plain(r.problems), [{ code: "forbidden", where: "js", line: 1, word: "Math.random" }]);
});

test("creative guard: a call at the start of every loop and function body, none in if/catch/switch or object literals", () => {
  const js = "function scene(t, el) { if (t) { var o = { a: 1, f() { return 2; } }; } for (;;) { break; } while (0) { } do { } while (0);" +
    " var g = (x) => { return x; }, h = function () { return 1; }; try { } catch (e) { } switch (1) { case 1: { } } class K { m() { } } return ''; }";
  const g = C.guard(js);
  assert.equal((g.match(/__slkG\(\);/g) || []).length, 8, g); // scene, f(), for, while, do, arrow, function, m(), and nothing else
  assert.ok(/if \(t\) \{ var o/.test(g) && /catch \(e\) \{ \}/.test(g) && /\{ a: 1/.test(g));
  new vm.Script("(function (__slkG) {" + g + "})"); // still valid JavaScript
});

test("creative guard: an endless loop ends once the guard throws, even inside try/catch", () => {
  const js = "function scene(t, el) { for (;;) { try { while (true) { } } catch (e) { } } }";
  const ctx = vm.createContext({});
  vm.runInContext("var n = 0, out = false; function __g() { if (out || ++n > 5000) { out = true; throw new Error('slow'); } }" +
    "var scene = (function (__slkG) { \"use strict\";\n" + C.guard(js) + "\n; return scene; })(__g);", ctx);
  assert.throws(() => ctx.scene(0.5), /slow/);
});

test("creative srcdoc: a strict policy (no network), the nonce on every script, nothing that ends the script early", () => {
  const js = "function scene(t, el) { return 'a</script><script>x()</script>' + '<!--'; }";
  const doc = C.srcdoc({ js, html: "<b>x</b>", css: "b{color:red}</style><style>" }, { nonce: "abcdef0123456789", lang: "ar", dir: "rtl", palette: { ink: "#111111" } });
  const csp = /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(doc);
  assert.ok(csp, "a policy meta");
  assert.ok(doc.indexOf(csp[0]) < doc.indexOf("<script"), "the policy comes before any script");
  const pol = csp[1].replace(/&#39;|&quot;/g, "'");
  for (const d of ["default-src 'none'", "script-src 'nonce-abcdef0123456789'", "style-src 'unsafe-inline'", "img-src data: blob:",
    "font-src data:", "connect-src 'none'", "frame-src 'none'", "worker-src 'none'", "form-action 'none'", "base-uri 'none'"]) {
    assert.ok(pol.includes(d), d);
  }
  assert.ok(!/https?:|\*/.test(pol), "no source on the network");
  // three scripts, each with the nonce (an opening tag inside the scene's own text stays text: only "</script" or
  // "<!--" could end or bend the script, and both are escaped)
  assert.equal((doc.match(/<script nonce="abcdef0123456789">/g) || []).length, 3);
  assert.equal((doc.match(/<\/script>/g) || []).length, 3, "the scene's own text never closes a script");
  assert.equal((doc.match(/<\/style>/g) || []).length, 2, "nor a style (the scene's, then the page's own motion stop)");
  assert.ok(!/<!--/.test(doc));
  assert.ok(!/allow-same-origin/.test(doc));
  assert.ok(doc.includes("__slkG();"), "the guard is in");
  // a bad nonce or language never reaches the document
  const d2 = C.srcdoc({ js: "function scene(){}" }, { nonce: "\"><x", lang: "\"x" });
  assert.ok(!/"><x/.test(d2) && /lang="ar"/.test(d2));
});

test("creative frame: sandbox is allow-scripts only (no same origin, popups, forms or navigation), no referrer", () => {
  const made = [];
  const fakeDoc = {
    createElement: (tag) => { const e = { tag, attrs: {}, setAttribute(k, v) { this.attrs[k] = String(v); }, addEventListener() {} }; made.push(e); return e; },
    getElementById: () => null, head: { appendChild() {} }
  };
  const S2 = load({ document: fakeDoc, addEventListener() {} }, true);
  const f = S2.creativeUi.frame("<p>x</p>");
  assert.equal(f.attrs.sandbox, "allow-scripts");
  assert.equal(f.attrs.referrerpolicy, "no-referrer");
  assert.equal(f.attrs.allow, "");
  assert.equal(f.srcdoc, "<p>x</p>");
  assert.equal(S2.creative.SANDBOX, "allow-scripts");
  const src = fs.readFileSync(path.join(ROOT, "app", "ui", "creative.js"), "utf8");
  assert.ok(!/setAttribute\("sandbox", "[^"]*(same-origin|top-navigation|popups|forms|modals)/.test(src));
  assert.ok(/ev\.origin !== "null"/.test(src) && /ev\.source === frames\[i\]\.ifr\.contentWindow/.test(src), "only its own frames' messages");
  assert.ok(!/\beval\(|new Function|innerHTML = (r|ev|d)\b/.test(src), "never runs or shows what a frame sends");
});

test("creative reply: only {slk:'scene', n, ready|error}; unknown codes become 'throws'; anything else is ignored", () => {
  assert.deepEqual(plain(C.reply({ slk: "scene", n: 3, ready: true, ms: 12.5 })), { n: 3, ok: true, ms: 12.5 });
  assert.deepEqual(plain(C.reply({ slk: "scene", n: 4, error: "not_same" })), { n: 4, ok: false, code: "not_same" });
  assert.deepEqual(plain(C.reply({ slk: "scene", n: 4, error: "<img src=x onerror=alert(1)>" })), { n: 4, ok: false, code: "throws" });
  assert.deepEqual(plain(C.reply({ slk: "scene", n: 1, ready: true, ms: 1e12 })), { n: 1, ok: true, ms: 100000 });
  for (const bad of [null, "eval:alert(1)", 5, [], { slk: "scene" }, { slk: "x", n: 1, ready: true }, { slk: "scene", n: "1", ready: true },
    { slk: "scene", n: Infinity, ready: true }, { slk: "scene", n: 1, ready: "yes" }, { slk: "scene", n: 1, run: "code" }]) {
    assert.equal(C.reply(bad), null, JSON.stringify(bad));
  }
});

test("creative prepare: custom beats play their slide unless creative mode, code, and a clean scan", () => {
  const good = { js: "function scene(t, el) { return '<b style=\"font-size:30px\">x</b>'; }" };
  const beats = [{ id: "b1", items: [] }, { id: "b2", items: ["a7"], effect: "custom", custom: good },
    { id: "b3", items: ["a7"], effect: "custom", custom: { scene: "b3" } }, { id: "b4", items: ["a7"], effect: "custom", params: { x: 1 }, custom: { js: "function scene(){ fetch('x'); }" } },
    { id: "b5", items: ["a7"], effect: "stamp" }];
  const off = plain(C.prepare({}, beats));
  assert.deepEqual(off.notes, { b2: "off", b3: "off", b4: "off" });
  assert.ok(off.beats.every((b) => b.effect !== "custom" && !b.custom && !b.params || b.id === "b5"));
  const on = plain(C.prepare({ mode: "creative" }, beats));
  assert.deepEqual(on.notes, { b3: "no_code", b4: "forbidden" });
  assert.equal(on.beats[1].effect, "custom");
  assert.deepEqual(on.beats[3], { id: "b4", items: ["a7"] });
  assert.deepEqual(on.beats[4], beats[4]);
});

test("creative estimate: measured constants, the reference once and each scene", () => {
  assert.equal(C.estimate(0), 0);
  assert.equal(C.estimate(1), Math.round((C.EST.reference + C.EST.scene) / 100) * 100);
  assert.equal(C.estimate(2), 3400);
  assert.ok(C.EST.scene >= 400 && C.EST.scene <= 3000);
});

test("creative storyboard lines: allowed or not, and which beats may have a scene", () => {
  const lesson = S.lesson.load(fs.readFileSync(path.join(ROOT, "packs/dz/3ap/history/t1-d1/lesson.json"), "utf8"), S.specs).lesson;
  const o = S.film.outline(fs.readFileSync(path.join(EX, "outline-creative.json"), "utf8"), { lesson }).outline;
  assert.equal(o.mode, "creative");
  const yes = S.film.result(o, lesson, { approved: true, creative: true });
  assert.match(yes, /Creative mode: ALLOWED by the parent \(about 3400 tokens more\)\. Scenes by hand only for b6, b7: one file each, creative\/<beat id>\.html/);
  const no = S.film.result(o, lesson, { approved: true, creative: false, removed: { b7: true } });
  assert.match(no, /Creative mode: NOT allowed by the parent\. Write no scene: b6 play their slides/);
  assert.ok(yes.split("\n").length <= 8);
  const plainFilm = S.film.result(Object.assign({}, o, { mode: undefined }), lesson, { creative: true });
  assert.ok(!/Creative/.test(plainFilm));
});

test("creative hook: SLK.film.custom gives a hidden host and the plain slide while checking; a refused scene, the plain frame", () => {
  const fakeDoc = { createElement: () => ({ setAttribute() {}, addEventListener() {} }), getElementById: () => null, head: { appendChild() {} } };
  const S2 = load({ document: fakeDoc, addEventListener() {} }, true);
  const lesson = S2.lesson.load(fs.readFileSync(path.join(ROOT, "packs/dz/3ap/history/t1-d1/lesson.json"), "utf8"), S2.specs).lesson;
  const ctx = S2.film.ctx(lesson);
  const beat = { id: "b6", items: ["b5"], effect: "custom", custom: { js: "function scene(t, el) { return '<b>x</b>'; }" } };
  const c = S2.film.compose(beat, lesson, ctx, 0.5, { style: "museum" });
  assert.equal(c.effect, "custom");
  assert.match(c.over.html, /^<div class="fc-host" data-fc="fc[0-9a-z]+"><\/div>$/);
  assert.ok(c.board.html.length > 100, "the slide stays until the scene shows");
  const key = /data-fc="([^"]+)"/.exec(c.over.html)[1];
  S2.creativeUi._entries[key].status = "ok";
  const c2 = S2.film.compose(beat, lesson, ctx, 0.5, { style: "museum" });
  assert.equal(c2.board.html, "");
  assert.equal(c2.over.html, c.over.html, "the same host: the frame lives on");
  const bad = { id: "b7", items: ["c6"], effect: "custom", custom: { js: "function scene(t) { return fetch('x'); }" } };
  const c3 = S2.film.compose(bad, lesson, ctx, 0.5, { style: "museum" });
  assert.equal(c3.over, null);
  assert.ok(c3.board.html.length > 100);
  assert.deepEqual(plain(S2.creativeUi.state(bad)), { state: "fail", code: "forbidden" });
  assert.match(S2.creativeUi.why("forbidden", "ar"), /مَمْنوعًا/);
  for (const l of ["ar", "fr", "en"]) for (const code of C.CODES) assert.ok(!/\{why\}|undefined/.test(S2.creativeUi.why(code, l)), l + " " + code);
});

const SCENES = fs.existsSync(path.join(EX, "creative")) ? fs.readdirSync(path.join(EX, "creative")).filter((f) => f.endsWith(".html")).sort() : [];
test("creative examples: the history film's scenes pass the scan and are pure functions of t, in Arabic and French", () => {
  assert.deepEqual(SCENES, ["b6.html", "b7.html"]);
  for (const f of SCENES) {
    const cu = readScene(fs.readFileSync(path.join(EX, "creative", f), "utf8"));
    assert.deepEqual(plain(C.scan(cu)), { ok: true, problems: [] }, f);
    for (const lang of ["ar", "fr"]) {
      const calls = { n: 0 }, fn = sceneFn(cu.js, calls), api = apiFor(lang);
      const a = fn(0.3, {}, api), b = fn(0.8, {}, api), c = fn(0.3, {}, api);
      assert.equal(a, c, f + " same t -> same picture");
      assert.notEqual(a, b);
      assert.equal(fn(1, {}, api), fn(1.4, {}, api), f + " still from t = 1");
      assert.equal(fn(0.3, {}, api), sceneFn(cu.js)(0.3, {}, api), f + " the same in a fresh context");
      for (let t = 0; t <= 1.0001; t += 0.05) assert.ok(!/NaN|undefined|Infinity/.test(fn(t, {}, api)), f + " t=" + t);
      assert.ok(calls.n > 0, "guarded");
      const rest = fn(1, {}, api);
      for (const m of rest.matchAll(/font-size="(\d+)"/g)) assert.ok(+m[1] >= C.LIMITS.minFont, f + " font " + m[1]);
      assert.ok(!/<(text|g)\b[^>]*opacity="0\.\d/.test(rest), f + " no text or group half shown at rest (shadows may be soft)");
    }
  }
});

test("creative reference: its two short examples pass the scan and are still from t = 1", () => {
  const md = fs.readFileSync(path.join(ROOT, "skills", "study-loop", "references", "creative-film.md"), "utf8");
  const blocks = [...md.matchAll(/```html\n([\s\S]*?)```/g)].map((m) => readScene(m[1]));
  assert.equal(blocks.length, 2);
  for (const cu of blocks) {
    assert.deepEqual(plain(C.scan(cu)), { ok: true, problems: [] });
    for (const lang of ["ar", "fr"]) {
      const fn = sceneFn(cu.js), api = apiFor(lang);
      assert.equal(fn(1, {}, api), fn(1.4, {}, api));
      assert.equal(fn(0.3, {}, api), fn(0.3, {}, api));
    }
  }
  assert.ok(Buffer.byteLength(md) < 7000, "read only in creative mode, and kept short");
});

test("creative pages: the app loads both scripts and the offline copy keeps them", () => {
  const html = fs.readFileSync(path.join(ROOT, "app", "index.html"), "utf8"), sw = fs.readFileSync(path.join(ROOT, "app", "sw.js"), "utf8");
  const at = (s) => html.indexOf("<script src=\"" + s + "\">");
  assert.ok(at("core/creative.js") > at("core/film.js") && at("ui/creative.js") > 0 && at("ui/creative.js") < at("ui/film.js"));
  assert.ok(sw.includes("\"core/creative.js\"") && sw.includes("\"ui/creative.js\""));
});
