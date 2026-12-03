// Study Loop Kit — Stage 3 screens: the pure helpers of app/ui/screens.js (SLK.ui), paper.record, i18n.minutes and
// the play shell's resume, read-aloud and "My answer was right" (with a tiny DOM stub). Imported by tests/run.mjs.
// Browser checks of the same stories (A2, A4, B1–B8, C1–C3, E1) are scripted with headless Chrome outside the repo.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const plain = (v) => JSON.parse(JSON.stringify(v));

function load(extra = {}) {
  const ctx = Object.assign({ console }, extra);
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  const core = ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "scheduler.js", "store.js"]
    .map((f) => path.join(ROOT, "app", "core", f));
  const rest = [path.join(ROOT, "app", "components.js"), path.join(ROOT, "app", "demo-lesson.js")]
    .concat(["i18n.js", "paper.js", "play.js", "screens.js"].map((f) => path.join(ROOT, "app", "ui", f)));
  for (const f of core.concat(rest)) vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
  return ctx.SLK;
}

const S = load();
const U = S.ui;
const DAY = 86400000;
const NOW = Date.parse("2026-12-02T17:00:00Z");
const ev = (o) => S.evidence.make(Object.assign({ lesson: "xx/1/t/u", skill: "S1", item: "a1#k", component: "choice",
  score: 1, max: 1, support: "none", response: "selected", where: "app", by: "auto", t: "2026-12-02T10:00:00Z" }, o));

test("screens: the screen helpers load without a DOM (no document touched)", () => {
  assert.equal(typeof S.ui.home, "function");
  assert.equal(typeof S.screens.start, "function");
  assert.equal(S.app, undefined, "the app object exists only in a page");
});

test("screens: language of the parent pages — the setting, else the browser, else Arabic", () => {
  assert.equal(U.pickLang("fr", ["en-US"]), "fr");
  assert.equal(U.pickLang(null, ["de-DE", "fr-FR"]), "fr");
  assert.equal(U.pickLang(null, ["de-DE"]), "ar");
  assert.equal(U.pickLang(undefined, "en-GB"), "en");
});

test("B2 home: an unfinished session is Continue (n left); nothing else is offered as the main action", () => {
  const m = U.home({ session: { id: "s" }, left: 4, plan: { items: [{}], reasons: ["due"], minutes: 2 } });
  assert.deepEqual(plain(m.main), { kind: "continue", left: 4 });
});

test("B4 home: after a break the title is Welcome back; the model has no overdue count", () => {
  const plan = { items: new Array(8).fill({}), minutes: 10, reasons: ["back_after_break", "due", "gap"] };
  const m = plain(U.home({ plan, doneToday: false }));
  assert.equal(m.main.kind, "start");
  assert.equal(m.main.title, "welcome_back");
  assert.equal(m.main.why, "why_back");
  const numbers = Object.keys(m.main).filter((k) => typeof m.main[k] === "number");
  assert.deepEqual(numbers, ["minutes"], "the only number is the session length");
});

test("home: done for today unless a new lesson waits for its first check; nothing due shows the next check", () => {
  const plan = { items: [{}], minutes: 2, reasons: ["gap"] };
  assert.equal(U.home({ plan, doneToday: true }).main.kind, "done");
  assert.equal(U.home({ plan: { items: [{}], minutes: 2, reasons: ["first_check"] }, doneToday: true }).main.kind, "start");
  const m = U.home({ plan: { items: [], reasons: ["nothing_due"], next_check: "2026-12-05T00:00:00Z" } });
  assert.deepEqual(plain(m.main), { kind: "nothing", next: "2026-12-05T00:00:00Z", held: false });
  // C5 / F16: when only photographed skills are left, Home says they wait for the assistant's marks
  assert.equal(U.home({ plan: { items: [], reasons: ["waiting_marks", "nothing_due"] } }).main.held, true);
  assert.equal(U.reasonKey(["exam_last_days", "back_after_break"]), "why_exam_last");
  assert.equal(U.reasonKey(["first_check"]), "why_first");
  assert.equal(U.reasonKey([]), "why_normal");
});

test("C1 home: each sheet waiting for marks is a card; a fix request is a card; B3 rolled-over note", () => {
  const m = plain(U.home({ plan: { items: [], reasons: [] }, waiting: [{ id: "p-1", lesson: "L", created: "x" }],
    fixes: [{ id: "r-1", lesson: "L", title: "T", count: 3, text: "fix" }], rolled: { day: "2026-12-01", left: 4 } }));
  assert.deepEqual(m.cards.map((c) => c.kind), ["sheet", "fix"]);
  assert.equal(m.cards[1].k, 3);
  assert.equal(m.rolled, true);
});

test("home: done today means an answer in the app on today's local date", () => {
  const tz = 60;
  assert.equal(U.doneToday([ev({ t: "2026-12-02T08:00:00Z" })], NOW, tz), true);
  assert.equal(U.doneToday([ev({ t: "2026-12-01T22:30:00Z" })], NOW, tz), false, "23:30 local yesterday");
  assert.equal(U.doneToday([ev({ t: "2026-12-02T08:00:00Z", where: "paper" })], NOW, tz), false);
});

test("progress: plain words for every state; dots; no percentage anywhere", () => {
  assert.equal(U.skillKey(null), "st_new");
  assert.equal(U.skillKey({ state: "secure" }), "st_secure");
  assert.equal(U.skillKey({ state: "retained" }), "st_retained");
  for (const [b, k] of [["reading", "st_reading"], ["writing", "st_writing"], ["recall", "st_recall"], ["concept", "st_concept"], [null, "st_second"]]) {
    assert.equal(U.skillKey({ state: "gap", barrier: b }), k);
  }
  assert.deepEqual(["new", "secure", "gap"].map((s) => U.skillDot({ state: s, barrier: "concept" })), ["new", "ok", "bad"]);
  for (const lang of ["ar", "fr", "en"]) {
    for (const k of ["st_secure", "st_retained", "st_new", "st_second", "st_recall", "st_reading", "st_writing", "st_concept"]) {
      for (const g of ["m", "f", null]) assert.ok(!/%/.test(S.i18n.t(lang, k, null, g)), lang + " " + k);
    }
  }
  assert.equal(S.i18n.t("ar", "st_secure", null, "f"), "تَعْرِفُها وَحْدَها");
  assert.equal(S.i18n.t("ar", "st_secure", null, "m"), "يَعْرِفُها وَحْدَه");
});

test("progress: Alone / With help counts follow corrections; next check only for secure skills", () => {
  const lesson = { id: "xx/1/t/u", title: "T", skills: [{ id: "S1", name: "one" }, { id: "S2", name: "two" }], items: [] };
  const a = ev({ score: 0, t: "2026-12-01T10:00:00Z" });
  const fix = ev({ score: 1, by: "parent_override", replaces: a.id, t: "2026-12-01T10:01:00Z" });
  const b = ev({ skill: "S2", support: "read_aloud", score: 1, t: "2026-12-01T11:00:00Z" });
  const c = ev({ skill: "S1", component: "cloze", response: "produced", score: 1, t: "2026-12-01T12:00:00Z" });
  const p = plain(U.progress([lesson], [a, fix, b, c], NOW, null));
  assert.equal(p[0].played, true);
  const [s1, s2] = p[0].skills;
  assert.deepEqual([s1.alone, s1.help], [2, 0], "the override replaces the wrong answer");
  assert.equal(s1.key, "st_secure");
  assert.ok(s1.next_due);
  assert.deepEqual([s2.alone, s2.help, s2.key, s2.next_due], [0, 1, "st_reading", null]);
});

test("B7 end summary: a parent_override counts as right and keeps the help seen", () => {
  const a = ev({ score: 0 }), fix = ev({ score: 1, by: "parent_override", replaces: a.id, support: "none" });
  const b = ev({ score: 1, support: "read_aloud" });
  const s = { done: [{ events: [fix.id] }, { events: [b.id] }, { events: [], skipped: true }, null] };
  assert.deepEqual(plain(U.summary(s, [a, fix, b])), { right: 2, total: 2, alone: 1, help: 1, aloud: 0 });
});

test("C2 marking: tap = wrong, again = half, again = right; chips change help only; right alone is no mark", () => {
  assert.equal(U.nextResult("right"), "wrong");
  assert.equal(U.nextResult("wrong"), "half");
  assert.equal(U.nextResult("half"), "right");
  assert.equal(U.makeMark("right", "none", 2), null);
  assert.deepEqual(plain(U.makeMark("wrong", "none", 2)), { score: 0, max: 2, support: "none" });
  assert.deepEqual(plain(U.makeMark("half", "oral_only", 2)), { score: 1, max: 2, support: "oral_only" });
  assert.deepEqual(plain(U.makeMark("right", "read_aloud", 1)), { score: 1, max: 1, support: "read_aloud" });
  for (const r of ["right", "wrong", "half"]) assert.equal(U.resultOf(U.makeMark(r, "hint", 3)), r);
  assert.equal(U.supportOf(null), "none");
});

test("C3 marking: the card reopens after the last marked item", () => {
  const marks = new Array(19).fill(null);
  assert.equal(U.resumeAt(marks), 0);
  for (let k = 0; k < 9; k++) marks[k] = { score: 0, max: 1, support: "none" };
  assert.equal(U.resumeAt(marks), 9);
  marks[18] = { score: 0, max: 1, support: "none" };
  assert.equal(U.resumeAt(marks), 18, "never past the last row");
});

test("C1 paper.record: one entry per printed variant, max = the points on the sheet", () => {
  const r = S.lesson.load(S.demoLesson, S.specs);
  const L = r.lesson;
  const vs = L.items.slice(0, 3).map((it) => S.kit.variant(it, "k7f2"));
  const rec = plain(S.paper.record(vs.map(() => ({ lesson: L.id })), vs, { recipe: "check", lesson: L.id }));
  assert.equal(rec.recipe, "check");
  assert.deepEqual(rec.items.map((x) => x.item), plain(vs.map((v) => v.id)));
  assert.deepEqual(rec.items.map((x) => x.max), plain(vs.map((v) => S.paper.points(v))));
  const built = S.paper.build(L, vs, { code: L.id + " · p-abc" });
  assert.equal(built.code, L.id + " · p-abc");
  // the record goes into the store and becomes a sheet waiting for marks; U.variantFor finds the item again
  const st = S.store.open(S.store.memoryStorage(), { tz: 60, clock: () => NOW });
  st.lessons.add(L);
  const add = st.sheets.add(rec, NOW);
  assert.equal(st.sheets.waiting().length, 1);
  const again = U.variantFor(st.lessons.get(L.id), U.splitRef(add.sheet.items[0].item));
  assert.equal(again.id, vs[0].id);
});

test("i18n: minutes in words; new screen words have no internal words; dayWords", () => {
  assert.equal(S.i18n.minutes(10, "ar"), "10 دَقائِق");
  assert.equal(S.i18n.minutes(2, "ar"), "دَقيقَتان");
  assert.equal(S.i18n.minutes(1, "en"), "1 minute");
  assert.equal(S.i18n.minutes(3, "fr"), "3 minutes");
  const t = (k) => S.i18n.t("en", k);
  assert.equal(U.dayWords(10, 10, "en", t), "today");
  assert.equal(U.dayWords(11, 10, "en", t), "tomorrow");
  assert.equal(U.dayWords(9, 10, "en", t), "yesterday");
  const far = U.dayWords(Math.floor(Date.parse("2026-12-10T00:00:00Z") / DAY), Math.floor(NOW / DAY), "ar", (k) => S.i18n.t("ar", k));
  assert.match(far, /10/, "Western digits in a date");
  assert.ok(!/[٠-٩]/.test(far));
});

// ------------------------------------------------------------------ play shell additions (DOM stub)

class Node {
  constructor(tag, doc) {
    this.tagName = String(tag).toUpperCase(); this.ownerDocument = doc; this.children = []; this.attrs = {};
    this.listeners = {}; this.style = {}; this._text = ""; this.hidden = false; this.disabled = false; this.className = "";
  }
  appendChild(c) { if (c.parent) c.parent.removeChild(c); c.parent = this; this.children.push(c); return c; }
  insertBefore(c, ref) {
    if (c.parent) c.parent.removeChild(c);
    c.parent = this; const i = this.children.indexOf(ref);
    this.children.splice(i < 0 ? this.children.length : i, 0, c); return c;
  }
  removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parent = null; return c; }
  set textContent(v) { this.children = []; this._text = String(v); }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(""); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  click() { (this.listeners.click || []).forEach((f) => f({})); }
  focus() {}
  all(pred) { const out = []; const walk = (n) => n.children.forEach((c) => { if (pred(c)) out.push(c); walk(c); }); walk(this); return out; }
  querySelectorAll(sel) { return this.all((c) => c.tagName === sel.toUpperCase()); }
  byClass(cls) { return this.all((c) => (" " + c.className + " ").includes(" " + cls + " ")); }
}

function run(opts, extra) {
  const P = load(extra);
  const doc = { createElement: (t) => new Node(t, doc) };
  const host = new Node("main", doc);
  const box = { report: null };
  P.components.fk = { play: { mount: (el, v, ctx, report) => { box.report = report; return { destroy() {} }; } } };
  const recorded = [];
  const r = P.play.run(host, Object.assign({
    lesson: { id: "xx/1/t/u", lang: "ar", dir: "rtl", digits: "western" },
    variants: ["a", "b", "c", "d"].map((id) => ({ id: id + "#k", item: id, type: "fk", skill: "S1" })),
    g: "f", onRecord: (k, e) => recorded.push([k, plain(e)])
  }, opts || {}));
  return { P, host, box, r, recorded };
}

test("B2 play: resume starts at the next unplayed item, done items keep their dots, records carry the index", () => {
  const { host, box, recorded } = run({ start: 2, done: [true, true, false, false] });
  const dots = host.byClass("dot");
  assert.deepEqual(dots.map((d) => d.className), ["dot dot-done", "dot dot-done", "dot dot-now", "dot"]);
  box.report({ score: 1, max: 1 });
  assert.equal(recorded[0][0], 2);
  host.byClass("play-next")[0].click();
  assert.equal(host.byClass("dot-now").length, 1);
  assert.equal(host.byClass("dot")[3].className, "dot dot-now");
});

test("B8 play: no clip and no device voice — the speaker asks a grown-up, the confirm logs read_aloud", () => {
  const { host, box, recorded } = run();
  const ask = host.byClass("play-ask")[0];
  assert.equal(ask.hidden, true);
  host.byClass("help-listen")[0].click();
  assert.equal(ask.hidden, false, "Ask a grown-up to read it");
  assert.equal(host.byClass("play-ask-line")[0].textContent, "اُطْلُبي مِنْ أَحَدِ الكِبارِ أَنْ يَقْرَأَهُ لَكِ.");
  host.byClass("help-read")[0].click();
  assert.equal(ask.hidden, true);
  box.report({ score: 1, max: 1 });
  assert.equal(recorded[0][1].support, "read_aloud");
});

test("B8 play: a recorded clip (level 1) is tried before the device voice and logs read_aloud", () => {
  const P0 = { spoken: 0 };
  const { P, host, box, recorded } = run();
  P.play.voices.push({ available: () => true, speak: () => { P0.spoken++; } });
  host.byClass("help-listen")[0].click();
  assert.equal(P0.spoken, 1);
  assert.equal(host.byClass("play-ask")[0].hidden, true);
  box.report({ score: 0, max: 1 });
  assert.equal(recorded[0][1].support, "read_aloud");
});

test("B7 play: My answer was right — a grown-up confirms, a parent_override event replaces the app's one", () => {
  const { host, box, recorded, r } = run();
  box.report({ score: 0, max: 1, response: "selected" });
  const claim = host.byClass("play-claim")[0];
  assert.equal(claim.hidden, false);
  claim.click();
  const confirm = host.byClass("play-confirm")[0];
  assert.equal(confirm.hidden, false);
  host.byClass("play-no")[0].click();
  assert.equal(confirm.hidden, true, "No closes the question");
  claim.click();
  host.byClass("play-yes")[0].click();
  assert.equal(recorded.length, 2);
  const [first, fix] = recorded.map((x) => x[1]);
  assert.deepEqual([fix.by, fix.replaces, fix.score, fix.max, fix.support, fix.item], ["parent_override", first.id, 1, 1, first.support, first.item]);
  assert.equal(recorded[1][0], 0, "same item index");
  assert.equal(r.results.right, 1);
  assert.match(host.byClass("play-feedback")[0].textContent, /✓/);
});

test("B7 play: no claim after a right answer or after an answer judged by the adult", () => {
  let x = run();
  x.box.report({ score: 1, max: 1 });
  assert.equal(x.host.byClass("play-claim")[0].hidden, true);
  x = run();
  x.box.report({ score: 0, max: 1, by: "parent_tap", support: "oral_only" });
  assert.equal(x.host.byClass("play-claim")[0].hidden, true);
});

test("play: a custom end screen replaces the default one", () => {
  const seen = [];
  const { host, box } = run({ variants: [{ id: "a#k", item: "a", type: "fk", skill: "S1" }], renderEnd: (stage, res) => seen.push(res.total) });
  box.report({ score: 1, max: 1 });
  host.byClass("play-next")[0].click();
  assert.deepEqual(seen, [1]);
  assert.equal(host.byClass("play-end").length, 0);
});

// ------------------------------------------------------------------ fix-stage3 (review findings)

test("A2/A4 demo: Home is 'done' only after a full session today; a short first check leaves the rest of today", () => {
  const tz = 60;
  const two = [ev({ item: "a1#k1", t: "2026-12-02T16:00:00Z" }), ev({ item: "b1#k1", t: "2026-12-02T16:01:00Z" })];
  assert.equal(U.answeredToday(two, NOW, tz), 2);
  assert.equal(U.doneToday(two, NOW, tz), true, "default: any answer today");
  assert.equal(U.doneToday(two, NOW, tz, U.SESSION_SIZE), false, "2 of 8: not done");
  const fix = ev({ item: "a1#k1", by: "parent_override", replaces: two[0].id, t: "2026-12-02T16:02:00Z" });
  assert.equal(U.answeredToday(two.concat([fix]), NOW, tz), 2, "a correction is not a new answer");
  const eight = Array.from({ length: 8 }, (_, k) => ev({ item: "i" + k + "#k", t: "2026-12-02T16:0" + k + ":00Z" }));
  assert.equal(U.doneToday(eight, NOW, tz, U.SESSION_SIZE), true);
  const plan = { items: [{}], minutes: 5, reasons: ["gap"] };
  assert.equal(U.home({ plan, doneToday: U.doneToday(two, NOW, tz, U.SESSION_SIZE) }).main.kind, "start");
});

test("D6 Progress: a fact card said aloud counts as 'aloud', not 'with help'; concept shows the book pages", () => {
  const lesson = { id: "xx/1/t/u", title: "T", skills: [{ id: "S1", name: "one", pages: "8-9" }], items: [] };
  const wrong = ev({ score: 0, t: "2026-12-01T10:00:00Z" });
  const fact = ev({ component: "fact", response: "produced", support: "oral_only", by: "parent_tap", t: "2026-12-02T10:00:00Z" });
  const p = plain(U.progress([lesson], [wrong, fact], NOW, null))[0].skills[0];
  assert.deepEqual([p.alone, p.help, p.aloud], [1, 0, 1]);
  assert.equal(p.key, "st_concept", "a wrong chosen answer then a right card said aloud is not a writing problem");
  assert.equal(p.pages, "8-9");
  const paper = ev({ support: "oral_only", where: "paper", by: "parent_tap" });
  assert.deepEqual(plain(U.counts([paper], "xx/1/t/u", "S1", NOW)), { alone: 0, help: 1, aloud: 0 }, "on paper the tick box is help");
  const s = { done: [{ events: [wrong.id] }, { events: [fact.id] }] };
  assert.deepEqual(plain(U.summary(s, [wrong, fact])), { right: 1, total: 2, alone: 1, help: 0, aloud: 1 });
});

test("G1 Make one with my assistant: the copied message carries the format and every card", () => {
  const msg = U.firstMessage("fr", S.cards);
  assert.ok(msg.includes("LESSON FILE"), "lesson format");
  for (const name of Object.keys(S.specs)) assert.ok(msg.includes("## " + name + " ("), "card " + name);
  assert.ok(msg.includes("```json"), "reply format");
  assert.ok(msg.includes("French"));
  assert.ok(!msg.includes("Then run python3 slk.py"), "the card's run-a-command line is left out (point 3 says when)");
  assert.ok(!/التلميذ|[A-Z][a-z]+ [A-Z][a-z]+ \(child\)/.test(msg), "no child data");
  assert.ok(U.firstMessage("ar", {}).length > 200, "works without the bundled cards");
});

test("words on screen: the fix request never uses the marking word; French labels keep ' : '", () => {
  const bare = (x) => x.replace(/[\u064B-\u065F\u0670]/g, "");
  for (const k of ["need_fix", "copy_fix", "need_fix_lesson", "fix_line"]) {
    assert.ok(!/تصحيح|correction|corriger/i.test(bare(S.i18n.t("ar", k, { k: 1 }) + S.i18n.t("fr", k, { k: 1 }))), k);
  }
  assert.ok(/تصحيح/.test(bare(S.i18n.t("ar", "card_sheet"))), "marking keeps its word");
  assert.equal(S.i18n.t("fr", "label_n", { label: "Leçon retrouvée", n: 1 }), "Leçon retrouvée : 1");
  for (const lang of ["ar", "fr", "en"]) {
    for (const k of ["way_received", "way_find", "way_make", "make_1", "make_2", "make_3", "copy_message", "all_right_q", "forget_q", "not_yet_fb", "aloud_n", "book_pages", "more_ready", "keep_going"]) {
      const v = S.i18n.t(lang, k, { n: 3, p: "8", label: "x" }, "f");
      assert.ok(typeof v === "string" && v.length > 1 && !/[{}]/.test(v), lang + " " + k);
      assert.ok(!/component|variant|support|barrier|event|scheduler|JSON/i.test(v), lang + " " + k + " has an internal word");
    }
  }
});
