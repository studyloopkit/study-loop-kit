// Study Loop Kit — Stage 9 films in the exchange: the lesson film request ("film", stored by the app), the film made for
// the child ("focus_film", derived from wrong alone answers), the reply's "films" (plan / apply / line), the paste text
// and its card film_reply. Imported by tests/run.mjs. Shared fixtures: tests/fixtures/exchange/films.json (made by
// make_films.py; tests/test_exchange_films.py runs the same in Python and compares both languages on every case).

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const { ROOT, FIX, plain, readJson, registry } = globalThis.SLK_TEST;
const FILES = ["core/slk.js", "core/schema.js", "core/lesson.js", "core/evidence.js", "core/compare.js", "core/kit.js",
  "core/scheduler.js", "core/store.js", "core/pack.js", "core/exchange.js", "core/voice.js", "core/film.js"];

function load(withComponents) {
  const sandbox = { console };
  const ctx = vm.createContext(sandbox);
  for (const f of withComponents ? FILES.concat(["components.js", "filmkit.js"]) : FILES) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, "app", f), "utf8"), ctx, { filename: f });
  }
  return sandbox.SLK;
}
const SLK = load(false);   // fixture components, no film kit (as in Python with kit {})
const APP = load(true);    // the real components, cards and film kit, as the app runs
const X = SLK.exchange;
const FX = readJson(path.join(FIX, "exchange", "films.json"));
const reg = registry();
const O = { registry: reg, kit: FX.kit };
const scenario = readJson(path.join(FIX, "exchange", "scenario.json"));
const LID = "xx/1/test/u1";

const fsum = (reqs) => plain(reqs).filter((q) => q.kind === "film" || q.kind === "focus_film").map((q) => [q.kind,
  q.lesson === undefined ? null : q.lesson, q.skills === undefined ? null : q.skills, q.wrong === undefined ? null : q.wrong,
  q.beats === undefined ? null : q.beats, q.derived ? "derived" : "store"]);
function psum(P) {
  P = plain(P);
  return { kind: P.kind, already: P.already, close: P.close.map((c) => c.id),
    films: P.films.map((f) => [f.lesson, f.for, f.request, f.skills, f.outline.beats.length]), counts: P.counts, fix: P.fix,
    line: X.line(P, "en") };
}

// ------------------------------------------------------------------ shared fixtures

for (const c of FX.requests) {
  test(`exchange films requests: ${c.name}`, () => {
    assert.deepEqual(fsum(X.requests(c.state, c.now, Object.assign({}, O, c.opts || {}))), c.expect);
  });
}

for (const c of FX.plan) {
  test(`exchange films plan: ${c.name}`, () => {
    const s = psum(X.plan(c.reply, c.view, c.now, Object.assign({}, O, c.opts || {})));
    for (const [k, v] of Object.entries(c.expect)) {
      if (k === "counts") for (const [kk, vv] of Object.entries(v)) assert.equal(s.counts[kk], vv, kk);
      else if (k === "fix_has") for (const w of v) assert.ok(s.fix.includes(w), w + " in " + s.fix);
      else assert.deepEqual(s[k], v, k);
    }
  });
}

// ------------------------------------------------------------------ the rest

test("films: an accepted film carries the checked outline and narration; refused ones are one fix line each", () => {
  const c = FX.plan[0];
  const P = plain(X.plan(c.reply, c.view, c.now, O));
  const f = P.films[0];
  assert.deepEqual(Object.keys(f), ["lesson", "for", "request", "skills", "outline", "narration"]);
  assert.equal(f.outline.slk, 1);
  assert.equal(f.outline.kind, "outline");
  assert.equal(f.outline.lesson, LID);
  assert.deepEqual(f.outline.beats.map((b) => b.items), [["a1", "n1"], ["a1", "n1"], ["a1", "n1"], []]);
  assert.equal(f.narration.outline, LID, "the narration's outline id is filled in");
  assert.equal(P.done.closed.find((x) => x.kind === "focus_film").lesson, LID, "the done record names the lesson (cooldown)");
  const three = FX.plan.find((x) => x.name.startsWith("at most 2 films"));
  const fix = X.plan(three.reply, three.view, three.now, O).fix.split("\n").filter((l) => l.startsWith("- films["));
  assert.equal(fix.length, 1);
});

test("films: line in ar / fr / en names the film made for the child and the lesson film", () => {
  const c = FX.plan.find((x) => x.name.startsWith("at most 2 films"));
  const P = X.plan(c.reply, c.view, c.now, O);
  assert.equal(X.line(P, "fr"), "Tâches faites par l'assistant : 2 · le film de la leçon · un film pour votre enfant · films à réparer : 1.");
  assert.ok(X.line(P, "ar").includes("فيلْمٌ خاصٌّ بِطِفْلِكُم") && X.line(P, "ar").includes("فيلْمُ الدَّرْس"));
  const two = plain(P);
  two.films = [two.films[0], two.films[0]];
  two.counts.films_rejected = 0;
  assert.match(X.line(two, "en"), /films made for your child: 2/);
});

test("films: the digest asks for the film made for the child in a few lines (skills, wrong answers, no name)", () => {
  const c = FX.requests[1];
  const d = X.digest(c.state, c.now, O);
  const at = d.indexOf("focus_film");
  assert.ok(at > 0);
  const part = d.slice(d.lastIndexOf("\n", at));
  assert.match(part, /only on S2, S1: 3-5 beats, at most 60 words a beat/);
  // the wrong answers as item ids a beat may show (no #… part), and how beat 1 speaks to the child
  assert.match(part, /Beat 1: say kindly what was written \(wrong alone: b2, a2, a1; the «wrote … for …» lines under Progress\)/);
  assert.match(part, /never "you were wrong"/);
  assert.match(part, /"for": "child", "request": this id/);
  // a skill's context is given once: S1's line came with the re-teach, S2's (no other request) with the film
  assert.equal(d.split("S1 = Past and present").length - 1, 1);
  assert.equal(d.split("S2 = Days").length - 1, 1);
  const film = X.digest(FX.requests[9].state, FX.requests[9].now, O);
  assert.match(film, /r-film000001 · film · xx\/1\/test\/u1 · asked 2026-12-09/);
  assert.match(film, /Write ONE film for the whole lesson .*6-10 beats in teaching order covering every skill \(S1, S2\)/);
});

test("films: the paste text grows only by the request lines + the card when a film request exists (sizes)", () => {
  const off = APP.exchange.make(scenario.state, scenario.now, { tzOffsetMinutes: scenario.tzOffsetMinutes, focusFilms: false });
  const on = APP.exchange.make(scenario.state, scenario.now, { tzOffsetMinutes: scenario.tzOffsetMinutes });
  assert.deepEqual(plain(on.requests).map((q) => q.kind), ["reteach", "items", "focus_film"]);
  const bytes = (s) => Buffer.byteLength(s, "utf8");
  for (const lang of ["ar", "fr", "en"]) {
    const a = APP.exchange.pasteText(off, lang), b = APP.exchange.pasteText(on, lang);
    assert.ok(!a.includes("film_reply") && !a.includes("\"films\""), "no film words without a film request");
    assert.ok(b.includes(APP.exchange.FILM_REPLY), "the card");
    assert.ok(bytes(b) - bytes(a) < 2200, lang + ": +" + (bytes(b) - bytes(a)) + " bytes");
    assert.ok(bytes(b) < 11000, lang + ": " + bytes(b) + " bytes");
  }
  assert.ok(on.digest.length < 3000, "digest " + on.digest.length);
  // the parent's own message pasted back is still its own (the card's example has no "slk" inside its films)
  const text = APP.exchange.pasteText(on, "en");
  assert.equal(plain(APP.exchange.plan(APP.exchange.read(text).value, {}, scenario.now, {})).kind, "own");
  // the data block keeps the request (skills, wrong, beats) for the assistant; instruction 9 only with a film request
  assert.match(text, /\n9\. films: for a film request/);
  const block = JSON.parse(text.slice(text.lastIndexOf("```json\n") + 8, text.lastIndexOf("```")));
  const fq = block.requests.find((q) => q.kind === "focus_film");
  assert.deepEqual(Object.keys(fq), ["kind", "lesson", "skills", "wrong", "beats", "id"]);
});

test("films: the card's example is a film the app accepts (placeholders filled in)", () => {
  const card = X.FILM_REPLY;
  const line = card.split("\n").find((l) => l.startsWith("\"films\":"));
  const films = JSON.parse("{" + line.replace(/<request id>/g, FX.focus_id).replace(/<lesson id>/g, LID) + "}").films;
  const view = FX.plan[0].view;
  const r = { slk: 1, kind: "sync", from: "assistant", new_lessons: [{ extends: LID, items: [FX.plan[0].reply.new_lessons[0].items[0]] }], films };
  const P = plain(X.plan(r, view, "2026-12-10T18:00:00Z", O));
  assert.equal(P.fix, "");
  assert.equal(P.films.length, 1);
  assert.deepEqual(P.close.map((c) => c.id).slice(-1), [FX.focus_id]);
  assert.ok(Buffer.byteLength(card, "utf8") < 1200, "card " + Buffer.byteLength(card, "utf8") + " bytes");
});

test("films: a cut-off reply keeps its whole films only", () => {
  const c = FX.plan.find((x) => x.name.startsWith("at most 2 films"));
  const json = JSON.stringify(Object.assign({}, c.reply, { note: "end" }));
  const cut = json.slice(0, json.indexOf("{\"kind\":\"film\",\"for\":\"lesson\"") + 40);
  const r = plain(X.read("```json\n" + cut));
  assert.deepEqual(r.repairs, ["fenced", "cut_off"]);
  assert.equal(r.value.films.length, 1);
});

test("films: apply returns the accepted films, closes the request in the store and keeps no film", () => {
  const st = SLK.store.open(SLK.store.memoryStorage(), { clock: () => Date.parse("2026-12-10T18:00:00Z"), tz: 0 });
  const L = SLK.lesson.load(FX.plan[0].view.lessons[0], reg).lesson;
  st.lessons.add(L, "2026-12-01T10:00:00Z");
  st.events.add(FX.plan[0].view.events);
  st.requests.add({ id: "r-film000001", kind: "film", lesson: LID, t: "2026-12-09T08:00:00Z" });
  const sent = X.send(st, "2026-12-10T18:00:00Z", { registry: reg });
  assert.ok(plain(st.requests.list()).some((q) => q.id === FX.focus_id), "send keeps the derived focus_film");
  assert.ok(sent.paste.includes("## film_reply"));
  const c = FX.plan.find((x) => x.name.startsWith("at most 2 films"));
  const r1 = X.apply(JSON.stringify(c.reply), st, "2026-12-10T19:00:00Z", { registry: reg, kit: FX.kit, lang: "en" });
  assert.equal(r1.ok, true);
  assert.deepEqual(plain(r1.films).map((f) => [f.for, f.request]), [["child", FX.focus_id], ["lesson", "r-film000001"]]);
  const kinds = plain(st.requests.list()).map((q) => q.kind);
  assert.ok(!kinds.includes("film") && !kinds.includes("focus_film"), "both film requests answered: " + kinds);
  assert.ok(kinds.includes("fix"), "the refused third film waits as a fix request");
  assert.ok(!JSON.stringify(plain(st.snapshot())).includes("\"narration\""), "the store keeps no film");
  // a week's wait for the next film made for the child, even after new wrong answers
  st.events.add([{ id: "e-fmnew00001", t: "2026-12-12T17:00:00Z", lesson: LID, skill: "S1", item: "a3#k20", component: "cloze",
    score: 0, max: 1, support: "none", response: "produced", where: "app", by: "auto", status: "final" }]);
  const st2 = X.stateOf(st);
  assert.deepEqual(fsum(X.requests(st2, "2026-12-13T09:00:00Z", O)), []);
  assert.equal(fsum(X.requests(st2, "2026-12-18T09:00:00Z", O)).length, 1, "after 7 days it is asked again");
  const r2 = X.apply(JSON.stringify(c.reply), st, "2026-12-10T19:05:00Z", { registry: reg, kit: FX.kit });
  assert.equal(r2.already, true);
  assert.deepEqual(plain(r2.films), []);
});

test("films: the newest answered film for the child of a lesson outlives the pruning of done records (30 kept)", () => {
  const st = SLK.store.open(SLK.store.memoryStorage(), { clock: () => Date.parse("2026-12-10T18:00:00Z"), tz: 0 });
  const L = SLK.lesson.load(FX.plan[0].view.lessons[0], reg).lesson;
  st.lessons.add(L, "2026-12-01T10:00:00Z");
  st.requests.add({ id: "r-dfocus", kind: "done", reply: "k-focus", t: "2026-11-01T09:00:00Z",
    closed: [{ id: "r-oldfocus", kind: "focus_film", lesson: LID, skill: null }] });
  for (let i = 0; i < 31; i++) {
    const day = String(2 + (i % 27)).padStart(2, "0");
    const r = X.apply(JSON.stringify({ slk: 1, kind: "sync", from: "assistant", note: "n" + i, answers: [] }), st,
      "2026-11-" + day + "T10:" + String(i).padStart(2, "0") + ":00Z", { registry: reg, kit: FX.kit });
    assert.equal(r.ok, true);
  }
  const dones = plain(st.requests.list()).filter((q) => q.kind === "done");
  assert.equal(dones.length, 30);
  assert.ok(dones.some((q) => q.id === "r-dfocus"), "the film's done record is kept");
});
