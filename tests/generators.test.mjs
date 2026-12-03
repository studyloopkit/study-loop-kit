// Study Loop Kit — the generator components (column_arithmetic, place_value, number_line, times_table, clock, money,
// measure). Imported by tests/run.mjs. A generator's item holds only settings; sample.js draws the numbers and
// paper.key prints the answers. These tests never trust the variant's own answer fields:
//   property tests — for 1,000 seeds per setting, the question is read back from the printed SHEET (paper.render:
//     the digits in the columns, the blocks drawn, the hands of the clock, the coins, the pencil on the ruler…), the
//     answer is computed here by a separate method, and it must equal what the printed KEY (paper.key) shows; the
//     settings (digits, carry/borrow, ranges, levels, currency) must hold too;
//   play tests — each play.mount in a tiny DOM stub: typing the right answers reports right, a wrong one wrong.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const GEN = ["column_arithmetic", "place_value", "number_line", "times_table", "clock", "money", "measure"];
const SEEDS = 1000;

function currencies() {
  const dir = path.join(ROOT, "curricula"), out = {};
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
    const p = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
    if (p.currency && /^[A-Z]{3}$/.test(p.currency.code || "") && !(p.currency.code in out)) out[p.currency.code] = p.currency;
  }
  return out;
}
const CUR = currencies();

function load() {
  const ctx = vm.createContext({ console, setInterval, clearInterval });
  const run = (f) => vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
  const base = ["slk.js", "schema.js", "lesson.js", "evidence.js"];
  const core = path.join(ROOT, "app", "core");
  base.concat(fs.readdirSync(core).filter((f) => f.endsWith(".js") && !base.includes(f)).sort()).forEach((f) => run(path.join(core, f)));
  ctx.__cur = CUR;
  vm.runInContext("SLK.components = SLK.components || {}; SLK.specs = SLK.specs || {}; SLK.currencies = __cur;", ctx);
  for (const name of GEN) {
    const dir = path.join(ROOT, "components", name);
    ctx.__spec = JSON.parse(fs.readFileSync(path.join(dir, "component.json"), "utf8"));
    vm.runInContext(`SLK.specs[${JSON.stringify(name)}] = __spec;`, ctx);
    ["sample.js", "paper.js", "play.js"].forEach((f) => run(path.join(dir, f)));
  }
  run(path.join(ROOT, "app", "ui", "i18n.js"));
  return ctx.SLK;
}
const S = load();
const CTX = (lang = "fr") => S.kit.ctx({ lang, dir: lang === "ar" ? "rtl" : "ltr", digits: "western" });
const item = (type, o) => Object.assign({ id: "p1", skill: "S1", type }, o);
const each = (it, fn, n = SEEDS) => { for (let i = 0; i < n; i++) { const seed = i.toString(36).padStart(4, "0"); fn(S.kit.variant(it, seed), seed); } };
const cells = (html, cls) => [...html.matchAll(new RegExp(`<td class="${cls}">([^<]*)</td>`, "g"))].map((m) => m[1]);
const blocks = (html, cls) => html.split(`<div class="${cls}">`).slice(1);
const tag = (s) => s.replace(/<[^>]*>/g, "");

// ------------------------------------------------------------------ independent arithmetic (digit by digit, as written)

function colAdd(a, b) { // the written method on digit strings: [result, did a column carry]
  const x = String(a).split("").reverse(), y = String(b).split("").reverse(); let c = 0, out = "", any = false;
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const s = (+x[i] || 0) + (+y[i] || 0) + c; out = (s % 10) + out; c = s > 9 ? 1 : 0; any = any || c > 0; }
  return [Number((c ? "1" : "") + out), any];
}
function colSub(a, b) {
  const x = String(a).split("").reverse(), y = String(b).split("").reverse(); let br = 0, out = "", any = false;
  for (let i = 0; i < x.length; i++) { let d = +x[i] - br - (+y[i] || 0); br = d < 0 ? 1 : 0; if (d < 0) d += 10; any = any || br > 0; out = d + out; }
  return [Number(out), any];
}
function colMul(a, m) { // carry counted from every column but the leftmost
  const x = String(a).split("").reverse(); let c = 0, any = false, total = 0;
  x.forEach((d, i) => { const p = +d * m + c; c = Math.floor(p / 10); if (i < x.length - 1 && c > 0) any = true; total += (i < x.length - 1 ? p % 10 : p) * 10 ** i; });
  return [total, any];
}

// ------------------------------------------------------------------ property tests

test(`column_arithmetic: ${SEEDS} seeds per setting; the key equals the written method on the printed numbers`, () => {
  const settings = [];
  for (const d of [1, 2, 3, 4]) for (const carry of [true, false, "any"]) settings.push({ op: "add", digits: d, carry, n: 4 });
  for (const d of [2, 3, 4]) for (const borrow of [true, false]) settings.push({ op: "sub", digits: d, borrow, n: 4 });
  for (const d of [2, 3]) for (const carry of [true, false]) settings.push({ op: "mul", digits: d, carry, n: 3 });
  for (const d of [1, 2, 3]) for (const remainder of [true, false]) settings.push({ op: "div", digits: d, remainder, n: 3 });
  const C = S.components.column_arithmetic;
  for (const s of settings) {
    if (s.op === "div" && s.digits === 1 && s.remainder) continue; // refused, checked below
    each(item("column_arithmetic", s), (v, seed) => {
      assert.equal(v.problem, undefined, JSON.stringify(s) + " " + seed);
      const paper = C.paper.render(v, CTX()), key = C.paper.key(v, CTX());
      const P = blocks(paper, "ca-cell"), Kb = blocks(key, "ca-cell");
      assert.equal(P.length, v.n);
      const seen = new Set();
      P.forEach((p, i) => {
        if (s.op === "div") {
          const a = +cells(p, "ca-dd")[0], b = +cells(p, "ca-dv")[0];
          const q = +cells(Kb[i], "ca-box").join(""), r = s.remainder ? +tag(Kb[i].split("ca-rem")[1].split("</p>")[0]).replace(/\D/g, "") : 0;
          assert.equal(String(a).length, s.digits);
          assert.ok(b >= 2 && b <= 9 && q >= 2, `${a} ÷ ${b}`);
          assert.equal(b * q + r, a, `${a} ÷ ${b} = ${q} r ${r}`);
          assert.ok(r < b && (s.remainder ? r > 0 : r === 0));
          seen.add(a + "/" + b);
          return;
        }
        const rows = p.split("<tr>").slice(1).map((row) => cells(row, "ca-d").join(""));
        const a = +rows[0], b = +rows[1], got = +cells(Kb[i].split('class="ca-line"')[1], "ca-box").join("");
        assert.equal(String(a).length, s.digits, "the first number has `digits` digits");
        const [want, carried] = s.op === "add" ? colAdd(a, b) : s.op === "sub" ? colSub(a, b) : colMul(a, b);
        assert.equal(got, want, `${a} ${s.op} ${b}: key ${got}, written method ${want} (seed ${seed})`);
        if (s.op === "mul") assert.ok(b >= 2 && b <= 9); else assert.ok([s.digits, s.digits - 1].includes(String(b).length));
        if (s.op === "sub") assert.ok(b < a);
        const wish = s.op === "sub" ? s.borrow : s.carry;
        if (wish !== "any") assert.equal(carried, wish, `${a} ${s.op} ${b}: carry/borrow should be ${wish}`);
        assert.equal(want, s.op === "add" ? a + b : s.op === "sub" ? a - b : a * b);
        seen.add(a + "," + b);
      });
      assert.equal(seen.size, P.length, "no sum twice on a sheet");
    });
  }
  for (const s of [{ op: "sub", digits: 1, borrow: true }, { op: "mul", digits: 1, carry: true }, { op: "div", digits: 1, remainder: true }]) {
    const v = S.kit.variant(item("column_arithmetic", s), "0000");
    assert.ok(v.problem, JSON.stringify(s) + " is refused with a reason");
  }
});

test(`place_value: ${SEEDS} seeds per setting; the key equals the drawn blocks, the number or the words`, () => {
  const C = S.components.place_value;
  const PL = { unités: 0, unité: 0, dizaines: 1, dizaine: 1, centaines: 2, centaine: 2, milliers: 3, millier: 3 };
  for (const s of [{ min: 0, max: 99, task: "mix", n: 4 }, { min: 100, max: 999, task: "blocks", n: 3 },
    { min: 10, max: 999, task: "number", n: 3 }, { min: 1000, max: 9999, task: "mix", n: 4 }, { min: 0, max: 20, task: "table", n: 8 }]) {
    each(item("place_value", s), (v, seed) => {
      assert.equal(v.problem, undefined);
      const P = blocks(C.paper.render(v, CTX()), "pv-q"), Kb = blocks(C.paper.key(v, CTX()), "pv-q");
      const xs = new Set();
      P.forEach((p, i) => {
        let x;
        if (p.includes("pv-blocks")) {
          x = 100 * (p.match(/class="pv-h"/g) || []).length + 10 * (p.match(/class="pv-t"/g) || []).length + (p.match(/class="pv-u"/g) || []).length;
        } else if (p.includes("pv-words")) {
          x = 0;
          for (const m of tag(p.split("pv-words")[1]).matchAll(/(\d+) (\p{L}+)/gu)) x += +m[1] * 10 ** PL[m[2]];
          const order = [...tag(p.split("pv-words")[1]).matchAll(/\d+ (\p{L}+)/gu)].map((m) => PL[m[1]]);
          assert.deepEqual(order, order.slice().sort((a, b) => a - b), "the words name units first, then tens, hundreds");
        } else x = +tag(p.split('class="pv-x"')[1].split("</span>")[0]).replace(/\D/g, "");
        const key = p.includes("pv-words") ? [...Kb[i].matchAll(/<span class="pv-box">([^<]*)<\/span>/g)].map((m) => m[1]).join("")
          : cells(Kb[i].replace(/<td>/g, '<td class="k">'), "k").join("");
        assert.equal(+key, x, `seed ${seed}: key ${key} for ${x}`);
        assert.ok(x >= s.min && x <= s.max);
        xs.add(x);
      });
      assert.equal(xs.size, P.length, "different numbers");
    });
  }
});

test(`number_line: ${SEEDS} seeds per setting; read and place answers equal the tick positions, compare signs the order`, () => {
  const C = S.components.number_line;
  for (const s of [{ min: 0, max: 100, step: 10 }, { min: 300, max: 400, step: 10 }, { min: 0, max: 1000, step: 100 },
    { min: 0, max: 20, step: 1 }, { min: 500, max: 1700, step: 200 }]) {
    for (const task of ["read", "place", "compare", "add", "sub"]) {
      each(item("number_line", Object.assign({ task, n: 4 }, s)), (v, seed) => {
        assert.equal(v.problem, undefined);
        const paper = C.paper.render(v, CTX()), key = C.paper.key(v, CTX());
        const labels = [...paper.matchAll(/<text x="([\d.]+)"[^>]*fill="#2b2620">(\d+)<\/text>/g)].map((m) => [+m[1], +m[2]]);
        const at = (x) => labels[0][1] + (x - labels[0][0]) * (labels[labels.length - 1][1] - labels[0][1]) / (labels[labels.length - 1][0] - labels[0][0]);
        if (task === "compare") {
          for (const m of key.matchAll(/<span class="nl-pair" dir="ltr">(\d+) <span class="nl-sign">([<>=]|&lt;|&gt;)<\/span> (\d+)<\/span>/g)) {
            const a = +m[1], b = +m[3], sign = m[2].replace("&lt;", "<").replace("&gt;", ">");
            assert.equal(sign, a < b ? "<" : a > b ? ">" : "=");
            assert.ok(a >= s.min && a <= s.max && b >= s.min && b <= s.max);
          }
          return;
        }
        assert.equal(labels[0][1], s.min, "the left end is min");
        assert.equal(labels[labels.length - 1][1], s.max, "the right end is max");
        const marks = (html) => [...html.matchAll(/<path d="M([\d.]+) 60[^"]*"><\/path><text[^>]*>(\d+)<\/text>/g)].map((m) => [+m[1], +m[2]]);
        if (task === "add" || task === "sub") {
          const sums = [...key.matchAll(/<b>(\d+)\.<\/b> <span dir="ltr">(\d+) ([+−]) (\d+) = <span class="nl-dots">(\d+)<\/span>/g)];
          const arrows = marks(key);
          assert.equal(sums.length, v.qs.length);
          sums.forEach((m) => {
            const from = +m[2], d = +m[4], got = +m[5], want = m[3] === "+" ? from + d : from - d;
            assert.equal(m[3], task === "add" ? "+" : "−");
            assert.equal(got, want, `seed ${seed}: ${m[0]}`);
            assert.ok(want >= s.min && want <= s.max && d > 0 && (from - s.min) % s.step === 0);
            assert.equal(Math.round(at(arrows.find((a) => a[1] === +m[1])[0])), want, "the key's arrow is on the result");
          });
          return;
        }
        if (task === "read") {
          const arrows = marks(paper), answers = [...key.matchAll(/<b>(\d+)<\/b> = <span class="nl-dots" dir="ltr">(\d+)<\/span>/g)].map((m) => [+m[1], +m[2]]);
          assert.equal(arrows.length, answers.length);
          arrows.forEach(([x, n]) => {
            const want = Math.round(at(x));
            assert.equal(answers.find((a) => a[0] === n)[1], want, `seed ${seed}: arrow ${n}`);
            assert.ok(!labels.some((l) => l[1] === want), "an arrow is never on a printed number");
          });
        } else {
          const asked = tag(paper.split('class="nl-nums" dir="ltr">')[1].split("</p>")[0]).split(" · ").map(Number);
          const placed = marks(key);
          assert.equal(placed.length, asked.length);
          placed.forEach(([x, n]) => assert.equal(Math.round(at(x)), n, `seed ${seed}: ${n} is drawn at its tick`));
          assert.deepEqual(placed.map((p) => p[1]).sort((a, b) => a - b), asked.slice().sort((a, b) => a - b));
        }
      });
    }
  }
  assert.ok(S.kit.variant(item("number_line", { min: 0, max: 100, step: 30 }), "0000").problem);
  assert.ok(S.kit.variant(item("number_line", { min: 0, max: 100, step: 1 }), "0000").problem, "more than 20 steps");
});

test(`times_table: ${SEEDS} seeds per setting; every printed product is the product of its factors`, () => {
  const C = S.components.times_table;
  for (const s of [{ tables: [2, 3, 4, 5], task: "sprint", n: 10 }, { tables: [6, 7, 8, 9], task: "sprint", missing: "any", n: 20 },
    { tables: [9, 6], task: "grid", upto: 10, n: 8 }, { tables: [1, 2, 3, 4, 5, 10], task: "grid", upto: 6, n: 12 }]) {
    each(item("times_table", s), (v, seed) => {
      assert.equal(v.problem, undefined);
      const key = C.paper.key(v, CTX()), paper = C.paper.render(v, CTX());
      if (s.task === "grid") {
        const rows = key.split("<tr>").slice(1).map((r) => [...r.matchAll(/<t[hd][^>]*>([^<]*)<\/t[hd]>/g)].map((m) => m[1]));
        const head = rows[0].slice(1).map(Number);
        assert.deepEqual(head, s.tables.slice().sort((a, b) => a - b));
        rows.slice(1).forEach((r) => r.slice(1).forEach((c, j) => assert.equal(+c, +r[0] * head[j], `seed ${seed}`)));
        assert.equal((paper.match(/class="tt-hole"><\/td>/g) || []).length, v.qs.length, "the asked boxes are empty on the sheet");
        return;
      }
      const facts = [...key.matchAll(/<span class="tt-fact">(\d+) × (?:<span class="tt-blank">)?(\d+)(?:<\/span>)? = (?:<span class="tt-blank">)?(\d+)/g)];
      assert.equal(facts.length, v.qs.length);
      const seen = new Set();
      facts.forEach((m) => {
        const a = +m[1], b = +m[2], p = +m[3];
        assert.equal(p, a * b, `seed ${seed}: ${a} × ${b} = ${p}`);
        assert.ok(s.tables.includes(a) && b >= 1 && b <= (s.upto || 10));
        seen.add(a + "x" + b);
      });
      assert.equal(seen.size, facts.length);
    });
  }
});

test(`clock: ${SEEDS} seeds per level; the hands drawn show the time the key prints`, () => {
  const C = S.components.clock;
  const STEP = { hours: 60, half: 30, quarter: 15, five: 5 };
  const angle = (x, y) => ((Math.atan2(x - 100, 100 - y) * 180 / Math.PI) + 360) % 360;
  const hands = (svg) => {
    const h = svg.match(/class="ck-hour" x1="100" y1="100" x2="([\d.-]+)" y2="([\d.-]+)"/), m = svg.match(/class="ck-min" x1="100" y1="100" x2="([\d.-]+)" y2="([\d.-]+)"/);
    if (!h) return null;
    const mm = Math.round(angle(+m[1], +m[2]) / 6) % 60, ha = angle(+h[1], +h[2]);
    const hh = Math.floor(((ha - mm * 0.5) + 360.5) % 360 / 30) || 12;
    assert.ok(Math.abs(((hh % 12) * 30 + mm * 0.5) - ha) < 1.5 || Math.abs(((hh % 12) * 30 + mm * 0.5) - ha - 360) < 1.5, "the short hand follows the minutes");
    return [hh, mm];
  };
  const parse = (txt) => { const m = txt.match(/^(\d+) h(?: (\d+))?$/); return [+m[1], +(m[2] || 0)]; };
  for (const level of Object.keys(STEP)) for (const task of ["read", "set"]) {
    each(item("clock", { level, task, n: 6 }), (v, seed) => {
      const paper = C.paper.render(v, CTX()), key = C.paper.key(v, CTX());
      const P = blocks(paper, "ck-one"), Kb = blocks(key, "ck-one"), seen = new Set();
      P.forEach((p, i) => {
        const shown = task === "read" ? hands(p) : parse(tag(p.split('class="ck-time">')[1].split("</span>")[0]));
        const keyed = task === "read" ? parse(tag(Kb[i].split('class="ck-time">')[1].split("</span>")[0])) : hands(Kb[i]);
        if (task === "set") assert.equal(hands(p), null, "the sheet's dial has no hands to copy");
        assert.deepEqual(keyed, shown, `seed ${seed} ${level} ${task}`);
        assert.equal(shown[1] % STEP[level], 0, "minutes fit the level");
        assert.ok(shown[0] >= 1 && shown[0] <= 12);
        seen.add(shown.join(":"));
      });
      assert.equal(seen.size, P.length);
    });
  }
});

test(`money: ${SEEDS} seeds per setting; counted totals and made amounts use only the profile's coins and notes`, () => {
  const C = S.components.money, cur = CUR.DZD;
  assert.ok(cur, "the dz profile has a currency block");
  const values = (html) => [...html.matchAll(/class="mo-piece mo-(coin|note)"[^>]*aria-label="(\d+) DA"/g)].map((m) => [m[1], +m[2]]);
  function fewest(total, bank) { // breadth-first search: the fewest pieces (a separate method from sample.js)
    const dist = new Map([[0, 0]]), queue = [0];
    while (queue.length) { const x = queue.shift(); if (x === total) return dist.get(x); for (const b of bank) { const y = x + b; if (y <= total && !dist.has(y)) { dist.set(y, dist.get(x) + 1); queue.push(y); } } }
    return null;
  }
  for (const s of [{ task: "count", max: 300, notes: false, n: 6 }, { task: "count", max: 5000, n: 6 }, { task: "make", max: 500, n: 4 }, { task: "make", max: 4000, n: 4 }]) {
    each(item("money", Object.assign({ currency: "DZD" }, s)), (v, seed) => {
      assert.equal(v.problem, undefined);
      const paper = C.paper.render(v, CTX()), key = C.paper.key(v, CTX());
      const allowed = (kind, x) => (kind === "coin" ? cur.coins : cur.notes).includes(x) && (kind === "coin" || s.notes !== false);
      if (s.task === "count") {
        const P = blocks(paper, "mo-one"), Kb = blocks(key, "mo-one"), totals = new Set();
        P.forEach((p, i) => {
          const pieces = values(p);
          pieces.forEach(([k, x]) => assert.ok(allowed(k, x), `${k} ${x} is not in the profile`));
          const sum = pieces.reduce((t, [, x]) => t + x, 0);
          assert.equal(+tag(Kb[i].split('class="mo-dots">')[1].split("</span>")[0]), sum, `seed ${seed}`);
          assert.ok(sum <= s.max && pieces.length >= 2);
          totals.add(sum);
        });
        assert.equal(totals.size, P.length);
        return;
      }
      // every amount has its own row of the currency's pieces to circle (Stage 7 review F24)
      const rows = blocks(paper, "mo-one");
      rows.forEach((r) => assert.ok(r.includes('class="mo-bank"'), "a row of pieces under each amount"));
      const bank = values(rows[0]);
      bank.forEach(([k, x]) => assert.ok(allowed(k, x)));
      const amounts = [...paper.matchAll(/class="mo-amt"><b>\d+\.<\/b> (\d+) DA</g)].map((m) => +m[1]);
      const ways = [...key.matchAll(/class="mo-way" dir="ltr">([^<]+)</g)].map((m) => m[1]);
      assert.equal(ways.length, amounts.length);
      ways.forEach((w, i) => {
        const [lhs, rhs] = w.split(" = "), parts = lhs.split(" + ").map(Number);
        assert.equal(+rhs, amounts[i]);
        assert.equal(parts.reduce((a, b) => a + b, 0), amounts[i], `seed ${seed}: ${w}`);
        parts.forEach((x) => assert.ok(bank.some((b) => b[1] === x)));
        assert.equal(parts.length, fewest(amounts[i], [...new Set(bank.map((b) => b[1]))]), "the key uses the fewest pieces");
      });
    });
  }
  assert.match(S.kit.variant(item("money", { currency: "XYZ" }), "0000").problem, /DZD/);
});

test(`measure: ${SEEDS} seeds per setting; readings come from the drawing, conversions from the unit factors`, () => {
  const C = S.components.measure;
  const F = { m: 1000, cm: 10, mm: 1, kg: 1000, g: 1, L: 100, cL: 1 }; // to mm, g, cL
  const read = (p) => {
    let m = p.match(/<path d="M20 14 H[\d.]+ L([\d.]+) 25/);
    if (m) return [(+m[1] - 20) / 6, "mm"];
    m = p.match(/<line x1="120" y1="124" x2="([\d.-]+)" y2="([\d.-]+)"/);
    if (m) { const a = ((Math.atan2(+m[1] - 120, 124 - +m[2]) * 180 / Math.PI) + 135 + 360) % 360; return [Math.round(a / 0.27), "g"]; }
    m = p.match(/<rect x="50" y="([\d.]+)" width="100" height="([\d.]+)" fill="#9fd3ec"/);
    return [Math.round(+m[2] / 2), "cL"];
  };
  for (const quantity of ["length", "mass", "capacity"]) for (const level of [1, 2]) for (const task of ["read", "convert"]) {
    each(item("measure", { quantity, level, task, n: 4 }), (v, seed) => {
      const P = blocks(C.paper.render(v, CTX()), "ms-one").map((x) => x.split('<div class="ms-one')[0]);
      const Kb = blocks(C.paper.key(v, CTX()), "ms-one");
      const keyed = (i) => [...Kb[i].split('class="ms-line">')[1].split(" = ").pop().matchAll(/<span class="ms-dots">(\d+)<\/span> (\w+)/g)].map((m) => [+m[1], m[2]]);
      const base = (pairs) => pairs.reduce((t, [x, u]) => t + x * F[u], 0);
      P.forEach((p, i) => {
        const k = keyed(i);
        if (task === "read") {
          const [x, unit] = read(p);
          assert.equal(base(k), x * F[unit], `seed ${seed}: the drawing shows ${x} ${unit}, the key ${JSON.stringify(k)}`);
          if (level === 1) assert.ok(k.length === 1 && (unit !== "mm" || x % 10 === 0));
          return;
        }
        const given = [...tag(p.split('class="ms-line">')[1].split(" = ")[0]).replace(/^\d+\. /, "").matchAll(/(\d+) (\w+)/g)].map((m) => [+m[1], m[2]]);
        assert.equal(base(k), base(given), `seed ${seed}: ${JSON.stringify(given)} = ${JSON.stringify(k)}`);
        if (k.length === 2) assert.ok(k[1][0] * F[k[1][1]] < F[k[0][1]], "the smaller unit stays below one larger unit");
        assert.equal(given.length + k.length, level === 1 ? 2 : 3);
      });
    });
  }
});

// ------------------------------------------------------------------ play: a tiny DOM stub

class El {
  constructor(tag, doc) {
    this.tagName = String(tag).toUpperCase(); this.ownerDocument = doc; this.children = []; this.attrs = {}; this.listeners = {};
    this._text = ""; this.hidden = false; this.disabled = false; this.readOnly = false; this.className = ""; this.value = ""; this.parentNode = null;
    const self = this;
    this.classList = {
      add: (...c) => c.forEach((x) => { if (!self.classList.contains(x)) self.className = (self.className + " " + x).trim(); }),
      remove: (...c) => { self.className = self.className.split(/\s+/).filter((x) => !c.includes(x)).join(" "); },
      toggle: (c, on) => { const has = self.classList.contains(c); if (on === undefined ? !has : on) self.classList.add(c); else self.classList.remove(c); },
      contains: (c) => self.className.split(/\s+/).includes(c)
    };
  }
  get firstChild() { return this.children[0] || null; }
  appendChild(c) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; this.children.push(c); return c; }
  insertBefore(c, ref) { if (c.parentNode) c.parentNode.removeChild(c); c.parentNode = this; const i = ref ? this.children.indexOf(ref) : -1; this.children.splice(i < 0 ? this.children.length : i, 0, c); return c; }
  removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; return c; }
  set textContent(v) { this.children = []; this._text = String(v); }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(""); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  fire(t, e) { (this.listeners[t] || []).forEach((f) => f(Object.assign({ preventDefault() {}, stopPropagation() {} }, e || {}))); }
  click(e) { if (!this.disabled) this.fire("click", e); }
  focus() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 606, height: 130 }; }
  all(pred) { const out = []; const walk = (n) => n.children.forEach((c) => { if (pred(c)) out.push(c); walk(c); }); walk(this); return out; }
  querySelector(sel) { return this.all((c) => c.tagName === sel.toUpperCase())[0] || null; }
  querySelectorAll(sel) { const tags = sel.split(",").map((x) => x.trim().toUpperCase()); return this.all((c) => tags.includes(c.tagName)); }
  cls(c) { return this.all((n) => n.className.split(/\s+/).includes(c)); }
}
function mount(name, it, seed, lang = "ar") {
  const doc = { createElement: (t) => new El(t, doc), createElementNS: (ns, t) => new El(t, doc), createTextNode: (t) => { const n = new El("#text", doc); n._text = String(t); return n; } };
  doc.activeElement = null;
  const host = new El("main", doc), got = [];
  const v = S.kit.variant(item(name, it), seed);
  const handle = S.components[name].play.mount(host, v, S.kit.ctx({ lang, dir: lang === "ar" ? "rtl" : "ltr", digits: "western" }), (r) => got.push(r));
  return { host, v, got, handle };
}
const typeIn = (inp, text) => { inp.value = text; inp.fire("input"); };
const keypad = (host, prefix) => Object.fromEntries(host.cls(prefix + "-key").map((b) => [b.textContent, b]));

test("column_arithmetic play: digits typed right to left (units first) give the right answer; one wrong digit is wrong", () => {
  for (const [s, wrong] of [[{ op: "add", digits: 3, carry: true, n: 2 }, false], [{ op: "sub", digits: 3, borrow: true, n: 2 }, true],
    [{ op: "mul", digits: 2, n: 2 }, false], [{ op: "div", digits: 3, remainder: true, n: 2 }, false]]) {
    const { host, v, got } = mount("column_arithmetic", s, "k7f2");
    const pad = keypad(host, "ca"), tabs = host.cls("ca-tab");
    v.qs.forEach((q, k) => {
      tabs[k].click();
      if (q.op === "div") {
        String(q.q).split("").forEach((d) => pad[d].click()); // the quotient is written left to right
        if (String(q.q).length < q.width) pad["⌫"].click(), pad["⌫"].click(), host.cls("ca-cellbtn")[0].click(), String(q.q).split("").forEach((d) => pad[d].click());
        pad[String(q.rem)].click();
      } else {
        let r = String(q.r).split("").reverse();
        if (wrong && k === 1) r[0] = String((+r[0] + 1) % 10);
        r.forEach((d) => pad[d].click()); // units first: the box moves left after each digit
      }
    });
    const check = host.cls("ca-check")[0];
    assert.equal(check.disabled, false, JSON.stringify(s));
    check.click();
    assert.equal(got.length, 1);
    assert.equal(got[0].response, "produced");
    assert.equal(got[0].max, v.qs.length);
    assert.equal(got[0].score, wrong ? 1 : 2, JSON.stringify([s, got[0].detail]));
    check.click();
    assert.equal(got.length, 1, "reports once");
  }
});

test("column_arithmetic play: a carry box takes a digit and gives the turn back to its column", () => {
  const { host, v, got } = mount("column_arithmetic", { op: "add", digits: 2, carry: true, n: 1 }, "0000");
  const pad = keypad(host, "ca"), q = v.qs[0], r = String(q.r).split("").reverse();
  pad[r[0]].click();
  host.cls("ca-crbtn")[host.cls("ca-crbtn").length - 1].click(); // the carry over the tens
  pad["1"].click();
  r.slice(1).forEach((d) => pad[d].click());
  host.cls("ca-check")[0].click();
  assert.equal(got[0].score, 1, JSON.stringify(got[0].detail));
});

test("place_value play: the units box comes first; a wrong table is wrong", () => {
  const { host, v, got } = mount("place_value", { min: 100, max: 999, task: "table", n: 2 }, "k7f2");
  const pad = keypad(host, "pv"), tabs = host.cls("pv-tab");
  v.qs.forEach((q, k) => {
    tabs[k].click();
    assert.ok(host.cls("pv-on")[0].className.includes("pv-c0"), "the units box takes the first digit");
    const ds = q.digits.slice(0, 3).map(String);
    if (k === 1) ds.reverse();
    ds.forEach((d) => pad[d].click());
  });
  host.cls("pv-check")[0].click();
  const same = String(v.qs[1].x).split("").reverse().join("") === String(v.qs[1].x);
  assert.equal(got[0].score, same ? 2 : 1);
});

test("several numbers: the main button says which one is on screen and leads to the next, then checks", () => {
  // place_value: the child never meets a grey button with no reason
  let m = mount("place_value", { min: 100, max: 999, task: "table", n: 3 }, "k7f2");
  let pad = keypad(m.host, "pv"), btn = () => m.host.cls("pv-check")[0], step = () => m.host.cls("pv-step")[0].textContent;
  assert.match(step(), /1/);
  assert.equal(btn().disabled, true, "nothing written yet");
  const CHECK = "أَتَحَقَّقُ";
  m.v.qs.forEach((q, k) => {
    assert.match(step(), new RegExp(String(k + 1)));
    q.digits.slice(0, 3).map(String).forEach((d) => pad[d].click());
    assert.equal(btn().disabled, false);
    if (k < 2) assert.notEqual(btn().textContent, CHECK, "the button leads to the next number");
    else assert.equal(btn().textContent, CHECK, "the last number: the button checks");
    btn().click();
  });
  assert.deepEqual([m.got.length, m.got[0].score, m.got[0].max], [1, 3, 3]);

  // column_arithmetic and money (make) follow the same rule
  m = mount("column_arithmetic", { op: "add", digits: 2, carry: false, n: 2 }, "0000");
  pad = keypad(m.host, "ca");
  String(m.v.qs[0].r).split("").reverse().forEach((d) => pad[d].click());
  assert.notEqual(m.host.cls("ca-check")[0].textContent, CHECK);
  m.host.cls("ca-check")[0].click();
  assert.equal(m.got.length, 0, "Next does not check");
  assert.match(m.host.cls("ca-step")[0].textContent, /2/);

  m = mount("money", { task: "make", currency: "DZD", n: 2 }, "0000");
  m.host.cls("mo-bank")[0].children[0].click();
  assert.notEqual(m.host.cls("mo-check")[0].textContent, CHECK);
  m.host.cls("mo-check")[0].click();
  assert.equal(m.got.length, 0, "Next does not check");
  assert.match(m.host.cls("mo-step")[0].textContent, /2/);
});

test("number_line play: read, place (tap the line, then nudge) and compare report their own answer kinds", () => {
  let m = mount("number_line", { min: 0, max: 100, step: 10, task: "read", n: 3 }, "k7f2");
  m.host.all((n) => n.tagName === "INPUT").forEach((inp, i) => typeIn(inp, String(m.v.qs[i].x)));
  m.host.cls("nl-check")[0].click();
  assert.deepEqual([m.got[0].score, m.got[0].max, m.got[0].response], [3, 3, "produced"]);

  m = mount("number_line", { min: 0, max: 100, step: 10, task: "place", n: 2 }, "0000");
  const line = m.host.cls("nl-tap")[0];
  m.v.qs.forEach((q, i) => {
    m.host.cls("nl-chip")[i].click();
    line.click({ clientX: S.components.number_line.X(m.v, q.k === 0 ? 1 : q.k - 1) + 3 }); // one tick to the left …
    m.host.cls("nl-arrow")[q.k === 0 ? 0 : 1].click(); // … then nudged onto its tick
  });
  m.host.cls("nl-check")[0].click();
  assert.deepEqual([m.got[0].score, m.got[0].response], [2, "action"]);

  m = mount("number_line", { min: 300, max: 500, step: 10, task: "add", n: 3 }, "s3ed");
  m.v.qs.forEach((q, i) => { m.host.cls("nl-chip")[i].click(); line.click.call(m.host.cls("nl-tap")[0], { clientX: S.components.number_line.X(m.v, i ? q.k : (q.k + 1) % (m.v.m + 1)) }); });
  m.host.cls("nl-check")[0].click();
  assert.deepEqual([m.got[0].score, m.got[0].max, m.got[0].response], [2, 3, "action"], "the first jump was put one tick off");

  m = mount("number_line", { min: 0, max: 100, step: 10, task: "compare", n: 3 }, "e5c4");
  m.v.qs.forEach((q, i) => m.host.cls("nl-signs")[i].children.find((b) => b.textContent === (i === 0 ? (q.sign === "<" ? ">" : "<") : q.sign)).click());
  m.host.cls("nl-check")[0].click();
  assert.deepEqual([m.got[0].score, m.got[0].response], [2, "selected"]);
});

test("times_table play: sprint and grid; no timer unless asked; with timer the seconds are reported", () => {
  let m = mount("times_table", { tables: [2, 3], task: "sprint", missing: "any", n: 5 }, "k7f2");
  assert.equal(m.host.cls("tt-clock").length, 0, "no stopwatch by default");
  m.host.all((n) => n.tagName === "INPUT").forEach((inp, i) => typeIn(inp, String(S.components.times_table.answer(m.v.qs[i]))));
  m.host.cls("tt-check")[0].click();
  assert.equal(m.got[0].score, 5);
  m = mount("times_table", { tables: [6, 7], task: "grid", upto: 5, n: 4, timer: true }, "0000");
  assert.equal(m.host.cls("tt-clock").length, 1);
  m.host.all((n) => n.tagName === "INPUT").forEach((inp, i) => typeIn(inp, i ? String(m.v.qs[i].p) : "٠" + m.v.qs[i].p));
  m.host.cls("tt-check")[0].click();
  assert.equal(m.got[0].score, 4, "Eastern digits and a leading 0 are read");
  assert.equal(typeof m.got[0].detail.seconds, "number");
  m.handle.destroy();
});

test("clock play: read accepts 3 and 15 for three o'clock; set moves the hands with the buttons", () => {
  let m = mount("clock", { level: "quarter", task: "read", n: 2 }, "k7f2");
  const ins = m.host.all((n) => n.tagName === "INPUT");
  typeIn(ins[0], String(m.v.qs[0].h + 12)); typeIn(ins[1], String(m.v.qs[0].m));
  typeIn(ins[2], String(m.v.qs[1].h)); typeIn(ins[3], String(m.v.qs[1].m + 1));
  m.host.cls("ck-check")[0].click();
  assert.deepEqual([m.got[0].score, m.got[0].response], [1, "produced"]);

  m = mount("clock", { level: "five", task: "set", n: 2 }, "0000");
  m.v.qs.forEach((q, i) => {
    const [hm, hp] = m.host.cls("ck-hgrp")[i].cls("ck-btn"), [, mp] = m.host.cls("ck-mgrp")[i].cls("ck-btn");
    for (let k = 0; k < q.m / 5; k++) mp.click();
    let h = q.start.h; // the minutes never pass 60 here, so the short hand stays in its hour
    while (h % 12 !== q.h % 12) { hp.click(); h = h % 12 + 1; }
    if (i === 1) { hp.click(); hm.click(); }
  });
  m.host.cls("ck-check")[0].click();
  assert.deepEqual([m.got[0].score, m.got[0].response], [2, "action"]);
});

test("money play: count with a number box; make by tapping coins (any way that adds up is right)", () => {
  let m = mount("money", { currency: "DZD", task: "count", max: 500, n: 2 }, "k7f2");
  const ins = m.host.all((n) => n.tagName === "INPUT");
  typeIn(ins[0], String(m.v.qs[0].total)); typeIn(ins[1], String(m.v.qs[1].total + 5));
  m.host.cls("mo-check")[0].click();
  assert.deepEqual([m.got[0].score, m.got[0].response], [1, "produced"]);

  m = mount("money", { currency: "DZD", task: "make", max: 300, notes: false, n: 2 }, "0000");
  const bank = m.host.cls("mo-bank")[0].cls("mo-pbtn");
  m.v.qs.forEach((q, i) => {
    m.host.cls("mo-tab")[i].click();
    // the fewest pieces, but every 10 DA as two 5 DA coins: not the key's way, still right
    q.fewest.forEach((p) => (p.v === 10 ? [5, 5] : [p.v]).forEach((x) => bank[m.v.bank.findIndex((b) => b.v === x)].click()));
  });
  m.host.cls("mo-check")[0].click();
  assert.deepEqual([m.got[0].score, m.got[0].response], [2, "action"]);
});

test("measure play: one box per unit asked; a question is right only when every box is", () => {
  const m = mount("measure", { quantity: "length", task: "mix", level: 2, n: 3 }, "k7f2");
  let at = 0;
  const ins = m.host.all((n) => n.tagName === "INPUT");
  m.v.qs.forEach((q, i) => q.answer.forEach((a) => typeIn(ins[at++], String(i === 2 ? a + 1 : a))));
  m.host.cls("ms-check")[0].click();
  assert.deepEqual([m.got[0].score, m.got[0].max], [2, 3]);
});

test("generators: a refused variant makes play.mount throw (the shell skips it) and still prints with its reason", () => {
  for (const [name, it] of [["column_arithmetic", { op: "sub", digits: 1, borrow: true }], ["money", { currency: "XYZ" }],
    ["number_line", { min: 0, max: 7, step: 2 }], ["times_table", { tables: [1, 2, 3, 4, 5, 6, 7], task: "grid" }]]) {
    assert.throws(() => mount(name, it, "0000"));
    const v = S.kit.variant(item(name, it), "0000");
    assert.ok(S.components[name].paper.render(v, CTX("ar")).length > 0);
  }
});
