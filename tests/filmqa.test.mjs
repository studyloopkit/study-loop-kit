// Study Loop Kit — the films' quality rules (contract §8.21 "Quality pass"): what a frame-by-frame review of two real
// films found, as rules every film keeps. The page around a book picture is never readable (zoom, bleed: from the
// first frame); no empty dashed frame waits for a card; a part the voice never names comes right after the one
// before it on a layout that keeps its parts together; a slide's opening comes within a second; the recap's rows come
// at once, then as spoken; the recap's stamp never lands on its rows; the heartbeat says its rate in words; every
// look's caption is as large as the clean look's, with strong contrast. The browser side (each beat measured at 12
// moments: tools/slk_cmd_film_qa.py, app/ui/film.js qaMeasure) is tested in tests/test_filmqa.py.
// Imported by tests/run.mjs.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const CORE = ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "voice.js", "film.js", "filmsay.js", "filmstage.js", "filmscene.js", "filmhost.js"];
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

function loadKit() {
  const ctx = vm.createContext({ console });
  for (const f of CORE) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "core", f), "utf8"), ctx, { filename: f });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "components.js"), "utf8"), ctx, { filename: "components.js" });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "filmkit.js"), "utf8"), ctx, { filename: "filmkit.js" });
  return ctx.SLK;
}
const S = loadKit();
function lessonAt(rel) {
  const r = S.lesson.load(fs.readFileSync(path.join(ROOT, rel), "utf8"), S.specs);
  return Object.assign({}, r.lesson, { items: r.lesson.items.filter((it) => r.accepted.includes(it.id)) });
}
const AR = lessonAt("film/gallery/sample-ar.lesson.json"), FR = lessonAt("film/gallery/sample-fr.lesson.json");
const MEDIA = { image: "p.jpg", size: [1200, 1600], crop: [10, 20, 40, 25], alt: "شَجَرَةٌ في الرَّسْم" };
const ctxOf = (L) => S.film.ctx(L, null, (p) => "pictures/" + p);
const TS = [0, 0.01, 0.03, 0.08, 0.3, 0.55, 0.8, 1];

test("the book page around a picture is never readable: zoom and bleed blur and grey it from the first frame (light: faint)", () => {
  for (const L of [AR, FR]) {
    const ctx = ctxOf(L);
    for (const light of [false, true]) {
      const beat = { id: "b", items: ["k1"], media: MEDIA, text: "شَجَرَةٌ في الرَّسْم. أَتَذَكَّرُ: الزَّمانُ يَمْتَدّ." };
      beat.say = S.film.sayBeat(beat, { base: 8 });
      for (const t of TS) {
        const z = S.film.layoutHtml("zoom", Object.assign({}, beat, { layout: "zoom" }), L, ctx, t, { light });
        const page = /class="fl-zoom-page" style="([^"]*)"/.exec(z)[1];
        assert.ok(light ? /opacity:\.18/.test(page) : /blur\(14px\) saturate\(\.25\)/.test(page), "zoom t=" + t + ": " + page);
        const b = S.film.layoutHtml("bleed", Object.assign({}, beat, { layout: "bleed" }), L, ctx, t, { light });
        const ctxs = /class="fl-bleed-ctx" style="([^"]*)"/.exec(b)[1];
        assert.ok(light ? /opacity:0\.18/.test(ctxs) : /blur\(14px\) saturate\(\.25\)/.test(ctxs), "bleed t=" + t + ": " + ctxs);
        if (!light) assert.match(b, /class="fl-bleed-shade" style="opacity:0\.6"/);
      }
      // before the dive the picture's crop is sharp in its place on the soft page (the ring finds it there)
      if (!light) assert.match(S.film.layoutHtml("zoom", Object.assign({}, beat, { layout: "zoom" }), L, ctx, 0, {}), /class="fl-zoom-sharp"/);
    }
  }
});

test("no empty dashed frame waits for a card: side, zoom and compare draw nothing where a part will come", () => {
  const css = ["side", "zoom", "compare"].map((n) => fs.readFileSync(path.join(ROOT, "film", "layouts", n, "layout.css"), "utf8")).join("\n");
  assert.doesNotMatch(css, /dashed/);
  for (const L of [AR, FR]) {
    const ctx = ctxOf(L);
    const text = "هذا رَسْمٌ مِنَ الكِتاب في أَوَّلِ الدَّرْس. أَتَذَكَّرُ: الزَّمانُ يَمْتَدُّ. حِيلَتي: أَقْرَأُ الخَطَّ مِنَ اليَمين.";
    for (const [name, beat] of [["side", { items: ["k1", "k2"], media: MEDIA }], ["zoom", { items: ["k1", "k2"], media: MEDIA }], ["compare", { items: ["f1", "k1"] }]]) {
      const b = Object.assign({ id: "b", layout: name, text }, beat);
      b.say = S.film.sayBeat(b, { base: 12 });
      for (const t of TS) assert.doesNotMatch(S.film.layoutHtml(name, b, L, ctx, t, {}), /-wait|dashed/, name + " t=" + t);
    }
  }
  // compare: the first column alone stands in the middle of the board, then steps to its side
  const b = { id: "b", layout: "compare", items: ["f1", "k1"], text: "x x x x x x x x. أَتَذَكَّرُ: الزَّمانُ يَمْتَدُّ مِنَ الماضي إِلى الحاضِر." };
  b.say = S.film.sayBeat(b, { base: 12 });
  const left = (t) => +/class="fl-slot fl-compare-card[^"]*" style="left:([0-9.]+)px/.exec(S.film.layoutHtml("compare", b, AR, ctxOf(AR), t, {}))[1];
  assert.equal(left(0.02), 335, "(1280 - (1280 - 60) / 2) / 2: the middle of the layout's own stage");
  assert.ok(left(1) > 640, "at rest the first column is on the reading-start side (right in Arabic): " + left(1));
});

test("a part the voice never names: right after the part before it on a layout that keeps its parts together, else between", () => {
  const text = "هذا رَسْمٌ مِنَ الكِتاب، نَنْظُرُ إِلَيْهِ مَعًا طَويلًا وَنَتَأَمَّلُ ما فيه مِنْ أَشْياءَ جَميلَة";
  const base = 10, n = S.film.sayTokens(text).length;
  const say = { w: Array.from({ length: n }, (_, i) => [(0.3 + i * 0.6) / base, (0.8 + i * 0.6) / base]), base, how: "clip" };
  for (const name of ["side", "zoom"]) {
    const c = S.film.cues({ id: "b", layout: name, items: ["k1"], media: MEDIA, text, say }, AR);
    assert.equal(c.n, 2);
    assert.ok(Math.abs(c.at[1] * base - S.film.SAY.STAGGER) < 1e-6, name + ": the card comes 0.45 s in, not halfway: " + c.at);
    assert.equal(S.filmkit.layouts[name].together, true);
  }
  const card = S.film.cues({ id: "b", layout: "card", items: ["k1"], media: MEDIA, text, say }, AR);
  assert.ok(card.at[1] > 0.3, "one part at a time: the picture keeps its screen time: " + card.at);
});

test("a slide's opening comes within a second of its part, however long the part is said (no steps on the voice)", () => {
  // a rule card (no hidden answer; a question part is held at its question instead: the next test)
  const ctx = ctxOf(AR), it = AR.items.find((x) => x.id === "k1"), base = 20;
  const beat = { id: "b", layout: "card", items: ["k1"], text: "قاعِدَةٌ طَويلَةٌ جِدًّا تُقْرَأُ بِبُطْء" };
  beat.say = S.film.sayBeat(beat, { base });
  const h = S.film.layoutHtml("card", beat, AR, ctx, 1.0 / base, {});
  const bare = (x) => x.replace(/ data-part="[0-9]+"/g, "");
  assert.ok(bare(h).includes(S.film.slide(S.film.variant(it, AR), ctx, 0.3)), "1 s in, the slide is at its own t = 0.3");
  // a short part keeps its own time
  const short = Object.assign({}, beat, { say: S.film.sayBeat(beat, { base: 3 }) });
  assert.ok(bare(S.film.layoutHtml("card", short, AR, ctx, 0.1, {})).includes(S.film.slide(S.film.variant(it, AR), ctx, 0.1)));
});

test("the recap's rows come at once (a short stagger), a row the voice names when it is said; never an empty card", () => {
  const L = Object.assign({}, AR, { skills: [{ id: "s1", name: "أُرَتِّبُ أَحْداثي حَسَبَ زَمَنِها" }, { id: "s2", name: "أَرْسُمُ الخَطَّ الزَّمَنِيَّ وَأَكْتُبُ عَلَيْه" }, { id: "s3", name: "أَقْرَأُ الخَريطَة" }] });
  const ctx = ctxOf(L), base = 10;
  const text = "تَذَكَّرْ ما تَعَلَّمْناه اليَوْمَ في هذا الدَّرْسِ الجَميل، ثُمَّ أَرْسُمُ الخَطَّ الزَّمَنِيَّ في دَفْتَري";
  const n = S.film.sayTokens(text).length;
  const beat = { id: "r", items: [], recap: true, text, say: { w: Array.from({ length: n }, (_, i) => [(0.3 + i * 0.6) / base, (0.8 + i * 0.6) / base]), base, how: "clip" } };
  const rc = S.film.recapCues(beat, L, ["أُرَتِّبُ أَحْداثي حَسَبَ زَمَنِها", "أَرْسُمُ الخَطَّ الزَّمَنِيَّ وَأَكْتُبُ عَلَيْه", "أَقْرَأُ الخَريطَة"]);
  assert.ok(rc.at[0] * base < 0.7, "the first row at once: " + rc.at);
  const said = S.film.sayTokens(text).indexOf("أَرْسُمُ");
  assert.ok(Math.abs(rc.at[1] - (beat.say.w[said][0] - 0.15 / base)) < 1e-6, "the second row when it is said: " + rc.at);
  assert.ok(rc.at[2] > rc.at[1] && (rc.at[2] - rc.at[1]) * base < 0.5, "a row never named: right after the one before");
  // drawn: at 0.6 s the heading and the first row are there (no row waits at opacity 0 before the voice reaches it)
  const h = S.film.frame(beat, L, ctx, 0.9 / base, "t");
  const rows = h.split("<li").slice(1);
  assert.equal(rows.length, 3);
  assert.doesNotMatch(rows[0], /^ class="sl-card" style="opacity:0"/);
  assert.match(rows[1], /^ class="sl-card" style="opacity:0"/);
  // a recap with no narration (the old pages, the storyboard) still has every row by 40 % of the beat
  const quiet = S.film.frame({ id: "r", items: [], recap: true }, L, ctx, 0.41, "t");
  assert.doesNotMatch(quiet, /style="opacity:0"/);
});

test("the recap's stamp lands on the heading's free end, smaller, never over the rows; elsewhere it stays where it was", () => {
  const run = (lang, recap) => S.film.fxRun("stamp", 1, { text: "مُمْتاز!", color: "green" }, Object.assign(S.film.ctx(lang === "ar" ? AR : FR), { seed: "x", text: "", parts: [], recap }));
  const ar = run("ar", true).html, fr = run("fr", true).html, plainAr = run("ar", false).html;
  // on the recap: the upper corner of the board's area at the end of the reading line (the heading's line: the
  // heading starts at the other end), smaller; nothing over the top row (y < 74)
  assert.match(ar, /class="fx-stamp fx-stamp-green" style="left:206px;top:128px;transform:translate\(-50%,-50%\) rotate\(-8deg\) scale\(0\.7\)"/);
  assert.match(fr, /style="left:1075px;top:128px;/);
  assert.match(plainAr, /style="left:261px;top:162px;transform:translate\(-50%,-50%\) rotate\(-8deg\)"/);
  // its ink specks stay on the heading's line, inside the area (the rows start lower)
  for (const m of ar.matchAll(/fx-stamp-speck[^"]*" style="left:[0-9.]+px;top:([0-9.]+)px/g)) assert.ok(+m[1] >= 78 && +m[1] < 170, "a speck at " + m[1]);
  // compose tells a stage effect it is on the recap
  const c = S.film.compose({ id: "r", items: [], recap: true, effect: "stamp", params: { text: "!" } }, AR, S.film.ctx(AR), 1, { title: "t" });
  assert.match(c.over.html, /top:128px/);
});

test("the heartbeat says its rate in words («80 نَبْضَةً في الدَّقيقَة»), unless the script gives a label", () => {
  const run = (L, params) => S.film.fxRun("heartbeat", 1, params, Object.assign(S.film.ctx(L), { seed: "x", text: "", parts: [] })).html;
  assert.match(run(AR, {}), /<b>80<\/b> <span>نَبْضَةً في الدَّقيقَة<\/span>/);
  assert.match(run(FR, { bpm: 72 }), /<b>72<\/b> <span>battements par minute<\/span>/);
  assert.match(run(AR, { label: "بَعْدَ الجَرْي" }), /<b>80<\/b> <span>بَعْدَ الجَرْي<\/span>/);
  assert.doesNotMatch(run(AR, {}), /\/ د/);
});

// WCAG contrast of two #rrggbb colours
function contrast(a, b) {
  const lum = (h) => {
    const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

test("every look's caption is as readable as the clean look's: its colours only (no size, no zoom), contrast 7:1 or more", () => {
  const dir = path.join(ROOT, "film", "styles");
  for (const name of fs.readdirSync(dir).filter((n) => fs.existsSync(path.join(dir, n, "style.css")))) {
    const css = fs.readFileSync(path.join(dir, name, "style.css"), "utf8");
    for (const m of css.matchAll(/([^{}]*\.fu-cap[^{}]*)\{([^}]*)\}/g)) {
      const body = m[2];
      assert.doesNotMatch(body, /(^|;)\s*(font-size|font|line-height|zoom|transform|letter-spacing|opacity)\s*:/, name + ": the caption's size is the player's: " + body);
      const fg = /(?:^|;)\s*color:\s*(#[0-9a-f]{6})/i.exec(body), bg = /(?:^|;)\s*background(?:-color)?:\s*(#[0-9a-f]{6})/i.exec(body);
      if (fg || bg) {
        assert.ok(fg && bg, name + ": a caption rule sets both its colour and its background (#rrggbb): " + body);
        assert.ok(contrast(fg[1], bg[1]) >= 7, name + ": caption contrast " + contrast(fg[1], bg[1]).toFixed(2));
        assert.doesNotMatch(body, /background-image/, name + ": no lines or texture behind the caption's words");
      }
    }
    // the caption pill on the stage (contract §8.23) is the same on every look: no look restyles it
    assert.doesNotMatch(css, /\.fs-cap/, name + ": the caption pill is the scene's own");
  }
  // the caption at 1080p is the pill on the stage (26 px on the 1280 stage = 39 px on the frame, dark words on a
  // light pill: 7:1 and more); the band under the stage is not drawn in the MP4
  const ui = fs.readFileSync(path.join(ROOT, "app", "ui", "film.js"), "utf8"), scene = fs.readFileSync(path.join(ROOT, "app", "core", "filmscene.js"), "utf8");
  assert.match(ui, /\.fu-render \.fu-stagewrap \.fu-cap\{display:none\}/);
  assert.match(ui, /\.fu-render \.fu-player \.fu-frame\{width:1920px/);
  const tx = /\.fs-cap-tx\{[^}]*font-size:(\d+)px[^}]*color:(#[0-9a-f]{6})/.exec(scene);
  assert.ok(tx && +tx[1] * 1.5 >= 36, "the caption's words on the 1080p frame");
  assert.ok(contrast(tx[2], "#fffcf5") >= 7);
});

// ------------------------------------------------------------------ no answer before its moment (answer_leak)

// the answer marks of a slide's HTML that would be seen: an element marked data-ans (a filled gap, a tick, a verdict, a
// line, a placed card) or a right / wrong card, with neither it nor a parent at opacity 0 (with part: [part, tag])
function shownAnswers(html, part) {
  const stack = [], out = [];
  for (const m of html.matchAll(/<(\/?)([a-zA-Z0-9]+)([^>]*?)(\/?)>/g)) {
    const [, close, tag, attrs, self] = m;
    if (close) { while (stack.length && stack.pop().tag !== tag) { /* unclosed inline */ } continue; }
    const hidden = /style="[^"]*opacity:0(?![.0-9])/.test(attrs) || (stack.length && stack[stack.length - 1].hidden);
    const mark = /\bdata-ans="1"/.test(attrs) || /class="[^"]*\bsl-(ok|bad)\b/.test(attrs);
    const pm = /\bdata-part="([0-9]+)"/.exec(attrs), pt = pm ? +pm[1] : stack.length ? stack[stack.length - 1].part : -1;
    if (mark && !hidden) out.push(part ? [pt, m[0].slice(0, 90)] : m[0].slice(0, 90));
    if (!self && !/^(img|br|input|path|circle|ellipse|line|rect)$/i.test(tag)) stack.push({ tag, hidden, part: pt });
  }
  return out;
}
function goldenItems(name) {
  const out = [{ lang: "ar", item: S.specs[name].example }], g = path.join(ROOT, "components", name, "golden");
  if (fs.existsSync(g)) for (const f of fs.readdirSync(g).filter((x) => x.endsWith(".json") && !x.endsWith(".variant.json")).sort()) {
    const c = JSON.parse(fs.readFileSync(path.join(g, f), "utf8"));
    if (!c.refused && c.item) out.push({ lang: c.lang || "ar", item: c.item, f });
  }
  return out;
}

test("question slides: no answer shows up to their slide.ask (gaps empty, ticks, verdicts, lines, placed cards hidden); all at t = 1", () => {
  const asked = Object.keys(S.components).filter((n) => S.components[n].slide && S.components[n].slide.ask !== undefined).sort();
  for (const n of ["choice", "cloze", "truefalse", "match", "classify", "sequence", "label_image"]) assert.ok(asked.includes(n), n + " declares slide.ask");
  let checked = 0;
  for (const name of asked) {
    for (const c of goldenItems(name)) {
      let v;
      try { v = S.film.variant(c.item); } catch (e) { continue; }
      const ctx = S.film.ctx({ lang: c.lang, dir: c.lang === "ar" ? "rtl" : "ltr" });
      const ask = S.film.askOf(v, ctx);
      if (ask === null) continue;
      for (const t of [0, 0.05, ask * 0.5, ask * 0.9, ask]) {
        const h = S.components[name].slide.render(v, ctx, t);
        assert.deepEqual(shownAnswers(h), [], `${name} ${c.f || "example"} t=${t.toFixed(3)} (ask ${ask})`);
      }
      assert.ok(shownAnswers(S.components[name].slide.render(v, ctx, 1)).length > 0, `${name} ${c.f || "example"}: its answers are marked (data-ans) and shown at t = 1`);
      checked++;
    }
  }
  assert.ok(checked >= 10, "checked " + checked);
  // the question flow asks where the slide says (filmstage askPoint reads slide.ask)
  const tf = { id: "q", type: "truefalse", skill: "s", true: ["أ"], false: ["ب"] };
  const plan = S.film.quizPlan([{ id: "b", items: ["q"] }], { lang: "ar", items: [tf] }, {})[0];
  assert.equal(plan.ask, S.components.truefalse.slide.ask);
});

test("the stage never plays a question past its question before its moment: the flow's part held, any other one asked first", () => {
  const ask = 0.235, secs = 12;
  // the question flow's part: the quick opening (leadIn) never passes the question
  for (const u of [0, 0.05, 0.1, 0.2, 0.235]) assert.ok(S.film.askWarp(u, ask, secs, true) <= ask + 1e-9, "flow u=" + u);
  assert.equal(S.film.askWarp(0.6, ask, secs, true), 0.6, "the reveal plays on");
  // another question part: asked for holdOf(secs) of its time, then its answer step, to t = 1
  const h = S.film.holdOf(secs);
  assert.ok(h >= 0.25 && h <= 0.6);
  for (const u of [0, 0.1, h * 0.5, h]) assert.ok(S.film.askWarp(u, ask, secs, false) <= ask + 1e-9, "hold u=" + u);
  assert.ok(S.film.askWarp(h + 0.05, ask, secs, false) > ask);
  assert.equal(S.film.askWarp(1, ask, secs, false), 1);
  // no ask (a component with no hidden answer): only the quick opening
  assert.equal(S.film.askWarp(0.5, null, secs, false), 0.5);

  // a real beat: a cloze first (not the flow's), then a true / false (the flow's): pulse b7's shape
  const L = { lang: "ar", dir: "rtl", title: "t", skills: [{ id: "s", name: "s" }], items: [
    { id: "c1", type: "cloze", skill: "s", text: "يَظْهَرُ نَشاطُهُ مِنْ خِلالِ {النَّبْضِ}، وَيُمْكِنُ جَسُّهُ في عِدَّةِ {أَماكِنَ}." },
    { id: "t2", type: "truefalse", skill: "s", true: ["النَّبْضُ يُحَسُّ في عِدَّةِ أَماكِن"], false: ["النَّبْضُ يُحَسُّ في القَلْبِ وَحْدَه"] }] };
  const ctx = S.film.ctx(L), text = "أُكْمِلُ الجُمْلَةَ بِالكَلِماتِ المُناسِبَة. النَّبْضُ يُحَسُّ في عِدَّةِ أَماكِنَ مِنَ الجِسْم، لا في القَلْبِ وَحْدَه.";
  for (const layout of ["card", "desk", undefined]) {
    const beat = { id: "b7", items: ["c1", "t2"], text, layout };
    beat.say = S.film.sayBeat(beat, { base: 9 });
    const q = S.film.quizPlan([beat], L, {})[0];
    assert.equal(q.k, 1);
    for (let i = 0; i <= 40; i++) {
      const t = i / 40, c = S.film.compose(beat, L, ctx, t, { quiz: q, base: 9, title: "t" });
      const asking = S.film.asking(beat, L, ctx, t, { quiz: q, base: 9 });
      const leak = shownAnswers(c.board.html, true).filter(([j]) => asking[j]);
      assert.deepEqual(leak, [], `${layout || "frame"} t=${t}: ${JSON.stringify(asking)}`);
    }
    // the answers do come: the true / false verdict in the flow's answer
    assert.ok(shownAnswers(S.film.compose(beat, L, ctx, 1, { quiz: q, base: 9, title: "t" }).board.html).length > 0);
  }
});

// ------------------------------------------------------------------ a film with no pictures (fi3l-madi review)

test("the title is on screen from the start: its words pop in within the first second, the spoken word lifted on top", () => {
  const ctx = ctxOf(AR), base = 4;
  // the voice says the title's words late (at 2 s of 4): they are there long before
  const text = "أَتَعَلَّمُ اليَوْمَ " + AR.title;
  const n = S.film.sayTokens(text).length;
  const beat = { id: "b1", layout: "word", items: [], text, say: { w: Array.from({ length: n }, (_, i) => [(i < 2 ? 0.2 + i * 0.6 : 2 + (i - 2) * 0.5) / base, 0.99]), base, how: "clip" } };
  const at = (sec) => S.film.layoutHtml("word", beat, AR, ctx, sec / base, { title: AR.title });
  const words = (h) => [...h.matchAll(/<span class="fl-word-w"([^>]*)>/g)].map((m) => m[1]);
  assert.ok(words(at(1.2)).length >= 1);
  assert.ok(words(at(1.2)).every((s) => !/opacity/.test(s)), "every word there at 1.2 s: " + words(at(1.2)));
  assert.ok(words(at(0.2)).some((s) => /opacity/.test(s)), "they pop in (not all at once)");
  assert.ok(words(at(2.2)).some((s) => /text-shadow/.test(s)), "the spoken word gets its emphasis on top");
  assert.ok(words(at(4)).every((s) => s === ""), "at rest: plain");
});

test("a rule and its trick stack calmly (no comparison frame); compare draws no column frame; classify's columns hug their cards", () => {
  const ctx = ctxOf(AR), text = "أَتَذَكَّرُ: الزَّمانُ يَمْتَدُّ مِنَ الماضي إِلى الحاضِر. حِيلَتي: أَقْرَأُ الخَطَّ مِنَ اليَمين.";
  const st = Object.assign({ id: "b", layout: "stack", items: ["k1", "k2"], text });
  st.say = S.film.sayBeat(st, { base: 8 });
  for (const t of TS) {
    const h = S.film.layoutHtml("stack", st, AR, ctx, t, {});
    assert.doesNotMatch(h, /-wait|dashed|fl-compare/);
    if (t === 1) assert.equal((h.match(/fl-slot fl-stack-card/g) || []).length, 2);
  }
  const cp = Object.assign({ id: "b", layout: "compare", items: ["f1", "k1"], text });
  cp.say = S.film.sayBeat(cp, { base: 8 });
  for (const t of TS) assert.doesNotMatch(S.film.layoutHtml("compare", cp, AR, ctx, t, {}), /fl-compare-col/);
  assert.match(S.components.classify.slide.css, /\.scl-cols\{[^}]*align-items:start/);
  assert.equal(S.filmkit.layouts.stack.together, true);
  assert.deepEqual(plain(S.filmkit.layouts.compare.fits), ["two"]);
});
