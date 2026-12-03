// Study Loop Kit — Node test runner (contract §11). No npm packages.
//
//   node tests/run.mjs           run every test (node:test)
//   node tests/run.mjs --dump    print the JS results for every shared fixture as JSON (used by the Python
//                                parity test in tests/test_core.py; nothing is run as a test)
//
// app/core/*.js are loaded into a vm context, exactly as the browser loads them (classic scripts adding to SLK).
// Shared fixtures live in tests/fixtures/ and are also run by tests/test_core.py.
//
// Extension point for later stages: every tests/*.test.mjs and tests/js/*.test.mjs file is imported after the
// core tests. They get globalThis.SLK_TEST = {ROOT, FIX, loadCore, plain, readJson, listJson, registry} and use
// node:test themselves; loadCore(["scheduler.js"]) loads slk/schema/lesson/evidence plus the files named.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CORE = path.join(ROOT, "app", "core");
const FIX = path.join(ROOT, "tests", "fixtures");
const BASE_FILES = ["slk.js", "schema.js", "lesson.js", "evidence.js"];

function loadCore(extra = []) {
  const sandbox = { console };
  const ctx = vm.createContext(sandbox);
  const files = BASE_FILES.concat(extra.filter((f) => !BASE_FILES.includes(f)));
  for (const f of files) {
    const file = path.join(CORE, f);
    vm.runInContext(fs.readFileSync(file, "utf8"), ctx, { filename: file });
  }
  return sandbox.SLK;
}

// Values made inside the vm context have that realm's prototypes; compare plain JSON copies.
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const listJson = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort() : []);

function registry() {
  const reg = {};
  for (const f of listJson(path.join(FIX, "components"))) {
    const spec = readJson(path.join(FIX, "components", f));
    reg[spec.name] = spec;
  }
  return reg;
}

// ------------------------------------------------------------------ shared-fixture runners (also used by --dump)

function schemaResults(SLK) {
  const out = {};
  for (const f of listJson(path.join(FIX, "schema"))) {
    readJson(path.join(FIX, "schema", f)).cases.forEach((c, i) => {
      out[f + "#" + i] = plain(SLK.schema.check(c.schema, c.value, { defaults: !!c.defaults, root: c.root, path: c.path }));
    });
  }
  return out;
}

function lessonResults(SLK) {
  const out = {};
  const reg = registry();
  for (const f of listJson(path.join(FIX, "lessons"))) {
    const c = readJson(path.join(FIX, "lessons", f));
    const r = SLK.lesson.load(c.input, c.registry || reg, c.opts || {});
    out[f] = { result: plain(r), fix_request: SLK.lesson.fixRequest(r) };
  }
  return out;
}

function statusResults(SLK) {
  const out = {};
  for (const f of listJson(path.join(FIX, "status"))) {
    readJson(path.join(FIX, "status", f)).cases.forEach((c, i) => {
      out[f + "#" + i] = plain(SLK.evidence.status(c.events, c.skills, c.now, c.opts || {}));
    });
  }
  return out;
}

function eventResults(SLK) {
  const out = {};
  const v = readJson(path.join(FIX, "events", "validate.json"));
  v.cases.forEach((c, i) => { out["validate#" + i] = plain(SLK.evidence.validate(c.event)); });
  const m = readJson(path.join(FIX, "events", "merge.json"));
  m.merge.forEach((c, i) => { out["merge#" + i] = plain(SLK.evidence.merge(...c.lists)); });
  m.make.forEach((c, i) => {
    const ev = SLK.evidence.make(c.fields, { now: c.now });
    out["make#" + i] = { event: plain(ev), keys: Object.keys(ev) };
  });
  return out;
}

function dumpAll(SLK) {
  return {
    schema: schemaResults(SLK), lessons: lessonResults(SLK),
    status: statusResults(SLK), events: eventResults(SLK)
  };
}

if (process.argv.includes("--dump")) {
  process.stdout.write(JSON.stringify(dumpAll(loadCore())) + "\n");
} else {
  defineTests();
  await importExtraTests();
}

// ------------------------------------------------------------------ tests

function defineTests() {
  const SLK = loadCore();

  test("namespace: classic scripts add to one SLK global", () => {
    assert.equal(typeof SLK, "object");
    assert.match(SLK.version, /^[0-9]+\.[0-9]+\.[0-9]+$/);
    for (const k of ["util", "digits", "rng", "makeId", "schema", "lesson", "evidence"]) assert.ok(SLK[k], k);
  });

  test("every app/core/*.js file loads in a fresh context without errors", () => {
    const all = fs.readdirSync(CORE).filter((f) => f.endsWith(".js")).sort();
    const S = loadCore(all);
    assert.ok(S && S.lesson && S.evidence);
  });

  test("rng: same seed, same sequence; values in [0, 1)", () => {
    const a = SLK.rng(42), b = SLK.rng(42), c = SLK.rng("42-other");
    const xa = [a(), a(), a()], xb = [b(), b(), b()], xc = [c(), c(), c()];
    assert.deepEqual(xa, xb);
    assert.notDeepEqual(xa, xc);
    for (const x of xa.concat(xc)) assert.ok(x >= 0 && x < 1);
    assert.equal(SLK.rng("abc")(), SLK.rng("abc")());
    const r = SLK.rng(7);
    const sh = plain(r.shuffle([1, 2, 3, 4, 5, 6]));
    assert.deepEqual(sh.slice().sort(), [1, 2, 3, 4, 5, 6]);
    assert.deepEqual(plain(SLK.rng(7).shuffle([1, 2, 3, 4, 5, 6])), sh);
    assert.equal(SLK.rng(1).sample([1, 2, 3, 4], 2).length, 2);
  });

  test("makeId: prefix + 12 base36, deterministic with an rng", () => {
    assert.match(SLK.makeId("e"), /^e-[0-9a-z]{12}$/);
    assert.match(SLK.makeId("s-"), /^s-[0-9a-z]{12}$/);
    assert.equal(SLK.makeId("e", SLK.rng(5)), SLK.makeId("e", SLK.rng(5)));
    assert.notEqual(SLK.makeId("e"), SLK.makeId("e"));
  });

  test("digits: Eastern Arabic-Indic and Persian to Western, and back for display", () => {
    assert.equal(SLK.digits.toWestern("٠١٢٣٤٥٦٧٨٩ ۰۱۲۳۴۵۶۷۸۹"), "0123456789 0123456789");
    assert.equal(SLK.digits.toWestern("سنة ١٩٥٤"), "سنة 1954");
    assert.equal(SLK.digits.toEastern("18 / 20"), "١٨ / ٢٠");
    assert.equal(SLK.digits.show("١٩٦٢", "western"), "1962");
    assert.equal(SLK.digits.show("1962", "eastern"), "١٩٦٢");
    assert.equal(SLK.digits.hasNonWestern("1962"), false);
    assert.equal(SLK.digits.toWestern(5), 5);
  });

  test("fixture counts meet the contract minimums", () => {
    const count = (dir) => listJson(path.join(FIX, dir)).reduce((n, f) => n + (readJson(path.join(FIX, dir, f)).cases || [0]).length, 0);
    assert.ok(count("schema") >= 25, "schema cases " + count("schema"));
    assert.ok(count("status") >= 15, "status cases " + count("status"));
    assert.ok(listJson(path.join(FIX, "lessons")).length >= 10, "lesson cases");
    assert.ok(listJson(path.join(FIX, "components")).length >= 3, "fixture components");
  });

  // schema
  for (const f of listJson(path.join(FIX, "schema"))) {
    readJson(path.join(FIX, "schema", f)).cases.forEach((c) => {
      test(`schema ${f}: ${c.name}`, () => {
        const r = plain(SLK.schema.check(c.schema, c.value, { defaults: !!c.defaults, root: c.root, path: c.path }));
        assert.equal(r.valid, c.valid);
        assert.deepEqual(r.errors.map((e) => [e.rule, e.path]), c.errors);
        for (const e of r.errors) for (const k of ["path", "rule", "expected", "got", "fix"]) assert.equal(typeof e[k], "string");
        if (c.first_error) assert.deepEqual(r.errors[0], c.first_error);
        if ("result" in c) assert.deepEqual(r.value, c.result);
      });
    });
  }

  test("schema: defaults never change the caller's value", () => {
    const v = {};
    SLK.schema.check({ type: "object", properties: { show: { default: 6 } } }, v, { defaults: true });
    assert.deepEqual(Object.keys(v), []);
  });

  // lessons
  const reg = registry();
  for (const f of listJson(path.join(FIX, "lessons"))) {
    const c = readJson(path.join(FIX, "lessons", f));
    test(`lesson ${f}: ${c.about}`, () => {
      const r = plain(SLK.lesson.load(c.input, c.registry || reg, c.opts || {}));
      checkLesson(r, c.expect, SLK.lesson.fixRequest(r));
    });
  }

  test("lesson: loading an object does not change it", () => {
    const c = readJson(path.join(FIX, "lessons", "06-missing-ids.json"));
    const before = JSON.stringify(c.input);
    SLK.lesson.load(c.input, reg);
    assert.equal(JSON.stringify(c.input), before);
  });

  test("lesson: registry may be a list; withDefaults fills component defaults", () => {
    const list = Object.values(reg);
    const r = plain(SLK.lesson.load(readJson(path.join(FIX, "lessons", "01-clean.json")).input, list));
    assert.equal(r.ok, true);
    const item = plain(SLK.lesson.withDefaults({ id: "a1", skill: "S1", type: "classify", groups: {} }, reg.classify));
    assert.equal(item.show, 6);
    assert.equal(SLK.lesson.resolveType("Multiple Choice", reg), "choice");
    assert.equal(SLK.lesson.resolveType("timeline", reg), null);
  });

  // status
  for (const f of listJson(path.join(FIX, "status"))) {
    readJson(path.join(FIX, "status", f)).cases.forEach((c) => {
      test(`status ${f}: ${c.name}`, () => {
        const r = plain(SLK.evidence.status(c.events, c.skills, c.now, c.opts || {}));
        assert.deepEqual(Object.keys(r).sort(), Object.keys(c.expect).sort());
        for (const sid of Object.keys(c.expect)) assert.deepEqual(r[sid], c.expect[sid], sid);
      });
    });
  }

  // events
  const v = readJson(path.join(FIX, "events", "validate.json"));
  v.cases.forEach((c) => {
    test(`event validate: ${c.name}`, () => {
      const r = plain(SLK.evidence.validate(c.event));
      assert.equal(r.valid, c.valid);
      assert.deepEqual(r.errors.map((e) => [e.rule, e.path]), c.errors);
    });
  });
  const m = readJson(path.join(FIX, "events", "merge.json"));
  m.merge.forEach((c) => {
    test(`event merge: ${c.name}`, () => {
      const r = plain(SLK.evidence.merge(...c.lists));
      assert.deepEqual(r.map((e) => e.id), c.ids);
      if (c.scores) assert.deepEqual(r.map((e) => e.score), c.scores);
    });
  });
  m.make.forEach((c) => {
    test(`event make: ${c.name}`, () => {
      const ev = SLK.evidence.make(c.fields, { now: c.now });
      assert.deepEqual(plain(ev), c.event);
      assert.deepEqual(plain(Object.keys(ev)), c.keys);
      assert.equal(SLK.evidence.validate(ev).valid, c.keys.length === 13);
    });
  });

  test("event make: a missing or unreadable now is the current time", () => {
    for (const now of [null, undefined, "garbage"]) {
      const before = Date.now();
      const ev = SLK.evidence.make({ id: "e-abcd" }, { now });
      const t = SLK.evidence.parseTime(ev.t);
      assert.equal(typeof ev.t, "string", String(now));
      assert.ok(t >= Math.floor(before / 1000) * 1000 - 1000 && t <= Date.now(), String(now));
    }
  });

  test("schema: every built-in pattern is portable", () => {
    const pats = [];
    const walk = (x) => {
      if (Array.isArray(x)) x.forEach(walk);
      else if (x && typeof x === "object") for (const [k, v] of Object.entries(x)) { if (k === "pattern" && typeof v === "string") pats.push(v); else walk(v); }
    };
    walk([SLK.lesson.ENVELOPE, SLK.lesson.SKILL, SLK.lesson.IMPLICIT, SLK.evidence.EVENT, registry()]);
    const comps = path.join(ROOT, "components");
    if (fs.existsSync(comps)) for (const d of fs.readdirSync(comps)) {
      const f = path.join(comps, d, "component.json");
      if (fs.existsSync(f)) walk(readJson(f));
    }
    assert.ok(pats.length >= 6);
    for (const p of pats) assert.ok(SLK.schema.portable(p), "not portable: " + p);
  });

  test("event make: generated ids and times", () => {
    const ev = SLK.evidence.make({ skill: "S1" }, { now: "2026-12-03T18:40:00Z", rng: SLK.rng(9) });
    assert.match(ev.id, /^e-[0-9a-z]{12}$/);
    assert.equal(ev.t, "2026-12-03T18:40:00Z");
    assert.equal(SLK.evidence.make({ skill: "S1" }, { now: "2026-12-03T18:40:00Z", rng: SLK.rng(9) }).id, ev.id);
  });

  test("evidence: merge is idempotent and order-independent (E4)", () => {
    const evs = readJson(path.join(FIX, "status", "schedule.json")).cases[0].events;
    const a = evs.slice(0, 2), b = evs.slice(1);
    const ab = plain(SLK.evidence.merge(a, b)), ba = plain(SLK.evidence.merge(b, a));
    assert.deepEqual(ab, ba);
    assert.deepEqual(plain(SLK.evidence.merge(ab, ab)), ab);
    assert.equal(ab.length, evs.length);
  });
}

function checkLesson(r, x, fixText) {
  assert.equal(r.ok, x.ok, "ok");
  assert.deepEqual(r.accepted, x.accepted, "accepted");
  assert.deepEqual(r.rejected.map((j) => j.id), x.rejected, "rejected");
  assert.deepEqual(r.rejected.map((j) => j.errors.map((e) => [e.rule, e.path])), x.rejected_errors, "rejected errors");
  assert.deepEqual(r.repairs.map((p) => [p.kind, p.path]), x.repairs, "repairs");
  assert.deepEqual(r.errors.map((e) => [e.rule, e.path]), x.errors, "errors");
  assert.deepEqual(r.warnings.map((w) => w.path), x.warnings, "warnings");
  for (const e of r.errors) for (const k of ["path", "rule", "expected", "got", "fix"]) assert.equal(typeof e[k], "string");
  if (x.lesson_null) assert.equal(r.lesson, null);
  else {
    assert.ok(r.lesson, "lesson");
    assert.deepEqual(r.lesson.items.map((i) => i.id), x.accepted, "lesson.items are the accepted items");
  }
  for (const [id, fields] of Object.entries(x.items || {})) {
    const item = r.lesson.items.find((i) => i.id === id);
    assert.ok(item, "item " + id);
    for (const [k, val] of Object.entries(fields)) assert.deepEqual(item[k], val, id + "." + k);
  }
  for (const s of x.fix_request_contains || []) assert.ok(fixText.includes(s), "fix request should contain: " + s + "\n" + fixText);
  if (!x.rejected.length && !x.errors.length) assert.equal(fixText, "");
}

async function importExtraTests() {
  globalThis.SLK_TEST = { ROOT, FIX, loadCore, plain, readJson, listJson, registry };
  const dirs = [path.join(ROOT, "tests"), path.join(ROOT, "tests", "js")];
  for (const d of dirs) {
    if (!fs.existsSync(d)) continue;
    for (const f of fs.readdirSync(d).filter((x) => x.endsWith(".test.mjs")).sort()) {
      await import(pathToFileURL(path.join(d, f)).href);
    }
  }
}
