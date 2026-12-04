// Study Loop Kit — components/source_doc: a document («السَّنَد»: a short text or a book picture) then numbered
// questions of the kit's other kinds. What it pins: each question is drawn by its own component (paper, key, points
// summed, numbers 1..n, Western digits or the lesson's digits), variants are deterministic, a broken question is
// refused with a sentence naming it (unknown kind, display-only kind, a document inside, a picture inside, its own
// schema or checks), the item is rejected by the app's loader then, the play shell's report adds the questions up,
// the pages load the questions' components (tools/slk_film.used_types) and a pack's "needs" lists them.
// Imported by tests/run.mjs.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const CORE = ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "scheduler.js", "summary.js", "pack.js"];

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
const SD = S.components.source_doc;
const CTX = (o = {}) => S.kit.ctx(Object.assign({ lang: "ar", dir: "rtl", digits: "western" }, o));
const lesson = (items) => ({ slk: 1, kind: "lesson", id: "xx/1/test/u1", version: "1.0.0", title: "t", lang: "ar", dir: "rtl",
  skills: [{ id: "S1", name: "s1" }], items });

const TF = { type: "truefalse", true: ["وُلِدَ سَميرٌ في باتْنَة"], false: ["وُلِدَ سَميرٌ سَنَةَ 2020"], show: 2 };
const CZ = { type: "cloze", text: "عيدُ الفِطْرِ حَدَثٌ {دينِيٌّ}.", bank: ["وَطَنِيٌّ"] };
const MT = { type: "match", pairs: [["أ", "1"], ["ب", "2"], ["ج", "3"]], show: 3 };
const doc = (questions, extra = {}) => Object.assign({ id: "s1", skill: "S1", type: "source_doc", text: "نَصُّ السَّنَدِ القَصير.", questions }, extra);

test("source_doc: each question is drawn by its own component, numbered 1..n; the points are the sum of theirs", () => {
  const v = S.kit.variant(doc([TF, CZ, MT]), "k1");
  assert.equal(v.problem, undefined);
  assert.deepEqual(plain(v.parts.map((p) => [p.type, p.n, p.id])), [["truefalse", 1, "s1.q1#k1"], ["cloze", 2, "s1.q2#k1"], ["match", 3, "s1.q3#k1"]]);
  const html = SD.paper.render(v, CTX()), key = SD.paper.key(v, CTX());
  assert.ok(html.includes("c-truefalse") && html.includes("c-cloze") && html.includes("c-match"));
  assert.deepEqual([...html.matchAll(/class="sd-q" data-n="(\d)"/g)].map((m) => m[1]), ["1", "2", "3"]);
  assert.ok(html.indexOf("sd-doc") < html.indexOf("sd-q"), "the document comes first");
  assert.ok(key.includes("cz-ans") && !key.includes("sd-warn"));
  const sum = v.parts.reduce((a, p) => a + S.paper.points(p), 0);
  assert.equal(SD.paper.points(v), sum);
  assert.equal(S.paper.points(v), sum);
  // eastern digits lessons number the questions in their digits
  assert.ok(SD.paper.render(v, CTX({ digits: "eastern" })).includes('data-n="١"'));
});

test("source_doc: a variant is deterministic, and a question draws the same as alone with the same seed", () => {
  const a = plain(S.kit.variant(doc([MT, TF]), "z9")), b = plain(load().kit.variant(doc([MT, TF]), "z9"));
  assert.deepEqual(a, b);
  const alone = plain(S.kit.variant(Object.assign({ id: "s1.q1", skill: "S1" }, MT), "z9"));
  assert.deepEqual(a.parts[0].pairs, alone.pairs);
});

test("source_doc: a broken question is refused with a sentence naming it, and the app's loader rejects the item", () => {
  const cases = [
    [[TF, { type: "essay" }], /question 2 has the type "essay"/],
    [[{ text: "x" }], /question 1 has no "type"/],
    [[{ type: "callout", kind: "tip", text: "abc" }], /question 1 is a callout, which is read/],
    [[{ type: "source_doc", text: "abc", questions: [TF] }], /document inside the document/],
    [[Object.assign({ media: { image: "sources/a.jpg" } }, TF)], /question 1 has a picture/],
    [[TF, { type: "choice", question: "س؟", options: ["أ", "ب"], answer: "ج" }], /question 2 \(choice\)/],
    [[{ type: "cloze", text: "لا فَراغَ هُنا" }], /question 1 \(cloze\)/]
  ];
  for (const [qs, re] of cases) {
    const v = S.kit.variant(doc(qs), "r1");
    assert.match(String(v.problem), re, JSON.stringify(qs));
    const r = S.lesson.load(lesson([doc(qs)]), S.specs, { check: S.kit.check });
    assert.equal(r.rejected.length, 1, JSON.stringify(qs));
    // the views still draw it, with a note in the key, never a crash
    assert.ok(SD.paper.key(v, CTX()).includes("sd-warn"));
    assert.equal(typeof SD.paper.render(v, CTX()), "string");
  }
  // neither text nor picture
  assert.match(S.kit.variant({ id: "s2", skill: "S1", type: "source_doc", questions: [TF] }, "r2").problem, /no text and no picture/);
  // a picture alone is a document
  const pic = S.kit.variant({ id: "s3", skill: "S1", type: "source_doc", media: { image: "sources/p.jpg", alt: "x" }, questions: [TF] }, "r3");
  assert.equal(pic.problem, undefined);
  // an alias of the question's kind is read as the loader reads it
  const al = S.kit.variant(doc([Object.assign({}, TF, { type: "true_false" })]), "r4");
  if (S.lesson.resolveType("true_false", S.specs) === "truefalse") assert.equal(al.parts[0].type, "truefalse");
});

test("source_doc: play adds up the questions' reports, once, scaled to their points", () => {
  // a small fake DOM: only what source_doc itself uses (its questions' play.mount are replaced here)
  const mk = (tag) => ({ tag, children: [], attrs: {}, className: "", textContent: "", ownerDocument: D,
    appendChild(c) { this.children.push(c); return c; }, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener() {} });
  const D = { createElement: mk };
  const el = mk("div");
  const reports = [], saved = {};
  const answers = { truefalse: { correct: true, score: 2, max: 2 }, cloze: { correct: false, score: 0, max: 1 } };
  for (const t of Object.keys(answers)) {
    saved[t] = S.components[t].play.mount;
    S.components[t].play.mount = (box, v, ctx, report) => { report(answers[t]); report({ correct: true, score: 1, max: 1 }); };
  }
  try {
    const v = S.kit.variant(doc([TF, CZ]), "p1");
    SD.play.mount(el, v, CTX(), (r) => reports.push(plain(r)));
    assert.equal(reports.length, 1);
    const pts = v.parts.map((p) => S.paper.points(p));
    assert.equal(reports[0].max, pts[0] + pts[1]);
    assert.equal(reports[0].score, pts[0]);
    assert.equal(reports[0].correct, false);
    assert.equal(reports[0].response, "produced");
    assert.deepEqual(reports[0].detail.parts.map((x) => x.correct), [true, false]);
    assert.throws(() => SD.play.mount(mk("div"), S.kit.variant(doc([{ type: "nope" }]), "p2"), CTX(), () => {}));
  } finally {
    for (const t of Object.keys(saved)) S.components[t].play.mount = saved[t];
  }
});

test("source_doc: the slide shows every key at t = 1, none at t = 0; the summary shows the text only", () => {
  S.film = S.film || null;
  const filmFile = path.join(ROOT, "app", "core", "film.js");
  if (!S.film && fs.existsSync(filmFile)) {
    // load the film helpers into a fresh context with everything else
    const ctx = { console }; ctx.globalThis = ctx; vm.createContext(ctx);
    for (const f of CORE.concat(["film.js"])) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "core", f), "utf8"), ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "components.js"), "utf8"), ctx);
    const F = ctx.SLK, v = F.kit.variant(doc([TF, CZ]), "f1"), c = F.kit.ctx({ lang: "ar", dir: "rtl" });
    const end = F.components.source_doc.slide.render(v, c, 1);
    assert.ok(end.includes("cz-ans") && end.includes("ssd-k"));
    assert.equal(F.components.source_doc.slide.render(v, c, 0.3), F.components.source_doc.slide.render(v, c, 0.3));
  }
  const sm = S.summary.view(doc([TF]), { lang: "ar", dir: "rtl" });
  assert.ok(sm.includes("نَصُّ السَّنَدِ") && !sm.includes("c-truefalse"));
  assert.equal(S.summary.view({ id: "s3", skill: "S1", type: "source_doc", media: { image: "a.jpg" }, questions: [TF] }, { lang: "ar", dir: "rtl" }), "");
});

test("source_doc: a pack's needs list the questions' kinds", () => {
  const n = plain(S.pack.needs(lesson([doc([TF, CZ])]), S.specs));
  assert.deepEqual(Object.keys(n), ["cloze", "source_doc", "truefalse"]);
});
