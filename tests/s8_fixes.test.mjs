// Study Loop Kit — the Stage 8 review fixes (imported by tests/run.mjs). What it pins:
// creative mode: a frame's answers need its key, a shared film's scenes wait for the parent's yes (prepare run: false,
// fingerprint), regular expressions / \u names / CSS motion are refused, the pages that hold frames forbid frame
// navigation (frame-src 'none'), the boot listens first; the storyboard's creative answer is tri-state and the cost
// is in a parent's words; the film: words per beat, a beat's time split by its items' length, the closing recap, the
// busy-film warning, the caption never over the stage; the effects (kashida never in الله, boxed only where its word
// is, the train never shows a year twice); the summary (orders to learn, 3 examples, pages, the 400-letter cap, the
// unreviewed note, the job name); the cloze sheet (pairs on one line with the example first, a word box that does not
// give the last word away); Arabic points; the effects' purity check.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

function load() {
  const ctx = vm.createContext({ console, setTimeout, clearTimeout });
  const run = (f) => vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
  const core = path.join(ROOT, "app", "core"), base = ["slk.js", "schema.js", "lesson.js", "evidence.js"];
  base.concat(fs.readdirSync(core).filter((f) => f.endsWith(".js") && !base.includes(f)).sort()).forEach((f) => run(path.join(core, f)));
  run(path.join(ROOT, "app", "components.js"));
  run(path.join(ROOT, "app", "filmkit.js"));
  ["i18n.js", "paper.js"].forEach((f) => run(path.join(ROOT, "app", "ui", f)));
  return ctx.SLK;
}
const S = load();
const HISTORY = JSON.parse(read("packs/dz/3ap/history/t1-d1/lesson.json"));
const ARABIC = JSON.parse(read("packs/dz/3ap/arabic/t1-u5/lesson.json"));

// ------------------------------------------------------------------ creative mode (F1-F5, F10, F23)

test("creative: an answer counts only with the frame's key; the boot listens first, in the capture phase", () => {
  const C = S.creative;
  assert.deepEqual(plain(C.reply({ slk: "scene", n: 2, k: "abcdefgh12", ready: true, ms: 3 }, "abcdefgh12")), { n: 2, ok: true, ms: 3 });
  assert.equal(C.reply({ slk: "scene", n: 2, ready: true, ms: 1 }, "abcdefgh12"), null, "a scene speaking for itself has no key");
  assert.equal(C.reply({ slk: "scene", n: 2, k: "other00000", ready: true }, "abcdefgh12"), null);
  const w = plain(C.reply({ slk: "scene", n: 1, k: "abcdefgh12", ready: true, ms: 1, warn: [{ code: "overlap", word: "a / b" }, { code: "evil", word: "<x>" }] }, "abcdefgh12"));
  assert.deepEqual(w.warn, [{ code: "overlap", word: "a / b" }], "only known warnings");
  const doc = C.srcdoc({ js: "function scene(t){return ''}" }, { nonce: "abcdef0123", key: "keykeykey1" });
  assert.match(doc, /"key":"keykeykey1"/);
  const boot = doc.indexOf('addEventListener("message", onMessage, true)'), scene = doc.indexOf("function scene(t)");
  assert.ok(boot > 0 && boot < scene, "the boot's listener is registered before the scene's code");
  assert.match(doc, /currentScript/, "the boot script (and its key) leaves the document");
  assert.match(doc, /animation:none!important;transition:none!important/, "CSS motion is stopped in the frame");
  assert.match(doc, /slk:tag/, "api.make refuses elements that load, navigate or animate");
});

test("creative: a film's scenes wait for the parent's yes (prepare run: false -> 'ask'); fingerprint follows the code", () => {
  const C = S.creative;
  const beats = [{ id: "b1", intent: "x", items: [] }, { id: "b2", intent: "y", items: [], effect: "custom", custom: { js: "function scene(t){return ''}" } }];
  const ask = plain(C.prepare({ mode: "creative" }, beats, { run: false }));
  assert.deepEqual(ask.notes, { b2: "ask" });
  assert.equal(ask.beats[1].effect, undefined, "it plays its slide");
  assert.deepEqual(plain(C.prepare({ mode: "creative" }, beats)).notes, {});
  const f1 = C.fingerprint(beats), f2 = C.fingerprint([beats[0], Object.assign({}, beats[1], { custom: { js: "function scene(t){return 'x'}" } })]);
  assert.ok(f1 && f2 && f1 !== f2, "new code asks again");
  assert.equal(C.fingerprint([beats[0]]), "");
});

test("creative: regular expressions, \\u names, CSS motion and SVG animation are refused statically", () => {
  const C = S.creative, codes = (cu) => C.scan(cu).problems.map((p) => p.code + ":" + p.word);
  assert.ok(codes({ js: "function scene(t){ return /^(a+)+$/.test('a') }" }).includes("forbidden:regex"));
  assert.ok(codes({ js: "function scene(t){ var r = RegExp; return '' }" }).includes("forbidden:RegExp"));
  assert.ok(codes({ js: "function scene(t){ \\u006cocation.href = 1; return '' }" }).some((c) => /^forbidden:/.test(c)));
  assert.ok(codes({ js: "function scene(t){ return '' }", css: ".a{transition:opacity 1s}" }).includes("moves_after_1:transition:"));
  assert.ok(codes({ js: "function scene(t,el){ el.animate([], 1); return '' }" }).includes("forbidden:.animate"));
  assert.ok(codes({ js: "function scene(t){ return '<svg><set attributeName=\"x\"/></svg>' }" }).some((c) => c.startsWith("moves_after_1:")));
  assert.equal(C.EST.scene, 900, "calibrated on the Stage 8 gates");
});

test("creative: every page that holds scene frames forbids frame navigation (frame-src 'none')", () => {
  const meta = `<meta http-equiv="Content-Security-Policy" content="frame-src 'none'">`;
  assert.ok(read("app/index.html").includes(meta));
  assert.ok(read("tools/slk_film.py").includes(meta), "the storyboard and film pages");
  for (const f of ["examples/history-3ap-film/film-creative.html", "examples/history-3ap-film/storyboard-creative.html"]) {
    assert.ok(read(f).includes(meta), f);
  }
  // the film gallery has a fuller policy (nothing from outside at all); frame navigation is refused there too
  const fg = /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(read("site/film.html"));
  assert.ok(fg && fg[1].split(";").map((d) => d.trim()).includes("frame-src 'none'"), "site/film.html");
});

test("creative: the storyboard's question is tri-state; Approve waits; the cost is in a parent's words", () => {
  const o = JSON.parse(read("examples/history-3ap-film/film-creative.json")).outline;
  const r = (st) => S.film.result(o, HISTORY, Object.assign({ approved: true }, st));
  assert.match(r({ creative: null }), /Creative mode: the parent has not answered yet\. Write no scene until they allow it/);
  assert.match(r({ creative: true }), /ALLOWED by the parent \(about 3400 tokens more\)/);
  assert.match(r({ creative: false }), /NOT allowed/);
  const ui = read("app/ui/creative.js");
  assert.match(ui, /عَمَلٌ إِضافِيٌّ قَصيرٌ لِمُساعِدِكُم: \{time\}/);
  assert.match(ui, /نَعَم، أَسْمَحُ بِها/);
  assert.match(ui, /لا، الشَّرائِحُ العادِيَّةُ تَكْفي/);
  assert.match(read("app/ui/film.js"), /approveBtn\.disabled = !kept\.length \|\| \(!!cpanel && keptCustom\(\)\.length > 0 && st\.creative === null\)/);
});

// ------------------------------------------------------------------ the film (F8, F12, F13, F17, F25, F30, F31)

test("film: the result asks for the words per beat the estimate used; the estimate uses the player's pace", () => {
  const o = { slk: 1, kind: "outline", lesson: HISTORY.id, beats: [{ id: "b1", intent: "t", items: [] }, { id: "b2", intent: "f", items: ["a7"] }] };
  const text = S.film.result(o, HISTORY, { approved: true, long: { b2: true } });
  const w1 = S.film.beatWords(o.beats[0], HISTORY), w2 = S.film.beatWords(o.beats[1], HISTORY);
  assert.ok(text.includes("Words per beat, to keep the length the parent saw: b1 " + w1 + ", b2 " + Math.max(8, Math.round(w2 / 2)) + "."), text);
  assert.equal(S.film.beatSeconds(o.beats[0], HISTORY), Math.round(w1 / 2.2 + 1.5));
});

test("film: two items share a beat by their length; the effect follows the same split", () => {
  const beat = { id: "b", items: ["c6", "a1"] };
  const sp = S.film.split(beat, HISTORY, 0);
  assert.equal(sp.n, 2);
  const wa = 4 + S.film.itemWords(HISTORY.items.find((i) => i.id === "c6")), wb = 4 + S.film.itemWords(HISTORY.items.find((i) => i.id === "a1"));
  assert.ok(Math.abs(sp.cuts[1] - wa / (wa + wb)) < 1e-9);
  assert.equal(S.film.split(beat, HISTORY, sp.cuts[1] - 0.001).k, 0);
  assert.equal(S.film.split(beat, HISTORY, sp.cuts[1] + 0.001).k, 1);
  assert.equal(S.film.split(beat, HISTORY, 1).local, 1);
});

test("film: the closing beat with no items is a recap of the skills, never the title card again", () => {
  const o = { beats: [{ id: "b1", intent: "t", items: [] }, { id: "b2", intent: "x", items: ["a7"] }, { id: "b9", intent: "r", items: [] }] };
  const p = S.film.plan(o, HISTORY);
  assert.equal(p.beats[2].recap, true);
  assert.equal(p.beats[0].recap, undefined);
  const beats = S.film.film(o, { beats: o.beats.map((b) => ({ id: b.id, text: "x" })) });
  assert.equal(beats[2].recap, true);
  const ctx = S.film.ctx(HISTORY), html = S.film.frame(beats[2], HISTORY, ctx, 1, HISTORY.title);
  assert.match(html, /class="sl sl-recap"/);
  for (const s of HISTORY.skills) assert.ok(html.includes(S.kit.show(s.name, ctx)), s.name);
  assert.match(S.film.frame(beats[0], HISTORY, ctx, 1, HISTORY.title), /sl-title/);
  const c = S.film.compose(beats[2], HISTORY, ctx, 1, { title: HISTORY.title, style: "museum" });
  assert.match(c.board.html, /sl-recap/);
});

test("film: the outline warns when more than half the beats (rounded up) have an effect", () => {
  const mk = (n, fx) => ({ slk: 1, kind: "outline", lesson: HISTORY.id, beats: Array.from({ length: n }, (_, i) => Object.assign({ id: "b" + (i + 1), intent: "x", items: [] }, i < fx ? { effect: "stamp" } : {})) });
  const warn = (o) => S.film.outline(o, { lesson: HISTORY }).warnings.filter((w) => w.path === "beats");
  assert.equal(warn(mk(7, 4)).length, 0);
  assert.equal(warn(mk(7, 5)).length, 1);
  assert.match(warn(mk(7, 6))[0].note, /effects on 6 of 7 beats .*half the beats at most \(4\)/);
});

test("film player: the caption is a pill in its own band of the stage, never over the board's area; the page fits 100vh", () => {
  const css = read("app/ui/film.js"), scene = read("app/core/filmscene.js");
  // the board's area ends above the caption pill (contract §8.22): bottom 30 px, at most two lines of 26 px
  const area = /area: \{ x: (\d+), y: (\d+), w: (\d+), h: (\d+) \}/.exec(scene), pill = /\.fs-cap-in\{[^}]*bottom:(\d+)px/.exec(scene), max = /\.fs-cap-tx\{[^}]*max-height:(\d+)px/.exec(scene);
  assert.ok(area && pill && max);
  assert.ok(+area[2] + +area[4] <= 720 - +pill[1] - +max[1] - 22, "the area's foot is above the tallest pill");
  // on a frame too small to read the pill, the words show under the stage (never laid over it)
  assert.match(css, /\.fu-stagewrap:not\(\.fu-capin\) \.fs-cap\{display:none\}/);
  assert.match(css, /\.fu-capin>\.fu-cap\{position:absolute;width:1px;height:1px/, "with the pill on the stage, the band under it is for screen readers only");
  assert.match(css, /calc\(\(100vh - 268px\) \* 16 \/ 9\)/);
  assert.match(css, /calc\(\(100vh - 72px\) \* 16 \/ 9\)/, "a phone on its side: the bar at the side, the caption under");
  assert.match(css, /if \(!S\.ready \|\| i < 0/, "Next before the player is ready does nothing (no throw)");
});

// ------------------------------------------------------------------ the effects (F7, F14, F15, F16, F11)

test("effects: kashida never stretches the name of God; boxed draws only where its word is; push_in has no vignette", () => {
  const ctx = { lang: "ar", dir: "rtl" };
  for (const [text, word] of [["أُحِبُّ اللَّهَ", "اللَّهَ"], ["عَبْدُ اللهِ", "اللهِ"], ["الحَمْدُ لِلَّهِ", "لِلَّهِ"]]) {
    const r = S.film.fxRun("kashida", 1, { word }, Object.assign({ text }, ctx));
    assert.ok(!r.html.includes("ـ") && !/letter-spacing/.test(r.html), text + ": " + r.html);
  }
  assert.ok(S.film.fxRun("kashida", 1, {}, Object.assign({ text: "أَمَرَ اللهُ بِالصِّدْق" }, ctx)).html.includes("ـ"), "another word stretches");
  assert.equal(S.film.fxRun("boxed", 0.5, { word: "الزَّمان" }, Object.assign({ text: "ما هُوَ الزَّمَن؟" }, ctx)).html, "ما هُوَ الزَّمَن؟");
  const pi = S.film.fxRun("push_in", 1, {}, Object.assign({ text: "" }, ctx));
  assert.equal(pi.html, "");
  assert.match(pi.bg, /blur\(1\.6px\)/);
});

test("effects: a train of years takes the event names from the sequence and fades the board's copy", () => {
  const r = S.film.fxRun("timeline_train", 1, { labels: ["1945", "1954", "1962"] },
    { lang: "ar", dir: "rtl", text: "", parts: ["مَجازِرُ 8 ماي 1945", "إِنْدِلاعُ الثَّوْرَة: 1 نوفَمْبَر 1954", "عيدُ الاِسْتِقْلالِ 1962"] });
  const cards = r.html.match(/<div class="fx-timeline_train-card[^>]*>.*?<\/div>/g);
  assert.equal(cards.length, 3);
  for (const c of cards) assert.equal((c.match(/19\d\d/g) || []).length, 1, "the year once: " + c);
  assert.match(r.html, /<span class="fx-timeline_train-nw">1 نوفَمْبَر<\/span>/);
  assert.match(r.style, /opacity:0\.08/);
});

// ------------------------------------------------------------------ the summary (F6, F18, F19, F21, F27, F33)

test("summary: pages read right in Arabic; a long summary is cut; the unreviewed note; the job name", () => {
  const d = S.summary.data(ARABIC), html = S.summary.html(d, {});
  assert.match(html, /<bdi dir="ltr">20<\/bdi>، <bdi dir="ltr">33<\/bdi>/);
  const L = JSON.parse(JSON.stringify(HISTORY));
  L.skills[1].summary = "كَلِمَةٌ ".repeat(300);
  const s = S.summary.data(L).skills[1].summary;
  assert.ok(Array.from(s).length <= 401 && s.endsWith("…"), s.length);
  assert.match(html, /لَمْ يُراجِعْ مُعَلِّمٌ هذا الدَّرْسَ بَعْد/);
  assert.ok(!S.summary.html(S.summary.data(Object.assign({}, ARABIC, { reviewed_by_teacher: true })), {}).includes("sm-unrev"));
  assert.ok(S.summary.jobName(ARABIC).endsWith(" - مُلَخَّصُ الدَّرْس"));
});

test("summary: the Arabic trap names every letter that does not join (ا د ذ ر ز و)", () => {
  const trap = ARABIC.skills.find((s) => s.id === "S1").traps.join(" ");
  assert.match(trap, /بَعْدَ ا، د، ذ، ر، ز، و/);
  assert.equal(ARABIC.version, "1.1.1");
});

// ------------------------------------------------------------------ the sheet (F20, F28, F29)

test("cloze on paper: pairs stay on one line, the given pair first as «مِثال»; the word box hides nothing by elimination", () => {
  const d3 = ARABIC.items.find((i) => i.id === "d3");
  for (const seed of ["s1", "s2", "s3", "s4"]) {
    const v = S.kit.variant(d3, seed), html = S.components.cloze.paper.render(v, S.kit.ctx({ lang: "ar" }));
    const segs = html.match(/<span class="cz-seg[^"]*">/g);
    assert.equal(segs.length, 4, html);
    assert.match(html, /<p class="cz-text" dir="auto"><span class="cz-seg cz-seg-ex"><b class="cz-ex">مِثال:<\/b>/, "the example first");
  }
  const a5 = HISTORY.items.find((i) => i.id === "a5");
  const v = S.kit.variant(a5, "seed-7"), html = S.components.cloze.paper.render(v, S.kit.ctx({ lang: "ar" }));
  const words = (html.match(/class="cz-bw"/g) || []).length, hidden = v.parts.filter((p) => p.blank && p.hide).length;
  assert.ok(words >= hidden + 1, words + " words for " + hidden + " blanks");
  assert.equal(S.i18n.points(2, "ar"), "نُقْطَتان");
  assert.equal(S.i18n.points(1, "ar"), "نُقْطَةٌ واحِدَة");
});
