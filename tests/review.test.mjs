// Study Loop Kit — the review film's engine side (contract §8.20; imported by tests/run.mjs). What it pins: a beat's
// own "quiz" in the outline reader (false and "ask" kept, anything else dropped with a warning), the question flow of
// a mock exam's question ("ask": any item kind, the thinking time, no answer, no star, no chime), its board drawn as
// the paper view with no key (also on the contact sheet), "quiz": false drawing the slide to its answer with no flow,
// the parts_map heading param, the recap of up to 8 parts. Python side: tests/test_review.py; parity fixtures
// tests/fixtures/filmkit/10-beat-quiz.json and tests/fixtures/filmsfx/05-beat-quiz.json.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

function load() {
  const ctx = vm.createContext({ console, setTimeout, clearTimeout });
  const run = (f) => vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
  const core = path.join(ROOT, "app", "core"), base = ["slk.js", "schema.js", "lesson.js", "evidence.js"];
  base.concat(fs.readdirSync(core).filter((f) => f.endsWith(".js") && !base.includes(f)).sort()).forEach((f) => run(path.join(core, f)));
  run(path.join(ROOT, "app", "components.js"));
  run(path.join(ROOT, "app", "filmkit.js"));
  run(path.join(ROOT, "app", "ui", "film.js"));
  return ctx.SLK;
}
const S = load();
const plain = (v) => JSON.parse(JSON.stringify(v));
const raw = JSON.parse(fs.readFileSync(path.join(ROOT, "packs", "dz", "3ap", "history", "t1-d1", "lesson.json"), "utf8"));
const LESSON = S.lesson.load(JSON.stringify(raw), S.specs).lesson;
const ctx = S.film.ctx(LESSON);

test("outline: a beat's quiz false and \"ask\" are kept, another value is dropped with a warning", () => {
  const o = { slk: 1, kind: "outline", lesson: LESSON.id, beats: [
    { id: "b1", intent: "t", items: [] }, { id: "x1", intent: "q", items: ["a3"], quiz: "ask" },
    { id: "k1", intent: "k", items: ["a3"], quiz: false }, { id: "b4", intent: "z", items: ["a5"], quiz: "yes" }] };
  const r = S.film.outline(JSON.stringify(o), { lesson: LESSON });
  assert.equal(r.ok, true);
  const by = {};
  r.outline.beats.forEach((b) => { by[b.id] = b; });
  assert.equal(by.x1.quiz, "ask");
  assert.equal(by.k1.quiz, false);
  assert.equal("quiz" in by.b4, false);
  assert.equal(r.warnings.filter((w) => /quiz/.test(w.path)).length, 1);
  const beats = S.film.film(r.outline, { slk: 1, kind: "narration", beats: o.beats.map((b) => ({ id: b.id, text: "نص." })) });
  assert.equal(beats[1].quiz, "ask", "film() keeps the beat's quiz");
});

test("quizPlan: \"ask\" on any kind is the thinking time only; false is no flow", () => {
  const beats = [{ id: "x1", items: ["a1"], quiz: "ask" }, { id: "x2", items: ["a3"], quiz: "ask" },
    { id: "k1", items: ["a3"], quiz: false }, { id: "q", items: ["a3"] }];
  const p = plain(S.film.quizPlan(beats, LESSON));
  assert.equal(p[0].type, "classify");
  assert.equal(p[0].mode, "ask");
  assert.equal(p[0].reveal, 0);
  assert.equal(S.film.quizSeconds(p[1]), 5, "the thinking time only");
  assert.equal(p[2], null);
  assert.equal(p[3].type, "choice");
  assert.ok(p[3].reveal > 0);
  // no chime for an asked question (its answer comes in the key), the clicks of the countdown kept
  const cues = S.filmSfx.cues(beats, LESSON, [8, 8, 6, 6 + S.film.quizSeconds(p[3])], { plans: p });
  assert.equal(cues.filter((c) => c.sound === "chime" && c.beat !== "q").length, 0);
});

test("an asked question is drawn as on paper, never its key, with the countdown; at rest too", () => {
  const b = { id: "x1", items: ["a3"], quiz: "ask", text: "التَّمْرينُ الأَوَّل." };
  const q = S.film.quizPlan([b], LESSON)[0];
  for (const t of [0.5, 0.9, 1]) {
    const c = S.film.compose(b, LESSON, ctx, t, { quiz: q, base: 3, style: "clean" });
    assert.match(c.board.html, /sl-paper-ask/);
    assert.doesNotMatch(c.board.html, /sl-paper-key/);
    if (t < 1) assert.match(c.quiz.html, /countdown_ring/, "the thinking time at " + t);
    assert.doesNotMatch(c.quiz.html, /fx-star_reward-star|star_reward-fly/);
  }
  // the contact sheet draws the beat without its plan: the same paper, no key
  assert.doesNotMatch(S.film.frame(b, LESSON, ctx, 1, "t"), /sl-paper-key/);
  // the same item in the key ("quiz": false) plays its own slide to the answer
  const k = S.film.frame({ id: "k1", items: ["a3"], quiz: false }, LESSON, ctx, 1, "t");
  assert.doesNotMatch(k, /sl-paper-ask/);
});

test("parts_map: params.title replaces the lesson's map heading (a review film)", () => {
  const b = (params) => ({ id: "open", items: [], effect: "parts_map", params, text: "نص." });
  const html = (c) => JSON.stringify([c.over, c.band, c.board]);
  const mine = S.film.compose(b({ part: 0, labels: ["أ", "ب", "ج"], title: "خَريطَةُ المُراجَعَة" }), LESSON, ctx, 1, { style: "clean" });
  assert.match(html(mine), /خَريطَةُ المُراجَعَة/);
  const def = S.film.compose(b({ part: 0, labels: ["أ", "ب", "ج"] }), LESSON, ctx, 1, { style: "clean" });
  assert.match(html(def), /خَريطَةُ الدَّرْس/);
});

test("the recap shows up to 8 parts, compact past 5", () => {
  const L = { id: "xx/3ap/science/review", lang: "ar", dir: "rtl", skills: [], items: [] };
  for (let i = 1; i <= 8; i++) L.skills.push({ id: "P" + i, name: "الجُزْء " + i, summary: "قاعِدَة " + i });
  const html = S.film.frame({ id: "recap", items: [], recap: true }, L, S.film.ctx(L), 1, "t");
  assert.match(html, /sl-recap-many/);
  assert.equal((html.match(/<li /g) || []).length, 8);
});
