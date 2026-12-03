// Study Loop Kit — the shared lessons' index reader (app/core/registry.js), plan §8 and §15.2 (Lessons). Imported by
// tests/run.mjs. The same fixtures (tests/fixtures/registry/) are run by tests/test_registry.py against
// tools/slk_registry.py, so both languages agree; the expected values in them are the Python results.

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const { ROOT, FIX, loadCore, plain, readJson } = globalThis.SLK_TEST;
const SLK = loadCore(["registry.js"]);
const R = SLK.registry;
const fx = (n) => readJson(path.join(FIX, "registry", n));

test("registry: validate and parse agree with Python on every fixture", () => {
  for (const c of fx("validate.json").cases) {
    if ("value" in c) assert.deepEqual(plain(R.validate(c.value)), c.errors, c.name);
    const got = plain(R.parse("text" in c ? c.text : c.value));
    assert.deepEqual(got, c.parse, c.name);
  }
});

test("registry: select keeps the profile's order (subject, then unit), unknown ones last; find", () => {
  const s = fx("select.json");
  for (const c of s.cases) assert.deepEqual(R.select(s.index, c.opts).map((p) => p.id), c.ids, c.name);
  for (const c of s.find) assert.equal(R.find(s.index, c.id) !== null, c.found, c.id);
  assert.deepEqual(plain(R.select(null)), []);
  assert.equal(R.find({ packs: "x" }, "a"), null);
});

test("registry H1: issue form addresses agree with Python, stay under 8 KB and carry lesson facts only", () => {
  const f = fx("issue.json");
  for (const c of f.normalize) assert.equal(R.normalizeRepo(c.repo), c.out, String(c.repo));
  for (const c of f.cases) {
    const url = R.issueUrl(c.repo, c.kind, c.facts);
    assert.equal(url, c.url, c.name);
    if (url) {
      assert.ok(url.length <= R.URL_MAX, c.name + " length " + url.length);
      assert.ok(!/child|answer|name=/.test(url.replace(/lesson_title|template/g, "")), c.name);
    }
  }
});

test("registry: facts for an offer and a report come from the lesson only (H2, C7)", () => {
  const L = { id: "dz/3ap/history/t1-d1", version: "1.2.0", title: "T", subject: "history", grade: "3ap", unit: "t1-d1",
    items: [{ id: "a1" }], events: [{ id: "e-1" }], child: { name: "x" } };
  assert.deepEqual(plain(R.offerFacts(L)), { lesson_id: L.id, version: "1.2.0", lesson_title: "T", subject: "history", grade: "3ap", unit: "t1-d1" });
  assert.deepEqual(plain(R.reportFacts(L, "a1#k7f2")), { lesson_id: L.id, version: "1.2.0", item: "a1", seed: "k7f2" });
  assert.deepEqual(plain(R.reportFacts(L, "a1")), { lesson_id: L.id, version: "1.2.0", item: "a1", seed: "" });
  assert.deepEqual(plain(R.reportFacts(L)), { lesson_id: L.id, version: "1.2.0", item: "", seed: "" });
});

test("registry: subject names, classes and lesson addresses from the index", () => {
  const s = fx("select.json");
  const e = R.find(s.index, "dz/3ap/science/t1-food");
  assert.equal(R.subjectTitle(s.index, e, "fr"), "Sciences");
  assert.equal(R.subjectTitle(s.index, e, "en"), "العلوم", "no English name: Arabic");
  assert.equal(R.subjectTitle(s.index, R.find(s.index, "dz/3ap/music/t1-a"), "ar"), "music");
  assert.deepEqual(plain(R.grades(s.index)), [{ curriculum: "dz-primary", grade: "3ap", title: { ar: "السنة الثالثة" } }]);
  assert.equal(R.lessonUrl("https://o.github.io/kit/packs/index.json?x=1", e),
    "https://o.github.io/kit/packs/dz/3ap/science/t1-food/lesson.json");
  assert.equal(R.lessonUrl("http://127.0.0.1:8765/packs/index.json", e), "http://127.0.0.1:8765/packs/dz/3ap/science/t1-food/lesson.json");
});

test("registry: the generated packs/index.json reads cleanly and holds the history lesson", () => {
  const text = fs.readFileSync(path.join(ROOT, "packs", "index.json"), "utf8");
  const r = R.parse(text);
  assert.equal(r.ok, true);
  assert.deepEqual(plain(r.errors), []);
  const h = R.find(r.index, "dz/3ap/history/t1-d1");
  assert.ok(h, "the history lesson is in the index");
  assert.equal(h.curriculum, "dz-primary");
  assert.equal(typeof h.unit_title, "string", "the history lesson maps to a unit of the profile");
  assert.equal(h.license, "CC-BY-SA-4.0");
  for (const p of r.index.packs) assert.ok(fs.existsSync(path.join(ROOT, "packs", p.path)), p.path);
});

test("registry: app/config.js is a classic script giving SLK.config {repo, pages} as texts", () => {
  const ctx = { globalThis: null };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "config.js"), "utf8"), ctx);
  assert.equal(typeof ctx.SLK.config.repo, "string");
  assert.equal(typeof ctx.SLK.config.pages, "string");
  assert.ok(ctx.SLK.config.repo === "" || R.normalizeRepo(ctx.SLK.config.repo) !== "", "repo is owner/name");
});

test("registry: the app loads config.js and core/registry.js, and keeps them offline", () => {
  const html = fs.readFileSync(path.join(ROOT, "app", "index.html"), "utf8");
  const sw = fs.readFileSync(path.join(ROOT, "app", "sw.js"), "utf8");
  for (const f of ["config.js", "core/registry.js"]) {
    assert.ok(html.includes('<script src="' + f + '"></script>'), "index.html loads " + f);
    assert.ok(sw.includes('"' + f + '"'), "sw.js keeps " + f);
  }
  assert.ok(html.indexOf('src="core/registry.js"') < html.indexOf('src="ui/screens.js"'));
});
