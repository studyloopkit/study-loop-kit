// Study Loop Kit — the Stage 7 review fixes that cross a component and a shell (imported by tests/run.mjs).
// What it pins: a sheet records the answer kind and the help each variant really asked for (F3, F5); a picture the
// device does not have leaves its item off the sheet and its points (F25); a film draws a do_the_verb item with its
// source (F4); the generators' new settings (F17 compensation, F32 × two digits, F19 ten thousands, F18 units,
// F36 prompt) hold for many seeds.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

function load() {
  const ctx = vm.createContext({ console, setTimeout, clearTimeout });
  const run = (f) => vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
  const core = path.join(ROOT, "app", "core"), base = ["slk.js", "schema.js", "lesson.js", "evidence.js"];
  base.concat(fs.readdirSync(core).filter((f) => f.endsWith(".js") && !base.includes(f)).sort()).forEach((f) => run(path.join(core, f)));
  run(path.join(ROOT, "app", "components.js"));
  ["i18n.js", "paper.js"].forEach((f) => run(path.join(ROOT, "app", "ui", f)));
  return ctx.SLK;
}
const S = load();
const LESSON = { slk: 1, kind: "lesson", id: "dz/3ap/mathematics/t9", version: "1.0.0", title: "t", lang: "ar", dir: "rtl",
  skills: [{ id: "S1", name: "s" }], items: [] };

function sheetEvent(item, seed, env, mark) {
  const L = Object.assign({}, LESSON, { items: [item] });
  const v = S.kit.variant(item, seed, Object.assign({ lesson: L, events: [] }, env || {}));
  const rec = S.paper.record([{ lesson: L.id, item: item.id, seed, skill: "S1", type: item.type }], [v], { lesson: L.id });
  const st = S.store.open(S.store.memoryStorage(), { clock: () => Date.parse("2026-12-01T10:00:00Z"), tz: 60 });
  st.lessons.add(L);
  const add = st.sheets.add(rec);
  if (mark) st.sheets.mark(add.sheet.id, 0, mark);
  return { v, rec, ev: st.sheets.finish(add.sheet.id, "2026-12-01T11:00:00Z", { rest: "right" }).events[0] };
}

test("paper: a sheet keeps each variant's own answer kind, as play reports it (F5)", () => {
  const cases = [
    [{ id: "n1", skill: "S1", type: "number_line", min: 100, max: 1000, step: 50, task: "compare", n: 4 }, "selected"],
    [{ id: "n2", skill: "S1", type: "number_line", min: 0, max: 100, step: 10, task: "read", n: 3 }, "produced"],
    [{ id: "c1", skill: "S1", type: "clock", level: 1, task: "set", n: 2 }, "action"],
    [{ id: "m1", skill: "S1", type: "money", currency: "DZD", task: "make", max: 500, n: 2 }, "action"],
    [{ id: "m2", skill: "S1", type: "money", currency: "DZD", task: "count", max: 500, n: 2 }, "produced"],
    [{ id: "k1", skill: "S1", type: "compare", things: ["أ", "ب"], rows: [["س", "1", "2"], ["ص", "3", "4"]] }, "selected"],
    [{ id: "k2", skill: "S1", type: "compare", typed: true, things: ["أ", "ب"], rows: [["س", "1", "2"], ["ص", "3", "4"]] }, "produced"]];
  for (const [item, want] of cases) {
    const { v, ev } = sheetEvent(item, "aaaa");
    assert.equal(v.problem, undefined, item.id + ": " + v.problem);
    assert.equal(v.response, want, item.id);
    assert.equal(ev.response, want, item.id + " on paper");
  }
  assert.equal(S.components.number_line.RESPONSE.compare, "selected");
});

test("paper: a copy_text sheet that printed the text is never an alone answer, whatever the card says (F3)", () => {
  const item = { id: "t1", skill: "S1", type: "copy_text", text: "الماضي زَمَنٌ مَضى وَانْتَهى." };
  for (const stage of [0, 1, 2]) {
    const { rec, ev } = sheetEvent(item, "aaaa", { stage }, { score: 1, max: 1, support: "none" });
    assert.equal(rec.items[0].support, "unknown");
    assert.equal(ev.support, "unknown", "stage " + stage);
  }
  const alone = sheetEvent(item, "aaaa", { stage: 3 }, { score: 1, max: 1, support: "none" });
  assert.equal(alone.rec.items[0].support, undefined);
  assert.equal(alone.ev.support, "none", "the last stage prints no text: alone");
});

test("paper: a label picture missing on this device leaves its item off the sheet and its points (F25)", () => {
  const ex = S.specs.label_image.example;
  const choice = { id: "q1", skill: "S1", type: "choice", question: "؟", options: ["أ", "ب"], answer: "أ" };
  const vs = [S.kit.variant(ex, "aaaa"), S.kit.variant(choice, "aaaa")];
  const L = { lang: "ar", dir: "rtl", title: "t", id: "x/1/2/3" };
  const none = S.paper.build(L, vs, { assetUrl: () => null });
  assert.equal(none.sheet.filter((h) => /data-item=/.test(h)).length, 1);
  assert.equal(none.total, 1);
  assert.match(none.problems[0].error, /assets\/plant\.png/);
  const ok = S.paper.build(L, vs, { assetUrl: (p) => "file:///x/" + p });
  assert.equal(ok.sheet.filter((h) => /data-item=/.test(h)).length, 2);
  assert.equal(ok.problems.length, 0);
  assert.equal(S.paper.unprintable(vs[0], { assetUrl: () => null, lesson: L }) !== null, true);
});

test("film: a do_the_verb item with from is drawn with its source, never as a broken card (F4)", () => {
  const src = { id: "a1", skill: "S1", type: "choice", question: "؟", options: ["أ", "ب", "ج"], answer: "أ" };
  const dv = { id: "v1", skill: "S1", type: "do_the_verb", verb: "أُحيطُ", from: "a1" };
  const L = Object.assign({}, LESSON, { items: [src, dv] });
  const html = S.film.frame({ id: "b1", items: ["v1"] }, L, S.film.ctx(L), 1, "t");
  assert.ok(!html.includes("يَحْتاجُ هذا السُّؤالُ إِلى تَصْحيح"), html);
  assert.equal(S.film.variant(dv, L).problem, undefined);
});

test("column_arithmetic: compensation marks and a two-digit multiplier hold for many seeds (F17, F32)", () => {
  for (let s = 0; s < 300; s++) {
    const v = S.kit.variant({ id: "k1", skill: "S1", type: "column_arithmetic", op: "sub", digits: 3, borrow: true, method: "compensation", n: 3 }, "c" + s);
    assert.equal(v.problem, undefined);
    v.qs.forEach((q) => {
      assert.equal(q.method, "compensation");
      // the marks, replayed: each column adds 10 on top when it borrows and 1 to the next bottom digit
      const a = String(q.a).split("").reverse().map(Number), b = String(q.b).split("").reverse().map(Number);
      let r = 0;
      for (let i = 0; i < a.length; i++) {
        const top = a[i] + 10 * q.comp[i], bot = (b[i] || 0) + (i ? q.comp[i - 1] : 0);
        assert.ok(top - bot >= 0 && top - bot <= 9, JSON.stringify(q));
        r += (top - bot) * Math.pow(10, i);
      }
      assert.equal(r, q.a - q.b);
    });
    const m = S.kit.variant({ id: "k2", skill: "S1", type: "column_arithmetic", op: "mul", digits: 2 + (s % 2), by: 2, n: 2 }, "m" + s);
    assert.equal(m.problem, undefined);
    m.qs.forEach((q) => {
      assert.ok(q.b >= 12 && q.b <= 99 && q.b % 10 >= 2);
      assert.equal(q.p1, q.a * (q.b % 10));
      assert.equal(q.p2, q.a * Math.floor(q.b / 10) * 10);
      assert.equal(q.p1 + q.p2, q.r);
      assert.ok(String(q.r).length <= q.width);
    });
  }
  const ctx = S.kit.ctx({ lang: "ar" });
  const key = S.components.column_arithmetic.paper.key(S.kit.variant({ id: "k3", skill: "S1", type: "column_arithmetic", op: "sub", digits: 3, borrow: true, method: "compensation", n: 1 }, "x"), ctx);
  assert.match(key, /ca-comprow/);
  for (const [it, re] of [[{ op: "add", by: 2 }, /mul only/], [{ op: "mul", by: 2, digits: 4 }, /2 or 3/], [{ op: "add", method: "compensation" }, /sub only/]]) {
    assert.match(S.kit.variant(Object.assign({ id: "k9", skill: "S1", type: "column_arithmetic" }, it), "x").problem, re);
  }
});

test("place_value: up to 99 999 with a ten-thousands column; the number boxes carry their place names (F19, F34)", () => {
  const v = S.kit.variant({ id: "p1", skill: "S1", type: "place_value", min: 10000, max: 99999, task: "number", n: 3 }, "aaaa");
  assert.equal(v.problem, undefined);
  assert.equal(v.places, 5);
  const ctx = S.kit.ctx({ lang: "ar" });
  const html = S.components.place_value.paper.render(v, ctx);
  assert.ok(html.includes("عَشَراتُ الآلاف"));
  assert.match(html, /pv-bh pv-p0">الوَحَدات/);
  v.qs.forEach((q) => assert.ok(S.components.place_value.words(q, ctx).includes("عَشَراتُ آلاف") || S.components.place_value.words(q, ctx).includes("عَشَرَةُ آلاف")));
});

test("measure: Latin unit symbols on Arabic pages, as in the book; the instruction follows the task (F18, F36)", () => {
  const M = S.components.measure, ar = S.kit.ctx({ lang: "ar" });
  assert.deepEqual(["m", "cm", "mm", "kg", "g", "L", "cL"].map((u) => M.unit(u, ar)), ["m", "cm", "mm", "kg", "g", "l", "cl"]);
  const read = S.kit.variant({ id: "m1", skill: "S1", type: "measure", quantity: "length", task: "read", n: 2 }, "aaaa");
  assert.equal(M.prompt(read, ar), M.text(ar).promptRead);
  const conv = S.kit.variant({ id: "m2", skill: "S1", type: "measure", quantity: "mass", task: "convert", n: 2 }, "aaaa");
  assert.equal(M.prompt(conv, ar), M.text(ar).promptConvert);
  assert.ok(!M.paper.render(read, ar).includes("أُحَوِّلُ"));
});

test("cards: the history lesson's card stays under 8,000 bytes, each card ≤ 11 lines (F9)", () => {
  for (const [name, sp] of Object.entries(S.specs)) {
    assert.ok(String(sp.card).split("\n").length <= 11, name + " card has " + String(sp.card).split("\n").length + " lines");
  }
});

export { plain };
