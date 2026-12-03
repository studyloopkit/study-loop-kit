// Study Loop Kit — the exchange with the parent's assistant (contract §8; plan §5, §15.1 D1–D6, E3, E4).
// Imported by tests/run.mjs. Shared fixtures: tests/fixtures/exchange/*.json (tools/slk_exchange.py runs the same in
// tests/test_exchange.py and compares both languages on every case and on the realistic scenario).

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const { ROOT, FIX, plain, readJson, registry } = globalThis.SLK_TEST;
const DIR = path.join(FIX, "exchange");
const FILES = ["core/slk.js", "core/schema.js", "core/lesson.js", "core/evidence.js", "core/compare.js", "core/kit.js",
  "core/scheduler.js", "core/store.js", "core/pack.js", "core/exchange.js"];

function load(withComponents) {
  const sandbox = { console };
  const ctx = vm.createContext(sandbox);
  const files = withComponents ? FILES.concat(["components.js"]) : FILES;
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", f), "utf8"), ctx, { filename: f });
  return sandbox.SLK;
}
const SLK = load(false);       // fixture components only (frozen), as in Python
const APP = load(true);        // the real components and cards, as the app runs
const X = SLK.exchange;
const reg = registry();
const O = { registry: reg };
const scenario = readJson(path.join(DIR, "scenario.json"));

function reqSummary(reqs) {
  return plain(reqs).map((q) => {
    let comp = q.component === undefined ? null : q.component;
    if (q.kind === "reteach") comp = q.facts === 2 && q.count === 3 && comp ? "fact?" : comp;
    return [q.kind, q.skill === undefined ? null : q.skill, comp, q.derived ? "derived" : "store"];
  });
}
function planSummary(P) {
  P = plain(P);
  return { kind: P.kind, already: P.already, close: P.close.map((c) => c.id), open: P.open,
    lessons: P.lessons.map((x) => [x.id, x.version, x.store, x.added.length, x.changed.length, x.rejected.length]),
    events: P.events.map((e) => [e.item, e.skill, e.component, e.score, e.max, e.support, e.by]),
    counts: P.counts, duplicates: P.duplicates, requests: P.requests.map((q) => q.id), line: X.line(P, "en"), fix: P.fix,
    note: P.note, notes: P.notes, lessonObjs: P.lessons };
}

// ------------------------------------------------------------------ shared fixtures

for (const c of readJson(path.join(DIR, "requests.json")).cases) {
  test(`exchange requests${c.id ? " " + c.id : ""}: ${c.name}`, () => {
    assert.deepEqual(reqSummary(X.requests(c.state, c.now, O)), c.expect);
  });
}

for (const c of readJson(path.join(DIR, "read.json")).cases) {
  test(`exchange read${c.id ? " " + c.id : ""}: ${c.name}`, () => {
    const r = plain(X.read(c.text));
    assert.equal(r.ok, c.expect.ok);
    if (r.ok) {
      assert.deepEqual(r.repairs, c.expect.repairs);
      assert.equal(r.value.note === undefined ? null : r.value.note, c.expect.note);
      if ("from" in c.expect) assert.equal(r.value.from, c.expect.from);
      if ("items" in c.expect) assert.equal(r.value.new_lessons[0].items.length, c.expect.items);
    } else assert.equal(r.error, c.expect.error);
  });
}

for (const c of readJson(path.join(DIR, "plan.json")).cases) {
  test(`exchange plan${c.id ? " " + c.id : ""}: ${c.name}`, () => {
    const s = planSummary(X.plan(c.reply, c.view, c.now, O));
    for (const [k, v] of Object.entries(c.expect)) {
      if (k === "counts") for (const [kk, vv] of Object.entries(v)) assert.equal(s.counts[kk], vv, kk);
      else if (k === "fix_has") for (const w of v) assert.ok(s.fix.includes(w), w);
      else if (k === "items_after") assert.equal(s.lessonObjs[0].lesson.items.length, v);
      else assert.deepEqual(s[k], v, k);
    }
  });
}

test("exchange hash12: the same as Python on every fixture text (UTF-16 units)", () => {
  for (const c of readJson(path.join(DIR, "hash.json")).cases) assert.equal(X.hash12(c.text), c.expect, c.text.slice(0, 10));
});

test("exchange idRuns: ranges of 3 or more", () => {
  assert.equal(X.idRuns(["a1", "a2", "a3", "a5", "b1", "b2", "x", "c01", "auto-1"]), "a1-a3, a5, b1, b2, x, c01, auto-1");
});

// ------------------------------------------------------------------ the realistic scenario (history lesson, a week)

// without the film made for the child (focusFilms: false): the shape before Stage 9; films: exchange_films.test.mjs
test("D1 the paste text starts with instructions any assistant can follow, then the page, the cards and the data", () => {
  const sync = APP.exchange.make(scenario.state, scenario.now, { tzOffsetMinutes: scenario.tzOffsetMinutes, focusFilms: false });
  const text = APP.exchange.pasteText(sync, "ar");
  const lines = text.split("\n");
  assert.match(lines[0], /مساعدي/);
  assert.match(lines[2], /^To the assistant: /);
  const instr = lines.slice(2, lines.indexOf("--- Progress ---") - 1);
  assert.ok(instr.length >= 8 && instr.length <= 12, "about ten instruction lines: " + instr.length);
  assert.ok(text.includes("\"in_reply_to\":\"" + sync.id + "\""), "the exact reply form carries the id");
  // the order: instructions, the progress page, the cards needed, the data block
  const at = (s) => text.indexOf(s);
  assert.ok(at("--- Progress ---") < at("--- Cards") && at("--- Cards") < at("--- App data ---"));
  // only the cards the requests need (+ the lesson format)
  assert.ok(text.includes("## cloze (") && text.includes("## fact (") && text.includes("LESSON FILE (only for a whole new lesson;"));
  // nothing an assistant without tools cannot do (a cold reply apologised for not running slk.py)
  assert.ok(!text.includes("slk.py") && !text.includes("python"), "no command to run");
  assert.ok(!text.includes("## sequence (") && !text.includes("## classify ("));
  // the data block is valid JSON with the request ids, and the events are not repeated there (file form keeps them)
  const block = text.slice(at("```json\n{\"slk\":1,\"kind\":\"sync\",\"from\":\"app\"") + 8, text.lastIndexOf("```"));
  const data = JSON.parse(block);
  assert.deepEqual(data.requests.map((q) => q.kind), ["reteach", "items"]);
  assert.equal(typeof data.events, "string");
  assert.equal(sync.events.length, 37);
  // the reader finds the app's own message and says it is not an answer
  const r = APP.exchange.read(text);
  assert.equal(plain(APP.exchange.plan(r.value, {}, scenario.now, {})).kind, "own");
  // what the scenario asks: re-teach S1 (2 fact cards + 3 items), 5 cloze items for S3, exam in 9 days
  assert.match(sync.digest, /exam on 2026-12-14, in 9 days/);
  assert.match(sync.digest, /r-s1reteach01 · reteach · dz\/3ap\/history\/t1-d1 · S1/);
  assert.match(sync.digest, /Write 5 new cloze items for S3/);
  assert.ok(!/[ً-ْ]/.test(sync.digest), "no vowel marks on the page (tokens)");
});

test("D1 the digest stays small: under 2.5 KB of characters for the history lesson after a week", () => {
  const sync = APP.exchange.make(scenario.state, scenario.now, { tzOffsetMinutes: scenario.tzOffsetMinutes, focusFilms: false });
  assert.ok(sync.digest.length < 2500, "digest " + sync.digest.length + " characters");
  const text = APP.exchange.pasteText(sync, "ar");
  assert.ok(text.length < 9000, "paste " + text.length + " characters");
});

test("D1 the child is never named: no name field in the sync object", () => {
  const sync = plain(APP.exchange.make(scenario.state, scenario.now, {}));
  assert.deepEqual(Object.keys(sync.child).sort(), ["exam_date", "gender", "lang"]);
});

// ------------------------------------------------------------------ cold replies (plan §12; D3–D5)

const COLD = readJson(path.join(DIR, "cold.json")).cases;
function coldView() {
  const s = scenario.state;
  return { lessons: s.lessons, events: s.events, requests: s.pending.requests, profile: s.profile };
}
for (const c of COLD) {
  test(`${c.id} D5 cold reply ${c.key}: ${c.name}`, () => {
    const r = plain(APP.exchange.read(c.text));
    assert.equal(r.ok, true);
    assert.deepEqual(r.repairs, c.expect.repairs);
    assert.equal(r.value.in_reply_to, c.expect.in_reply_to);
    const view = coldView();
    const P = plain(APP.exchange.plan(r.value, view, "2026-12-05T19:00:00Z", { tzOffsetMinutes: 60 }));
    assert.equal(P.kind, c.expect.kind);
    assert.deepEqual(P.lessons.map((x) => [x.id, x.version, x.store, x.added, x.changed, x.rejected]), c.expect.lessons);
    assert.deepEqual(P.close.map((x) => x.id), c.expect.close);
    assert.deepEqual(P.open, c.expect.open);
    assert.equal(P.events.length, c.expect.events, "no invented marks");
    assert.equal(P.fix, c.expect.fix);
    assert.equal(P.note, c.expect.note, "the note for the parent is whole");
    assert.deepEqual(P.notes, c.expect.notes, "every answer's note is whole");
    assert.equal(APP.exchange.line(P, "en"), c.expect.line_en);
    // D5: the same text again, once the first paste is recorded, changes nothing
    const P2 = plain(APP.exchange.plan(r.value, Object.assign({}, view, { requests: view.requests.concat([P.done]) }),
      "2026-12-05T19:05:00Z", { tzOffsetMinutes: 60 }));
    assert.equal(P2.already, true);
  });
}

test("D3 D5 a cold reply through the store: applied once, a second paste changes nothing", () => {
  const { st } = freshStore("2026-12-05T18:00:00Z");
  seed(st);
  APP.exchange.send(st, "2026-12-05T18:00:00Z", { tzOffsetMinutes: 60, lang: "ar", focusFilms: false });
  const c = COLD.find((x) => x.key === "sonnet-plain");
  const r1 = APP.exchange.apply(c.text, st, "2026-12-05T19:00:00Z", { lang: "en", tzOffsetMinutes: 60 });
  assert.equal(r1.line, c.expect.line_en);
  assert.equal(st.lessons.get("dz/3ap/history/t1-d1").items.length, 36 + 10);
  assert.deepEqual(plain(st.requests.list()).map((q) => q.kind), ["done"]);
  const before = JSON.stringify(plain(APP.exchange.stateOf(st)));
  const r2 = APP.exchange.apply(c.text, st, "2026-12-05T19:05:00Z", { lang: "ar" });
  assert.equal(r2.already, true);
  assert.equal(JSON.stringify(plain(APP.exchange.stateOf(st))), before);
});

// ------------------------------------------------------------------ against a store, as the app does

function freshStore(clockIso) {
  let now = Date.parse(clockIso);
  const st = APP.store.open(APP.store.memoryStorage(), { clock: () => now, tz: 60 });
  return { st, set: (iso) => { now = Date.parse(iso); } };
}
function seed(st) {
  const s = scenario.state;
  const L = APP.lesson.load(s.lessons[0], APP.specs).lesson;
  st.lessons.add(L, "2026-11-27T10:00:00Z");
  st.events.add(s.events);
  st.settings.set({ child: s.child });
  s.pending.requests.forEach((q) => st.requests.add(q));
}

function assistantReply(sync) {
  return {
    slk: 1, kind: "sync", from: "assistant", in_reply_to: sync.id,
    answers: sync.requests.map((q) => ({ request: q.id, done: true })),
    new_lessons: [{ extends: "dz/3ap/history/t1-d1", items: [
      { id: "c9", skill: "S3", type: "cloze", text: "الماضي زَمَنٌ {مَضى}." },
      { id: "c10", skill: "S3", type: "cloze", text: "نَعيشُ الآنَ في {الحاضِر}." },
      { id: "a10", skill: "S1", type: "fact", front: "عيدُ الفِطْرِ حَدَثٌ…", back: "عيدُ الفِطْرِ حَدَثٌ دينِيّ." },
      { id: "a11", skill: "S1", type: "cloze", text: "no blank here" }
    ] }],
    events: [], note: "رَكِّزوا عَلى أَنْواعِ الأَحْداث."
  };
}

test("D3 D4 D5 a reply wrapped in chat text is applied in part, a fix request is kept, a second paste changes nothing", () => {
  const { st } = freshStore("2026-12-05T18:00:00Z");
  seed(st);
  const sent = APP.exchange.send(st, "2026-12-05T18:00:00Z", { tzOffsetMinutes: 60, lang: "ar", focusFilms: false });
  assert.equal(sent.added, 1, "the derived items request is kept in the store");
  const chat = "طبعا! هذا جوابي:\n\n```json\n" + JSON.stringify(assistantReply(sent.sync), null, 2) + "\n```\nبالتوفيق";
  const r1 = APP.exchange.apply(chat, st, "2026-12-05T19:00:00Z", { lang: "en", tzOffsetMinutes: 60 });
  assert.equal(r1.ok, true);
  assert.equal(r1.line, "Lessons updated: 1 · new questions: 3 · tasks done by the assistant: 2 · questions to fix: 1 · a note from your assistant below.");
  assert.equal(st.lessons.get("dz/3ap/history/t1-d1").version, "1.0.1");
  assert.equal(st.lessons.get("dz/3ap/history/t1-d1").items.length, 36 + 3);
  assert.equal(st.lessons.get("dz/3ap/history/t1-d1", "1.0.0").items.length, 36, "the old version is kept");
  const reqs = plain(st.requests.list());
  assert.deepEqual(reqs.filter((q) => q.kind === "reteach" || q.kind === "items"), [], "both requests answered");
  const fix = reqs.find((q) => q.kind === "fix");
  assert.ok(fix && fix.text.includes("a11"), "D4: the fix request names the bad item");
  const before = JSON.stringify(plain(APP.exchange.stateOf(st)));
  const r2 = APP.exchange.apply(chat, st, "2026-12-05T19:05:00Z", { lang: "ar" });
  assert.equal(r2.already, true);
  assert.equal(r2.line, APP.exchange.LINES.ar.already);
  assert.equal(JSON.stringify(plain(APP.exchange.stateOf(st))), before, "D5: nothing changed");
  // the answered needs are not asked again until a new wrong answer
  const again = plain(APP.exchange.requests(APP.exchange.stateOf(st), "2026-12-05T20:00:00Z", { focusFilms: false }));
  assert.deepEqual(again.filter((q) => q.kind !== "fix"), []);
});

test("D3 unreadable paste: a plain line, nothing changes", () => {
  const { st } = freshStore("2026-12-05T18:00:00Z");
  seed(st);
  const r = APP.exchange.apply("Sorry, I can't open files.", st, "2026-12-05T19:00:00Z", { lang: "fr" });
  assert.equal(r.ok, false);
  assert.equal(r.line, "Ceci ne ressemble pas à une réponse de votre assistant.");
});

test("D6 a re-teach request saved by Send is practised with its fact card while the assistant has not answered", () => {
  const { st } = freshStore("2026-12-05T18:00:00Z");
  seed(st);
  st.requests.remove("r-s1reteach01");
  const plan0 = APP.scheduler.session(APP.exchange.stateOf(st), "2026-12-05T18:00:00Z", { tzOffsetMinutes: 60 });
  assert.deepEqual(plain(plan0.ask).map((a) => a.skill), ["S1"], "the scheduler sees the need");
  APP.exchange.send(st, "2026-12-05T18:00:00Z", { tzOffsetMinutes: 60 });
  assert.ok(plain(st.requests.list()).some((q) => q.kind === "reteach" && q.skill === "S1"), "kept as a waiting re-teach");
  const plan = APP.scheduler.session(APP.exchange.stateOf(st), "2026-12-11T18:00:00Z", { tzOffsetMinutes: 60 });
  const s1 = plain(plan.items).filter((x) => x.skill === "S1");
  assert.ok(s1.length && s1[0].purpose === "reteach" && s1[0].type === "fact", JSON.stringify(s1));
  assert.ok(plain(plan.reasons).includes("reteach_late"));
});

test("E3 a fresh install opens a backup file: Restore gives the full history", () => {
  const A = freshStore("2026-12-05T18:00:00Z");
  seed(A.st);
  const file = APP.exchange.fileText(APP.exchange.backup(A.st, "2026-12-05T18:00:00Z", { tzOffsetMinutes: 60 }));
  const B = freshStore("2026-12-06T09:00:00Z");
  const r = APP.exchange.apply(file, B.st, "2026-12-06T09:00:00Z", { lang: "en" });
  assert.equal(r.kind, "backup");
  assert.equal(r.line, "History restored · new lessons: 1 · answers added: 37.");
  assert.equal(B.st.events.list().length, 37);
  assert.equal(B.st.lessons.list().length, 1);
  assert.equal(B.st.settings.get().child.gender, "f");
});

test("E4 two phones with different events: after opening each other's file, both sets, no duplicate", () => {
  const A = freshStore("2026-12-05T18:00:00Z"), B = freshStore("2026-12-05T18:00:00Z");
  seed(A.st); seed(B.st);
  const ev = (id, t) => ({ id, t, lesson: "dz/3ap/history/t1-d1", skill: "S2", item: "b1#zz", component: "match", score: 4, max: 4,
    support: "none", response: "selected", where: "app", by: "auto", status: "final" });
  A.st.events.add([ev("e-phoneaaaa0001", "2026-12-06T17:00:00Z")]);
  B.st.events.add([ev("e-phonebbbb0001", "2026-12-06T18:00:00Z"), ev("e-phonebbbb0002", "2026-12-06T18:01:00Z")]);
  const fa = APP.exchange.fileText(APP.exchange.backup(A.st, "2026-12-06T20:00:00Z"));
  const fb = APP.exchange.fileText(APP.exchange.backup(B.st, "2026-12-06T20:00:00Z"));
  APP.exchange.apply(fa, B.st, "2026-12-06T21:00:00Z");
  APP.exchange.apply(fb, A.st, "2026-12-06T21:00:00Z");
  APP.exchange.apply(fb, A.st, "2026-12-06T21:01:00Z");
  const ids = (st) => plain(st.events.list()).map((e) => e.id).sort();
  assert.equal(ids(A.st).length, 40);
  assert.deepEqual(ids(A.st), ids(B.st));
});

test("exchange readFile: a .slksync zip with sync.json and photos", () => {
  const sync = APP.exchange.make(scenario.state, scenario.now, {});
  const z = APP.exchange.fileBytes(sync, { "photos/p1.jpg": new Uint8Array([1, 2, 3]) });
  const r = APP.exchange.readFile(z);
  assert.equal(r.ok, true);
  assert.equal(r.value.id, sync.id);
  assert.deepEqual(Object.keys(r.photos), ["photos/p1.jpg"]);
});

test("exchange noteOf: what the child answered, short, for the event note", () => {
  const X2 = APP.exchange;
  assert.equal(X2.noteOf("cloze", { blanks: [{ given: "الحاضر", expected: ["الماضي"], result: "wrong" }, { given: "x", expected: ["x"], result: "exact" }] }),
    "wrote «الحاضر» for «الماضي»");
  assert.equal(X2.noteOf("choice", { chosen: ["دينِيّ"], right: ["وَطَنِيّ"] }), "chose «دينِيّ» (right: «وَطَنِيّ»)");
  assert.equal(X2.noteOf("classify", { placed: [{ card: "a", group: "b", right: false }, { card: "c", group: "d", right: true }] }), "«a» in «b»");
  assert.equal(X2.noteOf("fact", { judged: "not_yet" }), "");
  assert.ok(X2.noteOf("cloze", { blanks: [{ given: "x".repeat(300), expected: ["y"], result: "wrong" }] }).length <= 161);
});

test("exchange paste text in every parent language names the note language", () => {
  const sync = APP.exchange.make(scenario.state, scenario.now, {});
  assert.match(APP.exchange.pasteText(sync, "fr"), /in French, plain words/);
  assert.match(APP.exchange.pasteText(sync, "en"), /in English, plain words/);
  assert.match(APP.exchange.pasteText(sync, "xx"), /^A message from the Study Loop app/);
});

// ------------------------------------------------------------------ Stage 4 fixes (final review)

const LID = "dz/3ap/history/t1-d1";
function patchReply(prefix) {
  const items = [0, 1, 2, 3, 4].map((i) => ({ id: prefix + (20 + i), skill: "S3", type: "cloze", text: "نَحْتَفِلُ بِالعيدِ {الوَطَنِيِّ} " + prefix + i }));
  return { slk: 1, kind: "sync", from: "assistant", id: "s-" + prefix + "00000000001", note: "n",
    new_lessons: [{ slk: 1, kind: "lesson", id: LID, version: "1.0.1", title: "x", extends: LID, skills: [], items }] };
}

test("E4 two phones each applied a reply (both made 1.0.1): merging keeps both phones' new questions", () => {
  const A = freshStore("2026-12-05T18:00:00Z"), B = freshStore("2026-12-05T18:00:00Z");
  seed(A.st); seed(B.st);
  const rA = patchReply("p"), rB = patchReply("q");
  APP.exchange.apply(JSON.stringify(rA), A.st, "2026-12-05T18:00:00Z");
  APP.exchange.apply(JSON.stringify(rB), B.st, "2026-12-05T18:00:00Z");
  B.st.events.add([{ id: "e-bbbbbbbb0001", t: "2026-12-05T18:30:00Z", lesson: LID, skill: "S3", item: "q20", component: "cloze",
    score: 1, max: 1, support: "none", response: "produced", where: "app", by: "auto", status: "final" }]);
  const r = APP.exchange.apply(APP.exchange.fileText(APP.exchange.backup(B.st, "2026-12-05T19:00:00Z")), A.st, "2026-12-05T19:05:00Z", { lang: "en" });
  assert.equal(r.line, "History restored · lessons updated: 1 · answers added: 1.");
  const cur = A.st.lessons.get(LID), ids = cur.items.map((i) => i.id);
  assert.ok(ids.includes("p20") && ids.includes("q24"), "both phones' items");
  assert.equal(cur.version, "1.0.2");
  assert.deepEqual(plain(A.st.lessons.list()[0].versions), ["1.0.0", "1.0.1", "1.0.2"]);
  // the other way round converges: no new version when nothing is missing
  APP.exchange.apply(APP.exchange.fileText(APP.exchange.backup(A.st, "2026-12-05T19:10:00Z")), B.st, "2026-12-05T19:11:00Z");
  assert.equal(B.st.lessons.get(LID).items.length, cur.items.length);
  const again = APP.exchange.apply(APP.exchange.fileText(APP.exchange.backup(B.st, "2026-12-05T19:20:00Z")), A.st, "2026-12-05T19:21:00Z");
  assert.equal(A.st.lessons.get(LID).version, cur.version, "no endless new versions");
  assert.equal(again.restored.lessons, 0);
});

test("E4 a request answered on this phone does not come back with the other phone's backup", () => {
  const A = freshStore("2026-12-05T18:00:00Z"), B = freshStore("2026-12-05T18:00:00Z");
  seed(A.st); seed(B.st);
  const sent = APP.exchange.send(B.st, "2026-12-05T18:00:00Z", { tzOffsetMinutes: 60, focusFilms: false });
  assert.ok(sent.sync.requests.length >= 2);
  APP.exchange.send(A.st, "2026-12-05T18:00:00Z", { tzOffsetMinutes: 60, focusFilms: false });
  const answers = sent.sync.requests.map((q) => ({ request: q.id, done: true }));
  const reply = Object.assign(patchReply("p"), { answers });
  APP.exchange.apply(JSON.stringify(reply), A.st, "2026-12-05T18:10:00Z");
  assert.equal(APP.exchange.requests(APP.exchange.stateOf(A.st), "2026-12-05T18:11:00Z", { tzOffsetMinutes: 60, focusFilms: false }).length, 0);
  APP.exchange.apply(APP.exchange.fileText(APP.exchange.backup(B.st, "2026-12-05T18:20:00Z")), A.st, "2026-12-05T18:21:00Z");
  assert.deepEqual(plain(APP.exchange.requests(APP.exchange.stateOf(A.st), "2026-12-05T18:22:00Z", { tzOffsetMinutes: 60, focusFilms: false })), []);
});

test("D3 a reply that cannot be saved (storage full) closes nothing; pasting it later still works", () => {
  const data = {};
  let full = true;
  const used = () => Object.entries(data).reduce((n, [k, v]) => n + k.length + v.length, 0);
  const storage = { getItem: (k) => (k in data ? data[k] : null), removeItem: (k) => { delete data[k]; },
    setItem: (k, v) => { if (full && k.indexOf("slk.lesson.") === 0 && used() > 1000) { const e = new Error("QuotaExceededError"); e.name = "QuotaExceededError"; throw e; } data[k] = String(v); } };
  full = false;
  const st = APP.store.open(storage, { clock: () => Date.parse("2026-12-05T18:00:00Z"), tz: 60 });
  seed(st);
  const reply = Object.assign(patchReply("p"), { answers: [{ request: "r-s1reteach01", done: true, note: "Explained." }] });
  full = true;
  const r = APP.exchange.apply(JSON.stringify(reply), st, "2026-12-05T18:00:00Z", { lang: "en" });
  assert.equal(r.ok, false);
  assert.equal(r.line, "This answer was not saved: the device's storage is full. Paste it again later.");
  const st2 = APP.store.open(storage, { clock: () => Date.parse("2026-12-05T18:00:00Z"), tz: 60 });
  assert.equal(st2.lessons.get(LID).version, "1.0.0");
  assert.ok(st2.requests.list().some((q) => q.id === "r-s1reteach01"), "the re-teach is still open");
  assert.equal(st2.requests.list().filter((q) => q.kind === "done").length, 0);
  full = false;
  const r2 = APP.exchange.apply(JSON.stringify(reply), st2, "2026-12-05T18:05:00Z", { lang: "en" });
  assert.equal(r2.ok, true);
  assert.equal(st2.lessons.get(LID).version, "1.0.1");
});

test("D5 pasting the same reply again shows the assistant's notes again (they are kept, also in the backup)", () => {
  const A = freshStore("2026-12-05T18:00:00Z");
  seed(A.st);
  const reply = Object.assign(patchReply("p"), { note: "Ask: why do we celebrate it?", answers: [{ request: "r-s1reteach01", done: true, note: "Explanation for tonight." }] });
  const r1 = APP.exchange.apply(JSON.stringify(reply), A.st, "2026-12-05T18:00:00Z", { lang: "en" });
  assert.equal(r1.already, false);
  const r2 = APP.exchange.apply("```json\n" + JSON.stringify(reply) + "\n```", A.st, "2026-12-05T21:00:00Z", { lang: "en" });
  assert.equal(r2.already, true);
  assert.equal(r2.note, "Ask: why do we celebrate it?");
  assert.deepEqual(plain(r2.notes), ["Explanation for tonight."]);
  const file = APP.exchange.fileText(APP.exchange.backup(A.st, "2026-12-05T22:00:00Z"));
  assert.ok(file.includes("Explanation for tonight."), "the backup keeps the note");
});

test("E3 the restore line counts lessons, not their versions, and answers as the Restore? question does", () => {
  const A = freshStore("2026-12-05T18:00:00Z");
  seed(A.st);
  APP.exchange.apply(JSON.stringify(patchReply("p")), A.st, "2026-12-05T18:00:00Z");
  assert.equal(A.st.lessons.list()[0].versions.length, 2);
  const B = freshStore("2026-12-06T09:00:00Z");
  const r = APP.exchange.apply(APP.exchange.fileText(APP.exchange.backup(A.st, "2026-12-05T19:00:00Z")), B.st, "2026-12-06T09:00:00Z", { lang: "ar" });
  assert.equal(r.line, "اُسْتُرْجِعَ السِّجِلّ · دُروسٌ جَديدَة: 1 · إِجاباتٌ مُضافَة: 37.");
});

test("D1 the paste names the app's language as the parent's, not as the child's (a French screen on an Arabic lesson)", () => {
  const st = Object.assign({}, scenario.state, { child: Object.assign({}, scenario.state.child, { lang: "fr" }) });
  const d = APP.exchange.digest(st, scenario.now, { tzOffsetMinutes: scenario.tzOffsetMinutes });
  assert.match(d, /parent reads French/);
  assert.ok(!/speaks/.test(d));
  // the lesson card's example id is not an installed lesson's id (a whole lesson from it would land on that lesson)
  const text = APP.exchange.pasteText(APP.exchange.make(scenario.state, scenario.now, {}), "en");
  const card = text.slice(text.indexOf("LESSON FILE"), text.indexOf("--- App data ---"));
  assert.ok(card.length > 100 && !card.includes("\"id\":\"dz/3ap/history/t1-d1\""), "example id replaced in the card");
  assert.ok(text.includes("<country>/<grade>/<subject>/<new unit>"));
});
