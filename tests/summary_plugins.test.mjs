// Study Loop Kit — the summary's plug-in views and the display-only component kind (contract §4, §8.9, §8.13).
// Two throw-away components are registered in a fresh context (nothing in components/ is needed):
//   "note"  display-only ("answer": "none"): an `always` view, placed at the start, small (two share a row), with
//           its own picture (media: true); and "callout" (the name the core asks for the skill's traps)
//   "pick"  a question whose summary view draws a picture strip candidate
// Checked: the core asks each item's component for its view and names none (except "fact" and the traps' "callout"),
// the budget and `always` rules, the picture strip (each picture once, at most 3 a skill, none without an address),
// the top blocks (summary_top), styles(); and that a display-only item is never scheduled, put on a sheet, recorded
// by the play shell or suggested to the assistant. Imported by tests/run.mjs.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const CORE = ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "voice.js", "scheduler.js", "exchange.js", "summary.js"];

const NOTE = { name: "note", version: 1, answer: "none", marking: "none", summary_top: true,
  verb: { ar: "أَقْرَأُ", fr: "je lis", en: "I read" },
  schema: { type: "object", required: ["text"], properties: {
    kind: { type: "string", enum: ["remember", "careful"], default: "remember" },
    title: { type: "string", minLength: 1, maxLength: 80 },
    text: { type: "string", minLength: 1, maxLength: 240 } } },
  card: "A note to read.", example: { id: "n1", skill: "S1", type: "note", text: "x" } };
const PICK = { name: "pick", version: 1, answer: "selected", marking: "auto",
  verb: { ar: "أَخْتارُ", fr: "je choisis", en: "I choose" },
  schema: { type: "object", required: ["question", "options", "answer"], properties: {
    question: { type: "string" }, options: { type: "array", minItems: 2, items: { type: "string" } }, answer: { type: "string" } } },
  card: "Pick one.", example: { id: "p1", skill: "S1", type: "pick", question: "q", options: ["a", "b"], answer: "a" } };

function load() {
  const ctx = vm.createContext({ console });
  const run = (f) => vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
  for (const f of CORE) run(path.join(ROOT, "app", "core", f));
  run(path.join(ROOT, "app", "components.js"));
  for (const f of ["i18n.js", "paper.js"]) run(path.join(ROOT, "app", "ui", f));
  ctx.__note = NOTE; ctx.__pick = PICK;
  vm.runInContext(`
    SLK.specs.note = __note; SLK.specs.callout = Object.assign({}, __note, { name: "callout", summary_top: false });
    SLK.specs.pick = __pick;
    function noteView(item, ctx) {
      var K = SLK.kit, pic = item.media ? ctx.picture(item.media) : "";
      return { html: "<p class=\\"nt-" + K.esc(item.kind) + "\\">" + (item.title ? "<b>" + K.show(item.title, ctx) + "</b> " : "") +
        K.show(item.text, ctx) + "</p>" + pic, size: "s", place: item.kind === "careful" ? "end" : "start", media: !!pic,
        speech: [item.text], cls: "nt-box" };
    }
    SLK.components.note = { spec: SLK.specs.note, summaryCss: ".nt-box{color:red}",
      paper: { render: function () { return "NOTE ON A SHEET"; }, key: function () { return "-"; } },
      play: { mount: function (el, v, ctx, report) { el.textContent = v.text; } },
      summary: { always: true, max: 2, render: noteView,
        top: function (d, ctx) { return { html: "<p class=\\"map\\">" + d.skills.map(function (s) { return SLK.kit.show(s.name, ctx); }).join(" · ") + "</p>" }; } } };
    SLK.components.callout = { spec: SLK.specs.callout, summary: { always: true, render: noteView } };
    SLK.components.pick = { spec: SLK.specs.pick,
      paper: { render: function (v) { return "<p>" + SLK.kit.esc(v.question) + "</p>"; }, key: function (v) { return SLK.kit.esc(v.answer); } },
      play: { mount: function () {} },
      summary: { render: function (item, ctx) { return { html: "<p>" + SLK.kit.show(item.answer, ctx) + "</p>", speech: [item.answer] }; } } };
  `, ctx);
  return ctx.SLK;
}
const S = load();

const media = (n, crop) => ({ image: "sources/p" + n + ".jpg", alt: "page <" + n + ">", crop: crop || [10, 10, 50, 50], size: [1000, 1400] });
function lesson(items, skills) {
  return { slk: 1, kind: "lesson", id: "xx/1/test/plug", version: "1.0.0", title: "Plug", lang: "en", dir: "ltr",
    skills: skills || [{ id: "S1", name: "One", traps: ["Not the same thing."] }, { id: "S2", name: "Two" }], items };
}
const ITEMS = [
  { id: "p1", skill: "S1", type: "pick", question: "q1", options: ["a", "b"], answer: "a", media: media(1) },
  { id: "p2", skill: "S1", type: "pick", question: "q2", options: ["c", "d"], answer: "c", media: media(1) },
  { id: "p3", skill: "S1", type: "pick", question: "q3", options: ["e", "f"], answer: "e", media: media(2) },
  { id: "n1", skill: "S1", type: "note", text: "Remember one.", media: media(3) },
  { id: "n2", skill: "S1", type: "note", text: "Remember two." },
  { id: "n3", skill: "S1", type: "note", text: "Remember three (over max)." },
  { id: "n4", skill: "S1", type: "note", kind: "careful", text: "Careful." },
  { id: "q1", skill: "S2", type: "pick", question: "q4", options: ["g", "h"], answer: "g", media: media(2) },
  { id: "q2", skill: "S2", type: "pick", question: "q5", options: ["i", "j"], answer: "i", media: media(4) },
  { id: "q3", skill: "S2", type: "pick", question: "q6", options: ["k", "l"], answer: "k", media: media(5) },
  { id: "q4", skill: "S2", type: "pick", question: "q7", options: ["m", "n"], answer: "m", media: media(6) },
  { id: "q5", skill: "S2", type: "pick", question: "q8", options: ["o", "p"], answer: "o", media: media(7) }
];
const url = (p) => "data:image/jpeg;base64," + p.replace(/[^a-z0-9]/g, "");

test("summary plug-ins: the core asks each item's component for its view and names no component", () => {
  const src = fs.readFileSync(path.join(ROOT, "app", "core", "summary.js"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  const names = fs.readdirSync(path.join(ROOT, "components")).filter((n) => fs.existsSync(path.join(ROOT, "components", n, "component.json")));
  for (const n of names) {
    if (n === "fact" || n === "callout") continue; // the facts list and the traps' "careful" callout (§8.9)
    assert.ok(!new RegExp("[\"']" + n + "[\"']").test(src), "app/core/summary.js names " + n);
  }
  assert.ok(plain(S.summary.kinds()).includes("note") && plain(S.summary.kinds()).includes("pick"));
});

test("summary plug-ins: always views up to max, then one view per component within the budget", () => {
  const d = plain(S.summary.data(lesson(ITEMS)));
  assert.deepEqual(d.skills[0].views.map((v) => v.item), ["n1", "n2", "p1"], "note: always, max 2 (n3, n4 left out); pick: 1 (no fact: budget 2, one per component)");
  assert.deepEqual(d.skills[0].views.map((v) => v.place), ["start", "start", null]);
  assert.deepEqual(d.skills[0].views.map((v) => v.size), ["s", "s", "m"]);
  assert.deepEqual(d.skills[0].views[0].speech, ["Remember one."]);
  assert.ok(S.summary.speech(S.summary.data(lesson(ITEMS)), 0, "en").includes("Remember two."));
});

test("summary plug-ins: places, small views in one row, the traps through the careful callout", () => {
  const html = S.summary.html(S.summary.data(lesson(ITEMS)), { assetUrl: url });
  const one = html.slice(html.indexOf('data-skill="S1"'), html.indexOf('data-skill="S2"'));
  assert.ok(one.indexOf("sm-row") < one.indexOf('<div class="sm-view sm-x-pick" data-item="p1"'), "start views come before the middle ones");
  assert.equal((one.match(/class="sm-row"/g) || []).length, 1, "two small views share one row");
  assert.match(one, /<div class="sm-row"><div class="sm-view nt-box sm-sz-s" data-item="n1">[\s\S]*<div class="sm-view nt-box sm-sz-s" data-item="n2">/);
  assert.match(one, /data-item="S1-traps"><p class="nt-careful"><b>Watch out<\/b> Not the same thing\.<\/p><\/div>/, "the trap drawn by the callout");
  assert.ok(!one.includes("sm-trap"));
});

test("summary pictures: each picture once in the summary, at most 3 a skill, none without an address, alt as caption", () => {
  const d = S.summary.data(lesson(ITEMS));
  assert.deepEqual(plain(d.skills[0].pictures.map((p) => p.item)), ["p1", "p3", "n1", "n2"].filter((x) => x !== "n2"), "p2 repeats p1's picture");
  const html = S.summary.html(d, { assetUrl: url });
  const figs = (html.match(/<figure class="sm-fig" data-item="([^"]+)"/g) || []).map((x) => x.match(/data-item="([^"]+)"/)[1]);
  assert.deepEqual(figs, ["p1", "p3", "q2", "q3", "q4"], "n1 draws its own picture (media: true); q1 = p3's picture, already shown; 3 at most in S2");
  assert.ok(html.includes("<figcaption dir=\"auto\">page &lt;1&gt;</figcaption>"), "the alt as caption, escaped");
  assert.ok(html.indexOf("sm-pics") < html.indexOf("sm-row"), "the strip comes first, under the skill's name");
  const none = S.summary.html(d, {});
  assert.ok(!none.includes("sm-pics") && !none.includes("slk-pic"), "no address: left out silently");
  const partial = S.summary.html(d, { assetUrl: (p) => (p.endsWith("p1.jpg") ? url(p) : null) });
  assert.deepEqual((partial.match(/class="sm-fig" data-item="([^"]+)"/g) || []).length, 1);
});

test("summary top blocks: a component with summary_top draws under the title; its CSS is in styles()", () => {
  const d = S.summary.data(lesson(ITEMS));
  const blocks = S.summary.blocks(d, {});
  // the top blocks in name order: the real lesson map (components/diagram) first, then this test's "note"
  assert.match(blocks[1], /^<section class="sm-top sm-top-diagram">/);
  assert.match(blocks[2], /^<section class="sm-top sm-top-note"><p class="map">One · Two<\/p><\/section>$/);
  assert.equal(blocks.filter((b) => b.includes("sm-top-callout")).length, 0, "callout has no summary_top");
  assert.ok(S.summary.styles().includes(".nt-box{color:red}") && S.summary.styles().startsWith(S.summary.css));
  assert.ok(S.summary.styles().includes(".sm-steps"), "the bundled components' summary.css");
  const empty = S.summary.blocks(S.summary.data(lesson([], [{ id: "S1", name: "x" }])), {});
  assert.ok(!empty.some((b) => b.includes("sm-top")), "an empty summary has no top block");
});

test("summary plug-ins: a view that throws is left out and listed; a hostile view is the component's own test", () => {
  const S2 = load();
  S2.components.pick.summary.render = () => { throw new Error("boom"); };
  const d = plain(S2.summary.data(lesson(ITEMS)));
  assert.deepEqual(d.skills[0].views.map((v) => v.item), ["n1", "n2"]);
  assert.ok(d.problems.some((p) => p.item === "p1" && p.error === "boom"));
});

test("display-only: SLK.kit.display and both loaders' lint (fixture 33)", () => {
  assert.equal(S.kit.display("note"), true);
  assert.equal(S.kit.display("pick"), false);
  assert.equal(S.kit.display("nope"), false);
  assert.equal(S.lesson.isDisplay(NOTE), true);
  const r = S.lesson.load(lesson([{ id: "n1", skill: "S2", type: "note", text: "x" }, { id: "p1", skill: "S1", type: "pick", question: "q", options: ["a", "b"], answer: "a" }]), S.specs);
  assert.deepEqual(plain(r.warnings.map((w) => w.path)), ["skills[1]"]);
});

test("display-only: never scheduled, never on a sheet, never recorded, never asked of the assistant", () => {
  const L = S.lesson.load(lesson(ITEMS.concat([{ id: "o1", skill: "S2", type: "note", text: "Only to read." }])), S.specs).lesson;
  const state = { lessons: [L], events: [], profile: {}, pending: { requests: [] } };
  for (const seed of ["a", "b", "c", "d"]) {
    const s = S.scheduler.session(state, "2026-12-03T18:00:00Z", { seed, size: 20 });
    assert.ok(s.items.length > 0 && s.items.every((x) => x.type !== "note"), "session " + seed);
    for (const recipe of ["check", "review"]) {
      const sh = S.scheduler.sheet(state, "2026-12-03T18:00:00Z", { seed, recipe });
      assert.ok(sh.items.every((x) => x.type !== "note"), recipe);
    }
  }
  // a skill with only display items: nothing to schedule
  const only = S.lesson.load(lesson([{ id: "n1", skill: "S1", type: "note", text: "x" }], [{ id: "S1", name: "x" }]), S.specs).lesson;
  assert.deepEqual(plain(S.scheduler.session({ lessons: [only], events: [] }, "2026-12-03T18:00:00Z", {}).items), []);
  // the paper shell leaves a display variant off the sheet, points too
  const vs = [S.kit.variant(L.items.find((x) => x.id === "n1"), "k1"), S.kit.variant(L.items.find((x) => x.id === "p1"), "k1")];
  const b = S.paper.build(L, vs, { seed: "k1" });
  assert.equal(b.sheet.length, 2, "the title block and the one question");
  assert.ok(!b.sheet.join("").includes("NOTE ON A SHEET"));
  assert.equal(b.total, 1);
  // the assistant is never asked for display items as practice
  const reg = { note: NOTE, pick: PICK };
  const ev = (item, score, t) => ({ id: "e-" + item + t, t: "2026-12-0" + t + "T10:00:00Z", lesson: L.id, skill: "S2", item: item + "#x",
    component: "pick", score, max: 1, support: "none", response: "selected", where: "app", by: "auto", status: "final" });
  const st2 = { lessons: [L], events: [ev("q1", 1, 1)], child: {}, requests: [] };
  const reqs = plain(S.exchange.requests(st2, "2026-12-03T10:00:00Z", { registry: reg }));
  assert.ok(reqs.every((q) => q.component !== "note"), JSON.stringify(reqs));
});

test("kit.callouts: a book picture with dots, leader lines and labels beside it; escaped; no crop size: a list", () => {
  const m = { image: "sources/p1.jpg", alt: "<map>", crop: [10, 20, 50, 40], size: [1000, 1000] };
  const spots = [{ x: 10, y: 20, text: "<img src=x onerror=1>" }, { x: 80, y: 22, text: "٣ right" }, { x: 12, y: 21, text: "left 2" }, { x: 50, y: 50, text: "" }];
  const h = S.kit.callouts(m, "data:image/jpeg;base64,AA", spots, { ctx: { digits: "western" } });
  assert.ok(!/<img src=x/.test(h) && h.includes("&lt;img src=x onerror=1&gt;") && h.includes("3 right"));
  assert.equal((h.match(/<line /g) || []).length, 3, "one leader line per labelled spot");
  assert.match(h, /aspect-ratio:500 \/ 400/, "the crop's own proportions");
  assert.match(h, /aria-label="&lt;map&gt;"/);
  const ys = [...h.matchAll(/top:([0-9.]+)%;right:104%/g)].map((x) => +x[1]);
  assert.equal(ys.length, 2);
  assert.ok(Math.abs(ys[1] - ys[0]) >= 14 - 1e-9, "labels on one side kept apart: " + ys);
  assert.equal(S.kit.callouts(m, null, spots), "", "no address: nothing");
  const list = S.kit.callouts({ image: "a.jpg", crop: [0, 0, 50, 50] }, "u.jpg", spots, {});
  assert.ok(list.includes("<ol") && !list.includes("<line"), "a crop without size: the photo and a numbered list");
});
