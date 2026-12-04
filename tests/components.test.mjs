// Study Loop Kit — component tests (contract §4, §11). Imported by tests/run.mjs (every tests/*.test.mjs).
//
// Every components/<name>/ folder with a component.json is found and checked; a new folder needs no edit here:
//   component.json has the contract's shape · the example is a valid item · paper/play functions exist ·
//   sample is deterministic for a seed · golden/<case>.json -> <case>.paper.html, .key.html, .variant.json (and
//   .summary.html with a summary.js) match · paper.render / key and the summary view escape lesson text ('<img
//   onerror>' items) · summary.js / summary.css follow the contract · the bundle holds the same specs.
// Plus the shared pieces: app/core/*.js (SLK.kit is app/core/kit.js), app/ui/i18n.js, paper.js (pure parts), the demo lesson.
//
//   SLK_UPDATE_GOLDEN=1 node tests/run.mjs            rewrite every golden output (then review the diff!)
//   SLK_UPDATE_GOLDEN=choice,cloze node tests/run.mjs  rewrite only these components' goldens

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const CORE = path.join(ROOT, "app", "core");
const COMP = path.join(ROOT, "components");
const UI = ["i18n.js", "paper.js"].map((f) => path.join(ROOT, "app", "ui", f));
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const UPDATE_ENV = process.env.SLK_UPDATE_GOLDEN || "";
const updating = (name) => UPDATE_ENV === "1" || UPDATE_ENV.split(",").map((x) => x.trim()).includes(name);
const JS_FIRST = ["sample.js", "paper.js", "play.js", "slide.js"];

function coreFiles() {
  const base = ["slk.js", "schema.js", "lesson.js", "evidence.js"];
  const rest = fs.readdirSync(CORE).filter((f) => f.endsWith(".js") && !base.includes(f)).sort();
  return base.concat(rest).map((f) => path.join(CORE, f));
}

export function components() {
  if (!fs.existsSync(COMP)) return [];
  return fs.readdirSync(COMP).sort()
    .filter((d) => !d.startsWith("_") && !d.startsWith(".") && fs.existsSync(path.join(COMP, d, "component.json")))
    .map((name) => {
      const dir = path.join(COMP, name);
      const js = fs.readdirSync(dir).filter((f) => f.endsWith(".js"));
      const order = JS_FIRST.filter((f) => js.includes(f)).concat(js.filter((f) => !JS_FIRST.includes(f)).sort());
      return { name, dir, spec: readJson(path.join(dir, "component.json")), js: order.map((f) => path.join(dir, f)) };
    });
}

// The "currency" blocks of curricula/*.json by code, as tools/slk_cmd_bundle.py currencies() bundles them.
export function currencies() {
  const dir = path.join(ROOT, "curricula"), out = {};
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => x.endsWith(".json")).sort() : []) {
    let p;
    try { p = readJson(path.join(dir, f)); } catch (e) { continue; }
    const c = p && p.currency, code = c && c.code;
    if (typeof code === "string" && /^[A-Z]{3}$/.test(code) && !(code in out)) out[code] = c;
  }
  return Object.fromEntries(Object.keys(out).sort().map((k) => [k, out[k]]));
}

// A fresh browser-like context. from = "folders": component files as written; "bundle": app/components.js.
function load(from = "folders") {
  const ctx = vm.createContext({ console });
  const run = (f) => vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
  coreFiles().forEach(run);
  if (from === "bundle") {
    run(path.join(ROOT, "app", "components.js"));
  } else {
    vm.runInContext("SLK.components = SLK.components || {}; SLK.specs = SLK.specs || {};", ctx);
    ctx.__cur = currencies();
    vm.runInContext("SLK.currencies = __cur;", ctx); // what slk.py bundle puts in the prelude
    for (const c of components()) {
      ctx.__spec = c.spec;
      vm.runInContext(`SLK.specs[${JSON.stringify(c.name)}] = __spec;`, ctx);
      c.js.forEach(run);
    }
  }
  UI.forEach(run);
  run(path.join(ROOT, "app", "demo-lesson.js"));
  return ctx.SLK;
}

function lessonWith(items, extra = {}) {
  return Object.assign({ slk: 1, kind: "lesson", id: "xx/1/test/u1", version: "1.0.0", title: "test",
    lang: "ar", dir: "rtl", skills: [{ id: "S1", name: "s1" }, { id: "S2", name: "s2" }], items }, extra);
}

// Replace every text in an item (and every key of objects inside it) by a hostile one, keeping id/skill/type.
// The same text always gets the same hostile text (so an answer still names its option), and a text with a
// {blank} keeps one (so the declared checks of component.json still hold). A top-level field whose schema has an
// "enum" (a fixed word such as "add" or "hours", never lesson text and never shown as written) keeps its value.
function hostile(item, spec) {
  const props = (spec && spec.schema && spec.schema.properties) || {};
  let n = 0;
  const memo = new Map();
  const evil = (orig) => {
    if (memo.has(orig)) return memo.get(orig);
    let s = `<img src=x onerror=alert(${n++})>"'&`;
    if (/\{[^{}]*\S[^{}]*\}/.test(orig)) s += ` {${s}}`;
    memo.set(orig, s);
    return s;
  };
  const walk = (v) => {
    if (typeof v === "string") return evil(v);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") {
      const o = {};
      for (const k of Object.keys(v)) o[evil(k)] = walk(v[k]);
      return o;
    }
    return v;
  };
  const out = {};
  for (const k of Object.keys(item)) {
    const fixed = ["id", "skill", "type"].includes(k) || (props[k] && Array.isArray(props[k].enum));
    out[k] = fixed ? item[k] : (v => (v && typeof v === "object" ? walk(v) : typeof v === "string" ? evil(v) : v))(item[k]);
  }
  return out;
}

const CTX = (S, o = {}) => S.kit.ctx(Object.assign({ lang: "ar", dir: "rtl", digits: "western", number: 1, points: 1 }, o));

// ------------------------------------------------------------------ per component (discovered)

const S = load("folders");
const B = fs.existsSync(path.join(ROOT, "app", "components.js")) ? load("bundle") : null;

test("components: at least one component folder exists", () => {
  assert.ok(components().length >= 1);
});

for (const c of components()) {
  const name = c.name;

  test(`${name}: component.json has the contract's shape`, () => {
    assert.ok(B, "app/components.js is missing: run python3 slk.py bundle");
    const schema = B.componentSchema;
    assert.ok(schema && schema.type === "object", "the bundle carries SLK.componentSchema");
    const r = S.schema.check(plain(schema), c.spec, { root: "component.json" });
    assert.deepEqual(plain(r.errors), [], JSON.stringify(plain(r.errors), null, 1));
    assert.equal(c.spec.name, name, "name equals the folder name");
    assert.equal(c.spec.example.type, name, "example.type equals the name");
    const lines = c.spec.card.trim().split("\n");
    assert.ok(lines.length <= 11, "the card text leaves room for the generated lines (≤ 11 of 15)");
  });

  test(`${name}: the bundle holds this component.json and code`, () => {
    assert.ok(B);
    assert.deepEqual(plain(B.specs[name]), c.spec, "app/components.js is stale: run python3 slk.py bundle");
    assert.equal(typeof B.components[name].paper.render, "function");
  });

  test(`${name}: the example is a valid item (JS loader)`, () => {
    const r = S.lesson.load(lessonWith([c.spec.example]), { [name]: c.spec });
    assert.deepEqual(plain(r.rejected), [], JSON.stringify(plain(r.rejected)));
    assert.deepEqual(plain(r.accepted), [c.spec.example.id]);
    // a display-only example alone makes a skill with nothing to practise: that warning on the skill is expected
    const warns = plain(r.warnings).filter((w) => !(c.spec.answer === "none" && /^skills\[/.test(w.path || "")));
    assert.deepEqual(warns, [], "the example uses only fields of the schema");
  });

  test(`${name}: registers paper.render, paper.key, play.mount (and sample when present)`, () => {
    const comp = S.components[name];
    assert.ok(comp, `SLK.components.${name} exists`);
    assert.equal(typeof comp.paper.render, "function");
    assert.equal(typeof comp.paper.key, "function");
    assert.equal(typeof comp.play.mount, "function");
    if (fs.existsSync(path.join(c.dir, "sample.js"))) assert.equal(typeof comp.sample, "function");
  });

  test(`${name}: a variant is deterministic for a seed and named <item id>#<seed>`, () => {
    const S2 = load("folders");
    const a = plain(S.kit.variant(c.spec.example, "s3ed"));
    const b = plain(S2.kit.variant(c.spec.example, "s3ed"));
    assert.deepEqual(a, b);
    assert.equal(a.id, c.spec.example.id + "#s3ed");
    assert.equal(a.item, c.spec.example.id);
    assert.equal(a.type, name);
    const html1 = S.components[name].paper.render(S.kit.variant(c.spec.example, "s3ed"), CTX(S));
    const html2 = S2.components[name].paper.render(S2.kit.variant(c.spec.example, "s3ed"), CTX(S2));
    assert.equal(html1, html2);
  });

  test(`${name}: paper.render and paper.key escape every lesson text`, () => {
    const evil = hostile(c.spec.example, c.spec);
    const r = S.lesson.load(lessonWith([evil]), { [name]: c.spec });
    assert.deepEqual(plain(r.rejected), [], "the hostile item is still valid: " + JSON.stringify(plain(r.rejected)));
    const v = S.kit.variant(r.lesson.items[0], "e5c4");
    for (const lang of ["ar", "fr", "en"]) {
      const ctx = CTX(S, { lang });
      const html = S.components[name].paper.render(v, ctx) + S.components[name].paper.key(v, ctx);
      assert.ok(!/<img/i.test(html), "no raw <img in " + lang + ": " + html.slice(0, 300));
      assert.ok(!/<script/i.test(html));
      assert.ok(/&lt;img/.test(html), "the text is shown, escaped");
      // attribute values never hold lesson text unescaped
      assert.ok(!/="[^"]*<[^"]*"/.test(html));
    }
    const built = S.paper.build(Object.assign(lessonWith([]), { title: "<img src=x onerror=1>", id: "a/b/c/d" }), [v], { seed: "e5c4" });
    assert.ok(!/<img/i.test(built.sheet.join("") + built.adult.join("")));
    // the summary view (summary.js), on paper and on screen, RTL and LTR
    if (S.components[name].summary) {
      for (const lang of ["ar", "fr", "en"]) for (const screen of [false, true]) {
        const html = S.summary.view(r.lesson.items[0], { lang, dir: lang === "ar" ? "rtl" : "ltr", screen });
        assert.ok(!/<img/i.test(html) && !/<script/i.test(html), "summary view, no raw markup in " + lang + ": " + html.slice(0, 300));
        assert.ok(!/="[^"]*<[^"]*"/.test(html));
        if (html) assert.ok(/&lt;img/.test(html), "the summary view shows the text, escaped");
      }
    }
  });

  test(`${name}: the summary escapes the picture paths and captions too (with a device that has the pictures)`, () => {
    if (!S.components[name].summary) return;
    const evil = hostile(c.spec.example, c.spec);
    evil.media = { image: "sources/p1.jpg", crop: [10, 10, 60, 50], size: [800, 600], alt: "<img src=x onerror=alert(7)>\"'&" };
    const r = S.lesson.load(lessonWith([evil]), { [name]: c.spec });
    assert.equal(r.lesson.items.length, 1, JSON.stringify(plain(r.rejected)));
    const assetUrl = (p) => "blob:" + p + "\"><b onclick=1>x";
    const bad = (html) => /<img[^>]*onerror/i.test(html) || /<b onclick/i.test(html) || /<script/i.test(html) || /="[^"]*<[^"]*"/.test(html);
    for (const lang of ["ar", "fr", "en"]) for (const screen of [false, true]) {
      const dir = lang === "ar" ? "rtl" : "ltr";
      const one = S.summary.view(r.lesson.items[0], { lang, dir, screen, assetUrl });
      assert.ok(!bad(one), "summary view, " + lang + ": " + one.slice(0, 300));
      const L = Object.assign({}, r.lesson, { lang, dir, title: "<img src=x onerror=alert(8)>" });
      const all = S.summary.html(S.summary.data(L, { assetUrl }), { screen, assetUrl });
      assert.ok(!bad(all), "whole summary, " + lang + ": " + all.slice(0, 300));
    }
  });

  test(`${name}: summary.js and summary.css (optional) are bundled and follow the contract`, () => {
    const hasJs = fs.existsSync(path.join(c.dir, "summary.js")), hasCss = fs.existsSync(path.join(c.dir, "summary.css"));
    const sm = S.components[name].summary;
    if (hasJs) {
      assert.ok(sm && typeof sm.render === "function", "summary.js sets SLK.components." + name + ".summary.render");
      if ("always" in sm) assert.equal(typeof sm.always, "boolean");
      if ("spare" in sm) assert.equal(typeof sm.spare, "boolean");
      assert.ok(!(sm.always && sm.spare), "a view is `always` or `spare`, not both");
      if ("max" in sm) assert.ok(Number.isInteger(sm.max) && sm.max >= 1 && sm.max <= 20, "summary.max: 1-20");
      if (c.spec.summary_top) assert.equal(typeof sm.top, "function", "summary_top: true needs summary.top(d, ctx)");
      assert.equal(typeof B.components[name].summary.render, "function", "the bundle holds summary.js: run python3 slk.py bundle");
      // the example's view: a string, null or the {html, …} the contract allows
      const ex = S.lesson.load(lessonWith([c.spec.example]), { [name]: c.spec }).lesson.items[0];
      const r = sm.render(S.lesson.withDefaults(ex, c.spec), S.summary.ctx({ lang: "ar", dir: "rtl", digits: "western" }, {}));
      if (r !== null) {
        assert.equal(typeof r.html, "string");
        for (const k of Object.keys(r)) assert.ok(["html", "caption", "size", "cls", "speech", "place", "media"].includes(k), "unknown key " + k);
        if (r.size !== undefined) assert.ok(["s", "m", "l"].includes(r.size));
        if (r.place !== undefined) assert.ok(["start", "end"].includes(r.place));
        if (r.speech !== undefined) assert.ok(Array.isArray(r.speech) && r.speech.every((x) => typeof x === "string"));
        if (r.cls !== undefined) assert.match(r.cls, /^[a-z][a-z0-9 _-]*$/i);
      }
    } else assert.ok(!sm, "summary set without summary.js");
    if (hasCss) {
      const css = fs.readFileSync(path.join(c.dir, "summary.css"), "utf8");
      assert.equal(B.components[name].summaryCss.trim(), css.trim(), "app/components.js is stale: run python3 slk.py bundle");
    } else assert.equal(B.components[name].summaryCss, undefined);
  });

  const gdir = path.join(c.dir, "golden");
  const cases = fs.existsSync(gdir) ? fs.readdirSync(gdir).filter((f) => f.endsWith(".json") && !f.endsWith(".variant.json")).sort() : [];
  test(`${name}: has golden cases`, () => {
    assert.ok(cases.length >= 1, `add components/${name}/golden/<case>.json (see components/README.md)`);
  });
  for (const f of cases) {
    test(`${name}: golden ${f}`, () => {
      const g = readJson(path.join(gdir, f));
      const base = f.replace(/\.json$/, "");
      const lesson = lessonWith([g.item], { lang: g.lang, dir: g.dir, digits: g.digits || "western" });
      // the app's loader (declared checks + the component's own check): a "refused" case must be rejected, so the
      // fix request lists it; every other case must be ready
      const app = S.lesson.load(lesson, { [name]: c.spec }, { check: S.kit.check });
      if (g.refused) assert.equal(app.rejected.length, 1, "a refused golden item is rejected by the app's loader");
      else assert.deepEqual(plain(app.rejected), [], "the golden item is ready in the app");
      // the views still draw a refused item (with a note in the key), so the rendering is checked without the checks
      const bare = Object.assign({}, c.spec, { checks: [] });
      const r = S.lesson.load(lesson, { [name]: bare });
      assert.deepEqual(plain(r.rejected), [], "the golden item matches the schema");
      const v = S.kit.variant(r.lesson.items[0], g.seed);
      const ctx = CTX(S, { lang: g.lang, dir: g.dir, digits: g.digits || "western" });
      const got = {
        variant: JSON.stringify(plain(v), null, 1) + "\n",
        paper: S.components[name].paper.render(v, ctx) + "\n",
        key: S.components[name].paper.key(v, ctx) + "\n"
      };
      const files = { variant: base + ".variant.json", paper: base + ".paper.html", key: base + ".key.html" };
      // the summary view (summary.js, on paper; "" = no view for this item), as SLK.summary places it
      if (S.components[name].summary) {
        got.summary = S.summary.view(r.lesson.items[0], { lang: g.lang, dir: g.dir, digits: g.digits || "western" }) + "\n";
        files.summary = base + ".summary.html";
      }
      for (const k of Object.keys(files)) {
        const p = path.join(gdir, files[k]);
        if (updating(name) || !fs.existsSync(p)) {
          if (!updating(name)) assert.fail(`missing ${files[k]}: run SLK_UPDATE_GOLDEN=1 node tests/run.mjs, then review it`);
          fs.writeFileSync(p, got[k]);
        }
        assert.equal(got[k], fs.readFileSync(p, "utf8"), `${files[k]} differs (if the change is wanted: SLK_UPDATE_GOLDEN=1 node tests/run.mjs)`);
      }
    });
  }
}

// ------------------------------------------------------------------ shared pieces

test("kit.esc escapes & < > \" '", () => {
  assert.equal(S.kit.esc(`<a href="x">'&'</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  assert.equal(S.kit.esc(null), "");
  assert.equal(S.kit.show("٣ <b>", { digits: "western" }), "3 &lt;b&gt;");
  assert.equal(S.kit.show("3", { digits: "eastern" }), "٣");
});

test("kit.seed: 4 base36 characters; deterministic with an rng", () => {
  assert.match(S.kit.seed(), /^[0-9a-z]{4}$/);
  assert.equal(S.kit.seed(S.rng(1)), S.kit.seed(S.rng(1)));
});

test("i18n: ar, fr and en have the same keys; tick labels match tools/build_pdf.py", () => {
  const ar = Object.keys(S.i18n.table("ar")).sort();
  assert.deepEqual(Object.keys(S.i18n.table("fr")).sort(), ar);
  assert.deepEqual(Object.keys(S.i18n.table("en")).sort(), ar);
  const py = fs.readFileSync(path.join(ROOT, "tools", "build_pdf.py"), "utf8");
  for (const lang of ["ar", "fr", "en"]) {
    // build_pdf.py prints the masculine Arabic form; the app prints the neutral one until the child is known
    for (const k of ["tick_read", "tick_oral"]) assert.ok(py.includes(`"${S.i18n.t(lang, k, null, "m")}"`), `${lang} ${k} as printed by build_pdf.py`);
  }
  assert.equal(S.i18n.t("ar", "tick_read"), "قُرِئَ السُّؤال");
  assert.equal(S.i18n.t("ar", "tick_oral", null, "f"), "أَجابَتْ شَفَهِيًّا");
  assert.equal(S.i18n.t("ar", "alone_help", { a: 1, h: 2 }, "f"), "وَحْدَها: 1 · بِمُساعَدَة: 2");
  assert.equal(S.i18n.t("xx", "next"), "Next");
  assert.equal(S.i18n.points(2, "ar"), "نُقْطَتان", "the dual already says two");
  assert.equal(S.i18n.points(1, "ar"), "نُقْطَةٌ واحِدَة");
  assert.equal(S.i18n.points(6, "ar"), "6 نِقاط");
  assert.equal(S.i18n.points(1, "en"), "1 point");
});

test("words on screen: no internal word in any UI string", () => {
  const bad = /\b(component|variant|support|evidence|barrier|registry|json|pack|sync|recipe)\b/i;
  for (const lang of ["ar", "fr", "en"]) {
    const tab = S.i18n.table(lang);
    for (const k of Object.keys(tab)) {
      const vals = [].concat(typeof tab[k] === "object" && !Array.isArray(tab[k]) ? Object.values(tab[k]) : tab[k]);
      for (const v of vals) assert.ok(!bad.test(v), `${lang}.${k}: ${v}`);
    }
  }
});

test("demo lesson: loads fully with the bundled components; no real names", () => {
  const SB = B || S;
  const r = SB.lesson.load(SB.demoLesson, SB.specs);
  assert.equal(r.ok, true);
  assert.equal(r.rejected.length, 0, JSON.stringify(plain(r.rejected)));
  assert.equal(r.errors.length, 0, JSON.stringify(plain(r.errors)));
  assert.equal(r.warnings.length, 0);
});

test("paper.build: title block, one block per item with two tick boxes, guide and key, sheet code", () => {
  const r = S.lesson.load(S.demoLesson, S.specs);
  const vs = r.lesson.items.map((it) => S.kit.variant(it, "k7f2"));
  const b = S.paper.build(r.lesson, vs, { seed: "k7f2" });
  assert.equal(b.sheet.length, vs.length + 1);
  assert.equal(b.code, "dz/3ap/history/demo-t1 · k7f2");
  for (const html of b.sheet.slice(1)) {
    assert.equal((html.match(/class="bx"/g) || []).length, 2);
    // gender-neutral until the child is known
    assert.ok(html.includes("قُرِئَ السُّؤال") && html.includes("الإِجابَةُ شَفَهِيَّة"));
  }
  const boy = S.paper.build(r.lesson, vs, { seed: "k7f2", g: "m" });
  assert.ok(boy.sheet[1].includes("قُرِئَ لَهُ السُّؤال") && boy.sheet[1].includes("أَجابَ شَفَهِيًّا"));
  assert.ok(b.adult[0].includes("التِّلْميذ(ة)"), "the guide is gender-neutral");
  assert.ok(b.adult.join("").includes("<b>وَحْدَه(ا)</b>"));
  assert.equal(b.adult.length, 2 + vs.length);
  assert.equal(b.problems.length, 0);
  const fr = S.paper.build(Object.assign({}, r.lesson, { lang: "fr", dir: "ltr" }), vs, { seed: "k7f2" });
  assert.equal(fr.dir, "ltr");
  assert.ok(fr.sheet[1].includes("question lue à voix haute") && fr.sheet[1].includes("réponse à l’oral"));
  // same seed, same sheet
  const again = S.paper.build(r.lesson, r.lesson.items.map((it) => S.kit.variant(it, "k7f2")), { seed: "k7f2" });
  assert.deepEqual(again.sheet, b.sheet);
});

test("paper.build: an item whose component fails to draw is listed, the sheet still builds", () => {
  const r = S.lesson.load(S.demoLesson, S.specs);
  const v = Object.assign(S.kit.variant(r.lesson.items[0], "k7f2"), { type: "nope" });
  const b = S.paper.build(r.lesson, [v], { seed: "k7f2" });
  assert.equal(b.problems.length, 1);
  assert.ok(b.sheet[1].includes("p-fail"));
});

test("paper.build: item pictures go through assetUrl; without one the description is printed, escaped", () => {
  const r = S.lesson.load(S.demoLesson, S.specs);
  const it = Object.assign({}, r.lesson.items[0], { media: { image: "assets/map.png", alt: "<b>خريطة</b> ٣" } });
  const v = S.kit.variant(it, "k7f2");
  const none = S.paper.build(r.lesson, [v], { seed: "k7f2" }).sheet[1];
  assert.ok(none.includes("p-media-alt") && none.includes("&lt;b&gt;خريطة&lt;/b&gt; 3") && !/<img/.test(none));
  const seen = [];
  const withUrl = S.paper.build(r.lesson, [v], { seed: "k7f2", assetUrl: (p) => { seen.push(p); return "data:image/png;base64,AAAA"; } }).sheet[1];
  assert.deepEqual(seen, ["assets/map.png"]);
  assert.ok(withUrl.includes('<img src="data:image/png;base64,AAAA" alt="&lt;b&gt;خريطة&lt;/b&gt; 3">'));
  const plainItem = S.paper.build(r.lesson, [S.kit.variant(r.lesson.items[0], "k7f2")], { seed: "k7f2" }).sheet[1];
  assert.ok(!plainItem.includes("p-media"));
});

test("kit.check: the app loader rejects items a component cannot show, so the fix request lists them", () => {
  const lesson = lessonWith([
    { id: "q1", skill: "S1", type: "choice", question: "متى؟", options: ["كَتَبَ", "كُتِبَ", "1954"], answer: "كتب" },
    { id: "q2", skill: "S1", type: "passage", text: "يَبْدَأُ العامُ الدِّراسِيُّ في شَهْرِ سِبْتَمْبَر.", questions: { "متى؟": ["سبتمبر", "سبتمبر"] } },
    { id: "q3", skill: "S1", type: "choice", question: "متى؟", options: ["1954", "1962"], answer: "1830" },
    { id: "q4", skill: "S1", type: "cloze", text: "The cat sleeps on the [sofa]." },
    { id: "q5", skill: "S1", type: "choice", question: "متى؟", options: ["1954", "1962"], answer: "1954" }
  ]);
  const r = S.lesson.load(lesson, S.specs, { check: S.kit.check });
  assert.deepEqual(plain(r.accepted), ["q5"]);
  assert.deepEqual(plain(r.rejected.map((x) => [x.id, x.errors[0].rule])), [["q1", "component"], ["q2", "component"], ["q3", "one_of"], ["q4", "has_blank"]]);
  const fix = S.lesson.fixRequest(r);
  assert.ok(fix.includes("fits several options") && fix.includes("no question is left to ask"), fix);
  // without the hook (what `slk.py check` does) only the declared checks run
  const py = S.lesson.load(lesson, S.specs);
  assert.deepEqual(plain(py.accepted), ["q1", "q2", "q5"]);
});

test("kit.lessonKey: a lesson without an id still gets a stable id for its answers", () => {
  assert.equal(S.kit.lessonKey({ id: "dz/3ap/history/t1-d1" }), "dz/3ap/history/t1-d1");
  const a = S.kit.lessonKey({ title: "درس" }), b = S.kit.lessonKey({ id: "", title: "درس" });
  assert.match(a, /^local\/untitled\/[0-9a-z]+$/);
  assert.equal(a, b);
  assert.notEqual(a, S.kit.lessonKey({ title: "درس آخر" }));
});

test("paper.css: every component's style.css is in the bundle", () => {
  for (const c of components()) {
    const css = path.join(c.dir, "style.css");
    if (fs.existsSync(css) && B) assert.ok(B.paper.css().includes(fs.readFileSync(css, "utf8").trim().slice(0, 60)));
  }
});
