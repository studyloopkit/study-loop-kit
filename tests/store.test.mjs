// Study Loop Kit — store tests (contract §2 store.js; plan §15.1 B1–B3, C1–C3, C5, E2–E4).
// Imported by tests/run.mjs. Fixtures: tests/fixtures/store/*.json — step scripts run against a fake storage
// (quota and refusal simulated), see the "about" of each file for the notation.

import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";

const { FIX, loadCore, plain, readJson } = globalThis.SLK_TEST;
const SLK = loadCore(["compare.js", "kit.js", "scheduler.js", "store.js"]);
const DIR = path.join(FIX, "store");
const files = fs.readdirSync(DIR).filter((f) => f.endsWith(".json")).sort();
const cases = files.flatMap((f) => readJson(path.join(DIR, f)).cases.map((c) => ({ ...c, file: f })));
const PRODUCED = new Set(["cloze", "fact", "copy_text"]);

// ------------------------------------------------------------------ a storage like localStorage

class FakeStorage {
  constructor(init = {}, o = {}) {
    this.data = new Map();
    for (const [k, v] of Object.entries(init)) this.data.set(k, typeof v === "string" ? v : JSON.stringify(v));
    this.quota = o.quota === "used" ? this.used() + 30 : o.quota ?? null;
    this.throwAll = !!o.throwAll;
  }
  used() { let n = 0; for (const [k, v] of this.data) n += k.length + v.length; return n; }
  guard() { if (this.throwAll) { const e = new Error("The operation is insecure."); e.name = "SecurityError"; throw e; } }
  getItem(k) { this.guard(); return this.data.has(k) ? this.data.get(k) : null; }
  setItem(k, v) {
    this.guard();
    v = String(v);
    if (this.quota !== null) {
      const old = this.data.has(k) ? k.length + this.data.get(k).length : 0;
      if (this.used() - old + k.length + v.length > this.quota) {
        const e = new Error("Setting the value of '" + k + "' exceeded the quota."); e.name = "QuotaExceededError"; throw e;
      }
    }
    this.data.set(k, v);
  }
  removeItem(k) { this.guard(); this.data.delete(k); }
}

// ------------------------------------------------------------------ fixture notation

function ev(a) {
  const [id, t, skill, item, component, score, support, extra = {}] = a;
  return Object.assign({ id, t, lesson: "x/1/h/u1", skill, item: item.includes("#") ? item : item + "#k000", component,
    score, max: 1, support, response: PRODUCED.has(component) ? "produced" : "selected", where: "app", by: "auto",
    status: "final" }, extra);
}

function expand(v, saved) {
  if (Array.isArray(v)) return v.map((x) => expand(x, saved));
  if (v && typeof v === "object") {
    if ("$ev" in v) return ev(v.$ev);
    if ("$saved" in v) return JSON.parse(JSON.stringify(saved[v.$saved]));
    if ("$plan" in v) {
      return { seed: "2026-12-10", items: Array.from({ length: v.$plan }, (_, k) => ({ lesson: "x/1/h/u1", item: "i" + (k + 1),
        seed: "k000", purpose: "check", skill: "S1", type: "choice", why: "due" })) };
    }
    if ("$lesson" in v) {
      const [version, title] = v.$lesson;
      return { id: "x/1/h/u1", version, title: title || "T " + version, skills: [{ id: "S1" }],
        items: [{ id: "a1", skill: "S1", type: "choice" }] };
    }
    if ("$sheet" in v) {
      return { id: "p-test", recipe: "check", lesson: "x/1/h/u1", items: Array.from({ length: v.$sheet }, (_, k) => ({
        lesson: "x/1/h/u1", item: "i" + (k + 1) + "#k000", skill: "S1", type: (k + 1) % 2 ? "choice" : "cloze" })) };
    }
    const out = {};
    for (const [k, x] of Object.entries(v)) out[k] = expand(x, saved);
    return out;
  }
  return v;
}

// expected is a partial: objects check only their keys, lists check length and each element
function partial(actual, expected, where = "result") {
  if (Array.isArray(expected)) {
    assert.ok(Array.isArray(actual), where + " should be a list, got " + JSON.stringify(actual));
    assert.equal(actual.length, expected.length, where + " length");
    expected.forEach((e, i) => partial(actual[i], e, where + "." + i));
  } else if (expected && typeof expected === "object") {
    assert.ok(actual && typeof actual === "object", where + " should be an object, got " + JSON.stringify(actual));
    for (const [k, e] of Object.entries(expected)) partial(actual[k], e, where + "." + k);
  } else assert.deepEqual(actual, expected, where);
}

function matches(x, where) {
  if (!x || typeof x !== "object") return false;
  return Object.entries(where).every(([k, v]) => JSON.stringify(x[k]) === JSON.stringify(v));
}

function pathGet(v, p) {
  for (const k of String(p).split(".")) v = v == null ? undefined : v[k];
  return v;
}

function runCase(c) {
  const env = {};
  const saved = {};
  const get = (name) => env[name] || (env[name] = { storage: c.storage === null ? null : new FakeStorage(expand(c.storage || {}, saved), c.storageOpts || {}) });
  c.steps.forEach((s, n) => {
    const where = `step ${n + 1} (${s.store || "A"} ${s.do})`;
    const box = get(s.store || "A");
    if (s.do === "open") {
      box.now = Date.parse(s.now);
      box.st = SLK.store.open(box.storage, { tz: s.tz, clock: () => box.now });
      return;
    }
    if (s.do === "quota") { box.storage.quota = s.bytes === "used" ? box.storage.used() : s.bytes; return; }
    if (s.do === "raw") {
      for (const [k, e] of Object.entries(s.expect || {})) {
        const raw = box.storage.data.get(k);
        assert.ok(raw !== undefined, where + ": key " + k + " is missing");
        let val;
        try { val = JSON.parse(raw); } catch (err) { val = raw; }
        partial(val, e, where + " " + k);
      }
      for (const k of s.absent || []) assert.ok(!box.storage.data.has(k), where + ": key " + k + " should be gone");
      return;
    }
    let target = box.st, fn = box.st;
    for (const part of s.do.split(".")) { target = fn; fn = fn[part]; }
    let r = typeof fn === "function" ? fn.apply(target, expand(s.args || [], saved)) : fn;
    if (s.do === "problems") r = r.map((p) => p.code);
    r = plain(r);
    if (s.save) saved[s.save] = r;
    if (s.path !== undefined) r = pathGet(r, s.path);
    if (s.count) r = r.filter((x) => matches(x, s.count)).length;
    if ("len" in s) assert.equal(r.length, s.len, where + " length");
    if ("expect" in s) partial(r, s.expect, where);
  });
  return env;
}

for (const c of cases) {
  test(`store ${c.file.replace(".json", "")}${c.id ? " " + c.id : ""}: ${c.name}`, () => { runCase(c); });
}

test("store: fixture counts (B1-B3, C1-C3, E2-E4, corrupted, quota, time zones, migration)", () => {
  const ids = new Set(cases.map((c) => c.id).filter(Boolean));
  for (const id of ["B1", "B2", "B3", "C1", "C2", "C3", "C5", "E2", "E3", "E4"]) assert.ok(ids.has(id), id);
  const names = cases.map((c) => c.name).join("\n");
  for (const w of ["corrupt", "full", "traveller", "migration", "two phones"]) assert.ok(names.includes(w), w);
  assert.ok(cases.length >= 30, "cases " + cases.length);
});

// ------------------------------------------------------------------ properties that are easier in code

test("store: every key written starts with 'slk.'", () => {
  const storage = new FakeStorage();
  let now = Date.parse("2026-12-10T17:00:00Z");
  const st = SLK.store.open(storage, { tz: 60, clock: () => now });
  st.lessons.add({ id: "x/1/h/u1", version: "1.0.0", skills: [], items: [] });
  st.events.add(ev(["e-0001", "2026-12-10T17:00:00Z", "S1", "a1", "choice", 1, "none"]));
  st.settings.set({ child: { gender: "f" } });
  st.requests.add({ kind: "reteach", lesson: "x/1/h/u1", skill: "S1" });
  st.session.start({ items: [{ lesson: "x/1/h/u1", item: "a1", seed: "k000" }] });
  st.sheets.add({ items: [{ lesson: "x/1/h/u1", item: "a1#k000", skill: "S1", type: "choice" }] });
  st.backup.done();
  for (const k of storage.data.keys()) assert.ok(k.startsWith("slk."), k);
  assert.ok(storage.data.size >= 9);
});

test("store: nothing is read or written when the script loads; open() needs no window", () => {
  const S = loadCore(["store.js"]);
  assert.equal(typeof S.store.open, "function");
  const st = S.store.open(undefined, { clock: () => 0, tz: 0 });
  assert.equal(st.kind, "memory");
});

test("store: a lesson without an id is kept under the kit's stand-in id", () => {
  const st = SLK.store.open(new FakeStorage(), { tz: 0, clock: () => 0 });
  const r = st.lessons.add({ title: "Ma leçon", skills: [], items: [] });
  assert.equal(r.ok, true);
  assert.match(r.id, /^local\/untitled\/[0-9a-z]+$/);
  assert.equal(r.id, SLK.kit.lessonKey({ title: "Ma leçon" }));
});

test("store: what callers get back is a copy (changing it does not change the store)", () => {
  const st = SLK.store.open(new FakeStorage(), { tz: 0, clock: () => 0 });
  st.events.add(ev(["e-0001", "2026-12-10T17:00:00Z", "S1", "a1", "choice", 1, "none"]));
  st.events.list()[0].score = 0;
  assert.equal(st.events.list()[0].score, 1);
  st.settings.get().child.gender = "m";
  assert.equal(st.settings.get().child.gender, null);
});

test("store onProblem is called for each problem as it happens", () => {
  const seen = [];
  const storage = new FakeStorage({}, { quota: 120 });
  const st = SLK.store.open(storage, { tz: 0, clock: () => 0, onProblem: (p) => seen.push(p.code) });
  st.events.add(ev(["e-0001", "2026-12-10T17:00:00Z", "S1", "a1", "choice", 1, "none"]));
  assert.deepEqual(seen, ["quota"]);
});

test("store C5 + scheduler: a photographed sheet holds its skill in the next session", () => {
  let now = Date.parse("2026-12-10T17:00:00Z");
  const st = SLK.store.open(new FakeStorage(), { tz: 60, clock: () => now });
  const L = { id: "x/1/h/u1", version: "1.0.0", skills: [{ id: "S1" }, { id: "S2" }],
    items: [{ id: "a1", skill: "S1", type: "choice" }, { id: "a3", skill: "S1", type: "cloze" },
      { id: "b1", skill: "S2", type: "choice" }, { id: "b3", skill: "S2", type: "cloze" }] };
  st.lessons.add(L);
  // the first check, then a sheet for S1 that is photographed and not marked yet
  st.events.add([ev(["e-0001", "2026-12-09T17:00:00Z", "S1", "a3", "cloze", 0, "none"]),
    ev(["e-0002", "2026-12-09T17:01:00Z", "S2", "b3", "cloze", 0, "none"])]);
  st.sheets.add({ id: "p-1", lesson: L.id, items: [{ lesson: L.id, item: "a1#zz00", skill: "S1", type: "choice" }] });
  st.sheets.photographed("p-1");
  let plan = plain(SLK.scheduler.session(st.state(), now, { tzOffsetMinutes: 60 }));
  assert.ok(plan.items.length > 0);
  assert.ok(plan.items.every((x) => x.skill === "S2"), JSON.stringify(plan.items));
  assert.ok(plan.reasons.includes("waiting_marks"));
  // the assistant's mark arrives: the skill is scheduled again
  st.events.add(ev(["e-0003", "2026-12-10T17:30:00Z", "S1", "a1#zz00", "choice", 1, "none", { where: "paper", by: "assistant" }]));
  now = Date.parse("2026-12-10T18:00:00Z");
  plan = plain(SLK.scheduler.session(st.state(), now, { tzOffsetMinutes: 60 }));
  assert.ok(plan.items.some((x) => x.skill === "S1"));
  assert.ok(!plan.reasons.includes("waiting_marks"));
});

test("store + scheduler B2/B3: a session left today is resumed; after midnight a fresh one is built", () => {
  let now = Date.parse("2026-12-10T20:00:00Z");
  const storage = new FakeStorage();
  const L = { id: "x/1/h/u1", version: "1.0.0", skills: [{ id: "S1" }, { id: "S2" }],
    items: [{ id: "a1", skill: "S1", type: "choice" }, { id: "b1", skill: "S2", type: "choice" }] };
  let st = SLK.store.open(storage, { tz: 60, clock: () => now });
  st.lessons.add(L);
  const plan = SLK.scheduler.session(st.state(), now, { tzOffsetMinutes: 60 });
  st.session.start(plan);
  const first = plan.items[0];
  st.session.record(0, [SLK.evidence.make({ lesson: first.lesson, skill: first.skill, item: first.item + "#" + first.seed,
    component: first.type, score: 1, max: 1, support: "none", response: "selected", where: "app", by: "auto" }, { now })]);
  st = SLK.store.open(storage, { tz: 60, clock: () => now });
  assert.equal(st.session.left(), plan.items.length - 1);
  now = Date.parse("2026-12-10T23:00:00Z"); // 00:00 local
  st = SLK.store.open(storage, { tz: 60, clock: () => now });
  assert.equal(st.session.current(), null);
  assert.equal(st.events.list().length, 1);
  assert.ok(st.events.list().every((e) => e.score === 1), "nothing recorded as wrong");
});

// ------------------------------------------------------------------ two tabs over one storage (review finding, high)

test("store: two tabs on one storage keep each other's answers, lessons, sheets and settings", () => {
  const storage = new FakeStorage();
  const now = Date.parse("2026-12-10T17:00:00Z");
  const A = SLK.store.open(storage, { tz: 60, clock: () => now });
  const B = SLK.store.open(storage, { tz: 60, clock: () => now });
  assert.equal(A.events.add(ev(["e-000a", "2026-12-10T17:00:00Z", "S1", "a1", "choice", 1, "none"])).added, 1);
  assert.equal(B.events.add(ev(["e-000b", "2026-12-10T17:01:00Z", "S1", "a2", "choice", 0, "none"])).added, 1);
  const C = SLK.store.open(storage, { tz: 60, clock: () => now });
  assert.deepEqual(plain(C.events.list().map((e) => e.id)), ["e-000a", "e-000b"]);
  assert.deepEqual(plain(A.events.list().map((e) => e.id)), ["e-000a", "e-000b"], "tab A sees B's answer");
  // lessons: A adds one, B adds another; both stay in the list, and each tab sees both
  A.lessons.add({ id: "x/1/h/u1", version: "1.0.0", title: "A", skills: [{ id: "S1" }], items: [] });
  assert.equal(B.lessons.list().length, 1, "tab B sees A's lesson");
  B.lessons.add({ id: "x/1/h/u2", version: "1.0.0", title: "B", skills: [{ id: "S1" }], items: [] });
  assert.deepEqual(plain(A.lessons.list().map((x) => x.id)), ["x/1/h/u1", "x/1/h/u2"]);
  assert.deepEqual(plain(SLK.store.open(storage, { tz: 60, clock: () => now }).lessons.list().map((x) => x.id)), ["x/1/h/u1", "x/1/h/u2"]);
  // sheets and marks
  const p = A.sheets.add({ id: "p-1", lesson: "x/1/h/u1", items: [{ lesson: "x/1/h/u1", item: "a1#k000", skill: "S1", type: "choice" }] });
  assert.equal(p.ok, true);
  B.sheets.add({ id: "p-2", lesson: "x/1/h/u2", items: [{ lesson: "x/1/h/u2", item: "a1#k000", skill: "S1", type: "choice" }] });
  A.sheets.mark("p-1", 0, { score: 0, max: 1 });
  assert.deepEqual(plain(B.sheets.list().map((x) => x.id)), ["p-1", "p-2"]);
  assert.equal(B.sheets.get("p-1").marks[0].score, 0, "B sees A's mark");
  // settings: a field set in one tab is not undone by the other
  A.settings.set({ child: { gender: "f" } });
  B.settings.set({ child: { exam_date: "2026-12-20" } });
  assert.deepEqual(plain(A.settings.get().child), { gender: "f", lang: null, exam_date: "2026-12-20" });
  // the finished-sessions counter adds up across tabs
  A.session.finish(); B.session.finish();
  assert.equal(A.stats().finished, 2);
});

test("store: a tab whose write was refused keeps its answer and merges it with the other tab's later", () => {
  const storage = new FakeStorage();
  const now = Date.parse("2026-12-10T17:00:00Z");
  const A = SLK.store.open(storage, { tz: 60, clock: () => now });
  const B = SLK.store.open(storage, { tz: 60, clock: () => now });
  storage.quota = storage.used();
  assert.equal(A.events.add(ev(["e-000a", "2026-12-10T17:00:00Z", "S1", "a1", "choice", 1, "none"])).ok, false);
  storage.quota = null;
  B.events.add(ev(["e-000b", "2026-12-10T17:01:00Z", "S1", "a2", "choice", 0, "none"]));
  assert.deepEqual(plain(A.events.list().map((e) => e.id)), ["e-000a", "e-000b"]);
  assert.equal(A.flush().ok, true);
  assert.deepEqual(plain(SLK.store.open(storage, { tz: 60, clock: () => now }).events.list().map((e) => e.id)), ["e-000a", "e-000b"]);
});

test("store: a storage that fails to answer a read keeps what the store already knows", () => {
  const storage = new FakeStorage();
  const st = SLK.store.open(storage, { tz: 60, clock: () => 0 });
  st.events.add(ev(["e-0001", "2026-12-10T17:00:00Z", "S1", "a1", "choice", 1, "none"]));
  storage.throwAll = true;
  assert.equal(st.events.list().length, 1);
  storage.throwAll = false;
  assert.equal(st.events.list().length, 1);
});

// ------------------------------------------------------------------ restore of a hostile file (review findings)

test("store restore: sheets whose items do not say what was shown are left out; marks are re-checked", () => {
  const st = SLK.store.open(new FakeStorage(), { tz: 60, clock: () => Date.parse("2026-12-10T17:00:00Z") });
  const r = st.restore({ slk: 1, kind: "snapshot", sheets: [
    { id: "p1", items: [null, 5, "x"], marks: [], status: "waiting" },
    { id: "p2", items: [], marks: [] },
    { id: "p3", lesson: "x/1/h/u1", items: [{ lesson: "x/1/h/u1", item: "a1#k000", skill: "S1", type: "choice" },
      { item: "a2#k000", skill: "S1", type: "cloze" }], marks: [{ score: 9, max: 1, support: "magic" }, "bad", 3], status: "odd" }] });
  assert.equal(r.ok, true);
  assert.equal(r.sheets, 1);
  const s = plain(st.sheets.list());
  assert.deepEqual(plain(s.map((x) => x.id)), ["p3"]);
  assert.deepEqual(s[0].marks, [{ score: 1, max: 1, support: "none" }, null]);
  assert.equal(s[0].status, "waiting");
  const f = plain(st.sheets.finish("p3", null, { rest: "right" }));
  assert.equal(f.ok, true);
  assert.equal(f.events.length, 2);
});

test("store sheets.finish never throws on a damaged stored sheet", () => {
  const storage = new FakeStorage({ "slk.sheets": [{ id: "p1", items: [null, 5, { item: "a1#k0", skill: "S1", type: "choice", lesson: "x/1/h/u1" }], marks: null, status: "waiting" }] });
  const st = SLK.store.open(storage, { tz: 60, clock: () => Date.parse("2026-12-10T17:00:00Z") });
  const f = plain(st.sheets.finish("p1", null, { rest: "right" }));
  assert.equal(f.events.length, 1);
});

test("store restore: lessons from a file go through checkLesson; refused ones are listed", () => {
  const st = SLK.store.open(new FakeStorage(), { tz: 60, clock: () => 0,
    checkLesson: (L) => (L.title === "bad" ? null : Object.assign(L, { checked: true })) });
  const r = plain(st.restore({ slk: 1, kind: "snapshot", lessons: {
    "x/1/h/u1": { current: "1.0.0", order: ["1.0.0"], versions: { "1.0.0": { lesson: { id: "x/1/h/u1", title: "ok", skills: [], items: [] } } } },
    "x/1/h/u2": { current: "1.0.0", order: ["1.0.0"], versions: { "1.0.0": { lesson: { id: "x/1/h/u2", title: "bad", skills: [], items: [] } } } },
    "x/1/h/u3": { current: "1.0.0", order: ["1.0.0"], versions: { "1.0.0": { lesson: { id: "x/1/h/u3", title: "no items" } } } } } }));
  assert.equal(r.lessons, 1);
  assert.deepEqual(plain(r.rejected.map((x) => x.lesson)), ["x/1/h/u2", "x/1/h/u3"]);
  assert.equal(st.lessons.get("x/1/h/u1").checked, true);
  assert.deepEqual(plain(st.lessons.list().map((x) => x.id)), ["x/1/h/u1"]);
});

test("store E2 restore: a backup time from the future or from a device with its own answers is not taken", () => {
  const now = Date.parse("2026-12-10T17:00:00Z");
  const fresh = SLK.store.open(new FakeStorage(), { tz: 60, clock: () => now });
  fresh.restore({ slk: 1, kind: "snapshot", events: [], backup: { last: "2099-01-01T00:00:00Z" } });
  assert.equal(fresh.backup.last(), null);
  const mine = SLK.store.open(new FakeStorage(), { tz: 60, clock: () => now });
  mine.events.add(ev(["e-0001", "2026-12-01T17:00:00Z", "S1", "a1", "choice", 1, "none"]));
  mine.restore({ slk: 1, kind: "snapshot", events: [ev(["e-0002", "2026-12-02T17:00:00Z", "S1", "a2", "choice", 1, "none"])],
    backup: { last: "2026-12-09T00:00:00Z" } });
  assert.equal(mine.backup.last(), null, "another phone's backup does not save this phone's answers");
});
