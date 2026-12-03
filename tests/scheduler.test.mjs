// Study Loop Kit — scheduler tests (contract §6; plan §4.6 rules 1–9; §15.1 A2, B4, B7, B9, C5, D6).
// Imported by tests/run.mjs. Fixtures: tests/fixtures/scheduler/*.json, written by hand (each case says why).
//
// Case: {id?, name, why, fn?: "session"|"sheet", lessons: [alias | lesson], events: [compact…], profile?, requests?,
//        now, opts, expect: {items?, reasons?, minutes?, ask?, next_check?, day?, recipe?}}
// Compact event: [t, skill, item, component, score, support, extra?] -> a full valid event (id e-0001…, max 1,
//   lesson = the case's first lesson or extra.lesson alias, item "<item>#k000", response produced for
//   cloze/fact/copy_text else selected, where app, by auto, status final; extra overrides any field).
// Expected item: "<lesson alias> <item> <purpose> <why>" + " read" when read_aloud is offered.

import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";

const { FIX, loadCore, plain, readJson } = globalThis.SLK_TEST;
const SLK = loadCore(["scheduler.js"]);
const DIR = path.join(FIX, "scheduler");
const LESSONS = readJson(path.join(DIR, "_lessons.json")).lessons;
const PRODUCED = new Set(["cloze", "fact", "copy_text"]);

const files = fs.readdirSync(DIR).filter((f) => f.endsWith(".json") && !f.startsWith("_")).sort();
const cases = files.flatMap((f) => readJson(path.join(DIR, f)).cases.map((c) => ({ ...c, file: f })));

function lessonOf(x) { return typeof x === "string" ? LESSONS[x] : x; }
function aliasOf(id) {
  for (const [k, L] of Object.entries(LESSONS)) if (L.id === id) return k;
  return id;
}

export function expandEvents(c) {
  const first = lessonOf(c.lessons[0]);
  return (c.events || []).map((e, k) => {
    const [t, skill, item, component, score, support, extra = {}] = e;
    const ev = {
      id: "e-" + String(k + 1).padStart(4, "0"), t, lesson: first ? first.id : "x/1/h/none", skill,
      item: item.includes("#") ? item : item + "#k000", component, score, max: 1, support,
      response: PRODUCED.has(component) ? "produced" : "selected", where: "app", by: "auto", status: "final"
    };
    for (const [key, v] of Object.entries(extra)) ev[key] = key === "lesson" && LESSONS[v] ? LESSONS[v].id : v;
    return ev;
  });
}

export function stateOf(c) {
  return {
    lessons: c.lessons.map(lessonOf),
    events: expandEvents(c),
    profile: c.profile || {},
    pending: { requests: c.requests || [] }
  };
}

function run(c) {
  const fn = c.fn === "sheet" ? SLK.scheduler.sheet : SLK.scheduler.session;
  return plain(fn(stateOf(c), c.now, c.opts || {}));
}

const short = (it) => `${aliasOf(it.lesson)} ${it.item} ${it.purpose} ${it.why}` + (it.read_aloud ? " read" : "");

test("scheduler: at least 40 hand-written cases, every one explained", () => {
  assert.ok(cases.length >= 40, "cases " + cases.length);
  for (const c of cases) assert.ok(typeof c.why === "string" && c.why.length > 10, c.name);
  // every event in the fixtures is a valid event (the fixtures cannot test the scheduler on impossible data)
  for (const c of cases) for (const ev of expandEvents(c)) assert.ok(SLK.evidence.validate(ev).valid, c.name + " " + ev.id);
});

for (const c of cases) {
  test(`scheduler ${c.file.replace(".json", "")}${c.id ? " " + c.id : ""}: ${c.name}`, () => {
    const r = run(c);
    const e = c.expect;
    if (e.items) assert.deepEqual(r.items.map(short), e.items);
    for (const k of ["reasons", "minutes", "ask", "next_check", "day", "recipe"]) {
      if (k in e) assert.deepEqual(r[k], e[k], k);
    }
    // shape: the result never carries a count of missed work (B4)
    const keys = ["items", "minutes", "reasons", "ask", "next_check", "day", "seed"].concat(c.fn === "sheet" ? ["recipe"] : []);
    assert.deepEqual(Object.keys(r).sort(), keys.sort());
    for (const it of r.items) {
      assert.match(it.seed, /^[0-9a-z]{4}$/);
      assert.ok(["first", "check", "train", "reteach", "new"].includes(it.purpose), it.purpose);
    }
    for (const code of r.reasons) assert.ok(SLK.scheduler.REASONS.includes(code), code);
  });
}

test("scheduler: deterministic for (state, now, seed); the seed changes variants, not the choice", () => {
  const c = cases.find((x) => x.name.startsWith("gaps ordered"));
  const a = run(c), b = run(c);
  assert.deepEqual(a, b);
  const other = plain(SLK.scheduler.session(stateOf(c), c.now, { ...c.opts, seed: "another" }));
  assert.deepEqual(other.items.map(short), a.items.map(short));
  assert.notDeepEqual(other.items.map((x) => x.seed), a.items.map((x) => x.seed));
  // default seed = the local date: same day, same seeds; next day, new seeds (fresh variants)
  const later = plain(SLK.scheduler.session(stateOf(c), "2026-12-10T21:00:00Z", c.opts));
  assert.deepEqual(later.items.map((x) => x.seed).slice(0, 2), a.items.map((x) => x.seed).slice(0, 2));
  assert.equal(a.seed, "2026-12-10");
});

test("scheduler: pure — the state is not changed and the clock is never read", () => {
  const c = cases.find((x) => x.id === "D6");
  const st = stateOf(c);
  const before = JSON.stringify(st);
  const realNow = Date.now;
  globalThis.Date.now = () => { throw new Error("clock read"); };
  try {
    SLK.scheduler.session(st, c.now, c.opts);
    SLK.scheduler.sheet(st, c.now, { ...c.opts, recipe: "check" });
  } finally { globalThis.Date.now = realNow; }
  assert.equal(JSON.stringify(st), before);
});

test("scheduler B4: nine days away gives the same session size as one day away", () => {
  const c = cases.find((x) => x.id === "B4");
  const nine = run(c);
  const one = plain(SLK.scheduler.session(stateOf(c), "2026-12-02T17:00:00Z", c.opts));
  assert.equal(nine.items.length, 8);
  assert.equal(one.items.length, 8);
  assert.ok(!JSON.stringify(nine).match(/overdue|missed|backlog/));
});

test("scheduler: garbage state never throws", () => {
  for (const st of [null, undefined, 5, "x", [], { lessons: "no" }, { lessons: [null, 3, { id: 5 }], events: "x" },
    { lessons: [LESSONS.u1], events: [null, 1, { t: "bad" }, { id: "e-0001", lesson: "x/1/h/u1" }], pending: { requests: [null, 3] } }]) {
    const r = SLK.scheduler.session(st, "2026-12-10T17:00:00Z", {});
    assert.ok(Array.isArray(r.items));
    assert.ok(Array.isArray(SLK.scheduler.sheet(st, "2026-12-10T17:00:00Z", { recipe: "check" }).items));
  }
});

test("scheduler: the shipped history lesson gets a first check of one item per skill", () => {
  const L = readJson(path.join(globalThis.SLK_TEST.ROOT, "packs", "dz", "3ap", "history", "t1-d1", "lesson.json"));
  const r = plain(SLK.scheduler.session({ lessons: [L], events: [] }, "2026-12-10T17:00:00Z", { tzOffsetMinutes: 60 }));
  assert.deepEqual(r.items.map((x) => x.skill), L.skills.map((s) => s.id));
  assert.ok(r.items.every((x) => x.purpose === "first"));
});

test("scheduler: a check sheet mixes question types (never a fill-in for every skill)", () => {
  // every skill offers a fill-in (the highest exam weight) and other types: the sheet takes the least used type first
  const L = { id: "x/1/h/mix", version: "1.0.0", lang: "ar", skills: [{ id: "S1" }, { id: "S2" }, { id: "S3" }, { id: "S4" }],
    items: [
      { id: "a1", skill: "S1", type: "cloze" }, { id: "a2", skill: "S1", type: "choice" }, { id: "a3", skill: "S1", type: "classify" },
      { id: "b1", skill: "S2", type: "cloze" }, { id: "b2", skill: "S2", type: "match" },
      { id: "c1", skill: "S3", type: "cloze" }, { id: "c2", skill: "S3", type: "truefalse" }, { id: "c3", skill: "S3", type: "fact" },
      { id: "d1", skill: "S4", type: "cloze" }, { id: "d2", skill: "S4", type: "choice" }] };
  const r = SLK.scheduler.sheet({ lessons: [L], events: [] }, "2026-12-10T17:00:00Z", { recipe: "check" });
  const types = r.items.map((x) => x.type);
  assert.equal(types.length, 4);
  assert.equal(new Set(types).size, 4, types.join(","));
  assert.equal(types[0], "cloze", "the first skill still gets the exam-like format");
  // one type only: still one question per skill
  const one = { ...L, id: "x/1/h/one", items: L.items.filter((it) => it.type === "cloze") };
  assert.deepEqual(plain(SLK.scheduler.sheet({ lessons: [one], events: [] }, "2026-12-10T17:00:00Z", { recipe: "check" })
    .items.map((x) => x.type)), ["cloze", "cloze", "cloze", "cloze"]);
});
