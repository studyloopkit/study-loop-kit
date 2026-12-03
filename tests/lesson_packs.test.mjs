// Study Loop Kit — the shared lessons in packs/ (plan §8, phase 4b). Imported by tests/run.mjs.
// Twin: tests/test_lesson_packs.py (same rules, read by Python).
//
// Every packs/<country>/<grade>/<subject>/<unit>/lesson.json, loaded with the bundled components and the app's own
// item check (SLK.kit.check), must: load whole (no rejected item, no lesson problem, no warning, so no repeated text
// and no letters glued to a blank); show every item on 40 seeds (no variant problem; paper and key draw); keep the
// shared-lesson envelope (id = its folder, CC-BY-SA-4.0, not yet reviewed by a teacher, Western digits); and give
// every skill at least one produced answer and one chosen answer (component "answer" kinds), so a skill can become
// secure.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const PACKS = path.join(ROOT, "packs");
const SEEDS = 40;
const EASTERN = /[٠-٩۰-۹]/;

function lessonFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...lessonFiles(p));
    else if (e.name === "lesson.json") out.push(p);
  }
  return out;
}

function app() {
  const ctx = vm.createContext({ console });
  for (const f of ["core/slk.js", "core/schema.js", "core/lesson.js", "core/evidence.js", "core/compare.js", "core/kit.js",
    "components.js", "ui/i18n.js"]) {
    const file = path.join(ROOT, "app", f);
    vm.runInContext(fs.readFileSync(file, "utf8"), ctx, { filename: file });
  }
  return ctx.SLK;
}

const FILES = lessonFiles(PACKS);
const S = app();

test("packs: the shared lessons are found", () => {
  assert.ok(FILES.length >= 1, "at least the history lesson");
});

for (const file of FILES) {
  const rel = path.relative(PACKS, path.dirname(file)).split(path.sep).join("/");
  const lesson = JSON.parse(fs.readFileSync(file, "utf8"));

  test(`pack ${rel}: loads whole in the app, with no warning`, () => {
    const r = S.lesson.load(lesson, S.specs, { check: S.kit.check });
    assert.equal(r.ok, true);
    assert.deepEqual(JSON.parse(JSON.stringify(r.rejected)), [], "rejected items");
    assert.deepEqual(JSON.parse(JSON.stringify(r.errors)), [], "lesson problems");
    assert.deepEqual(JSON.parse(JSON.stringify(r.warnings)), [], "warnings");
  });

  test(`pack ${rel}: the shared-lesson envelope`, () => {
    assert.equal(lesson.id, rel, "id is the folder");
    const [country, grade, subject, unit] = rel.split("/");
    assert.deepEqual([lesson.grade, lesson.subject, lesson.unit], [grade, subject, unit]);
    assert.equal(lesson.curriculum, country + "-primary");
    assert.equal(lesson.license, "CC-BY-SA-4.0");
    assert.equal(lesson.reviewed_by_teacher, false);
    assert.ok(Array.isArray(lesson.authors) && lesson.authors.length >= 1, "authors");
    assert.notEqual(lesson.digits, "eastern");
    assert.ok(!EASTERN.test(JSON.stringify(lesson)), "Western digits only");
    assert.ok(!("needs" in lesson), "needs is computed on export, never written");
  });

  test(`pack ${rel}: every skill has a produced and a chosen item`, () => {
    for (const sk of lesson.skills) {
      const kinds = lesson.items.filter((it) => it.skill === sk.id).map((it) => S.specs[it.type].answer);
      assert.ok(kinds.includes("produced"), sk.id + ": a produced answer (cloze, fact…)");
      assert.ok(kinds.some((k) => k !== "produced"), sk.id + ": a chosen answer (choice, classify…)");
    }
  });

  test(`pack ${rel}: every item draws on ${SEEDS} seeds, on paper and in its key`, () => {
    const cx = S.kit.ctx({ lang: lesson.lang || "ar" });
    for (const it of lesson.items) {
      const c = S.components[it.type];
      for (let s = 0; s < SEEDS; s++) {
        const v = S.kit.variant(it, "s" + s);
        assert.equal(v.problem, undefined, it.id + "#s" + s + ": " + v.problem);
        assert.ok(c.paper.render(v, cx), it.id + " paper");
        assert.ok(c.paper.key(v, cx), it.id + " key");
      }
    }
  });
}
