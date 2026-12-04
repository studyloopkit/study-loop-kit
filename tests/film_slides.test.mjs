// Study Loop Kit — every component has a film slide (contract §4, §8.7), and the slides of the 15 components added
// after the first 8 reveal their item in teaching order: column sums units → tens → hundreds with the carry between,
// place value units first, the hour hand before the minute hand, a chain link by link, the jumbled words travelling to
// the sentence, Quran text exactly as written. Generic checks (pure in t, escaped, dir/lang, t = 1 shows everything)
// run on the example and every golden item, in ar, fr and en. Imported by tests/run.mjs.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const COMP = path.join(ROOT, "components");
const CORE = ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "voice.js", "film.js"];
const plain = (v) => JSON.parse(JSON.stringify(v));

function load() {
  const ctx = vm.createContext({ console });
  for (const f of CORE) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "core", f), "utf8"), ctx, { filename: f });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "components.js"), "utf8"), ctx, { filename: "components.js" });
  return ctx.SLK;
}
const S = load();
const ctxOf = (lang, dir, digits) => S.film.ctx({ lang, dir: dir || (lang === "ar" ? "rtl" : "ltr"), digits: digits || "western" });
const NEW = ["do_the_verb", "word_order", "transform", "compare", "label_image", "chain", "copy_text", "read_aloud",
  "column_arithmetic", "place_value", "number_line", "times_table", "clock", "money", "measure"];
const FOLDERS = fs.readdirSync(COMP).filter((d) => !/^[._]/.test(d) && fs.existsSync(path.join(COMP, d, "component.json"))).sort();
const TS = [0, 0.03, 0.1, 0.17, 0.25, 0.33, 0.41, 0.5, 0.58, 0.66, 0.75, 0.83, 0.9, 0.97, 1];
const textOf = (html) => html.replace(/<[^>]*>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const draw = (name, item, lang = "ar", t = 1, digits) => S.components[name].slide.render(S.film.variant(item), ctxOf(lang, undefined, digits), t);

test("slides: every component folder has a slide.js with render and css (a new component needs one too)", () => {
  const missing = FOLDERS.filter((n) => !fs.existsSync(path.join(COMP, n, "slide.js")));
  assert.deepEqual(missing, [], "components without slide.js: " + missing.join(", "));
  for (const n of FOLDERS) {
    const sl = S.components[n] && S.components[n].slide;
    assert.ok(sl && typeof sl.render === "function", n + ": slide.render");
    assert.ok(typeof sl.css === "string" && sl.css.length > 20, n + ": slide.css");
  }
  for (const n of NEW) assert.ok(FOLDERS.includes(n), n);
});

test("slides: the css of each slide only styles its own classes (prefixed), and names no --sl- variables", () => {
  for (const n of NEW) {
    const css = S.components[n].slide.css;
    assert.ok(!/var\(--sl-/.test(css), n + " uses the film styles' --fs-* variables or plain colours");
    for (const rule of css.split("\n")) {
      const sel = rule.split("{")[0];
      if (!sel || rule.startsWith("font-") || !rule.includes("{")) continue;
      assert.ok(/\.s[a-z0-9]+-|\.sl-|\.dv-|\.pv-/.test(sel), n + ": unprefixed rule " + sel);
    }
  }
});

function items(name) {
  const out = [{ lang: "ar", item: S.specs[name].example }];
  const g = path.join(COMP, name, "golden");
  if (fs.existsSync(g)) {
    for (const f of fs.readdirSync(g).filter((x) => x.endsWith(".json") && !x.endsWith(".variant.json")).sort()) {
      const c = JSON.parse(fs.readFileSync(path.join(g, f), "utf8"));
      out.push({ lang: c.lang || "ar", dir: c.dir, digits: c.digits, item: c.item, refused: !!c.refused, f });
    }
  }
  return out;
}

for (const name of NEW) {
  test(`${name}: slide at every t, in ar / fr / en, for the example and every golden item (refused ones too)`, () => {
    for (const c of items(name)) {
      const v = S.film.variant(c.item);
      for (const lang of [c.lang, "ar", "fr", "en"]) {
        const dir = lang === c.lang && c.dir ? c.dir : lang === "ar" ? "rtl" : "ltr", ctx = ctxOf(lang, dir, c.digits);
        let prev = null;
        for (const t of TS) {
          const h = S.components[name].slide.render(v, ctx, t);
          assert.equal(h, S.components[name].slide.render(v, ctx, t), "pure");
          assert.ok(!/NaN|undefined|\[object|Infinity/.test(h), `${c.f || "example"} ${lang} t=${t}: ${h.slice(0, 160)}`);
          assert.ok(h.includes(`dir="${dir}"`) && h.includes(`lang="${lang}"`), "dir and lang on the root");
          assert.ok(!/<script/i.test(h));
          prev = h;
        }
        // t = 1 is the plain final state: nothing hidden, nothing on its way
        assert.ok(!/opacity:0[;"]|opacity:0\.\d|opacity="0/.test(prev), `${name} ${c.f || "example"} ${lang} t=1 hides a part: ` + prev.slice(0, 300));
        assert.ok(!/translate(Y|X)?\(/.test(prev.replace(/translate\(-50%[^)]*\)/g, "")), `${name} t=1 still moves a part`);
      }
      assert.deepEqual(plain(v), plain(S.film.variant(c.item)), "drawing does not change the variant");
    }
  });

  test(`${name}: every lesson text of a golden item is escaped on the slide (hostile texts)`, () => {
    const spec = S.specs[name], props = spec.schema.properties;
    for (const c of items(name).filter((x) => !x.refused)) {
      let n = 0;
      const memo = new Map();
      const evil = (o) => {
        if (!memo.has(o)) { let s = `<img src=x onerror=alert(${n++})>"'&`; if (/\{[^{}]*\S[^{}]*\}/.test(o)) s += ` {${s}}`; memo.set(o, s); }
        return memo.get(o);
      };
      const walk = (v) => (typeof v === "string" ? evil(v) : Array.isArray(v) ? v.map(walk)
        : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).map((k) => [evil(k), walk(v[k])])) : v);
      const bad = {};
      for (const k of Object.keys(c.item)) bad[k] = ["id", "skill", "type", "from"].includes(k) || (props[k] && Array.isArray(props[k].enum)) ? c.item[k] : walk(c.item[k]);
      const v = S.film.variant(bad);
      for (const lang of ["ar", "fr"]) {
        for (const t of [0.5, 1]) {
          const h = S.components[name].slide.render(v, ctxOf(lang), t);
          assert.ok(!/<img/i.test(h), `${name} ${c.f || "example"}: raw <img: ` + h.slice(0, 200));
          assert.ok(!/="[^"]*<[^"]*"/.test(h), "no lesson text unescaped in an attribute");
        }
      }
    }
  });
}

// ------------------------------------------------------------------ teaching order

// the first t (of a fine sweep) at which each match of `re` (group 1 = the attributes) is visible
function firstSeen(render, re, count, hidden = /opacity:0"/) {
  const seen = new Array(count).fill(null);
  for (let i = 0; i <= 200; i++) {
    const t = i / 200, h = render(t);
    const ms = [...h.matchAll(re)];
    ms.slice(0, count).forEach((m, k) => { if (seen[k] === null && !hidden.test(m[1])) seen[k] = t; });
  }
  return seen;
}

test("column_arithmetic slide: the units column first, its carry, then the tens, then the hundreds", () => {
  const v = { id: "c1#film", item: "c1", type: "column_arithmetic", op: "add", qs: [{ op: "add", a: 57, b: 68, r: 125, carries: [1, 1], width: 3 }] };
  const ctx = ctxOf("ar");
  const render = (t) => S.components.column_arithmetic.slide.render(v, ctx, t);
  // answer cells left to right: hundreds, tens, units
  const ans = firstSeen(render, /<td class="sca-c sca-ans [^"]*"><span([^>]*)>\d<\/span><\/td>/g, 3);
  assert.ok(ans.every((x) => x !== null), JSON.stringify(ans));
  assert.ok(ans[2] < ans[1], "units before tens: " + ans);
  // the last column writes what is left (the hundreds come with the tens: 5 + 6 + 1 = 12)
  assert.ok(ans[1] <= ans[0], "tens, then the hundreds");
  const carry = firstSeen(render, /<td class="sca-c sca-mk sca-up[^"]*"><span([^>]*)>1<\/span><\/td>/g, 1)[0];
  assert.ok(carry > ans[2] && carry < ans[1], `the carry comes after the units digit and before the tens: ${carry} ${ans}`);
  const end = render(1);
  assert.equal(textOf(end.split("<tr class=\"sca-line\">").pop()).replace(/\s/g, ""), "125");
  // a lit column while it is worked, none at the end
  assert.ok([0.3, 0.5, 0.7].some((t) => /sca-lit/.test(render(t))));
  assert.ok(!/sca-lit/.test(end));
});

test("column_arithmetic slide: compensation marks before the digit; division quotient left to right then the remainder", () => {
  const ctx = ctxOf("fr");
  const comp = { id: "c#f", item: "c", type: "column_arithmetic", op: "sub", method: "compensation",
    qs: [{ op: "sub", a: 52, b: 17, r: 35, carries: [1, 0], comp: [1, 0], method: "compensation", width: 2 }] };
  const render = (t) => S.components.column_arithmetic.slide.render(comp, ctx, t);
  const units = firstSeen(render, /<td class="sca-c sca-ans [^"]*"><span([^>]*)>\d<\/span><\/td>/g, 2)[1];
  const ten = firstSeen(render, /<td class="sca-c sca-mk sca-up[^"]*"><span([^>]*)>1<\/span>/g, 1)[0];
  const plus = firstSeen(render, /<td class="sca-c sca-mk sca-down[^"]*"><span([^>]*)>\+1<\/span>/g, 1)[0];
  assert.ok(ten !== null && plus !== null && ten < units && plus < units, `${ten} ${plus} ${units}`);
  const div = { id: "d#f", item: "d", type: "column_arithmetic", op: "div", qs: [{ op: "div", a: 87, b: 4, q: 21, rem: 3, withRem: true, carries: [], width: 2 }] };
  const rd = (t) => S.components.column_arithmetic.slide.render(div, ctx, t);
  const q = firstSeen(rd, /<td class="sca-c sca-box"><span([^>]*)>\d<\/span><\/td>/g, 2);
  const rem = firstSeen(rd, /<span class="sca-c sca-box sca-one"><span([^>]*)>3<\/span>/g, 1)[0];
  assert.ok(q[0] < q[1] && q[1] < rem, `${q} ${rem}`);
  assert.match(textOf(rd(1)), /reste/);
});

test("place_value slide: units, then tens, then hundreds (the table is written left to right)", () => {
  const v = { id: "p#f", item: "p", type: "place_value", places: 3, qs: [{ x: 352, task: "table", digits: [2, 5, 3] }] };
  const render = (t) => S.components.place_value.slide.render(v, ctxOf("ar"), t);
  const seen = firstSeen(render, /<td class="[^"]*" style="border-top-color:[^"]*"><span([^>]*)>\d<\/span><\/td>/g, 3);
  assert.ok(seen.every((x) => x !== null), String(seen));
  assert.ok(seen[2] < seen[1] && seen[1] < seen[0], "units → tens → hundreds: " + seen);
  assert.ok(render(1).includes("الوَحَدات") && render(1).includes("المِئات"));
});

test("clock slide: the hour hand first, then the minute hand (read: lit in turn; set: turned in turn)", () => {
  const read = { id: "k#f", item: "k", type: "clock", task: "read", step: 30, qs: [{ h: 4, m: 30 }] };
  const r = (t) => S.components.clock.slide.render(read, ctxOf("fr"), t);
  let hourLit = null, minLit = null;
  for (let i = 0; i <= 100; i++) {
    const h = r(i / 100);
    if (hourLit === null && /sck-hour lit/.test(h)) hourLit = i;
    if (minLit === null && /sck-min lit/.test(h)) minLit = i;
  }
  assert.ok(hourLit !== null && minLit !== null && hourLit < minLit, `${hourLit} ${minLit}`);
  assert.match(textOf(r(1)), /4 h 30/);
  const set = { id: "k#g", item: "k", type: "clock", task: "set", step: 15, qs: [{ h: 3, m: 15, start: { h: 12, m: 0 } }] };
  const s = (t) => S.components.clock.slide.render(set, ctxOf("en"), t);
  const angles = (h) => [/class="sck-hour[^"]*"[^>]*rotate\(([-\d.]+)/.exec(h)[1], /class="sck-min[^"]*"[^>]*rotate\(([-\d.]+)/.exec(h)[1]].map(Number);
  const hourDone = [...Array(101).keys()].find((i) => angles(s(i / 100))[0] === 97.5);
  const minMoves = [...Array(101).keys()].find((i) => angles(s(i / 100))[1] > 0);
  assert.ok(hourDone !== undefined && minMoves !== undefined && hourDone <= minMoves, `${hourDone} ${minMoves}`);
  assert.deepEqual(angles(s(1)), [97.5, 90]);
  assert.match(textOf(s(0.5)), /3:15/, "set: the time to show stands from the start");
});

test("chain slide: one link at a time, the arrow before the step it leads to; the extra card crossed out at the end", () => {
  const item = { id: "h1", skill: "S", type: "chain", steps: ["grass", "grasshopper", "bird", "hawk"], extra: ["fish"], arrow: "is eaten by" };
  const v = S.film.variant(item), ctx = ctxOf("en");
  const r = (t) => S.components.chain.slide.render(v, ctx, t);
  const arrows = firstSeen(r, /<span class="schn-link"([^>]*)>/g, 3);
  const steps = firstSeen(r, /<span class="sl-card schn-step[^"]*" dir="auto"([^>]*)>/g, 4);
  for (let k = 1; k < 4; k++) assert.ok(steps[k - 1] <= arrows[k - 1] && arrows[k - 1] < steps[k], `link ${k}: ${steps} ${arrows}`);
  assert.ok(!/schn-x/.test(r(0.5)) && /schn-x/.test(r(1)));
  assert.equal(textOf(r(1)).split("is eaten by").length - 1, 3);
});

test("word_order slide: the words travel from the mixed row to their places; at t = 1 the row reads the sentence", () => {
  for (const [lang, entry, want] of [
    ["fr", "Le petit chat / dort / sur le lit.", "Le petit chat dort sur le lit"],
    ["ar", "يَذْهَبُ التِّلْميذُ إِلى المَدْرَسَةِ.", "يَذْهَبُ التِّلْميذُ إِلى المَدْرَسَةِ"]]) {
    const item = { id: "w", skill: "S", type: "word_order", sentences: [entry] };
    const v = S.film.variant(item), r = (t) => S.components.word_order.slide.render(v, ctxOf(lang), t);
    const end = r(1), lower = end.split("swo-row swo-to")[1];
    const words = [...lower.matchAll(/<span class="swo-tile swo-move"[^>]*>([^<]*)<\/span>/g)].map((m) => textOf(m[1]));
    assert.equal(words.join(" "), want);
    assert.ok(textOf(lower).includes("."), "the end mark");
    assert.ok([0.3, 0.4, 0.5, 0.6].some((t) => /swo-move flying" style="transform:translate\(-?[\d.]+em,-[\d.]+em\)"/.test(r(t))), "a word on its way");
    assert.match(end, new RegExp(`swo-pair" dir="${lang === "ar" ? "rtl" : "ltr"}"`));
  }
});

test("copy_text slide: Quran text exactly as written, line by line (no digit change, nothing dropped)", () => {
  const text = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ\nٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ ۚ  ذَٰلِكَ";
  const item = { id: "q1", skill: "S", type: "copy_text", quran: true, text };
  for (const digits of ["western", "eastern"]) {
    const v = S.film.variant(item), ctx = ctxOf("ar", "rtl", digits);
    const r = (t) => S.components.copy_text.slide.render(v, ctx, t);
    const lines = (h) => [...h.matchAll(/<span class="scp-l"[^>]*>(.*?)<\/span>(?=<span class="scp-l"|<\/div>)/g)].map((m) => textOf(m[1]));
    assert.deepEqual(lines(r(1)), text.split("\n"));
    assert.deepEqual(lines(r(0.4)), text.split("\n"), "hidden words are still the text, only faded");
    const first = firstSeen(r, /<span class="scp-l"([^>]*)>/g, 2, /transparent/);
    assert.ok(first[0] < first[1], "line by line: " + first);
  }
  // other texts get the lesson's digits
  const v2 = S.film.variant({ id: "t1", skill: "S", type: "copy_text", text: "عام 1962" });
  assert.match(S.components.copy_text.slide.render(v2, ctxOf("ar", "rtl", "eastern"), 1), /١٩٦٢/);
});

test("read_aloud slide: the text is read along word by word; at t = 1 it stands plain with the goal", () => {
  const item = S.specs.read_aloud.example, v = S.film.variant(item), ctx = ctxOf("ar");
  const r = (t) => S.components.read_aloud.slide.render(v, ctx, t);
  assert.equal((r(0.5).match(/sra-w on/g) || []).length, 1);
  assert.ok((r(0.4).match(/opacity:\.3/g) || []).length > (r(0.8).match(/opacity:\.3/g) || []).length, "fewer words left to read");
  assert.ok(!/sra-w[ "]/.test(r(1)));
  assert.equal(textOf(r(1).split("sra-text")[1]).replace(/\s+/g, " ").includes(item.text.split("\n")[0].slice(0, 30)), true);
  assert.match(r(1), /sra-goal/);
});

test("transform, compare, number_line, label_image slides: their steps come in order", () => {
  const tv = S.film.variant(S.specs.transform.example), tr = (t) => S.components.transform.slide.render(tv, ctxOf("ar"), t);
  const base = firstSeen(tr, /<div class="sl-card" dir="auto"([^>]*)>/g, 1)[0], res = firstSeen(tr, /<div class="sl-card stf2-res" dir="auto"([^>]*)>/g, 1)[0];
  assert.ok(base < res);
  assert.match(tr(1), /transform-origin:100% 50%/, "the arrow grows the reading way (RTL)");
  const cv = S.film.variant(S.specs.compare.example), cr = (t) => S.components.compare.slide.render(cv, ctxOf("ar"), t);
  const cells = firstSeen(cr, /<td class="[^"]*"><span([^>]*)>/g, 4);
  // the first thing's column builds top to bottom, then the second's (rows r0c0 r0c1 r1c0 r1c1 in the HTML)
  assert.ok(cells[0] < cells[2] && cells[2] < cells[1] && cells[1] < cells[3], String(cells));
  const nv = { id: "n#f", item: "n", type: "number_line", task: "add", min: 0, max: 100, step: 10, m: 10, labels: [0, 5, 10],
    qs: [{ from: 20, op: "+", d: 30, k: 5, x: 50 }] };
  const nr = (t) => S.components.number_line.slide.render(nv, ctxOf("fr"), t);
  const off = (h) => Number((/stroke-dashoffset="([\d.]+)"/.exec(h) || [0, 1])[1]);
  assert.ok(off(nr(0.4)) > off(nr(0.6)) && off(nr(1)) === 0, "the jump grows");
  assert.match(textOf(nr(1)), /20 \+ 30 = 50/);
  const lv = S.film.variant(S.specs.label_image.example), lr = (t) => S.components.label_image.slide.render(lv, ctxOf("ar"), t);
  for (const s of lv.spots) assert.ok(lr(1).includes(`left:${s.x}%;top:calc(${s.y}% + 26px)`), s.text);
  assert.ok(/slb-lab fly/.test(lr(0.5)) || /slb-lab fly/.test(lr(0.6)), "a label on its way");
});

test("do_the_verb slide: each mark of the verb is drawn in, one answer at a time", () => {
  const cases = [["circle", "sdv-ring"], ["underline", "sdv-ul"], ["cross_out", "sdv-xo"], ["colour", "sdv-hl"]];
  for (const [verb, cls] of cases) {
    const item = { id: "v", skill: "S", type: "do_the_verb", verb, prompt: "Je marque les nombres pairs.", words: ["un", "deux", "trois", "quatre"], answer: ["deux", "quatre"] };
    const v = S.film.variant(item), r = (t) => S.components.do_the_verb.slide.render(v, ctxOf("fr"), t);
    assert.equal((r(1).match(new RegExp(cls, "g")) || []).length, 2, verb);
    assert.ok((r(0.45).match(new RegExp(cls, "g")) || []).length < 2, verb + ": one at a time");
  }
  const nv = S.film.variant({ id: "n", skill: "S", type: "do_the_verb", verb: "number", steps: ["a", "b", "c"] });
  const nr = (t) => S.components.do_the_verb.slide.render(nv, ctxOf("en"), t);
  assert.equal((nr(1).match(/sdv-box done/g) || []).length, 3);
  const jv = S.film.variant({ id: "j", skill: "S", type: "do_the_verb", verb: "connect", pairs: [["a", "1"], ["b", "2"], ["c", "3"]] });
  const jr = (t) => S.components.do_the_verb.slide.render(jv, ctxOf("ar"), t);
  assert.equal((jr(1).match(/<line /g) || []).length, 3);
  assert.ok((jr(0.5).match(/<line /g) || []).length < 3);
});
