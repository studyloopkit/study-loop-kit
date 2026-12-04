// Study Loop Kit — the subject's papers (app/ui/papers.js, pure parts): the exam's marks, the mock exam's pages and
// key, the writing sheet, the one-page subject summary; every lesson text escaped.
// Imported by tests/run.mjs (every tests/*.test.mjs).

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const plain = (v) => JSON.parse(JSON.stringify(v));

function load() {
  const ctx = vm.createContext({ console });
  const run = (f) => vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
  ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "scheduler.js", "summary.js"].forEach((f) => run("app/core/" + f));
  ["app/config.js", "app/components.js", "app/ui/i18n.js", "app/ui/paper.js", "app/ui/papers.js"].forEach(run);
  return ctx.SLK;
}
const S = load();
const EVIL = "<img src=x onerror=alert(1)>";
const lesson = (items, o = {}) => Object.assign({ slk: 1, kind: "lesson", id: "xx/1/history/u1", version: "1.0.0", title: "الزَّمَن",
  lang: "ar", dir: "rtl", digits: "western", skills: [{ id: "S1", name: "أُرَتِّبُ" }], items }, o);

test("papers.marks: halves in proportion, summing exactly to the total, at least a half each", () => {
  const m = S.papers.marks([2, 1, 4, 1], 10);
  assert.equal(m.reduce((a, b) => a + b, 0), 10);
  for (const x of m) assert.equal(x * 2, Math.round(x * 2));
  assert.ok(m[2] > m[0] && m[0] > m[1]);
  assert.equal(plain(S.papers.marks([1, 1, 1], 20)).reduce((a, b) => a + b, 0), 20);
  assert.equal(plain(S.papers.marks([3, 1, 1, 1, 2, 2], 10)).reduce((a, b) => a + b, 0), 10);
});

test("papers.exam: header with the time limit and the total, «التمرين n» with marks, key on the adult's pages", () => {
  const L = lesson([
    { id: "a1", skill: "S1", type: "match", pairs: [["المَدْرَسَة", "الدِّراسَة"], ["المَلْعَب", "الرِّياضَة"], ["السّوق", "الشِّراء"]] },
    { id: "a2", skill: "S1", type: "truefalse", true: ["الماضي زَمَنٌ مَضى"], false: ["الحاضِرُ زَمَنٌ مَضى"] }]);
  const P = { lang: "ar", dir: "rtl", digits: "western", subject: "التاريخ", minutes: 45, total: 10, seed: "t1", code: "history",
    lessons: [L], exercises: [{ lesson: 0, item: L.items[0], seed: "t1-1" }, { lesson: 0, item: L.items[1], seed: "t1-2" },
      { lesson: null, item: { id: "x1", skill: "EX", type: "order_write", events: ["أَسْتَيْقِظُ", "أَذْهَبُ إِلى المَدْرَسَة", "أَعودُ إِلى البَيْت"], write: "أَكْتُبُ فِقْرَة." }, seed: "t1-x1" }] };
  const b = S.papers.exam(P, {});
  assert.deepEqual(plain(b.problems), []);
  assert.equal(b.total, 10);
  assert.equal(b.sheet.length, 4, "the header and 3 exercises");
  assert.match(b.sheet[0], /المُدَّة: 45 دَقيقَة/);
  assert.match(b.sheet[0], /<b>10<\/b>/);
  assert.match(b.sheet[1], /التَّمْرين 1/);
  assert.match(b.sheet[3], /التَّمْرين 3/);
  const keys = b.adult.join("");
  assert.match(keys, /سُلَّمُ التَّنْقيطِ/);
  assert.ok(b.adult.length >= 5, "guide, title, 3 keys");
  const fr = S.papers.exam(Object.assign({}, P, { lang: "fr", dir: "ltr", minutes: 30 }), {});
  assert.match(fr.sheet[0], /Durée : 30 minutes/);
});

test("papers.exam: every lesson text escaped; an item that cannot be drawn is listed, not printed", () => {
  const L = lesson([{ id: "a1", skill: "S1", type: "truefalse", true: [EVIL], false: ["خَطَأ"] }], { title: EVIL });
  const b = S.papers.exam({ lang: "ar", dir: "rtl", subject: EVIL, title: EVIL, level: EVIL, minutes: 45, total: 10, lessons: [L],
    exercises: [{ lesson: 0, item: L.items[0], seed: "e" }, { lesson: null, item: { id: "q", skill: "S1", type: "quran", surah: 2 }, seed: "e" }] }, {});
  const all = b.sheet.join("") + b.adult.join("");
  assert.ok(!/<img/i.test(all) && /&lt;img/.test(all));
  assert.equal(b.problems.length, 1);
  assert.match(b.problems[0].error, /not in the kit's verified text/);
});

test("papers.writing: the sheet of trace_write and quran (write) items with the paper shell", () => {
  const L = lesson([{ id: "w1", skill: "S1", type: "trace_write", text: "الزَّمَنُ هُوَ الوَقْتُ." },
    { id: "q1", skill: "S1", type: "quran", surah: 108, task: "write" }]);
  const b = S.papers.writing({ lesson: L, seed: "w" }, {});
  assert.equal(b.sheet.length, 3);
  assert.match(b.sheet.join(""), /tw-trace/);
  assert.match(b.sheet.join(""), /qr-trace/);
});

test("papers.subject: one block, a colour box per lesson with its skills; texts escaped", () => {
  const A = lesson([{ id: "f1", skill: "S1", type: "fact", front: "الحَدَث", back: "كُلُّ ما وَقَعَ" },
    { id: "s1", skill: "S1", type: "sequence", items: ["الماضي", "الحاضِر", "المُسْتَقْبَل"] }]);
  const B = lesson([{ id: "f1", skill: "S1", type: "fact", front: EVIL, back: "مَعْنى" }], { title: EVIL });
  const html = S.papers.subject({ lang: "ar", dir: "rtl", subject: "التاريخ", lessons: [A, B] }, {});
  assert.equal(html.length, 1);
  assert.equal((html[0].match(/class="ss-box"/g) || []).length, 2);
  assert.match(html[0], /ss-facts/);
  assert.ok(!/<img/i.test(html[0]) && /&lt;img/.test(html[0]));
});
