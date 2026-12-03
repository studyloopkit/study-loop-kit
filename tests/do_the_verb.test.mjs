// Study Loop Kit — do_the_verb (plan v2 §6: the instruction barrier). Imported by tests/run.mjs.
// What it pins: the teacher's verbs (the curriculum profile's, in Arabic, plus French and English) name the five
// actions; an item built "from" another item of the shared history lesson draws for every verb that fits its type,
// refuses the others (both loaders: item_ref; the app: the component's own check, given the lesson); the paper and
// play views of the three modes; play reports "action" (or "selected" for one word to pick) and its score.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import { mount } from "./cloze_fade.test.mjs";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));

function load() {
  const ctx = vm.createContext({ console });
  const run = (f) => vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
  ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js"].forEach((f) => run(path.join(ROOT, "app", "core", f)));
  vm.runInContext("SLK.components = {}; SLK.specs = {};", ctx);
  for (const name of ["choice", "truefalse", "classify", "match", "sequence", "cloze", "fact", "passage", "do_the_verb"]) {
    const dir = path.join(ROOT, "components", name);
    ctx.__s = readJson(path.join(dir, "component.json"));
    vm.runInContext(`SLK.specs[${JSON.stringify(name)}] = __s;`, ctx);
    const js = fs.readdirSync(dir).filter((f) => f.endsWith(".js"));
    ["sample.js", "paper.js", "play.js"].filter((f) => js.includes(f)).concat(js.filter((f) => !["sample.js", "paper.js", "play.js"].includes(f)).sort())
      .forEach((f) => run(path.join(dir, f)));
  }
  run(path.join(ROOT, "app", "ui", "i18n.js"));
  return ctx.SLK;
}
const S = load();
const V = S.components.do_the_verb;
const PACK = readJson(path.join(ROOT, "packs", "dz", "3ap", "history", "t1-d1", "lesson.json"));
const firstOf = (type) => PACK.items.find((it) => it.type === type).id;
const AR = S.kit.ctx({ lang: "ar", dir: "rtl" });

test("do_the_verb: the profile's teacher verbs name the actions, and the app prints the same verbs", () => {
  const prof = readJson(path.join(ROOT, "curricula", "dz-primary.json"));
  const seen = [];
  for (const { verb, action } of prof.instruction_verbs) {
    if (!V.actions.includes(action)) continue;
    seen.push(action);
    assert.equal(V.action(verb), action, verb);
    assert.equal(V.norm(V.text(AR).verb[action]), V.norm(verb), "the sheet prints the profile's verb for " + action);
  }
  assert.deepEqual(seen.sort(), plain(V.actions).sort(), "every action has a teacher's verb in the profile");
  for (const [w, a] of [["أُحيطُ", "circle"], ["احيط", "circle"], ["J’entoure", "circle"], ["souligne", "underline"], ["Je barre", "cross_out"],
    ["cross out", "cross_out"], ["cross_out", "cross_out"], ["أَرْبِطُ:", "connect"], ["Je relie", "connect"], ["numérote", "number"], ["I number", "number"]]) {
    assert.equal(V.action(w), a, w);
  }
  // the sheet's own forms (imperatives, with the arrow) and the two later actions (F13)
  for (const [w, a] of [["ضَعْ خَطًّا تَحْتَ", "underline"], ["سَطِّرْ", "underline"], ["صِلْ", "connect"], ["صِلْ بِسَهْمٍ", "connect"],
    ["أَصِلُ بِسَهْمٍ", "connect"], ["أَرْبِطُ بِسَهْمٍ", "connect"], ["رَقِّمْ", "number"], ["أَحِطْ", "circle"], ["اُشْطُبْ", "cross_out"],
    ["أُلَوِّنُ", "colour"], ["لَوِّنْ", "colour"], ["أَسْتَخْرِجُ", "extract"], ["اِسْتَخْرِجْ", "extract"], ["Colorie", "colour"],
    ["Relève", "extract"], ["Entoure", "circle"]]) {
    assert.equal(V.action(w), a, w);
  }
  assert.equal(V.action("أَرْسُمُ"), null);
});

test("do_the_verb: a sheet's imperative is printed beside the app's first-person verb, on screen and on paper (F13)", () => {
  const it = { id: "w1", skill: "S1", type: "do_the_verb", verb: "صِلْ بِسَهْمٍ", pairs: [["أ", "ب"], ["ج", "د"]] };
  const v = S.kit.variant(it, "s1");
  assert.equal(v.sheet, "صِلْ بِسَهْمٍ");
  assert.match(V.paper.render(v, AR), /«صِلْ بِسَهْمٍ»<\/b> = أَرْبِطُ/);
  const own = S.kit.variant(Object.assign({}, it, { verb: "أَرْبِطُ" }), "s1");
  assert.equal(own.sheet, undefined, "the app's own verb is not repeated");
  assert.equal(S.kit.variant(Object.assign({}, it, { verb: "connect" }), "s1").sheet, undefined);
});

test("do_the_verb: the right words are told apart by their exact text, as the choice item does (F1)", () => {
  const cases = [
    { options: ["كَتَبَ", "كُتِبَ", "يَكْتُبُ", "اُكْتُبْ"], answer: "كَتَبَ" },
    { options: ["مَدْرَسَة", "مَدْرَسَه", "مَدْرَسا"], answer: "مَدْرَسَة" },
    { options: ["à", "a", "as"], answer: "à" }];
  for (const c of cases) {
    const ch = Object.assign({ id: "b1", skill: "S1", type: "choice", question: "?", show: 4 }, c);
    for (const verb of ["circle", "cross_out", "colour"]) {
      const dv = { id: "v1", skill: "S1", type: "do_the_verb", verb, from: "b1" };
      const lesson = { slk: 1, kind: "lesson", id: "xx/1/t/u", lang: "ar", items: [ch, dv] };
      for (const seed of ["0000", "k7f2", "zz99"]) {
        const v = S.kit.variant(dv, seed, { lesson });
        assert.equal(v.problem, undefined, v.problem);
        const marked = v.tokens.filter((t) => t.target).map((t) => t.t);
        if (verb === "cross_out") assert.ok(!marked.includes(c.answer) && marked.length === v.tokens.length - 1, JSON.stringify(marked));
        else assert.deepEqual(marked, [c.answer], verb + " " + seed);
      }
    }
    const inline = { id: "v2", skill: "S1", type: "do_the_verb", verb: "أُحيطُ", prompt: "أُحيطُ", words: c.options, answer: c.answer };
    assert.deepEqual(S.kit.variant(inline, "k7f2").tokens.filter((t) => t.target).map((t) => t.t), [c.answer]);
  }
  // an answer that fits two words once marks are dropped, and not written exactly: refused, not guessed
  const unclear = { id: "v3", skill: "S1", type: "do_the_verb", verb: "أُحيطُ", prompt: "أُحيطُ", words: ["كَتَبَ", "كُتِبَ", "قَلَم"], answer: "كتب" };
  assert.match(S.kit.variant(unclear, "k7f2").problem, /fits several words/);
});

test("do_the_verb: an Arabic sentence of word buttons runs right to left (F10)", () => {
  const it = { id: "v4", skill: "S1", type: "do_the_verb", verb: "أَضَعُ خَطًّا تَحْتَ", prompt: "أَضَعُ خَطًّا تَحْتَ الأَفْعال.",
    text: "{قَرَأَ} التِّلْميذُ الدَّرْسَ ثُمَّ {كَتَبَ} الواجِبَ." };
  const v = S.kit.variant(it, "k7f2");
  const { host } = mount(V, v, AR);
  const sent = host.cls("dv-sent")[0];
  assert.equal(sent.getAttribute("dir"), "rtl");
  assert.match(V.paper.render(v, AR), /<p class="dv-sent" dir="rtl">/);
  assert.equal(V.dirOf("Le chat {dort}.", AR), "ltr");
});

test("do_the_verb: from + verb draws from every fitting item of the shared history lesson, and refuses the others", () => {
  const fits = { circle: ["choice", "truefalse", "classify"], underline: ["choice", "truefalse", "classify"],
    cross_out: ["choice", "truefalse", "classify"], connect: ["match", "truefalse", "classify"], number: ["sequence"] };
  const all = ["choice", "truefalse", "classify", "match", "sequence"];
  let k = 0;
  for (const action of Object.keys(fits)) {
    for (const type of all) {
      const it = { id: "dv" + (k++), skill: PACK.skills[0].id, type: "do_the_verb", verb: action, from: firstOf(type) };
      const lesson = Object.assign({}, PACK, { items: PACK.items.concat([it]) });
      const r = S.lesson.load(lesson, S.specs, { check: S.kit.check });
      const ok = fits[action].includes(type);
      assert.equal(r.accepted.includes(it.id), ok, `${action} from ${type}: ` + JSON.stringify(plain(r.rejected.filter((x) => x.id === it.id))));
      if (!ok) continue;
      for (const seed of ["k7f2", "a1b2", "zz99"]) {
        const v = S.kit.variant(it, seed, { lesson: r.lesson, events: [] });
        assert.equal(v.problem, undefined, `${action} from ${type} #${seed}: ${v.problem}`);
        assert.deepEqual(plain(v), plain(S.kit.variant(it, seed, { lesson: r.lesson })), "deterministic for a seed");
        const html = V.paper.render(v, AR) + V.paper.key(v, AR);
        assert.ok(!html.includes("{g}") && !html.includes("{n}") && !html.includes("\u0001"), html);
        assert.ok(V.paper.points(v) >= 1);
        if (v.mode === "pick") {
          const nt = v.tokens.filter((x) => x.target).length;
          assert.ok(nt >= 1 && nt < v.tokens.length);
          assert.equal(v.response, nt === 1 ? "selected" : "action");
        } else assert.equal(v.response, "action");
      }
    }
  }
});

test("do_the_verb: a missing from is refused by the loader (item_ref) and drawn with a problem; the Python loader agrees", () => {
  const it = { id: "dv", skill: "S1", type: "do_the_verb", verb: "أُحيطُ", from: "nope" };
  const lesson = Object.assign({}, PACK, { items: PACK.items.concat([it]) });
  const r = S.lesson.load(lesson, S.specs);
  assert.deepEqual(plain(r.rejected.map((x) => [x.id, x.errors[0].rule])), [["dv", "item_ref"]]);
  assert.ok(S.kit.variant(it, "k7f2", { lesson: PACK }).problem.includes("names no item"));
});

test("do_the_verb: the instruction says what to mark (choice cross_out = the wrong answers, classify = a group / the odd one)", () => {
  const mk = (verb, type) => {
    const it = { id: "dv", skill: "S1", type: "do_the_verb", verb, from: firstOf(type) };
    return S.kit.variant(it, "k7f2", { lesson: PACK });
  };
  const wrong = mk("أَشْطُبُ", "choice");
  assert.equal(wrong.kind, "wrong");
  const src = PACK.items.find((x) => x.id === firstOf("choice"));
  const answers = [].concat(src.answer).map(V.norm);
  wrong.tokens.forEach((x) => assert.equal(x.target, !answers.includes(V.norm(x.t)), x.t));
  assert.ok(V.paper.render(wrong, AR).includes("أَشْطُبُ الأَجْوِبَةَ الخاطِئَة"));
  const odd = mk("cross_out", "classify");
  assert.equal(odd.kind, "odd");
  assert.equal(odd.tokens.filter((x) => x.target).length, 1);
  const group = mk("circle", "classify");
  assert.equal(group.kind, "group");
  assert.ok(V.paper.render(group, AR).includes("«" + group.group + "»"));
  const tf = mk("أَرْبِطُ", "truefalse");
  assert.deepEqual(plain(tf.tfWords), ["true", "false"]);
  assert.ok(V.paper.render(tf, AR).includes("صَحيح") && V.paper.render(tf, S.kit.ctx({ lang: "fr", dir: "ltr" })).includes("vrai"));
  const num = mk("أُرَقِّمُ", "sequence");
  assert.ok(V.paper.render(num, AR).includes("أُرَقِّمُ مِنْ 1 إِلى " + num.steps.length));
  assert.ok(num.steps.some((s, i) => s.n !== i + 1), "the steps are mixed");
});

test("do_the_verb: inline items need the teacher's prompt to say which words to mark", () => {
  const v = S.kit.variant({ id: "x", skill: "S1", type: "do_the_verb", verb: "circle", words: ["a", "b", "c"], answer: "a" }, "k7f2");
  assert.ok(v.problem.includes("prompt"));
  const ok = S.kit.variant({ id: "x", skill: "S1", type: "do_the_verb", verb: "connect", pairs: [["a", "1"], ["b", "2"]] }, "k7f2");
  assert.equal(ok.problem, undefined, "connect and number write their own instruction");
  const none = S.kit.variant({ id: "x", skill: "S1", type: "do_the_verb", verb: "circle", prompt: "I circle", words: ["a", "b"], answer: ["a", "b"] }, "k7f2");
  assert.ok(none.problem.includes("every word"));
  const glued = S.kit.variant({ id: "x", skill: "S1", type: "do_the_verb", verb: "underline", prompt: "p", text: "ذَهَبَ وَ{قَرَأَ}." }, "k7f2");
  assert.deepEqual(plain(glued.tokens), [{ t: "ذَهَبَ", target: false }, { gap: " " }, { gap: "وَ" }, { t: "قَرَأَ", target: true }, { gap: "." }]);
});

// ------------------------------------------------------------------ play

const ex = (o) => S.kit.variant(Object.assign({ id: "p", skill: "S1", type: "do_the_verb" }, o), "k7f2");

test("do_the_verb play: circle marks with a ring, a second tap undoes; right marks minus wrong marks", () => {
  const v = ex({ verb: "أُحيطُ", prompt: "أُحيطُ الأَعْداد.", words: ["1", "2", "ب", "ج"], answer: ["1", "2"] });
  const { host, got } = mount(V, v, { lang: "ar", dir: "rtl" });
  const w = host.cls("dv-w"), byText = (s) => w.find((b) => b.textContent === s);
  const check = host.cls("dv-check")[0];
  assert.equal(check.disabled, true);
  byText("ب").click();
  assert.ok(byText("ب").classList.has("dv-m-circle"));
  byText("ب").click();
  assert.ok(!byText("ب").classList.has("dv-m"));
  byText("1").click(); byText("ج").click();
  check.click();
  assert.equal(got.length, 1);
  assert.deepEqual([got[0].score, got[0].max, got[0].correct, got[0].response], [0, 2, false, "action"]);
  assert.ok(byText("2").classList.has("dv-miss"), "the one left is shown");
  assert.ok(host.cls("dv-meaning").length === 1 && host.textContent.includes("أُحيطُ"));
  check.click();
  assert.equal(got.length, 1, "one report only");
});

test("do_the_verb play: cross out one word = selected; a sentence keeps its other words tappable", () => {
  const v = ex({ verb: "je barre", prompt: "Je barre l’intrus.", words: ["chat", "chien", "table"], answer: "table" });
  const { host, got } = mount(V, v, { lang: "fr", dir: "ltr" });
  host.cls("dv-w").find((b) => b.textContent === "table").click();
  host.cls("dv-check")[0].click();
  assert.deepEqual([got[0].correct, got[0].response, got[0].detail.verb], [true, "selected", "cross_out"]);
  const s = ex({ verb: "underline", prompt: "I underline the verbs.", text: "Sam {runs} and {jumps}." });
  const m = mount(V, s, { lang: "en", dir: "ltr" });
  assert.equal(m.host.cls("dv-w").length, 4);
  m.host.cls("dv-w").filter((b) => ["runs", "jumps"].includes(b.textContent)).forEach((b) => b.click());
  m.host.cls("dv-check")[0].click();
  assert.deepEqual([m.got[0].score, m.got[0].max, m.got[0].correct], [2, 2, true]);
});

test("do_the_verb play: connect, several texts to one partner; tapping a linked text undoes it", () => {
  const v = ex({ verb: "join", prompt: "I join.", pairs: [["fish", "swims"], ["shark", "swims"], ["eagle", "flies"]] });
  const { host, got } = mount(V, v, { lang: "en", dir: "ltr" });
  const items = host.cls("dv-item"), left = items.slice(0, 3), right = items.slice(3);
  assert.equal(right.length, 2);
  const L = (s) => left.find((b) => b.textContent.includes(s)), R = (s) => right.find((b) => b.textContent.includes(s));
  L("fish").click(); R("swims").click();
  R("swims").click(); L("shark").click();
  assert.ok(R("swims").classList.has("dv-many"));
  L("eagle").click(); R("swims").click();
  L("eagle").click(); // undo, and eagle is selected again
  assert.equal(host.cls("dv-check")[0].disabled, true);
  R("flies").click();
  host.cls("dv-check")[0].click();
  assert.deepEqual([got[0].score, got[0].max, got[0].correct, got[0].response], [3, 3, true, "action"]);
});

test("do_the_verb play: number gives the next free number, a tap rubs it out; score = steps in place", () => {
  const v = ex({ verb: "أُرَقِّمُ", steps: ["أ", "ب", "ج", "د"] });
  const { host, got } = mount(V, v, { lang: "ar", dir: "rtl", digits: "eastern" });
  const steps = host.cls("dv-step"), at = (n) => steps[v.steps.findIndex((s) => s.n === n)];
  at(1).click(); at(3).click();
  at(3).click(); // rub out: 2 is the next free number
  at(2).click(); at(3).click();
  assert.equal(host.cls("dv-check")[0].disabled, true);
  assert.equal(at(2).cls("dv-box")[0].textContent, "٢");
  at(4).click();
  host.cls("dv-check")[0].click();
  assert.deepEqual([got[0].score, got[0].max, got[0].correct], [4, 4, true]);
});

test("do_the_verb play: an item with a problem throws (the shell skips it)", () => {
  assert.throws(() => mount(V, ex({ verb: "paint", words: ["a", "b"], answer: "a", prompt: "p" }), { lang: "en", dir: "ltr" }), /verb/);
});
