// Study Loop Kit — the components' own summary views (Stage 11, builder C; contract §4 "summary view", §8.9).
// compare (a table), chain (cards and arrows), label_image (a callout diagram on its picture), number_line (the line
// read, or one worked jump), transform (a rule table), and the `spare` ones: cloze (the text filled in), truefalse
// (only what is true), word_order (model sentences). Checked on the real bundle (app/components.js): the revision
// shows the answer and never a broken row or a false sentence, the reading direction (RTL / LTR), the picture with
// its leader lines when the page has its address (names only when not), the `spare` rule, and escaping.
// Imported by tests/run.mjs.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const CORE = ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "voice.js", "scheduler.js", "summary.js"];

function load() {
  const ctx = vm.createContext({ console });
  const run = (f) => vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
  for (const f of CORE) run(path.join(ROOT, "app", "core", f));
  run(path.join(ROOT, "app", "components.js"));
  return ctx.SLK;
}
const S = load();
const AR = { lang: "ar", dir: "rtl", digits: "western" }, EN = { lang: "en", dir: "ltr", digits: "western" };
const url = (p) => "assets-test/" + p;

function lesson(items, lang = "en") {
  return { slk: 1, kind: "lesson", id: "xx/1/test/views", version: "1.0.0", title: "Views", lang, dir: lang === "ar" ? "rtl" : "ltr",
    skills: [{ id: "S1", name: "One" }, { id: "S2", name: "Two" }], items };
}

test("summary views: the components that draw one (builder C's and the moved ones)", () => {
  const k = plain(S.summary.kinds());
  for (const n of ["chain", "classify", "cloze", "compare", "label_image", "match", "number_line", "sequence", "transform", "truefalse", "word_order"]) {
    assert.ok(k.includes(n), n + " has a summary view");
  }
  for (const n of ["cloze", "truefalse", "word_order"]) assert.equal(S.components[n].summary.spare, true, n + " is spare");
  assert.equal(S.components.label_image.summary.always, true);
  assert.equal(S.components.label_image.summary.max, 1);
});

test("label_image: a callout diagram (dots, leader lines, the names beside the picture) when the picture is here", () => {
  const item = { id: "g1", skill: "S1", type: "label_image", image: "assets/plant.png", alt: "a plant",
    labels: { "flower": [50, 14], "leaf": [69, 46], "stem": [50, 64], "soil <b>": [14, 84] } };
  const pic = S.summary.view(item, Object.assign({ assetUrl: url }, EN));
  assert.match(pic, /^<div class="sm-view smli-box sm-sz-l" data-item="g1"><p class="sm-cap">a plant<\/p><figure class="slk-callouts smli-fig"/);
  assert.equal((pic.match(/<line /g) || []).length, 4, "one leader line a name");
  assert.ok(pic.includes('src="assets-test/assets/plant.png"'));
  assert.ok(pic.includes("soil &lt;b&gt;") && !pic.includes("<b>"), "names escaped");
  // reading order: top to bottom, as the sheet numbers them
  const order = ["flower", "leaf", "stem", "soil"].map((w) => pic.indexOf(">" + w));
  assert.deepEqual(order.slice().sort((a, b) => a - b), order);
  // an Arabic page keeps the picture's own geometry (x from the LEFT edge): the box is dir="ltr", names dir="auto"
  const ar = S.summary.view(Object.assign({}, item, { labels: { "الزَّهْرَة": [50, 14], "التُّرْبَة": [14, 84] } }), Object.assign({ assetUrl: url }, AR));
  assert.match(ar, /<span dir="ltr" style="position:relative/);
  assert.match(ar, /left:104%[^>]*>الزَّهْرَة/, "a spot on the right half: its name on the right");
  assert.match(ar, /right:104%[^>]*>التُّرْبَة/, "a spot on the left half: its name on the left");
  // not on this device: the names (still what the child learns), never a broken picture
  const none = S.summary.view(item, EN);
  assert.ok(!/<img|<figure/.test(none));
  assert.match(none, /<p class="smli-names"><span dir="auto">flower<\/span><span dir="auto">leaf<\/span>/);
  // in a skill: shown with facts too (always, one per skill), wide
  const d = S.summary.data(lesson([item, Object.assign({}, item, { id: "g2" }),
    { id: "f1", skill: "S1", type: "fact", front: "a", back: "b" }, { id: "c1", skill: "S1", type: "chain", steps: ["x", "y", "z"] }]), { assetUrl: url });
  assert.deepEqual(plain(d.skills[0].views.map((v) => v.kind + ":" + v.item)), ["label_image:g1", "chain:c1"]);
});

test("compare: the table filled in, the first right word, a broken row never printed; the rest only on screen", () => {
  const rows = [["light", "a candle", "a {lamp|bulb}"], ["travel", "a horse", "a car"], ["same", "x", "X"]];
  for (let i = 0; i < 7; i++) rows.push(["row " + i, "old " + i, "new " + i]);
  const item = { id: "k1", skill: "S1", type: "compare", things: ["then", "now"], rows };
  const paper = S.summary.view(item, EN), screen = S.summary.view(item, Object.assign({ screen: true }, EN));
  assert.ok(paper.includes("<td dir=\"auto\">a lamp</td>") && !paper.includes("bulb"));
  assert.ok(!paper.includes(">same<"), "a row with the same answer twice is broken");
  assert.equal((paper.match(/<tr>/g) || []).length, 1 + 6, "the head and 6 rows on paper");
  assert.ok(!/sm-fold/.test(paper));
  assert.match(screen, /<details class="sm-fold"><summary>More <bdi dir="ltr">\+3<\/bdi><\/summary>/);
  assert.equal(S.summary.view({ id: "k2", skill: "S1", type: "compare", things: ["a", "b"], rows: [["q", "…", "x"], ["r", "y", "z"]] }, EN), "", "a gap: no view");
});

test("chain: the steps in arrow order, the arrow word on each arrow, the reading direction; the wrong cards never", () => {
  const item = { id: "h1", skill: "S1", type: "chain", steps: ["grass", "rabbit", "fox"], arrow: "is eaten by", extra: ["shark"] };
  const en = S.summary.view(item, EN), ar = S.summary.view(item, AR);
  assert.equal((en.match(/class="smch-step"/g) || []).length, 3);
  assert.equal((en.match(/<b>→<\/b>/g) || []).length, 2);
  assert.equal((ar.match(/<b>←<\/b>/g) || []).length, 2);
  assert.ok(!en.includes("shark"));
  const d = S.summary.data(lesson([item]));
  assert.deepEqual(plain(d.skills[0].views[0].speech), ["grass is eaten by rabbit, rabbit is eaten by fox"]);
  assert.equal(S.summary.view(Object.assign({}, item, { steps: ["a", "b", "A"] }), EN), "", "a step twice: no chain");
});

test("number_line: the line read (a few ticks with their numbers), or one worked jump; always left to right", () => {
  const read = S.summary.view({ id: "l1", skill: "S1", type: "number_line", min: 300, max: 400, step: 10, task: "read" }, AR);
  assert.match(read, /<p class="smnl-say" dir="auto">مِنْ 300 إِلى 400، كُلُّ خُطْوَةٍ = 10<\/p><div class="smnl-line" dir="ltr"><svg/);
  assert.equal((read.match(/class="nl-mark /g) || []).length, 3, "three ticks read for the child");
  const add = S.summary.view({ id: "l2", skill: "S1", type: "number_line", min: 300, max: 500, step: 10, task: "add" }, EN);
  assert.match(add, /class="smnl-arc"/);
  const m = add.match(/<p class="smnl-worked" dir="ltr">(\d+) \+ (\d+) = (\d+)<\/p>/);
  assert.ok(m && +m[1] + +m[2] === +m[3], "a right worked jump: " + (m && m[0]));
  assert.equal(add, S.summary.view({ id: "l2", skill: "S1", type: "number_line", min: 300, max: 500, step: 10, task: "add" }, EN), "the same every time");
  const sub = S.summary.view({ id: "l3", skill: "S1", type: "number_line", min: 200, max: 400, step: 10, task: "sub" }, EN);
  const s = sub.match(/(\d+) − (\d+) = (\d+)/);
  assert.ok(s && +s[1] - +s[2] === +s[3]);
  assert.equal(S.summary.view({ id: "l4", skill: "S1", type: "number_line", min: 0, max: 100, step: 7 }, EN), "", "settings that make no line");
  const east = S.summary.view({ id: "l5", skill: "S1", type: "number_line", min: 0, max: 100, step: 10 }, Object.assign({}, AR, { digits: "eastern" }));
  assert.ok(east.includes("١٠٠") && !/>100</.test(east));
});

test("transform: the rule as a table, the first right result; truefalse: only what is true; word_order: the sentences", () => {
  const tf = S.summary.view({ id: "t1", skill: "S1", type: "transform", from: "one", to: "two", pairs: [["cat", "{cats|kitties}"], ["dog", "dogs"], ["sheep", "sheep"]] }, EN);
  assert.ok(tf.includes("<b>cats</b>") && !tf.includes("kitties") && !tf.includes("sheep"));
  assert.match(tf, /sm-sz-s/, "small: two share a row");
  const v = S.summary.view({ id: "v1", skill: "S1", type: "truefalse", true: ["Water is wet."], false: [["Fire is cold.", "Fire is hot."], "The sky is green."] }, EN);
  assert.ok(v.includes("Water is wet.") && v.includes("Fire is hot."));
  assert.ok(!v.includes("cold") && !v.includes("green"), "a false sentence is never printed");
  const w = S.summary.view({ id: "w1", skill: "S1", type: "word_order", sentences: ["Le petit chat / dort / sur le lit.", "Je mange. | Mange je."] }, EN);
  assert.ok(w.includes("<li dir=\"auto\">Le petit chat dort sur le lit.</li>"), "the ' / ' that keep words together are not shown");
  assert.ok(!w.includes("Mange je"), "only the first order");
  const cz = S.summary.view({ id: "c1", skill: "S1", type: "cloze", text: "The {cat|kitten} sleeps.\nIt {dreams}.", bank: ["dog"] }, EN);
  assert.equal(cz, '<div class="sm-view smcz-box" data-item="c1"><p class="smcz-text" dir="auto">The <b class="smcz-w">cat</b> sleeps.<br>It <b class="smcz-w">dreams</b>.</p></div>');
});

test("the spare rule: a filled-in text or true sentences only take a place the other views left; lesson order kept", () => {
  const cz = (id, s) => ({ id, skill: s, type: "cloze", text: "The {cat} sleeps." });
  const tfx = (id, s) => ({ id, skill: s, type: "truefalse", true: ["A is A."], false: ["A is B."] });
  const cmp = (id, s) => ({ id, skill: s, type: "compare", things: ["a", "b"], rows: [["r1", "x", "y"], ["r2", "z", "w"]] });
  const fact = (id, s) => ({ id, skill: s, type: "fact", front: "f", back: "b" });
  // S1 has a fact (1 view): the compare wins over the cloze written before it; S2 no fact (2 views) but at most ONE
  // spare view a skill: the cloze (first), not the truefalse too; with a compare, the compare and the cloze
  const d = S.summary.data(lesson([fact("f1", "S1"), cz("c1", "S1"), cmp("k1", "S1"), cz("c2", "S2"), tfx("v2", "S2")]));
  assert.deepEqual(plain(d.skills.map((s) => s.views.map((v) => v.kind + ":" + v.item))), [["compare:k1"], ["cloze:c2"]]);
  const d2 = S.summary.data(lesson([tfx("v2", "S2"), cz("c2", "S2"), cmp("k2", "S2")]));
  assert.deepEqual(plain(d2.skills[1].views.map((v) => v.kind + ":" + v.item)), ["truefalse:v2", "compare:k2"]);
  // a spare view written first and a full one after, both chosen: they keep lesson order
  const e = S.summary.data(lesson([cz("c1", "S1"), cmp("k1", "S1")]));
  assert.deepEqual(plain(e.skills[0].views.map((v) => v.item)), ["c1", "k1"]);
});

test("summary views escape every lesson text, in Arabic and English, paper and screen", () => {
  const H = "<img src=x onerror=alert(1)>";
  const items = [
    { id: "k1", skill: "S1", type: "compare", things: [H, "b"], rows: [[H, H + "1", "y"], ["r", "z", H + "2"]] },
    { id: "h1", skill: "S1", type: "chain", steps: [H, H + "1", H + "2"], arrow: H },
    { id: "g1", skill: "S1", type: "label_image", image: "assets/p.png", alt: H, labels: { [H]: [20, 20], [H + "1"]: [80, 80] } },
    { id: "t1", skill: "S1", type: "transform", from: H, to: H + "1", pairs: [[H, H + "2"], ["a", "b"]] },
    { id: "v1", skill: "S1", type: "truefalse", true: [H], false: [[H + "1", H + "2"]] },
    { id: "w1", skill: "S1", type: "word_order", sentences: [H + " is here now."] },
    { id: "c1", skill: "S1", type: "cloze", text: H + " {" + H + "1} end." },
    { id: "l1", skill: "S1", type: "number_line", min: 0, max: 100, step: 10, prompt: H }];
  for (const it of items) for (const o of [AR, EN]) for (const screen of [false, true]) {
    const html = S.summary.view(it, Object.assign({ screen, assetUrl: url }, o));
    assert.ok(html, it.type + " draws a view");
    assert.ok(!/<img src=x|onerror=alert\(1\)>/.test(html.replace(/<img src="assets-test[^>]*>/g, "")), it.type + ": " + html.slice(0, 200));
    assert.ok(html.includes("&lt;img"), it.type + " shows the text, escaped");
  }
});
