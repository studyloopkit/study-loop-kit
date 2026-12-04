// Study Loop Kit — question beats and the film's sound effects, JS side (app/core/filmstage.js quizPlan / compose
// with opts.quiz, app/core/filmsfx.js). Python parity and the mix: tests/test_filmsfx.py. Imported by tests/run.mjs.

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { loadKit } from "./filmkit.test.mjs";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const S = loadKit();
const plain = (v) => JSON.parse(JSON.stringify(v));
function lessonAt(rel) {
  const r = S.lesson.load(fs.readFileSync(path.join(ROOT, rel), "utf8"), S.specs);
  return Object.assign({}, r.lesson, { items: r.lesson.items.filter((it) => r.accepted.includes(it.id)) });
}
const H = lessonAt("packs/dz/3ap/history/t1-d1/lesson.json");
const A = lessonAt("film/gallery/sample-ar.lesson.json");

test("quizPlan: a question item last in the beat (choice, true/false, cloze); off with on: false; never on a scene or a pause card", () => {
  const beats = [{ id: "t", items: [] }, { id: "c", items: ["a3"] }, { id: "f", items: ["a7"] }, { id: "fc", items: ["a7", "a5"] },
    { id: "cf", items: ["a5", "a7"] }, { id: "tf", items: ["a6"] }, { id: "cl", items: ["a1"] }, { id: "x", items: ["a3"], effect: "custom" },
    { id: "p", items: ["a3"], effect: "pause_card" }];
  const p = plain(S.film.quizPlan(beats, H, {}));
  assert.deepEqual(p.map((x) => x && x.type), [null, "choice", null, "cloze", null, "truefalse", null, null, null]);
  assert.equal(p[3].k, 1);
  assert.equal(p[1].ask, 0.66);
  assert.ok(p[5].ask > 0.5 && p[5].ask < 0.94, "true / false: just before the last verdict");
  assert.equal(S.film.quizSeconds(p[1]), 5 + 2.4);
  assert.deepEqual(plain(S.film.quizPlan(beats, H, { on: false })).filter(Boolean), []);
});

test("compose with a question plan: the beat, then the countdown and the badge, then the answer and a star to the counter", () => {
  const ctx = S.film.ctx(A), beat = { id: "c", items: ["c1"], text: "؟" }, q = S.film.quizPlan([beat], A, {})[0];
  const at = (t, extra) => S.film.compose(beat, A, ctx, t, Object.assign({ quiz: q, base: 4, stars: 2, hud: true }, extra || {}));
  const D = 4 + q.think + q.reveal;
  const ask = at(2 / D);
  assert.ok(!/fx-countdown_ring/.test(ask.quiz.html) && !/sl-ok/.test(ask.board.html), "while the voice asks: no answer, no ring");
  assert.match(ask.quiz.html, /fx-star_reward-hud[\s\S]*<b>2<\/b>/, "the counter shows the stars earned before");
  const think = at((4 + 2.5) / D);
  assert.match(think.quiz.html, /fx-countdown_ring/);
  assert.match(think.quiz.html, /دَوْري!/, "gender unknown: first person");
  assert.doesNotMatch(think.board.html, /fs-qz-room|transform:scale\(0\.86\)/, "the board is never scaled for the ring");
  const areaLeft = (c) => +/class="fs-area" style="left:([0-9.]+)px/.exec(c.board.html)[1];
  assert.equal(areaLeft(think), S.film.QUIZ_COL, "the board's area leaves the ring and the host their column");
  assert.equal(areaLeft(ask), areaLeft(think), "from the beat's first frame: nothing moves when the child's turn starts");
  assert.equal(think.cap, null, "no caption during the thinking time (the your-turn badge stands there)");
  assert.ok(!/sl-ok/.test(think.board.html), "no answer during the thinking time");
  const end = at(1);
  assert.match(end.board.cls, /fx-answer_reveal/);
  assert.match(end.board.html, /sl-ok/);
  assert.match(end.quiz.html, /<b>3<\/b>/, "one more star at the end");
  assert.ok(!/fx-star_reward-star|fx-countdown_ring|fx-your_turn/.test(end.quiz.html), "at rest: only the counter");
  // the child's gender (the app's settings, ?g= on a film page)
  const girl = S.film.compose(beat, A, Object.assign({}, ctx, { g: "f" }), (4 + 2.5) / D, { quiz: q, base: 4 });
  assert.match(girl.quiz.html, /دَوْرُكِ!/);
  // the same t, the same frame (seek-safe), in a fresh context too
  assert.deepEqual(plain(at(0.77)), plain(at(0.77)));
  const S2 = loadKit(), A2 = Object.assign({}, A);
  assert.equal(S2.film.stageHtml(S2.film.compose(beat, A2, S2.film.ctx(A2), 0.77, { quiz: S2.film.quizPlan([beat], A2, {})[0], base: 4, stars: 2, hud: true })),
    S.film.stageHtml(at(0.77)));
  // the stage's layers: the quiz layer sits over the overlay, under the brand mark
  assert.match(S.film.stageHtml(end), /<div class="fs-over|<div class="fs-quiz">/);
});

test("the counter stays on the other beats of a film with questions; nothing without hud", () => {
  const ctx = S.film.ctx(A);
  const f = S.film.compose({ id: "f", items: ["f1"] }, A, ctx, 0.5, { hud: true, stars: 4 });
  assert.match(f.quiz.html, /fx-star_reward-hud[\s\S]*<b>4<\/b>/);
  assert.equal(S.film.compose({ id: "f", items: ["f1"] }, A, ctx, 0.5, {}).quiz, undefined);
});

test("a beat's own effect still plays on a question beat, and the auto effects never count in the outline's half rule", () => {
  const ctx = S.film.ctx(A), beat = { id: "c", items: ["c1"], effect: "push_in" }, q = S.film.quizPlan([beat], A, {})[0];
  const c = S.film.compose(beat, A, ctx, 0.3, { quiz: q, base: 4 });
  assert.equal(c.effect, "push_in");
  const r = S.film.outline({ lesson: "x/y/z", beats: [{ id: "b1", intent: "q", items: ["c1"] }, { id: "b2", intent: "q", items: ["c1"] }] }, { lesson: A });
  assert.equal(r.warnings.length, 0);
});

test("filmsfx: sparse, quiet cues; the same samples twice", () => {
  const ctx = vm.createContext({});
  for (const f of ["slk.js", "filmsfx.js"]) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "core", f), "utf8"), ctx);
  const X = ctx.SLK.filmSfx;
  const beats = [{ id: "t", items: [] }, { id: "q", items: ["c1"] }, { id: "f", items: ["f1"], effect: "wipe" }];
  const plans = S.film.quizPlan(beats, A, {});
  const cues = plain(X.cues(beats, A, [5, 4 + S.film.quizSeconds(plans[1]), 6], { plans, kit: S.filmkit }));
  assert.deepEqual(cues.map((c) => c.sound), ["shimmer", "whoosh", "click", "click", "click", "click", "click", "chime", "whoosh"]);
  for (const c of cues) assert.ok(c.gain <= X.LEVEL, "under the voice");
  for (const n of X.SOUNDS) assert.deepEqual(X.synth(n).slice(0, 50), X.synth(n).slice(0, 50));
});
