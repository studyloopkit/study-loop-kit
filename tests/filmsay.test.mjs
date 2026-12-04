// Study Loop Kit — word-timed films and layouts (contract §8.21, film/README.md "Word-timed reveals", "Layouts"):
// the words' moments (the estimate, parity with tools/slk_filmsay.py on tests/fixtures/filmsay/), each part appearing
// when the narration names it, the key words lit as they are said, a component's steps on the voice's words, the
// caption on the voice, the device voice's boundaries, and every layout module (film/layouts/<name>/): its goldens, a
// pure function of t, escaped, reading direction, light mode, its fallback. Imported by tests/run.mjs.
//
//   SLK_UPDATE_GOLDEN=layouts node tests/run.mjs     rewrite the layouts' golden outputs (or =<layout name>)

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const FILM = path.join(ROOT, "film");
const CORE = ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "voice.js", "film.js", "filmsay.js", "filmstage.js", "filmscene.js", "filmhost.js"];
const UPDATE = process.env.SLK_UPDATE_GOLDEN || "";
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));

function loadKit() {
  const ctx = vm.createContext({ console });
  for (const f of CORE) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "core", f), "utf8"), ctx, { filename: f });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "components.js"), "utf8"), ctx, { filename: "components.js" });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "filmkit.js"), "utf8"), ctx, { filename: "filmkit.js" });
  return ctx.SLK;
}
const S = loadKit();
const lessons = {};
function lessonAt(rel, SLK = S) {
  const key = rel + (SLK === S ? "" : "#2");
  if (!lessons[key]) {
    const r = SLK.lesson.load(fs.readFileSync(path.join(ROOT, rel), "utf8"), SLK.specs);
    lessons[key] = Object.assign({}, r.lesson, { items: r.lesson.items.filter((it) => r.accepted.includes(it.id)) });
  }
  return lessons[key];
}
const LAYOUTS = fs.readdirSync(path.join(FILM, "layouts")).filter((n) => !/^[._]/.test(n) && fs.existsSync(path.join(FILM, "layouts", n, "layout.json"))).sort();
const AR = "film/gallery/sample-ar.lesson.json", FR = "film/gallery/sample-fr.lesson.json";

// a beat with an exact word map: word i said at starts[i] seconds (beat time), base seconds of narration
function timed(beat, starts, base) {
  const n = S.film.sayTokens(beat.text).length;
  assert.equal(starts.length, n, "one moment per word");
  return Object.assign({}, beat, { say: { w: starts.map((s, i) => [s / base, (i + 1 < n ? starts[i + 1] : s + 0.4) / base]), base, how: "clip" } });
}

// ------------------------------------------------------------------ the words' moments

test("say: tokens, weights, phrase ends and the estimate agree with tools/slk_filmsay.py", () => {
  const fx = readJson(path.join(ROOT, "tests", "fixtures", "filmsay", "estimate.json"));
  for (const c of fx.cases) {
    const toks = S.film.sayTokens(c.text);
    assert.deepEqual(plain(toks), c.expect.tokens, c.about + ": tokens");
    assert.deepEqual(plain(toks.map((w) => S.film.sayWeight(w))), c.expect.weights, c.about + ": weights");
    assert.deepEqual(plain(S.film.sayBreaks(toks)), c.expect.breaks, c.about + ": phrase ends");
    assert.deepEqual(plain(S.film.sayEstimate(c.text, c.start, c.length)), c.expect.map, c.about + ": the estimate");
  }
});

test("say: a beat's map in its own time: a clip's map after the 0.3 s lead, else the estimate; a stale map is not used", () => {
  const beat = { id: "b", text: "one two three." };
  const clip = { dur: 2, say: { n: 3, w: [0, 0.5, 0.6, 1.0, 1.2, 1.9], how: "pauses" } };
  const m = S.film.sayBeat(beat, { clip, mode: "clip", base: 2.9 });
  assert.equal(m.how, "clip");
  assert.deepEqual(plain(m.w.map((x) => x.map((v) => Math.round(v * 2.9 * 100) / 100))), [[0.3, 0.8], [0.9, 1.3], [1.5, 2.2]]);
  // a map made for another text (3 words) on a beat of 4 words: the estimate over the clip
  const m2 = S.film.sayBeat({ id: "b", text: "one two three four." }, { clip, mode: "clip", base: 2.9 });
  assert.equal(m2.how, "letters");
  assert.ok(m2.w[0][0] >= 0.3 / 2.9 - 1e-3 && m2.w[3][1] <= (0.3 + 2) / 2.9 + 1e-3);
  assert.equal(S.film.sayBeat(beat, { mode: "device", base: 6 }).how, "device");
  assert.equal(S.film.sayBeat(beat, { base: 6 }).how, "read");
});

test("say: the device voice's word boundaries move the map (heard words where heard, the next ones shifted)", () => {
  const est = { w: [[0.1, 0.2], [0.2, 0.3], [0.3, 0.4], [0.4, 0.5]], base: 10 };
  const live = S.film.sayLive(est, [[1, 0.35]]);
  assert.equal(live.how, "live");
  assert.equal(live.w[1][0], 0.35);
  assert.ok(Math.abs(live.w[2][0] - 0.45) < 1e-9 && Math.abs(live.w[3][0] - 0.55) < 1e-9, "later words shifted by the same offset");
  const two = S.film.sayLive(est, [[0, 0.1], [3, 0.7]]);
  assert.ok(two.w[1][0] > 0.1 && two.w[1][0] < two.w[2][0] && two.w[2][0] < 0.7, "between two heard words: in order");
  assert.equal(S.film.sayLive(est, []), est);
});

// ------------------------------------------------------------------ each part when the voice names it

test("reveals follow the words: each part starts when the narration names it (0.15 s early), never at fixed shares", () => {
  const L = lessonAt(AR);
  const text = "هذا رَسْمٌ مِنَ الكِتاب. أَتَذَكَّرُ: الزَّمانُ يَمْتَدُّ مِنَ الماضي إِلى الحاضِر. حِيلَتي: أَقْرَأُ الخَطَّ مِنَ اليَمين.";
  const n = S.film.sayTokens(text).length, base = 20;
  // a slow first sentence, then a long pause: word 4 (أَتَذَكَّرُ) at 9.0 s, word 11 (حِيلَتي) at 16.0 s
  const starts = [];
  for (let i = 0; i < n; i++) starts.push(i < 4 ? 0.3 + i * 1.2 : i < 11 ? 9 + (i - 4) * 0.6 : 16 + (i - 11) * 0.5);
  const beat = timed({ id: "b", layout: "side", items: ["k1", "k2"], media: { image: "p.jpg", alt: "رَسْم" }, text }, starts, base);
  const c = S.film.cues(beat, L);
  assert.deepEqual(plain(c.parts.map((p) => p.kind === "pic" ? "pic" : p.id)), ["pic", "k1", "k2"]);
  assert.deepEqual(plain(c.tok), [0, 4, 11]);
  assert.ok(Math.abs(c.at[1] * base - 8.85) < 1e-6 && Math.abs(c.at[2] * base - 15.85) < 1e-6, JSON.stringify(c.at));
  // the old share of the letters would have put k1 near a third of the beat: the voice decides now
  assert.ok(Math.abs(c.at[1] - 1 / 3) > 0.05);
  // split() (the frame, the quiz flow, the host) gives the same cuts
  const sp = S.film.split(beat, L, 0.5);
  assert.deepEqual(plain(sp.cuts), plain(c.at));
  assert.equal(sp.k, 1);
  // the key words of the rule: said in its span, lit when said
  assert.ok(c.keys[1].length >= 1 && c.keys[1].every((k) => k.at >= c.at[1]), JSON.stringify(c.keys));
});

test("reveals follow the words without one sentence per part: a part's own words, in order; a part never named sits between", () => {
  const L = lessonAt(FR);
  const text = "Regardons ensemble. Une époque est une longue période du passé. Et maintenant je range les événements, du plus ancien au plus récent.";
  const beat = timed({ id: "b", layout: "card", items: ["f1", "s1"], text }, S.film.sayTokens(text).map((w, i) => 0.3 + i * 0.5), 12);
  const c = S.film.cues(beat, L);
  const ws = S.film.sayTokens(text);
  assert.equal(ws[c.tok[1]], "range", "the sequence comes on «range … événements … ancien»: " + c.tok);
  // a beat whose second item is never named: it comes between the first and the end
  const b2 = timed({ id: "b", layout: "card", items: ["f1", "c1"], text: "Une époque est une longue période du passé, oui oui oui." }, [0.3, 0.8, 1.3, 1.8, 2.3, 2.8, 3.3, 3.8, 4.3, 4.8, 5.3], 6);
  const c2 = S.film.cues(b2, L);
  assert.ok(c2.tok[1] > 0 && c2.tok[1] < 11, "interpolated: " + c2.tok);
  assert.ok(c2.at[1] > 0 && c2.at[1] < 1);
});

test("a beat without a layout or a map keeps the old split (fixed shares, sentence cuts)", () => {
  const L = lessonAt(AR), beat = { id: "b", items: ["f1", "c1"], text: "جُمْلَةٌ أولى. جُمْلَةٌ ثانِيَة." };
  const sp = S.film.split(beat, L, 0.2);
  assert.equal(sp.synced, true);
  assert.deepEqual(plain(sp.cuts), plain(S.film.sentenceCuts(beat.text, 2)));
});

test("key words: a marker sweeps over the whole word as it is said (RTL from the right), outside tags, once", () => {
  const html = "<div class=\"x\" title=\"الزَّمانُ\"><p>الزَّمانُ يَمْتَدُّ، وَالزَّمانُ طَويل</p></div>";
  const keys = [{ word: "الزَّمانُ", at: 0.5 }];
  assert.equal(S.film.markWords(html, keys, 0.4, { base: 10, dir: "rtl" }), html, "not yet said: unchanged");
  const half = S.film.markWords(html, keys, 0.5 + 0.0275, { base: 10, dir: "rtl" });
  assert.match(half, /<p><mark class="fs-kw" style="background-size:50% 42%;background-position:100% 88%">الزَّمانُ<\/mark> يَمْتَدُّ/);
  assert.match(half, /title="الزَّمانُ"/, "never inside an attribute");
  assert.equal((half.match(/<mark/g) || []).length, 1, "the first occurrence only");
  const done = S.film.markWords(html, keys, 0.9, { base: 10, dir: "ltr" });
  assert.match(done, /background-size:100% 42%;background-position:0% 88%/);
  assert.match(S.film.markWords(html, keys, 0.51, { base: 10, light: true }), /background-size:100%/, "light mode: the whole word at once");
  // a word inside a longer word is not marked
  assert.equal(S.film.markWords("<p>وَالزَّمانُ</p>", keys, 1, { base: 10 }), "<p>وَالزَّمانُ</p>");
  // hostile key words are escaped like the slide's text
  assert.doesNotMatch(S.film.markWords("<p>&lt;b&gt;</p>", [{ word: "<b>", at: 0 }], 1, {}), /<b>/);
});

test("a component's steps play on the voice's words (slide.steps), else its own time", () => {
  assert.equal(S.film.stepWarp(0.3, []), 0.3);
  // step 2 starts at the slide's t = 0.5 but is said at u = 0.8 of the part
  const w = (u) => S.film.stepWarp(u, [{ at: 0.5, u: 0.8 }]);
  assert.ok(Math.abs(w(0.8) - 0.5) < 1e-9 && Math.abs(w(0.4) - 0.25) < 1e-9 && w(1) === 1 && w(0) === 0);
  // steps out of order are ignored
  assert.equal(S.film.stepWarp(0.5, [{ at: 0.6, u: 0.7 }, { at: 0.4, u: 0.9 }]), S.film.stepWarp(0.5, [{ at: 0.6, u: 0.7 }]));
  const L = lessonAt(AR), text = "أُرَتِّبُ الأَحْداث: مَجازِرُ 8 ماي 1945، ثُمَّ اِنْدِلاعُ الثَّوْرَةِ 1954، ثُمَّ عيدُ الاِسْتِقْلالِ 1962.";
  const beat = timed({ id: "b", layout: "card", items: ["s1"], text }, S.film.sayTokens(text).map((x, i) => 0.3 + i * 0.6), 10);
  const st = S.film.stepsOf(beat, L, 0, [{ at: 0.2, text: "مَجازِرُ 8 ماي 1945" }, { at: 0.5, text: "اِنْدِلاعُ الثَّوْرَةِ 1954" }, { at: 0.8, text: "عيدُ الاِسْتِقْلالِ 1962" }]);
  assert.equal(st.length, 3);
  assert.ok(st[0].u < st[1].u && st[1].u < st[2].u, JSON.stringify(st));
});

test("the caption follows the voice's own words", () => {
  const text = "أولى. ثانِيَةٌ طَويلَةٌ جِدًّا جِدًّا. ثالِثَة.", chunks = ["أولى.", "ثانِيَةٌ طَويلَةٌ جِدًّا جِدًّا.", "ثالِثَة."];
  const map = { w: [[0.05, 0.1], [0.5, 0.55], [0.55, 0.6], [0.6, 0.65], [0.65, 0.7], [0.9, 0.95]] };
  assert.equal(S.film.captionSay(chunks, map, 0.3), "أولى.", "the first sentence until the next is said (the letters' share would have moved on)");
  assert.equal(S.film.captionSay(chunks, map, 0.52), chunks[1]);
  assert.equal(S.film.captionSay(chunks, map, 0.95), "ثالِثَة.");
  assert.equal(S.film.captionSay(chunks, null, 0.5), null);
  assert.equal(S.film.sayTokens(text).length, 6);
});

// ------------------------------------------------------------------ the layout modules

const wants = (name) => UPDATE === "1" || UPDATE === "film" || UPDATE === "layouts" || UPDATE.split(",").includes(name);
function runLayout(SLK, name, c) {
  const L = lessonAt(c.lesson, SLK), ctx = SLK.film.ctx(L, null, (p) => "pictures/" + p);
  const beat = Object.assign({}, c.beat);
  beat.say = SLK.film.sayBeat(beat, { base: c.base || 8 });
  return (c.t || [0, 0.5, 1]).map((t) => SLK.film.layoutHtml(name, beat, L, ctx, t, { title: L.title, index: 1, light: !!c.light }));
}

test("layouts: every folder of film/layouts is in app/filmkit.js, with its metadata, css and goldens", () => {
  assert.ok(LAYOUTS.length >= 7, "the first layouts");
  assert.deepEqual(plain(Object.keys(S.filmkit.layouts).sort()), LAYOUTS);
  for (const n of LAYOUTS) {
    const sp = S.filmkit.layouts[n];
    assert.equal(sp.name, n);
    assert.equal(typeof S.filmLayouts[n], "function");
    assert.equal(S.filmLayouts[n].spec, sp);
    assert.ok(typeof S.filmLayouts[n].css === "string" && S.filmLayouts[n].css.includes(".fl-" + n), n + " css uses its own class");
    for (const l of ["ar", "fr", "en"]) assert.ok(sp.label[l], n + " label " + l);
    assert.ok(Array.isArray(sp.fits) && sp.fits.length && sp.rank >= 1, n + " fits and rank");
    assert.ok(sp.when && sp.about_ar && sp.about_fr, n + " when, about_ar, about_fr");
  }
  // every beat shape has a layout, and the card draws them all (the fallback)
  for (const shape of ["title", "recap", "question", "busy", "picture", "picture_rule", "picture_only", "two", "rule", "rules", "any"]) {
    assert.ok(LAYOUTS.some((n) => S.filmkit.layouts[n].fits.includes(shape)), shape);
  }
  assert.ok(["question", "busy", "recap", "any"].every((s) => S.filmkit.layouts.card.fits.includes(s)));
});

for (const name of LAYOUTS) {
  test(`layout ${name}: goldens, a pure function of t, escaped, light mode`, () => {
    const dir = path.join(FILM, "layouts", name, "golden");
    const cases = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".json") && !f.endsWith(".out.json")).sort() : [];
    if (!cases.length) assert.fail(name + ": add golden/<case>.json (SLK_UPDATE_GOLDEN=" + name + ")");
    const S2 = loadKit();
    for (const f of cases) {
      const c = readJson(path.join(dir, f)), out = runLayout(S, name, c);
      const gold = path.join(dir, f.replace(/\.json$/, ".out.json"));
      if (wants(name)) fs.writeFileSync(gold, JSON.stringify({ t: c.t, out }, null, 1) + "\n");
      assert.deepEqual(out, readJson(gold).out, name + "/" + f + " golden");
      assert.deepEqual(runLayout(S2, name, c), out, name + "/" + f + ": another context, the same scene");
      for (const h of out) {
        assert.ok(h.startsWith("<div class=\"fl fl-" + name), name + "/" + f + ": its own root");
        assert.ok(!/NaN|undefined|Infinity|\[object/.test(h), name + "/" + f + ": " + h.slice(0, 200));
        if (c.light) assert.ok(!/blur\(|perspective\(/.test(h), name + "/" + f + " light: no blur, no 3D");
      }
    }
  });
}

test("layouts: hostile texts are escaped; Arabic pictures on the right, French on the left; a picture missing falls back to the card", () => {
  const evil = "<img src=x onerror=alert(1)> «x» & <b>b</b>";
  for (const [rel, rtl] of [[AR, true], [FR, false]]) {
    const L = lessonAt(rel), ctx = S.film.ctx(L, null, (p) => "pictures/" + p);
    const media = { image: "p.jpg", size: [1200, 1600], crop: [10, 20, 40, 25], alt: evil };
    for (const name of LAYOUTS) {
      for (const items of [[], ["k1"], ["k1", "f1"], ["c1"]]) {
        const beat = { id: "b", layout: name, items, media: name === "compare" || name === "desk" ? undefined : media, text: evil + " " + evil };
        beat.say = S.film.sayBeat(beat, { base: 6 });
        for (const t of [0, 0.3, 0.8, 1]) {
          const h = S.film.layoutHtml(name, beat, L, ctx, t, { title: evil, index: 0 });
          assert.ok(!/<img src=x|<b>b<\/b>/.test(h), name + ": " + h.slice(0, 300));
          assert.ok(!/NaN|undefined/.test(h), name + " " + items + " t=" + t);
        }
      }
    }
    // side: the picture's print on the reading-start side
    const beat = { id: "b", layout: "side", items: ["k1"], media, text: "x" };
    const h = S.film.layoutHtml("side", beat, L, ctx, 1, {});
    const left = +/class="fl-side-print" style="left:([0-9.]+)px/.exec(h)[1];
    assert.ok(rtl ? left > 640 : left < 640, rel + ": the print at " + left);
    // no address for the picture: the card instead of an empty frame
    const none = S.film.layoutHtml("side", beat, L, S.film.ctx(L), 1, {});
    assert.match(none, /^<div class="fl fl-side" dir="(rtl|ltr)" lang="(ar|fr)"><div class="fl-card-in"/);
  }
});

test("layouts in compose: the layout draws the board, effects still apply, an unknown layout is the plain frame, never a crash", () => {
  const L = lessonAt(AR), ctx = S.film.ctx(L, null, (p) => "pictures/" + p);
  const media = { image: "p.jpg", size: [1200, 1600], crop: [10, 20, 40, 25], alt: "رَسْم" };
  const c = S.film.compose({ id: "b", layout: "side", items: ["k1"], media, text: "رَسْم. أَتَذَكَّرُ: الزَّمانُ يَمْتَدّ.", effect: "part_banner" }, L, ctx, 0.6, { title: L.title });
  assert.match(c.board.html, /fl fl-side/);
  assert.equal(c.effect, "part_banner");
  const p = S.film.compose({ id: "b", layout: "nope", items: ["f1"] }, L, ctx, 0.6, { title: L.title });
  assert.equal(p.board.html.replace(/^<div class="fs-area"[^>]*>/, "").replace(/<\/div>$/, ""), S.film.frame({ id: "b", layout: "nope", items: ["f1"] }, L, ctx, 0.6, L.title));
  // a layout that throws leaves the plain frame
  const S3 = loadKit(), L3 = lessonAt(AR, S3);
  S3.filmLayouts.card = () => { throw new Error("broken"); };
  const c3 = S3.film.compose({ id: "b", layout: "card", items: ["f1"] }, L3, S3.film.ctx(L3), 0.5, {});
  assert.ok(c3.board.html.length > 40 && !/fl-card/.test(c3.board.html));
  // the question flow on a desk beat: its thinking time and answer still come
  const q = S.film.quizPlan([{ id: "q", layout: "desk", items: ["c1"] }], L, {})[0];
  assert.ok(q && q.type === "choice");
  const think = S.film.compose({ id: "q", layout: "desk", items: ["c1"], text: "x" }, L, ctx, 0.75, { quiz: q, base: 6 });
  assert.ok(+/class="fs-area" style="left:([0-9.]+)px/.exec(think.board.html)[1] >= S.film.QUIZ_COL, "the question's column is cut from the area (the board is never scaled)");
  assert.match(think.board.html, /fl fl-desk/);
});

test("the host: off where the layout fills the screen, a little bigger and pointing at each part on an explain beat", () => {
  const L = lessonAt(AR), media = { image: "p.jpg", size: [1200, 1600], crop: [10, 20, 40, 25], alt: "رَسْم" };
  assert.equal(S.film.hostBeat({ id: "b", layout: "bleed", items: ["k1"], media }, L).on, false);
  assert.equal(S.film.hostBeat({ id: "b", layout: "compare", items: ["k1", "f1"] }, L).on, false);
  const ex = S.film.hostBeat({ id: "b", layout: "side", items: ["k1", "k2"], media }, L);
  assert.deepEqual(plain(ex), { on: true, role: "explain", why: "" });
  assert.equal(S.film.hostBeat({ id: "b", layout: "desk", items: ["c1"] }, L).role, "beat", "a question: still small");
  assert.ok(S.film.HOST.SIZE.explain > S.film.HOST.SIZE.beat);
  const text = "رَسْم. أَتَذَكَّرُ: الزَّمانُ يَمْتَدُّ مِنَ الماضي. حِيلَتي: أَقْرَأُ الخَطَّ مِنَ اليَمين.";
  const beat = timed({ id: "b", layout: "side", items: ["k1", "k2"], media, text }, S.film.sayTokens(text).map((x, i) => 0.3 + i * 0.7), 10);
  const at = S.film.cues(beat, L).at[1];
  const pose = (t) => /data-pose="([a-z]+)"/.exec(S.film.compose(beat, L, S.film.ctx(L), t, { base: 10, host: { name: "finch" } }).host.html)[1];
  assert.equal(pose(at + 0.05), "point", "points at the rule as the voice names it");
});
