// Study Loop Kit — the summary's finishing rules (contract §4, §8.9): each book picture ONCE in the whole summary
// (the same image with crops overlapping by half or more is one picture; the item that draws its picture itself,
// "own_media", has it first), the film skipping the plain picture of such an item, a skill's traps in ONE careful box,
// a spare view that only repeats the skill's words left out, an alias that names a kind filling that kind, the
// bundle refusing an alias two components claim, display items never counted or recorded as questions, the lesson
// map's key words from the lesson's own answers. Imported by tests/run.mjs.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const CORE = ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "voice.js", "scheduler.js", "summary.js", "film.js"];

function load() {
  const ctx = { console };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  const run = (f) => vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
  for (const f of CORE) run(path.join(ROOT, "app", "core", f));
  run(path.join(ROOT, "app", "components.js"));
  for (const f of ["i18n.js", "paper.js"]) run(path.join(ROOT, "app", "ui", f));
  return ctx.SLK;
}
const S = load();
const au = (p) => "data:image/jpeg;base64," + String(p).replace(/[^a-z0-9]/gi, "");
const M = { image: "sources/p1.jpg", crop: [10, 10, 50, 50], size: [1000, 800], alt: "صورة" };
const lesson = (items, skills, extra = {}) => Object.assign({ slk: 1, kind: "lesson", id: "xx/1/test/u1", version: "1.0.0", title: "دَرْس",
  lang: "ar", dir: "rtl", skills: skills || [{ id: "S1", name: "أ" }, { id: "S2", name: "ب" }], items }, extra);
const imgs = (html) => (html.match(/<img /g) || []).length;

test("kit: samePicture (same image, crops overlapping by half or more) and ownMedia (component.json own_media)", () => {
  assert.equal(S.kit.samePicture(M, Object.assign({}, M)), true);
  assert.equal(S.kit.samePicture({ image: "a", crop: [57, 12, 33, 32] }, { image: "a", crop: [58, 12.6, 32, 29.4] }), true, "nearly the same crop");
  assert.equal(S.kit.samePicture({ image: "a", crop: [0, 0, 50, 50] }, { image: "a", crop: [50, 50, 50, 50] }), false, "two parts of a page");
  assert.equal(S.kit.samePicture({ image: "a", crop: [40, 40, 10, 10] }, { image: "a" }), false, "a detail is not the whole page");
  assert.equal(S.kit.samePicture({ image: "a" }, { image: "b" }), false);
  assert.deepEqual(plain(S.specs.diagram.own_media), { kind: ["picture"] });
  assert.equal(S.kit.ownMedia({ type: "diagram", kind: "picture", media: M }), true);
  assert.equal(S.kit.ownMedia({ type: "diagram", kind: "map", media: M }), false);
  assert.equal(S.kit.ownMedia({ type: "diagram", kind: "picture" }), false, "no media: nothing to draw");
  assert.equal(S.kit.ownMedia({ type: "callout", kind: "remember", media: M }), false);
});

test("summary: one book picture is drawn once, by the picture diagram that writes its labels on it", () => {
  const L = lesson([
    { id: "f1", skill: "S1", type: "fact", front: "س", back: "ج", media: M },
    { id: "k1", skill: "S1", type: "callout", kind: "remember", text: "نَصّ", media: M },
    { id: "k2", skill: "S2", type: "callout", kind: "tip", text: "نَصّ 2", media: Object.assign({}, M, { crop: [11, 11, 49, 48] }) },
    { id: "d1", skill: "S2", type: "diagram", kind: "picture", media: M, spots: { "أ": [10, 10], "ب": [80, 80] } },
    { id: "c1", skill: "S2", type: "choice", question: "س؟", options: ["أ", "ب"], answer: "أ", media: M }]);
  const r = S.lesson.load(L, S.specs);
  for (const screen of [false, true]) {
    const html = S.summary.html(S.summary.data(r.lesson, { assetUrl: au }), { assetUrl: au, screen });
    const wide = screen ? 2 : 1; // on screen the diagram draws the picture twice: wide (labels) and narrow (numbers), one shows
    assert.equal(imgs(html), wide, "one picture in the whole summary (" + (screen ? "screen" : "paper") + ")");
    assert.ok(/data-item="d1"[\s\S]*?<img /.test(html), "the diagram has it");
    assert.ok(/data-item="k1"><div class="c-callout co-k-remember">/.test(html), "the box is still there, without the picture");
  }
  // two pictures that are not the same both show
  const L2 = lesson([
    { id: "f1", skill: "S1", type: "fact", front: "س", back: "ج", media: M },
    { id: "f2", skill: "S1", type: "fact", front: "س2", back: "ج2", media: Object.assign({}, M, { crop: [60, 60, 40, 40] }) }]);
  assert.equal(imgs(S.summary.html(S.summary.data(L2, { assetUrl: au }), { assetUrl: au })), 2);
  // a second picture diagram on the same picture lists its labels
  const L3 = lesson([
    { id: "d1", skill: "S1", type: "diagram", kind: "picture", media: M, spots: { "أ": [10, 10], "ب": [80, 80] } },
    { id: "d2", skill: "S2", type: "diagram", kind: "picture", media: M, spots: { "ج": [20, 20], "د": [70, 70] } }]);
  const h3 = S.summary.html(S.summary.data(L3, { assetUrl: au }), { assetUrl: au });
  assert.equal(imgs(h3), 1);
  assert.match(h3, /data-item="d2"[\s\S]*?<ol class="dg-labels"><li dir="auto">ج<\/li>/);
});

test("film: a picture diagram's beat shows no plain picture before it (own_media)", () => {
  const L = lesson([
    { id: "d1", skill: "S1", type: "diagram", kind: "picture", media: M, spots: { "أ": [10, 10], "ب": [80, 80] } },
    { id: "c1", skill: "S1", type: "choice", question: "س؟", options: ["أ", "ب"], answer: "أ", media: M },
    { id: "f1", skill: "S1", type: "fact", front: "س", back: "ج", media: Object.assign({}, M, { crop: [60, 60, 40, 40] }) }]);
  assert.deepEqual(plain(S.film.parts({ items: ["d1", "c1", "f1"] }, L)).map((p) => p.kind + (p.id ? ":" + p.id : "")),
    ["item:d1", "item:c1", "pic", "item:f1"], "the diagram draws it; the choice after it does not repeat it");
});

test("summary: a skill's traps are ONE careful box, a line each", () => {
  const L = lesson([{ id: "f1", skill: "S1", type: "fact", front: "س", back: "ج" }],
    [{ id: "S1", name: "أ", traps: ["مِلْيونَيْ سَنَة، لا أَلْفَيْ سَنَة", "مَوْقِعٌ أَثَرِيّ، لا مَتْحَف"] }]);
  const html = S.summary.html(S.summary.data(L), { g: "f" });
  assert.equal((html.match(/co-k-careful/g) || []).length, 1);
  assert.match(html, /<div class="co-multi"><b class="co-head" dir="auto">اِنْتَبِهي:<\/b><ul class="co-list"><li dir="auto">مِلْيونَيْ سَنَة، لا أَلْفَيْ سَنَة<\/li><li dir="auto">مَوْقِعٌ/);
  const one = S.summary.html(S.summary.data(lesson([], [{ id: "S1", name: "أ", traps: ["واحِد"] }])));
  assert.ok(!one.includes("co-list"), "one trap: one line");
});

test("summary: a spare view that only repeats the skill's own words is left out", () => {
  const sum = "الآثارُ القَديمَةُ هِيَ كُلُّ مُخَلَّفاتِ الإِنْسانِ في العَصْرِ القَديم.";
  const items = [{ id: "z1", skill: "S1", type: "cloze", text: "الآثارُ القَديمَةُ هِيَ كُلُّ {مُخَلَّفاتِ} الإِنْسانِ في {العَصْرِ} القَديمِ." }];
  const same = S.summary.data(lesson(items, [{ id: "S1", name: "أ", summary: sum }]));
  assert.deepEqual(plain(same.skills[0].views), [], "said already by the skill's summary");
  const other = S.summary.data(lesson(items, [{ id: "S1", name: "أ", summary: "شَيْءٌ آخَرُ تَمامًا." }]));
  assert.deepEqual(plain(other.skills[0].views.map((v) => v.item)), ["z1"]);
});

test("loaders: an alias naming one of a field's values fills it ({type: tip} is a tip callout)", () => {
  const r = S.lesson.load(lesson([{ id: "k1", skill: "S1", type: "tip", text: "نَصّ" },
    { id: "k2", skill: "S1", type: "definition_box", title: "كَلِمَة", text: "مَعْناها" },
    { id: "k3", skill: "S1", type: "note", text: "نَصّ" },
    { id: "k4", skill: "S1", type: "did_you_know", kind: "example", text: "نَصّ" }]), S.specs);
  assert.deepEqual(plain(r.rejected), []);
  assert.deepEqual(plain(r.lesson.items.map((it) => it.type + ":" + (it.kind || ""))), ["callout:tip", "callout:definition", "callout:", "callout:example"]);
  assert.equal(S.lesson.withDefaults(r.lesson.items[2], S.specs.callout).kind, "remember", "no kind in the alias: remember");
  assert.ok(r.repairs.some((x) => x.path === "items[0].kind" && /taken from the type/.test(x.note)));
});

test("aliases: no two components claim one (label_image is no longer 'diagram', number_line no longer 'comparison')", () => {
  const seen = new Map();
  const norm = (n) => String(n).trim().toLowerCase().replace(/[\s-]+/g, "_");
  for (const [n, sp] of Object.entries(S.specs)) seen.set(norm(n), n);
  for (const [n, sp] of Object.entries(S.specs)) for (const a of sp.aliases || []) {
    const k = norm(a);
    assert.ok(!seen.has(k) || seen.get(k) === n, `${n}: alias "${a}" is also ${seen.get(k)}`);
    seen.set(k, n);
  }
  const r = S.lesson.load(lesson([{ id: "d1", skill: "S1", type: "diagram", kind: "map", centre: "م", branches: { "أ": [], "ب": [] } }]), S.specs);
  assert.equal(r.lesson.items[0].type, "diagram");
});

test("paper.record never records a display item; the lesson map's key words come from the lesson's own answers", () => {
  const v = [{ id: "c1#a", skill: "S1", type: "choice", options: ["a", "b"], answer: "a" }, { id: "k1#a", skill: "S1", type: "callout", kind: "tip", text: "x" }];
  const rec = S.paper.record([{ item: "c1" }, { item: "k1" }], v, { lesson: "L" });
  assert.deepEqual(plain(rec.items.map((x) => x.type)), ["choice"]);
  const L = lesson([
    { id: "f1", skill: "S1", type: "fact", front: "مُنْذُ مَتى؟", back: "مُنْذُ زَمَنٍ بَعيد." },
    { id: "c1", skill: "S1", type: "choice", question: "ما هُوَ تيغَنِّيف؟", options: ["مَوْقِعٌ أَثَرِيّ", "مَتْحَف"], answer: "مَوْقِعٌ أَثَرِيّ" },
    { id: "m1", skill: "S2", type: "match", pairs: [["الكُهوف", "مَواقِع"], ["المَتاحِف", "تُحْفَظُ فيها"]] },
    { id: "c2", skill: "S2", type: "choice", question: "ما اسْمُها؟", options: ["دَرْس", "ب"], answer: "دَرْس" }]);
  const d = S.summary.data(S.lesson.load(L, S.specs).lesson);
  const top = S.summary.blocks(d, {})[1];
  assert.match(top, /<span dir="auto">مَوْقِعٌ أَثَرِيّ<\/span>/, "a short right answer");
  assert.match(top, /<span dir="auto">الكُهوف<\/span><span dir="auto">المَتاحِف<\/span>/, "the left side of the pairs");
  assert.ok(!/<span dir="auto">دَرْس<\/span>/.test(top), "never the lesson's title again");
  assert.ok(!/مُنْذُ مَتى/.test(top), "never a question");
});
