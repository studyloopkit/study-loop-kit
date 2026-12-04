// Study Loop Kit — Stage 9, the owner's loop (contract §8.12): the pure SLK.loop.model (app/ui/loop.js), the films
// kept for the child (app/ui/film.js: keepFilms, childFilms, the child film's limits), the Home cards, the Settings
// row and the applied hook (with a tiny DOM stub), the screens.js hooks and the offline copy. Imported by
// tests/run.mjs. The whole story on a phone-sized page is a headless-Chrome check outside the repo (docs/ARCHITECTURE.md
// §8.12): new lesson → strip step 1 → film card → diagnostic → a reply with marks, items and a child film → watch.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const CORE = ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "scheduler.js", "store.js", "voice.js", "film.js"];
const DAY = 86400000;

function memStorage() {
  const mem = {};
  return { mem, getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
}

// a very small DOM: enough for the cards loop.js builds (elements, text, attributes, click listeners)
function stubDoc() {
  function El(tag) { this.tagName = tag.toUpperCase(); this.nodeType = 1; this.children = []; this.attrs = {}; this.on = {}; this.className = ""; this._t = ""; }
  El.prototype.appendChild = function (c) { this.children.push(c); return c; };
  El.prototype.setAttribute = function (k, v) { this.attrs[k] = String(v); };
  El.prototype.getAttribute = function (k) { return k in this.attrs ? this.attrs[k] : null; };
  El.prototype.addEventListener = function (k, f) { this.on[k] = f; };
  Object.defineProperty(El.prototype, "textContent", {
    get() { return this._t + this.children.map((c) => c.textContent).join(""); },
    set(v) { this._t = String(v); this.children = []; }
  });
  return { createElement: (t) => new El(t), createTextNode: (t) => ({ nodeType: 3, textContent: String(t) }) };
}
function find(node, pred) {
  if (!node || node.nodeType !== 1) return null;
  if (pred(node)) return node;
  for (const c of node.children) { const r = find(c, pred); if (r) return r; }
  return null;
}
const byId = (node, id) => find(node, (n) => n.id === id || n.getAttribute("id") === id);

function load(o = {}) {
  const storage = memStorage();
  const ctx = { console, localStorage: storage, Date, Math, JSON };
  ctx.globalThis = ctx;
  if (o.dom) ctx.document = stubDoc();
  vm.createContext(ctx);
  for (const f of CORE) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "core", f), "utf8"), ctx, { filename: f });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "components.js"), "utf8"), ctx, { filename: "components.js" });
  if (o.dom) ctx.SLK.screens = { cards: [], lessonButtons: [], take: [], applied: [], settings: [] };
  for (const f of ["film.js", "loop.js"]) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "ui", f), "utf8"), ctx, { filename: f });
  return { SLK: ctx.SLK, storage, ctx };
}

const { SLK: S } = load();
const HISTORY = (() => {
  const r = S.lesson.load(fs.readFileSync(path.join(ROOT, "packs/dz/3ap/history/t1-d1/lesson.json"), "utf8"), S.specs);
  return Object.assign({}, r.lesson, { items: r.lesson.items.filter((it) => r.accepted.includes(it.id)) });
})();
const LID = HISTORY.id;
const T0 = Date.parse("2026-12-01T09:00:00Z");
const iso = (ms) => S.evidence.fmtTime(ms);
const itemOf = (skill) => HISTORY.items.find((x) => x.skill === skill && x.type !== "fact");
// an answer: right or wrong, alone, in the app
function ev(skill, right, at, o = {}) {
  const it = itemOf(skill);
  return S.evidence.make(Object.assign({ lesson: LID, skill, item: it.id + "#k1", component: it.type, score: right ? 1 : 0, max: 1,
    support: "none", response: "selected", where: "app", by: "auto", t: iso(at) }, o));
}
// the first check: one answer per skill, S1 right, the others wrong
const diag = (at) => ["S1", "S2", "S3", "S4"].map((s, i) => ev(s, s === "S1", at + i * 1000));
const lessonIn = (o = {}) => Object.assign({ id: LID, title: HISTORY.title, skills: HISTORY.skills, added: iso(T0 - DAY) }, o);
const FILM = { outline: { slk: 1, kind: "outline", lesson: LID, beats: [{ id: "b1", intent: "x", items: [itemOf("S2").id] }] },
  narration: { slk: 1, kind: "narration", outline: LID, beats: [{ id: "b1", text: "x" }] } };
const state = (m) => m.steps.map((s) => s.key + ":" + s.state).join(" ");

test("loop model: no lesson, no strip; the demo lesson is never the loop's lesson", () => {
  const m = plain(S.loop.model({ now: T0, lessons: [] }));
  assert.equal(m.lesson, null);
  assert.deepEqual(m.cards, []);
  assert.deepEqual(m.steps.map((s) => s.key), ["film", "diagnostic", "marks", "focus", "review"]);
  const d = plain(S.loop.model({ now: T0, lessons: [{ id: "demo/x", skills: [{ id: "S1" }] }], demo: "demo/x" }));
  assert.equal(d.lesson, null);
});

test("loop model: a new lesson starts at the film; Ask → asked → Watch; watched → the diagnostic", () => {
  let m = plain(S.loop.model({ now: T0, lessons: [lessonIn()] }));
  assert.equal(m.lesson, LID);
  assert.equal(m.step, 1);
  assert.equal(m.round, 1);
  assert.equal(state(m), "film:now diagnostic:later marks:later focus:later review:later");
  assert.deepEqual(m.cards, [{ kind: "strip" }, { kind: "new_lesson", lesson: LID, film: "ask" }]);
  m = plain(S.loop.model({ now: T0, lessons: [lessonIn()], requests: [{ id: "r-f", kind: "film", lesson: LID, t: iso(T0) }] }));
  assert.equal(m.cards[1].film, "asked");
  assert.equal(m.hint, "film_asked");
  // the request answered (a done record): not "asked" any more
  m = plain(S.loop.model({ now: T0, lessons: [lessonIn()], requests: [{ id: "r-f", kind: "film", lesson: LID },
    { id: "d1", kind: "done", t: iso(T0), closed: [{ id: "r-f", kind: "film", lesson: LID }] }] }));
  assert.equal(m.cards[1].film, "ask");
  const films = { lessons: { [LID]: Object.assign({ seen: false }, FILM) }, child: {} };
  m = plain(S.loop.model({ now: T0, lessons: [lessonIn()], films }));
  assert.equal(m.cards[1].film, "watch");
  films.lessons[LID].seen = true;
  m = plain(S.loop.model({ now: T0, lessons: [lessonIn()], films }));
  assert.equal(m.step, 2);
  assert.equal(state(m), "film:done diagnostic:now marks:later focus:later review:later");
  assert.equal(m.cards[1].film, null, "the new-lesson card stays (summary, diagnostic sheet), without a film button");
});

test("loop model: Later (no film for now) passes the film step and hides the new-lesson card", () => {
  const m = plain(S.loop.model({ now: T0, lessons: [lessonIn()], skip: { [LID]: "later" } }));
  assert.equal(m.step, 2);
  assert.deepEqual(m.cards, [{ kind: "strip" }]);
});

// the focus_film the exchange would ask now (SLK.exchange.requests): the strip names a film only when one is asked
const FOCUS_REQ = { id: "r-ff", kind: "focus_film", lesson: LID, skills: ["S2"], derived: true };

test("loop model: the diagnostic in the app → focus (wrong alone answers); the film step never blocks", () => {
  const m = plain(S.loop.model({ now: T0 + 3600000, lessons: [lessonIn()], events: diag(T0), open: [FOCUS_REQ] }));
  assert.equal(state(m), "film:done diagnostic:done marks:done focus:now review:later");
  assert.equal(m.step, 4);
  assert.equal(m.hint, "focus_send", "the parent sends the results: the assistant makes the film");
  assert.equal(m.steps[0].skipped, true, "the film was passed, not watched: no green tick");
  assert.ok(!m.cards.some((c) => c.kind === "new_lesson"), "an answer exists: no new-lesson card");
  assert.equal(plain(S.loop.model({ now: T0 + 3600000, lessons: [lessonIn()], events: diag(T0), open: [FOCUS_REQ], sent: true })).hint,
    "focus_wait", "sent: paste the reply when it comes");
  // no focus_film asked (the week between two films): practice, never "your assistant makes a film"
  assert.equal(plain(S.loop.model({ now: T0 + 3600000, lessons: [lessonIn()], events: diag(T0), open: [] })).hint, "practice");
  // the setting off: practice too, even with a stored focus_film
  assert.equal(plain(S.loop.model({ now: T0 + 3600000, lessons: [lessonIn()], events: diag(T0), open: [FOCUS_REQ], focusOn: false })).hint, "practice");
});

test("loop model: a marked or photographed check sheet is the diagnostic (one only opened is not); photos wait for marks", () => {
  const sheet = { id: "s1", recipe: "check", lesson: LID, status: "waiting", created: iso(T0), items: [] };
  // opened (the print dialog), never marked: not the test yet, and the new-lesson card stays
  let m = plain(S.loop.model({ now: T0 + 1000, lessons: [lessonIn()], sheets: [sheet] }));
  assert.equal(state(m), "film:now diagnostic:later marks:later focus:later review:later");
  assert.ok(m.cards.some((c) => c.kind === "new_lesson"));
  m = plain(S.loop.model({ now: T0 + 1000, lessons: [lessonIn()], sheets: [sheet], skip: { [LID]: "later" } }));
  assert.equal(state(m), "film:done diagnostic:now marks:later focus:later review:later");
  m = plain(S.loop.model({ now: T0 + 1000, lessons: [lessonIn()], sheets: [Object.assign({}, sheet, { status: "photos", photographed: iso(T0 + 500) })] }));
  assert.equal(state(m), "film:done diagnostic:done marks:done focus:done review:now");
  assert.ok(!m.cards.some((c) => c.kind === "new_lesson"));
  // photographed: its answers wait for the assistant's marks
  const w = ev("S2", false, T0 + 5000, { status: "waiting", where: "paper", by: "school_paper", support: "unknown" });
  m = plain(S.loop.model({ now: T0 + 9000, lessons: [lessonIn()], events: diag(T0).concat([w]),
    sheets: [Object.assign({}, sheet, { status: "photos" })] }));
  assert.equal(m.step, 3);
  // the marks came back (a final answer on the same item after it)
  const back = ev("S2", false, T0 + 7000, { where: "paper", by: "assistant", replaces: w.id });
  m = plain(S.loop.model({ now: T0 + 9000, lessons: [lessonIn()], events: diag(T0).concat([w, back]),
    sheets: [Object.assign({}, sheet, { status: "photos" })] }));
  assert.equal(m.step, 4);
});

test("loop model: the child's film — card while unseen, practice after watching, review after a session", () => {
  const events = diag(T0);
  const kid = (o) => ({ [LID]: [Object.assign({ id: "cf-1", t: iso(T0 + DAY), skills: ["S2", "S3"], seen: false, request: "r-1" }, FILM, o)] });
  let m = plain(S.loop.model({ now: T0 + DAY + 1000, lessons: [lessonIn()], events, films: { lessons: {}, child: kid({}) } }));
  assert.equal(m.step, 4);
  assert.equal(m.hint, "focus_watch");
  assert.deepEqual(m.cards[1], { kind: "child_film", lesson: LID, id: "cf-1", skills: ["S2", "S3"] });
  const seenAt = T0 + DAY + 2000;
  m = plain(S.loop.model({ now: seenAt + 1000, lessons: [lessonIn()], events, films: { lessons: {}, child: kid({ seen: true, seenAt: iso(seenAt) }) } }));
  assert.equal(m.step, 4, "watched, no session yet");
  assert.equal(m.hint, "focus_practice");
  assert.ok(!m.cards.some((c) => c.kind === "child_film"));
  // a session after it, all right: focus done; the skills are not all secure yet → review is now
  const after = events.concat([ev("S2", true, seenAt + 60000), ev("S3", true, seenAt + 61000)]);
  m = plain(S.loop.model({ now: seenAt + DAY / 2, lessons: [lessonIn()], events: after, films: { lessons: {}, child: kid({ seen: true, seenAt: iso(seenAt) }) } }));
  assert.equal(state(m), "film:done diagnostic:done marks:done focus:done review:now");
  assert.equal(m.round, 1);
  // a wrong answer in the SAME session as the pass (a minute later): still round 1, focus stays done
  const same = after.concat([ev("S4", false, seenAt + 120000)]);
  m = plain(S.loop.model({ now: seenAt + DAY / 2, lessons: [lessonIn()], events: same, films: { lessons: {}, child: kid({ seen: true, seenAt: iso(seenAt) }) } }));
  assert.equal(m.round, 1);
  assert.equal(m.step, 5);
  // a new wrong alone answer in a later session: round 2, back to focus (the loop goes on)
  const again = after.concat([ev("S4", false, seenAt + DAY / 4)]);
  m = plain(S.loop.model({ now: seenAt + DAY / 2, lessons: [lessonIn()], events: again, films: { lessons: {}, child: kid({ seen: true, seenAt: iso(seenAt) }) } }));
  assert.equal(m.round, 2);
  assert.equal(m.step, 4);
  assert.equal(m.hint, "practice", "no new focus_film asked yet (the week between two films)");
  m = plain(S.loop.model({ now: seenAt + DAY / 2, lessons: [lessonIn()], events: again, open: [FOCUS_REQ],
    films: { lessons: {}, child: kid({ seen: true, seenAt: iso(seenAt) }) } }));
  assert.equal(m.hint, "focus_send");
  // two films watched before the same session are one pass: one later wrong answer is round 2, not 3
  const two = { lessons: {}, child: { [LID]: [Object.assign({ id: "cf-2", t: iso(T0 + DAY), skills: ["S2"], seen: true, seenAt: iso(seenAt + 1000) }, FILM),
    Object.assign({ id: "cf-1", t: iso(T0 + DAY), skills: ["S3"], seen: true, seenAt: iso(seenAt) }, FILM)] } };
  m = plain(S.loop.model({ now: seenAt + DAY / 2, lessons: [lessonIn()], events: again, films: two }));
  assert.equal(m.round, 2);
});

test("loop model: with the setting off, a session after the diagnostic ends the focus step", () => {
  const events = diag(T0);
  let m = plain(S.loop.model({ now: T0 + 3600000, lessons: [lessonIn()], events, focusOn: false }));
  assert.equal(m.step, 4, "no practice yet");
  m = plain(S.loop.model({ now: T0 + DAY, lessons: [lessonIn()], events: events.concat([ev("S2", true, T0 + 3600000)]), focusOn: false }));
  assert.equal(m.step, 5);
});

test("loop model: everything secure and not due → the whole strip is ticked", () => {
  const prod = (s, at) => ev(s, true, at, { response: "produced", component: "cloze" });
  const events = ["S1", "S2", "S3", "S4"].map((s, i) => prod(s, T0 + i * 1000));
  const m = plain(S.loop.model({ now: T0 + 3600000, lessons: [lessonIn()], events }));
  assert.equal(m.done, true);
  assert.equal(m.step, 5);
  assert.equal(m.hint, "all");
  assert.ok(m.steps.every((s) => s.state === "done"));
  // due again (days later): review is now
  const due = plain(S.loop.model({ now: T0 + 3 * DAY, lessons: [lessonIn()], events }));
  assert.equal(due.step, 5);
  assert.equal(due.done, false);
});

test("loop model: the lesson shown is the most recent activity, else the newest added; pure (no clock)", () => {
  const other = { id: "xx/1/t/u", title: "B", skills: [{ id: "S1" }], added: iso(T0) };
  let m = S.loop.model({ now: T0 + DAY, lessons: [lessonIn({ added: iso(T0 - DAY) }), other] });
  assert.equal(m.lesson, "xx/1/t/u", "the newest added");
  m = S.loop.model({ now: T0 + DAY, lessons: [lessonIn({ added: iso(T0 - DAY) }), other], events: [ev("S1", true, T0 + 1000)] });
  assert.equal(m.lesson, LID, "answers after it was added");
  assert.equal(m.lesson, S.loop.model({ now: T0 + DAY, lessons: [lessonIn({ added: iso(T0 - DAY) }), other], events: [ev("S1", true, T0 + 1000)] }).lesson);
  const src = fs.readFileSync(path.join(ROOT, "app/ui/loop.js"), "utf8");
  const pure = src.slice(src.indexOf("function model("), src.indexOf("// ==================================================================== the app"));
  assert.ok(!/Date\.now|document|localStorage|new Date\(\)/.test(pure), "the model reads no clock, no DOM, no storage");
});

test("loop words: ar, fr, en have every key; Arabic vowelled; no internal words; Western digits", () => {
  const W = S.loop.words, keys = Object.keys(W.en).sort();
  for (const l of ["ar", "fr"]) assert.deepEqual(plain(Object.keys(W[l]).sort()), plain(keys), l);
  const harakat = /[\u064B-\u0652]/;
  // «إيقاف» is the app's own word for Off (Settings → sounds): long vowels only
  for (const k of keys) if (k !== "off" && /[\u0600-\u06FF]/.test(W.ar[k])) assert.ok(harakat.test(W.ar[k]), "vowelled: " + k);
  assert.equal(W.ar.child_title, "فيلْمٌ خاصٌّ بِطِفْلِكُم");
  assert.equal(W.fr.child_title, "Un film pour votre enfant");
  assert.equal(W.en.child_title, "A film made for your child");
  assert.equal(W.ar.set_title, "أَفْلامٌ خاصَّةٌ بِطِفْلِكُم بَعْدَ التَّصْحيح");
  const bad = /component|variant|support|evidence|barrier|JSON|outline|narration|request|sync|focus_film/i;
  for (const l of ["ar", "fr", "en"]) for (const k of keys) {
    assert.ok(!bad.test(W[l][k]), `${l}.${k}: ${W[l][k]}`);
    assert.ok(!/[\u0660-\u0669]/.test(W[l][k]), "Western digits: " + k);
  }
});

test("i18n: the first session's main card says it is the diagnostic test (why_first, ar/fr/en)", () => {
  const src = fs.readFileSync(path.join(ROOT, "app/ui/i18n.js"), "utf8");
  assert.ok(src.includes('why_first: "الاِخْتِبارُ التَّشْخيصِيّ: سُؤالٌ لِكُلِّ جُزْءٍ مِنَ الدَّرْس، لِنَعْرِفَ ما يَعْرِفُهُ طِفْلُكُم مِنْ قَبْل. لا عَلامَةَ فيه."'));
  assert.ok(src.includes('why_first: "Le test diagnostique : une question par partie de la leçon, pour voir ce que votre enfant sait déjà. Sans note."'));
  assert.ok(src.includes('why_first: "The diagnostic test: one question for each part of the lesson, to see what your child already knows. No grade."'));
  // its own title and button on Home, a line before item 1 and an end with no score (screens.js)
  for (const k of ["diag_title", "start_diag", "diag_intro", "diag_end_title", "diag_end_line", "diag_sheet", "diag_note", "watch_child_film"]) {
    assert.equal((src.match(new RegExp("\\b" + k + ": ", "g")) || []).length, 3, k);
  }
  const scr = fs.readFileSync(path.join(ROOT, "app/ui/screens.js"), "utf8");
  assert.match(scr, /t\(diag \? "start_diag" : "start"\)/);
  assert.match(scr, /A\.live && A\.live\.diag \? h\("div", "play-end play-end-diag"/);
  for (const k of ["ask_film", "ask_focus_film"]) assert.equal((src.match(new RegExp("\\b" + k + ": ", "g")) || []).length, 3, k);
});

test("film.js: films for the child — kept newest first, 3 per lesson, the same reply twice adds nothing", () => {
  const { SLK, storage } = load();
  const F = SLK.filmUi;
  const film = (n) => ({ lesson: LID, for: "child", request: "r-" + n, skills: ["S2"], outline: Object.assign({}, FILM.outline, { title: "f" + n }), narration: FILM.narration });
  assert.equal(F.keepFilms([film(1)], T0), 1);
  assert.equal(F.keepFilms([film(1)], T0 + 1000), 0, "idempotent");
  F.keepFilms([film(2)], T0 + 2000); F.keepFilms([film(3)], T0 + 3000); F.keepFilms([film(4)], T0 + 4000);
  const list = plain(F.childFilms(LID));
  assert.deepEqual(list.map((f) => f.request), ["r-4", "r-3", "r-2"], "newest first, 3 kept");
  assert.ok(list.every((f) => f.seen === false && /^cf-/.test(f.id) && f.t && f.skills[0] === "S2"));
  // the lesson film goes next to it, unseen; the old store shape still reads
  assert.equal(F.keepFilms([{ lesson: LID, for: "lesson", request: null, skills: [], outline: FILM.outline, narration: FILM.narration }]), 1);
  const all = JSON.parse(storage.mem["slk-films"]);
  assert.equal(all.lessons[LID].seen, false);
  assert.ok(all.lessons[LID].narration);
  storage.setItem("slk-films", JSON.stringify({ v: 1, lessons: {} }));
  assert.deepEqual(plain(F.childFilms(LID)), []);
  assert.deepEqual(plain(F.films().child), {});
  // nothing about the child in it: only what the assistant's film holds
  assert.ok(!/التلميذ|"name"/.test(storage.mem["slk-films"]));
});

test("film.js: a child's film is short and plain (≤ 6 beats, no creative mode, no hand-made scene); its skills", () => {
  const F = S.filmUi;
  const beats = (n) => Array.from({ length: n }, (_, i) => ({ id: "b" + i, intent: "x", items: [itemOf("S" + (1 + (i % 4))).id] }));
  assert.deepEqual(plain(F.childLimits({ beats: beats(5) })), []);
  assert.equal(F.childLimits({ beats: beats(7) }).length, 1);
  assert.equal(F.childLimits({ beats: beats(3), mode: "creative" })[0].path, "outline.mode");
  assert.equal(F.childLimits({ beats: [{ id: "c", effect: "custom", items: [] }] })[0].got, "custom");
  assert.deepEqual(plain(F.skillsOf({ beats: beats(5) }, HISTORY)), ["S1", "S2", "S3"], "at most 3, in beat order");
});

function app(SLK, storage) {
  const st = SLK.store.open(SLK.store.memoryStorage ? SLK.store.memoryStorage() : null, { clock: () => Date.now(), tz: 60 });
  st.lessons.add(HISTORY);
  const seen = { go: [], sheets: [], toasts: [] };
  SLK.app = { store: () => st, lang: () => "ar", go: (v) => seen.go.push(v), openSheet: (l, r) => seen.sheets.push(l + ":" + r), toast: (x) => seen.toasts.push(x) };
  return { st, seen };
}

test("loop cards: the strip (RTL steps in order, now highlighted), the new-lesson card and its buttons (hooks)", () => {
  const { SLK, storage } = load({ dom: true });
  assert.equal(SLK.screens.cards.length, 3);
  assert.equal(SLK.screens.settings.length, 2, "the films' host (film.js) and the child's films (loop.js)");
  assert.equal(SLK.screens.applied.length, 1);
  assert.equal(SLK.screens.lessonButtons.length, 2, "Film / Storyboard and the child's film");
  const { st, seen } = app(SLK, storage);
  const [strip, child, fresh] = SLK.screens.cards.map((fn) => fn(SLK.app));
  assert.equal(strip.top, true);
  assert.equal(strip.node.getAttribute("data-step"), "1");
  const steps = find(strip.node, (n) => n.className === "loop-steps");
  assert.deepEqual(steps.children.map((li) => li.getAttribute("data-key")), ["film", "diagnostic", "marks", "focus", "review"]);
  assert.equal(steps.children[0].getAttribute("aria-current"), "step");
  assert.match(steps.children[0].className, /loop-now/);
  assert.equal(steps.children[1].children[0].textContent, "2", "Western digits");
  assert.ok(strip.node.textContent.includes("الآنَ: فيلْمُ الدَّرْس"));
  assert.equal(child, null, "no child film yet");
  assert.equal(fresh.top, true);
  const ask = byId(fresh.node, "btn-loop-ask");
  ask.on.click();
  const req = st.requests.list().filter((q) => q.kind === "film");
  assert.equal(req.length, 1);
  assert.equal(req[0].lesson, LID);
  assert.ok(req[0].id && req[0].t);
  assert.deepEqual(seen.go, ["home"]);
  const again = SLK.screens.cards[2](SLK.app);
  assert.equal(byId(again.node, "btn-loop-ask"), null);
  assert.ok(find(again.node, (n) => n.className === "loop-asked"));
  byId(again.node, "btn-loop-print").on.click();
  assert.deepEqual(seen.sheets, [LID + ":check"]);
  byId(again.node, "btn-loop-later").on.click();
  assert.equal(JSON.parse(storage.mem["slk.ui.loop"]).skip[LID], "later");
  assert.equal(SLK.screens.cards[2](SLK.app), null, "Later hides it");
  assert.equal(SLK.screens.cards[0](SLK.app).node.getAttribute("data-step"), "2");
});

test("loop hooks: applied keeps the reply's films; the child-film card names the skills; Settings switch", () => {
  const { SLK, storage } = load({ dom: true });
  const { st } = app(SLK, storage);
  st.events.add(diag(Date.now() - 60000));
  SLK.screens.applied[0]({ ok: true, kind: "reply", films: [{ lesson: LID, for: "child", request: "r-9", skills: ["S2", "S3"],
    outline: FILM.outline, narration: FILM.narration }] });
  assert.equal(SLK.filmUi.childFilms(LID).length, 1);
  SLK.screens.applied[0]({ ok: true, kind: "reply", already: true, films: [] });
  SLK.screens.applied[0](null);
  let opened = null;
  SLK.filmUi.openChildFilm = (l, id, o) => { opened = [l, id, o && o.back]; };
  const card = SLK.screens.cards[1](SLK.app);
  assert.ok(card && card.top);
  const names = find(card.node, (n) => n.className === "loop-skills").children.map((li) => li.textContent);
  assert.deepEqual(names, [HISTORY.skills[1].name, HISTORY.skills[2].name]);
  byId(card.node, "btn-child-film").on.click();
  assert.deepEqual(opened, [LID, SLK.filmUi.childFilms(LID)[0].id, "home"]);
  // the button of the lesson's row
  const lb = SLK.screens.lessonButtons[1](HISTORY);
  assert.match(lb.label, /^🎯 فيلْمٌ خاصٌّ بِطِفْلِكُم$/);
  // Settings: on by default, "off" kept on this device, focusOn() follows
  assert.equal(SLK.loop.focusOn(), true);
  const row = SLK.screens.settings.map((fn) => fn(SLK.app)).find((r) => r && r.getAttribute && r.getAttribute("id") === "set-focus-films");
  assert.equal(row.getAttribute("id"), "set-focus-films");
  const off = find(row, (n) => n.getAttribute && n.getAttribute("data-value") === "off");
  off.on.click();
  assert.equal(storage.mem["slk.ui.focusFilms"], "off");
  assert.equal(SLK.loop.focusOn(), false);
  assert.equal(off.getAttribute("aria-pressed"), "true");
});

test("screens.js hooks: applied after apply, settings rows, top cards, focusFilms in every exchange call", () => {
  const src = fs.readFileSync(path.join(ROOT, "app/ui/screens.js"), "utf8");
  assert.match(src, /applied: \[\], settings: \[\]/);
  assert.match(src, /X\.apply\(input, A\.st, ms, op\);[\s\S]{0,300}SLK\.screens\.applied/);
  assert.match(src, /SLK\.screens\.settings \|\| \[\]\)\.forEach/);
  assert.match(src, /c\.top && main\.parentNode === v\) v\.insertBefore\(c\.node, main\)/);
  assert.match(src, /device: deviceWord\(\), focusFilms: focusFilms\(\)/);
  assert.match(src, /registry: SLK\.specs, focusFilms: focusFilms\(\) \}\)/);
  for (const k of ["SLK.screens.applied", "SLK.screens.settings"]) assert.ok(src.slice(0, 9000).includes(k), "documented: " + k);
  const sum = fs.readFileSync(path.join(ROOT, "app/ui/summary.js"), "utf8");
  assert.match(sum, /if \(SLK\.loop\) return null;/, "summary's intro card yields to the loop's");
});

test("loop.js is loaded after film.js and summary.js, and the offline copy keeps it", () => {
  const html = fs.readFileSync(path.join(ROOT, "app/index.html"), "utf8"), sw = fs.readFileSync(path.join(ROOT, "app/sw.js"), "utf8");
  const at = (f) => html.indexOf('<script src="' + f + '"></script>');
  assert.ok(at("ui/loop.js") > at("ui/summary.js") && at("ui/summary.js") > at("ui/film.js") && at("ui/loop.js") < at("ui/boot.js"));
  assert.ok(sw.includes('"ui/loop.js"'));
  assert.ok(!/slk-shell-14"/.test(sw), "VERSION changed with SHELL");
  const css = fs.readFileSync(path.join(ROOT, "app/app.css"), "utf8");
  assert.match(css, /\.loop-strip \{/);
  assert.match(css, /\.loop-row \.btn \{[^}]*min-height: 44px/);
});

test("loop cards: asked → a Send button in the card; the film watched → the next step (Start the test, no Later); the film row asks", () => {
  const { SLK, storage } = load({ dom: true });
  const { st, seen } = app(SLK, storage);
  let started = 0, sent = 0;
  SLK.app.startSession = () => { started++; };
  SLK.app.send = () => { sent++; };
  SLK.app.sent = () => null;
  // the lesson row: no film yet → "Ask for the lesson film", then disabled while asked
  let lb = SLK.screens.lessonButtons[0](HISTORY);
  assert.match(lb.label, /^🎬 اُطْلُبوا فيلْمَ الدَّرْس$/);
  lb.onClick();
  assert.equal(st.requests.list().filter((q) => q.kind === "film").length, 1);
  lb = SLK.screens.lessonButtons[0](HISTORY);
  assert.equal(lb.disabled, true);
  assert.match(lb.label, /الفيلْمُ مَطْلوب/);
  const asked = SLK.screens.cards[2](SLK.app);
  byId(asked.node, "btn-loop-send").on.click();
  assert.equal(sent, 1, "no #btn-send in this stub: SLK.app.send()");
  assert.ok(byId(asked.node, "btn-loop-later").textContent.includes("بِدونِ فيلْمٍ الآن"));
  // the film came and was watched: the card is the next step
  st.requests.list().forEach((q) => st.requests.remove(q.id));
  storage.setItem("slk-films", JSON.stringify({ v: 1, lessons: { [LID]: Object.assign({ seen: true, seenAt: iso(Date.now()) }, FILM) }, child: {} }));
  const next = SLK.screens.cards[2](SLK.app);
  assert.equal(next.node.getAttribute("data-next"), "diagnostic");
  assert.equal(byId(next.node, "btn-loop-later"), null);
  byId(next.node, "btn-loop-start").on.click();
  assert.equal(started, 1);
  byId(next.node, "btn-loop-print").on.click();
  assert.deepEqual(seen.sheets, [LID + ":check"]);
});

test("loop strip: the skipped film is a grey dash that asks for it; focus_send puts Send in the strip; the caption until a round is done", () => {
  const { SLK, storage } = load({ dom: true });
  const { st } = app(SLK, storage);
  SLK.app.sent = () => null;
  st.events.add(diag(Date.now() - 3600000));
  SLK.exchange = { requests: () => [{ id: "r-ff", kind: "focus_film", lesson: LID, skills: ["S2"], derived: true }], stateOf: () => ({}) };
  const strip = SLK.screens.cards[0](SLK.app).node;
  const dot = byId(strip, "btn-loop-film-dot");
  assert.equal(dot.textContent, "–");
  assert.ok(find(strip, (n) => n.className === "loop-sr" && n.textContent.includes("تُجووِزَت")));
  assert.ok(byId(strip, "btn-loop-send"), "the parent's next action is in the strip");
  assert.ok(find(strip, (n) => n.className === "loop-caption"));
  dot.on.click();
  assert.equal(st.requests.list().filter((q) => q.kind === "film").length, 1, "the dash asks for the lesson film");
  const names = find(strip, (n) => n.className === "loop-steps").children.map((li) => li.children[1].textContent);
  assert.deepEqual(names, ["الفيلْم", "الاِخْتِبار", "التَّصْحيح", "المُعالَجَة", "المُراجَعَة"]);
});
