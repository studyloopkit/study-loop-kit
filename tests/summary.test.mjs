// Study Loop Kit — the lesson summary and "Download as PDF" (Stage 8, contract §8.9): SLK.summary's data from the
// history lesson and from a lesson with no fact item, the rule for the other items, escaping of hostile text, the
// blocks the paper shell lays out (page-break structure), the speech, and SLK.native.print with and without a stub
// Capacitor (the Android app). The A4 layout itself is checked in headless Chrome (print-to-PDF), outside the repo.
// Imported by tests/run.mjs.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const CORE = ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "voice.js", "summary.js"];

function load() {
  const ctx = vm.createContext({ console });
  for (const f of CORE) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "core", f), "utf8"), ctx, { filename: f });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "components.js"), "utf8"), ctx, { filename: "components.js" });
  return ctx.SLK;
}
const S = load();
function lesson(rel) {
  const r = S.lesson.load(fs.readFileSync(path.join(ROOT, rel), "utf8"), S.specs);
  return Object.assign({}, r.lesson, { items: r.lesson.items.filter((it) => r.accepted.includes(it.id)) });
}
const HISTORY = lesson("packs/dz/3ap/history/t1-d1/lesson.json");
const MATH = lesson("packs/dz/3ap/mathematics/b2/lesson.json");

test("summary: the history lesson — per skill its facts, its orders to learn, one view, its traps; nothing invented", () => {
  const d = plain(S.summary.data(HISTORY));
  assert.equal(d.title, HISTORY.title);
  assert.equal(d.dir, "rtl");
  assert.equal(d.empty, false);
  assert.deepEqual(d.skills.map((s) => s.id), ["S1", "S2", "S3", "S4"]);
  assert.deepEqual(d.skills.map((s) => s.color), [0, 1, 2, 3]);
  assert.deepEqual(d.skills.map((s) => s.facts.map((f) => f.item)), [["a7", "a8"], ["b6"], ["c6", "c7", "c8"], ["d12", "d13"]]);
  assert.deepEqual(d.skills.map((s) => s.views.map((v) => v.kind + ":" + v.item)), [["classify:a1"], ["match:b1"], ["classify:c1"],
    ["sequence:d1", "sequence:d2", "sequence:d3", "sequence:d4", "sequence:d5", "match:d7"]], "every order the sheet may ask (the months, the holidays, the parts of the day)");
  const facts = HISTORY.items.filter((it) => it.type === "fact");
  for (const s of d.skills) for (const f of s.facts) {
    const it = facts.find((x) => x.id === f.item);
    assert.equal(f.term, it.front);
    assert.equal(f.meaning, it.back);
    assert.equal(f.example, it.example || null);
  }
  assert.deepEqual(d.skills.map((s) => s.traps), plain(HISTORY.skills.map((s) => s.traps)));
  assert.deepEqual(d.skills.map((s) => s.practise.length), [0, 0, 0, 0]);
  // the views come from the components' summary.js (the core names none): sequence, classify and match here
  const seq = d.skills[3].views[0], d1 = HISTORY.items.find((it) => it.id === "d1");
  assert.deepEqual(seq.speech, [d1.steps.join("، ")], "every step, in order");
  assert.equal(seq.src.id, "d1");
  const seqHtml = S.summary.view(d1, { lang: "ar" });
  assert.ok(seqHtml.startsWith('<div class="sm-view sm-seq sm-timeline" data-item="d1">'), seqHtml.slice(0, 120));
  assert.ok(seqHtml.includes("<span>الأَقْدَم</span>") && seqHtml.includes("<span>الأَحْدَث</span>"), "the end names");
  assert.equal((seqHtml.match(/<li>/g) || []).length, d1.steps.length);
  const cl = d.skills[0].views[0], a1 = HISTORY.items.find((it) => it.id === "a1");
  assert.ok(cl.speech.every((line) => line.split("، ").length <= 3), "a group shows 3 examples (the rest behind «more» on screen)");
  assert.ok(Object.values(a1.groups).some((g) => g.length > 3));
  assert.deepEqual(plain(S.summary.kinds()).filter((n) => ["sequence", "classify", "match"].includes(n)), ["classify", "match", "sequence"]);
  const screen = S.summary.html(S.summary.data(HISTORY), { screen: true }), paper = S.summary.blocks(S.summary.data(HISTORY), {}).join("");
  assert.match(screen, /<details class="sm-fold"><summary>المَزيد/);
  assert.ok(!/sm-fold/.test(paper), "never on paper");
  assert.match(paper, /class="sm-unrev"/, "a lesson no teacher reviewed says so");
  assert.equal(cl.speech.length, 4);
});

test("summary: a lesson with no fact item is still a useful page (the teacher's words, the traps)", () => {
  // each skill draws its number line (number_line/summary.js: the line read, or one worked jump), so no practise line
  const dl = plain(S.summary.data(MATH));
  assert.deepEqual(dl.skills.map((s) => s.views.map((v) => v.kind + ":" + v.item)), [["number_line:a4"], ["number_line:b1"], ["number_line:c3"], ["number_line:d3"]]);
  assert.deepEqual(dl.skills.map((s) => s.practise), [[], [], [], []]);
  assert.deepEqual(dl.skills[2].views[0].speech, ["مِنْ 300 إِلى 500، كُلُّ خُطْوَةٍ = 10", dl.skills[2].views[0].speech[1]]);
  assert.match(dl.skills[2].views[0].speech[1], /^\d+ \+ \d+ = \d+$/, "one worked jump");
  // without its number lines (components with no summary view): the teacher's words
  const BARE = Object.assign({}, MATH, { items: MATH.items.filter((it) => it.type !== "number_line") });
  const d = plain(S.summary.data(BARE));
  assert.equal(d.empty, false);
  for (const [k, s] of d.skills.entries()) {
    assert.deepEqual(s.facts, []);
    assert.deepEqual(s.views, []);
    assert.deepEqual(s.practise, [MATH.skills[k].teacher_wording]);
    assert.ok(s.traps.length >= 1);
  }
  const html = S.summary.html(d);
  assert.equal((html.match(/class="sm-do"/g) || []).length, 4);
  // each trap is a "careful" callout box (components/callout, §8.9), with the trap's text and the «اِنْتِباه» heading
  // ONE careful box a skill, its traps a line each (a list when there are several)
  const withTraps = MATH.skills.filter((s) => (s.traps || []).length);
  assert.equal((html.match(/<div class="sm-view co-sm co-sm-careful" data-item="S\d-traps">/g) || []).length, withTraps.length);
  assert.equal((html.match(/class="c-callout co-k-careful"/g) || []).length, withTraps.length);
  assert.equal((html.match(/<li dir="auto">/g) || []).length, withTraps.filter((s) => s.traps.length > 1).reduce((a, s) => a + s.traps.length, 0));
  assert.ok(!html.includes("class=\"sm-trap\""), "no plain trap line once the callout is installed");
  for (const s of MATH.skills) for (const t of s.traps) assert.ok(html.includes(S.kit.show(t, { digits: "western" })), "the trap's own text");
  // without teacher's words: the first 3 instructions of its items, never one with a gap
  const L = { slk: 1, kind: "lesson", id: "x/y/z/w", title: "T", lang: "en", skills: [{ id: "S1", name: "Adding" }], items: [
    { id: "a", skill: "S1", type: "choice", prompt: "I fill the … gap", question: "2 + 2 = …", options: ["4", "5"], answer: "4" },
    { id: "b", skill: "S1", type: "choice", prompt: "I choose", question: "q", options: ["x", "y"], answer: "x" },
    { id: "c", skill: "S1", type: "choice", prompt: "I choose", question: "q", options: ["x", "y"], answer: "x" },
    { id: "d", skill: "S1", type: "truefalse", prompt: "I say true or false" }] };
  assert.deepEqual(plain(S.summary.data(L).skills[0].practise), ["I choose", "I say true or false"]);
  // a skill with nothing at all, and an empty lesson
  const E = { title: "Empty", lang: "fr", skills: [{ id: "S1", name: "Rien" }], items: [] };
  const de = S.summary.data(E);
  assert.equal(de.empty, true);
  assert.ok(S.summary.html(de).includes("Cette leçon n’a encore rien à résumer."));
  assert.equal(S.summary.data(null).skills.length, 0);
});

test("summary: the optional skill summary comes first; gaps (… __ {}) are questions, never summarised", () => {
  const L = { lang: "ar", title: "د", skills: [{ id: "S1", name: "مهارة", summary: "جُمْلَةٌ أُولى. جُمْلَةٌ ثانِيَة.", pages: 12 }], items: [
    { id: "c1", skill: "S1", type: "classify", groups: { "أ": ["حَديقَـ…", "ب"], "ج": ["د", "هـ"] } },
    { id: "c2", skill: "S1", type: "classify", groups: { "أ": ["و", "ز"], "ج": ["ح", "ط"] } },
    { id: "m1", skill: "S1", type: "match", pairs: [["a", "__"], ["b", "c"]] },
    { id: "s1", skill: "S1", type: "sequence", steps: ["1", "2", "{3}"] }] };
  const d = S.summary.data(L), s = d.skills[0];
  assert.equal(s.summary, "جُمْلَةٌ أُولى. جُمْلَةٌ ثانِيَة.");
  assert.equal(s.pages, "12");
  assert.deepEqual(plain(s.views.map((v) => v.item)), ["c2"], "no fact: up to 2 views, one per kind, gaps skipped");
  const html = S.summary.blocks(d)[1];
  assert.ok(html.indexOf("sm-sum") < html.indexOf("sm-groups"), "summary first");
  assert.ok(html.indexOf("sm-name") < html.indexOf("sm-sum"));
});

test("summary: every lesson text is escaped (hostile lesson), and ids in attributes too", () => {
  const evil = "<script>alert(1)</script><img src=x onerror=alert(2)>\"'&";
  const L = { lang: "en", title: evil, skills: [{ id: "S\"1", name: evil, summary: evil, pages: evil, traps: [evil] }], items: [
    { id: "f\"1", skill: "S\"1", type: "fact", front: evil, back: evil, example: evil },
    { id: "s1", skill: "S\"1", type: "sequence", steps: [evil, "b", "c"], ends: [evil, evil] },
    { id: "m1", skill: "S\"2", type: "match", pairs: [[evil, "b"], ["c", "d"]] }] };
  L.skills.push({ id: "S\"2", name: "x" });
  const L2 = Object.assign({}, L, { items: L.items.concat([{ id: "k1", skill: "S\"2", type: "classify", groups: { [evil]: [evil], b: ["c"] } },
    { id: "m2", skill: "S\"2", type: "match", pairs: [[evil, "b"], ["c", "d"]], columns: [evil, evil] }]) });
  const html = S.summary.html(S.summary.data(L2), { g: "f" }) + S.summary.blocks(S.summary.data(L2)).join("");
  assert.ok(!/<script|<img|onerror=alert\(2\)>|"'&</.test(html), "no raw markup");
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.ok(html.includes('data-skill="S&quot;1"') && html.includes('data-item="f&quot;1"'));
  // only the theme's colours: no style attribute from a lesson
  assert.ok(!/style=/.test(html));
});

test("summary: blocks are the page-break structure — the header, then each skill as small parts with its colour", () => {
  const d = S.summary.data(HISTORY);
  const blocks = S.summary.blocks(d, { g: "m" });
  assert.match(blocks[0], /^<header class="sm-head">/);
  // then the lesson map (components/diagram summary.top: the title, each skill a branch with its colour)
  assert.match(blocks[1], /^<section class="sm-top sm-top-diagram">/);
  d.skills.forEach((s) => assert.ok(blocks[1].includes("sm-c" + s.color) && blocks[1].includes(S.kit.show(s.name, d)), "the map names skill " + s.id));
  const parts = d.skills.map((s) => s.facts.length + s.views.length + (s.traps.length ? 1 : 0) + s.practise.length);
  assert.equal(blocks.length, 2 + parts.reduce((a, b) => a + b, 0));
  let k = 2;
  d.skills.forEach((s, i) => {
    const mine = blocks.slice(k, k + parts[i]);
    k += parts[i];
    mine.forEach((b, j) => {
      assert.match(b, new RegExp("^<section class=\"sm-skill sm-c" + s.color + (j === 0 ? " sm-first" : " sm-more") + (j === mine.length - 1 ? " sm-last" : "") + "\""));
      assert.equal((b.match(/<section/g) || []).length, 1, "one element per block");
      assert.equal(/<h2/.test(b), j === 0, "the skill's name only in its first part, with its first content");
    });
    assert.ok(/sm-fact|sm-view|sm-do|sm-trap/.test(mine[0]), "a heading never stands alone");
  });
  // the trap's heading (a careful callout) follows the child's gender in Arabic; neutral without one
  const head = (w) => '<b class="co-head" dir="auto">' + w + ":</b>";
  assert.ok(blocks.join("").includes(head("اِنْتَبِهْ")));
  assert.ok(S.summary.blocks(d, { g: "f" }).join("").includes(head("اِنْتَبِهي")));
  assert.ok(S.summary.blocks(d).join("").includes(head("اِنْتِباه")));
  // Western digits unless the lesson says eastern
  const east = S.summary.html(S.summary.data(Object.assign({}, HISTORY, { digits: "eastern" })));
  assert.ok(east.includes("١٩٤٥") && !east.includes("1945"));
  assert.ok(S.summary.html(d).includes("1945"));
  assert.match(S.summary.css, /\.sm-screen/);
  assert.match(S.summary.css, /\.page-summary/);
});

test("summary: what the device voice reads — a skill's lines, numbers as words, never markup", () => {
  const d = S.summary.data(HISTORY);
  const s4 = S.summary.speech(d, 3, "ar");
  assert.ok(s4.startsWith(HISTORY.skills[3].name));
  assert.ok(s4.includes("أَلْفٌ وَتِسْعُمِائَةٍ") && !/\d/.test(s4), s4.slice(0, 200));
  const all = S.summary.speech(d, -1, "ar");
  assert.ok(all.startsWith(HISTORY.title) && all.includes(HISTORY.skills[0].name) && all.includes(HISTORY.skills[3].name));
  assert.equal(S.summary.speech(d, 9, "ar"), "");
  assert.equal(S.summary.jobName(HISTORY), HISTORY.title + " - مُلَخَّصُ الدَّرْس", "a name a parent finds later");
  assert.equal(S.summary.jobName({ id: "../<x>" }), "x - مُلَخَّصُ الدَّرْس");
  assert.equal(S.summary.jobName({ title: "a/b:c*?<>|", lang: "fr" }), "a b c - Résumé de la leçon");
  assert.equal(S.summary.jobName({}), "lesson - مُلَخَّصُ الدَّرْس");
  assert.ok(S.summary.minutes(d) >= 1);
});

// ------------------------------------------------------------------ SLK.native.print (the Android app and the web)

function nativeWorld(o = {}) {
  const calls = [], prints = [], doc = { title: "حَلْقَةُ المُراجَعَة", readyState: "complete", addEventListener() {} };
  const timers = [];
  const sb = { console, document: doc, setTimeout: (f) => { timers.push(f); return 0; }, clearTimeout() {},
    print: () => prints.push(doc.title), location: { hostname: "localhost", protocol: "https:", hash: "" },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: {} };
  if (!o.web) {
    sb.Capacitor = { isNativePlatform: () => true, Plugins: { SlkNative: {
      print: (a) => { calls.push(["print", a]); return o.fail ? Promise.reject(new Error("old app")) : Promise.resolve(); },
      takeOpened: () => Promise.resolve({}), addListener() {} } } };
  }
  const ctx = vm.createContext(sb);
  for (const f of ["core/slk.js", "core/release.js", "ui/native.js"]) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", f), "utf8"), ctx, { filename: f });
  return { N: sb.SLK.native, calls, prints, doc, timers };
}

test("native.print: the Android app asks the plugin (Android's print screen), never window.print", async () => {
  const w = nativeWorld();
  assert.equal(await w.N.print("dz-3ap-history-t1-d1-summary"), true);
  assert.deepEqual(plain(w.calls), [["print", { name: "dz-3ap-history-t1-d1-summary" }]]);
  assert.deepEqual(w.prints, []);
  await w.N.print(null); // the paper view's Print: the page title names the job
  assert.deepEqual(plain(w.calls[1]), ["print", { name: "حَلْقَةُ المُراجَعَة" }]);
  await w.N.print("a/b:c*?\u0000<d>");
  assert.equal(w.calls[2][1].name, "a b c d");
});

test("native.print: an older app without the plugin's print falls back to window.print", async () => {
  const w = nativeWorld({ fail: true });
  assert.equal(await w.N.print("x-summary"), true);
  assert.deepEqual(w.prints, ["x-summary"]);
});

test("native.print: on the web, window.print with the job as the page title (the PDF's name), restored after", async () => {
  const w = nativeWorld({ web: true });
  assert.equal(await w.N.print("dz-3ap-history-t1-d1-summary"), true);
  assert.deepEqual(w.prints, ["dz-3ap-history-t1-d1-summary"]);
  w.timers.forEach((f) => f());
  assert.equal(w.doc.title, "حَلْقَةُ المُراجَعَة");
  await w.N.print();
  assert.deepEqual(w.prints[1], "حَلْقَةُ المُراجَعَة", "no job: the title stays");
});

test("every print button of the app goes through SLK.native.print; the plugin and the page agree", () => {
  const screens = fs.readFileSync(path.join(ROOT, "app/ui/screens.js"), "utf8");
  const direct = screens.split("\n").filter((l) => /root\.print\(/.test(l));
  assert.equal(direct.length, 1, "only printNow's fallback calls window.print: " + direct.join(" | "));
  assert.match(screens, /SLK\.native\.print\(/);
  assert.match(screens, /"btn-paper-print"\)\.addEventListener\("click", printNow\)/);
  const java = fs.readFileSync(path.join(ROOT, "android/app/src/main/java/org/studyloopkit/shell/SlkNativePlugin.java"), "utf8");
  assert.match(java, /@PluginMethod\s+public void print\(PluginCall call\)/);
  assert.match(java, /createPrintDocumentAdapter\(job\)/);
  assert.match(java, /PrintManager/);
  assert.match(fs.readFileSync(path.join(ROOT, "app/ui/native.js"), "utf8"), /call\("print", \{ name:/);
  // the summary's scripts are in the page and in the offline copy
  const index = fs.readFileSync(path.join(ROOT, "app/index.html"), "utf8"), sw = fs.readFileSync(path.join(ROOT, "app/sw.js"), "utf8");
  for (const f of ["core/summary.js", "ui/summary.js"]) {
    assert.ok(index.includes('<script src="' + f + '"></script>'), f);
    assert.ok(sw.includes('"' + f + '"'), f);
  }
  assert.ok(index.indexOf("ui/summary.js") > index.indexOf("ui/screens.js"), "after the screens it hooks into");
});

test("summary UI: hooks only (Lessons buttons, a Home card), its words in three languages, no child data", () => {
  const src = fs.readFileSync(path.join(ROOT, "app/ui/summary.js"), "utf8");
  const ctx = vm.createContext({ console });
  vm.runInContext(src, ctx, { filename: "summary.js" });
  const W = ctx.SLK.summaryUi.words;
  assert.deepEqual(Object.keys(W).sort(), ["ar", "en", "fr"]);
  for (const k of Object.keys(W.en)) for (const l of ["ar", "fr"]) assert.ok(W[l][k], l + " " + k);
  assert.equal(W.ar.summary, "المُلَخَّص");
  assert.equal(W.ar.pdf, "المُلَخَّصُ + وَرَقَة (PDF)", "says what the file holds, next to «وَرَقَةُ تَدْريب»");
  for (const l of ["ar", "fr", "en"]) for (const v of Object.values(W[l])) assert.ok(!/recipe|component|JSON|registry|sync/i.test(v), v);
  assert.match(src, /SLK\.screens\.lessonButtons\.push\(lessonButton, pdfButton\)/);
  assert.match(src, /SLK\.screens\.cards\.push\(homeCard\)/);
  assert.ok(!/localStorage\.setItem\("slk\./.test(src), "nothing in the store's own keys (backups)");
});
