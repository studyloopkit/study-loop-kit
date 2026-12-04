// Study Loop Kit — the film's scene (app/core/filmscene.js, contract §8.23): the framed board and its area, the top
// row, the caption pill with the word being said, the illustrations as actors (film/art/<pack>/, a unit's art/), the
// moments' rooms, book pictures at their honest size. Imported by tests/run.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const ART = path.join(ROOT, "film", "art");
const CORE = ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "voice.js", "film.js", "filmsay.js", "filmstage.js", "filmscene.js", "filmhost.js"];
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const UPDATE = process.env.SLK_UPDATE_GOLDEN || "";

function loadKit(skip = []) {
  const ctx = vm.createContext({ console });
  for (const f of CORE) if (!skip.includes(f)) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "core", f), "utf8"), ctx, { filename: f });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "components.js"), "utf8"), ctx, { filename: "components.js" });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "filmkit.js"), "utf8"), ctx, { filename: "filmkit.js" });
  return ctx.SLK;
}
const S = loadKit();
function lessonAt(rel, SLK = S) {
  const r = SLK.lesson.load(fs.readFileSync(path.join(ROOT, rel), "utf8"), SLK.specs);
  return Object.assign({}, r.lesson, { items: r.lesson.items.filter((it) => r.accepted.includes(it.id)) });
}
const SAMPLE = { ar: lessonAt("film/gallery/sample-ar.lesson.json"), fr: lessonAt("film/gallery/sample-fr.lesson.json") };
const PACKS = fs.existsSync(ART) ? fs.readdirSync(ART).filter((n) => fs.existsSync(path.join(ART, n, "pack.json"))).sort() : [];
const A = S.film.AREA;
const inside = (b, r) => b.x >= r.x - 0.6 && b.y >= r.y - 0.6 && b.x + b.w <= r.x + r.w + 0.6 && b.y + b.h <= r.y + r.h + 0.6;
const apart = (a, b) => a.x + a.w <= b.x + 0.6 || b.x + b.w <= a.x + 0.6 || a.y + a.h <= b.y + 0.6 || b.y + b.h <= a.y + 0.6;

// ------------------------------------------------------------------ the stage

test("the stage: the board's area sits inside the panel, under the top row and above the caption pill; the layers' order", () => {
  const G = S.film.GEOM;
  assert.deepEqual(plain(A), { x: 56, y: 78, w: 1168, h: 496 });
  assert.ok(A.y >= 74 && A.y + A.h <= 578 && A.x >= G.panel.l + 20 && A.x + A.w <= 1280 - G.panel.r - 20);
  assert.equal(G.scale, 1.5, "the MP4 is the stage at 1.5");
  assert.deepEqual(plain(S.film.LAYERS), ["bg", "frame", "host", "board", "band", "over", "quiz", "top", "cap", "mark"]);
  const L = SAMPLE.ar, ctx = S.film.ctx(L), beat = { id: "b", items: ["k1"], text: "أَتَذَكَّرُ القاعِدَة." };
  const c = S.film.compose(beat, L, ctx, 0.5, { title: L.title, index: 1, cap: { chunks: S.film.captions(beat.text) } });
  const html = S.film.stageHtml(c), order = ["fs-bg", "fs-frame", "fs-board", "fs-top", "fs-cap"].map((k) => html.indexOf("class=\"" + k));
  assert.ok(order.every((x, i) => x >= 0 && (i === 0 || x > order[i - 1])), "back to front: " + order);
  assert.match(c.frame.html, /fs-panel/);
  assert.match(c.board.html, /^<div class="fs-area" style="left:56px;top:78px;width:1168px;height:496px">/);
  // an older page (no filmscene.js): the frame on the whole stage, no scene layers, never a crash
  const S0 = loadKit(["filmscene.js"]), L0 = lessonAt("film/gallery/sample-ar.lesson.json", S0);
  const c0 = S0.film.compose(beat, L0, S0.film.ctx(L0), 0.5, { title: L0.title, cap: { chunks: ["x"] } });
  assert.equal(c0.frame, undefined);
  assert.equal(c0.cap, undefined);
  assert.doesNotMatch(c0.board.html, /fs-area/);
});

test("the top row: the film's ribbon and the book's page chip at the reading start; none over the title card; an effect may own it", () => {
  const L = Object.assign({}, SAMPLE.ar, { skills: SAMPLE.ar.skills.map((s, i) => Object.assign({}, s, i === 0 ? { pages: "18-19" } : {})) });
  const ctx = S.film.ctx(L), top = (beat, o) => S.film.sceneTop(beat, L, ctx, Object.assign({ title: "<b>عُنْوان</b> الفيلْم", index: 1 }, o || {}));
  const t = top({ id: "b", items: ["k1"] });
  assert.match(t.html, /^<div class="fs-top-in fs-top-r" dir="rtl" lang="ar"><span class="fs-top-rib">&lt;b&gt;عُنْوان&lt;\/b&gt; الفيلْم<\/span>/, "escaped, at the right in Arabic");
  assert.match(t.html, /<span class="fs-top-pg" dir="ltr"><i>ص<\/i> 18-19<\/span>/);
  assert.equal(top({ id: "t", items: [] }, { index: 0 }), null, "the title card is its own heading");
  assert.ok(top({ id: "r", items: [], recap: true }, { index: 5 }), "the recap keeps the ribbon");
  const fr = S.film.sceneTop({ id: "b", items: ["k1"] }, SAMPLE.fr, S.film.ctx(SAMPLE.fr), { title: "Titre", index: 1 });
  assert.match(fr.html, /fs-top-l" dir="ltr"/);
  // part_banner draws the top row itself (effect.json "top"): the scene leaves the row to it
  assert.equal(S.filmkit.effects.part_banner.top, true);
  const c = S.film.compose({ id: "b", items: ["k1"], effect: "part_banner" }, L, ctx, 0.5, { title: "t", index: 1 });
  assert.equal(c.top, null);
  assert.ok(S.film.compose({ id: "b", items: ["k1"] }, L, ctx, 0.5, { title: "t", index: 1 }).top);
});

// ------------------------------------------------------------------ captions

test("the caption pill: the sentence being said, the word being said lit, the words to come lighter; escaped; none while the child thinks", () => {
  const L = SAMPLE.ar, ctx = S.film.ctx(L);
  const beat = { id: "b", items: ["k1"], text: "هذا قَلْبُكِ يَدُقّ. وَعَدَدُ دَقّاتِهِ في دَقيقَةٍ واحِدَة <b>اسْمُهُ</b> النَّبْض." };
  beat.say = S.film.sayBeat(beat, { base: 9 });
  const chunks = S.film.captions(beat.text), words = S.film.sayTokens(beat.text);
  const cap = (u, o) => S.film.sceneCap(beat, ctx, u, { cap: Object.assign({ chunks, who: "عُصْفور" }, o || {}) });
  const at = (k) => (beat.say.w[k][0] + beat.say.w[k][1]) / 2;
  const mid = cap(at(1)).html;
  assert.match(mid, /^<div class="fs-cap-in fs-cap-r" dir="rtl" lang="ar"><div class="fs-cap-pill"><b class="fs-cap-who">عُصْفور<\/b><span class="fs-cap-tx">/);
  assert.match(mid, /<span class="fs-cap-said">هذا<\/span> <mark class="fs-cap-now">قَلْبُكِ<\/mark> <span class="fs-cap-next">/, "said, now, to come");
  // every word is lit in its turn, whole (never a split Arabic word), and every word of the chunk is there
  for (let k = 0; k < words.length; k++) {
    const h = cap(at(k)).html, now = /<mark class="fs-cap-now">([^<]*)<\/mark>/.exec(h);
    assert.ok(now, "word " + k + " lit");
    assert.equal(now[1], S.kit.show(words[k], ctx));
    assert.doesNotMatch(h, /<b>اسْمُهُ/, "escaped");
  }
  assert.match(cap(at(words.length - 1)).html, /&lt;b&gt;اسْمُهُ&lt;\/b&gt;/);
  assert.doesNotMatch(cap(0).html, /fs-cap-now|fs-cap-said/, "before the first word: the sentence waits, nothing lit");
  assert.equal(cap(at(3)).html, cap(at(3)).html, "the same moment, the same pill");
  // the pill leaves the host its corner
  assert.match(cap(0.5, { host: true }).html, /fs-cap-in fs-cap-r fs-cap-host"/);
  assert.match(cap(0.5, { host: "big" }).html, /fs-cap-host fs-cap-big"/);
  // a recitation shows its credit; no word map: the chunk by its letters, nothing lit
  assert.match(cap(0.5, { credit: "<x> القارِئ" }).html, /🎧 &lt;x&gt; القارِئ/);
  const noMap = S.film.sceneCap({ id: "b", text: beat.text }, ctx, 0.5, { cap: { chunks } });
  assert.ok(noMap.html.length > 60 && !/fs-cap-now/.test(noMap.html));
  assert.equal(S.film.sceneCap(beat, ctx, 0.5, {}), null, "no caption data: no layer");
  // a question beat: the caption while the voice asks, none during the thinking time and the answer
  const q = { id: "q", items: ["c1"], text: "ما الجَواب؟" }, plan = S.film.quizPlan([q], L, {})[0], D = 4 + plan.think + plan.reveal;
  const comp = (s) => S.film.compose(q, L, ctx, s / D, { quiz: plan, base: 4, cap: { chunks: S.film.captions(q.text) } });
  assert.ok(comp(2).cap && comp(2).cap.html.includes("fs-cap-pill"));
  assert.equal(comp(4 + 2).cap, null);
  assert.equal(comp(D - 0.2).cap, null);
});

test("cueOf: when the voice says a word (its nth time); a number in digits or as the voice says it", () => {
  const L = SAMPLE.ar;
  const beat = { id: "b", items: [], text: "هَيّا نَعُدُّ مَعًا: عَشَرَة، عِشْرون، ثَلاثون، أَرْبَعون! أَرْبَعونَ في نِصْفِ دَقيقَة… إِذَنْ ثَمانونَ في الدَّقيقَة!" };
  beat.say = S.film.sayBeat(beat, { base: 14 });
  const c = (w, n) => S.film.cueOf(beat, L, w, n), t = ["10", "20", "30", "40", "80"].map((n) => c(n));
  assert.ok(t.every((x) => typeof x === "number"), JSON.stringify(t));
  assert.ok(t.every((x, i) => i === 0 || x > t[i - 1]), "in the order they are said");
  assert.ok(c("40", 2) > c("40", 1) && c("40", 2) < c("80"));
  assert.equal(c("7"), null);
  assert.equal(c("دَقيقَة"), c("دقيقة"), "found without its vowel marks");
  assert.equal(c(""), null);
  const fr = { id: "b", items: [], text: "On compte : dix, vingt, trente, quarante !" };
  assert.ok(S.film.cueOf(fr, SAMPLE.fr, "30") > S.film.cueOf(fr, SAMPLE.fr, "20"));
});

// ------------------------------------------------------------------ illustrations

test("art packs: every folder of film/art is in app/filmkit.js, every sprite a data: picture with its tags in ar / fr / en", () => {
  assert.ok(PACKS.includes("demo"), "the kit's own pack");
  assert.deepEqual(plain(Object.keys(S.filmkit.art).sort()), PACKS);
  for (const p of PACKS) {
    const spec = readJson(path.join(ART, p, "pack.json"));
    assert.equal(spec.name, p);
    assert.equal(spec.drawing, true);
    assert.ok(spec.licence && spec.licence.name && spec.licence.credit, p + " licence");
    for (const [n, sp] of Object.entries(spec.sprites)) {
      assert.match(S.filmArt[p][n], /^data:image\/(svg\+xml|png);base64,/, p + "/" + n);
      for (const l of ["ar", "fr", "en"]) assert.ok(sp.tags[l].length >= 3, p + "/" + n + " tags " + l);
      const file = path.join(ART, p, sp.file), src = fs.readFileSync(file, "utf8");
      assert.ok(fs.statSync(file).size <= 60 * 1024, n + " weighs too much");
      if (sp.file.endsWith(".svg")) assert.doesNotMatch(src, /<script|<foreignObject|\son[a-z]+\s*=|href\s*=\s*["'](?!#)|<image|<text\b/i, n + ": a drawing only");
      const a = S.film.art({}, n);
      assert.deepEqual(plain(a.size), sp.size);
      assert.equal(S.film.art({}, p + "/" + n).src, a.src, "a pack's name before a slash");
    }
  }
  for (const n of ["heart", "child_sit_girl", "child_sit_boy", "child_sleep", "stopwatch", "fingers", "stethoscope"]) assert.ok(S.filmkit.art.demo.sprites[n], "demo/" + n);
  assert.equal(S.film.art({}, "no_such_sprite"), null);
  // the film's own picture (the unit's art/ folder: ctx.art) comes before a pack's of the same name
  const own = { src: "art/heart.png", size: [300, 300] };
  assert.equal(S.film.art({ art: (n) => (n === "heart" ? own : null) }, "heart"), own);
});

test("scenePlan: illustrations, an effect's room, the host's and the question's columns are cut from the area; the content keeps the rest", () => {
  const L = SAMPLE.ar, ctx = S.film.ctx(L), plan = (beat, o) => S.film.scenePlan(beat, L, ctx, Object.assign({ index: 2 }, o || {}));
  const p0 = plan({ id: "b", items: ["k1"] });
  assert.deepEqual(plain(p0.area), plain(A));
  assert.equal(p0.actors.length, 0);
  assert.equal(p0.scene, false);
  // one illustration beside a card: a column at the end of the reading line (left in Arabic), as tall as the area
  const p1 = plan({ id: "b", items: ["k1"], art: [{ sprite: "heart" }] });
  assert.equal(p1.actors.length, 1);
  assert.ok(inside(p1.actors[0], A) && apart(p1.actors[0], p1.area), JSON.stringify([p1.actors[0], p1.area]));
  assert.ok(p1.actors[0].x < p1.area.x && p1.actors[0].h >= 0.85 * A.h, "at the left, large");
  assert.ok(p1.area.w >= 0.55 * A.w && inside(p1.area, A));
  const p1s = plan({ id: "b", items: ["k1"], art: [{ sprite: "heart", side: "start" }] });
  assert.ok(p1s.actors[0].x > p1s.area.x, "side start: the right in Arabic");
  const fr = S.film.scenePlan({ id: "b", items: ["k1"], art: [{ sprite: "heart" }] }, SAMPLE.fr, S.film.ctx(SAMPLE.fr), { index: 2 });
  assert.ok(fr.actors[0].x > fr.area.x, "French: the column at the right");
  // two with content: an upper band, the content under them
  const p2 = plan({ id: "b", items: ["k1"], art: [{ sprite: "child_sleep" }, { sprite: "heart" }] });
  assert.equal(p2.actors.length, 2);
  assert.ok(p2.actors.every((a) => inside(a, A) && apart(a, p2.area)) && apart(p2.actors[0], p2.actors[1]));
  assert.ok(p2.area.y > A.y + 0.5 * A.h && p2.area.w === A.w);
  assert.ok(p2.actors[0].x > p2.actors[1].x, "the first at the reading start (right in Arabic)");
  // a scene: no part, illustrations and a moment: no title card, the pills' room at the foot, the actors over it
  const sc = plan({ id: "b", items: [], art: [{ sprite: "child_sit_girl", glow: true }, { sprite: "heart" }], effect: "sound_pills" });
  assert.equal(sc.scene, true);
  assert.ok(sc.room && sc.room.y > A.y + 0.6 * A.h && sc.room.w === A.w);
  assert.ok(sc.actors.every((a) => inside(a, A) && apart(a, sc.room)));
  assert.ok(sc.actors[0].h / 720 >= 0.4, "characters stand large: " + sc.actors[0].h);
  assert.equal(sc.actors[0].glow, true);
  assert.equal(sc.actors[1].beat, true, "the heart beats by itself");
  assert.equal(plan({ id: "t", items: [], art: [{ sprite: "heart" }] }, { index: 0 }).scene, false, "the first beat keeps its title");
  // the drawing looks toward the middle of the board (it faces left: mirrored when it stands at the left)
  assert.equal(S.filmkit.art.demo.sprites.child_sit_girl.faces, "left");
  assert.equal(sc.actors[0].flip, false, "at the right, facing left: as drawn");
  assert.equal(plan({ id: "b", items: ["k1"], art: [{ sprite: "child_sit_girl" }] }).actors[0].flip, true);
  // a glow only where asked; unknown sprites are left out; at most 3
  assert.equal(plan({ id: "b", items: ["k1"], art: [{ sprite: "child_sit_girl" }] }).actors[0].glow, false);
  assert.equal(plan({ id: "b", items: ["k1"], art: [{ sprite: "nope" }, "heart", "stopwatch", "fingers", "stethoscope"] }).actors.length, 3);
  // an effect that owns the board: beside content it takes the larger part at the reading start
  const cn = plan({ id: "b", items: ["k1"], effect: "counter" });
  assert.ok(cn.room.w > cn.area.w && cn.room.x > cn.area.x && apart(cn.room, cn.area));
  // a key-word pill's room keeps the whole width, under the illustration too
  const kp = plan({ id: "b", items: ["k1"], art: [{ sprite: "heart" }], effect: "key_pill" });
  assert.equal(kp.room.w, A.w);
  assert.ok(apart(kp.actors[0], kp.room) && apart(kp.area, kp.room) && apart(kp.actors[0], kp.area));
  // the host's column on the title, the question's column on a question beat
  assert.equal(plan({ id: "t", items: [] }, { index: 0, hostRoom: 226 }).area.x, 226);
  assert.equal(plan({ id: "t", items: [] }, { index: 0, hostRoom: 226 }).area.w, A.w - (226 - A.x));
  // an item's own art
  const Li = Object.assign({}, L, { items: L.items.map((it) => (it.id === "k1" ? Object.assign({}, it, { art: [{ sprite: "stopwatch" }] }) : it)) });
  assert.equal(S.film.scenePlan({ id: "b", items: ["k1"] }, Li, ctx, { index: 2 }).actors[0].name, "stopwatch");
});

test("the illustrations' layer: goldens, a pure function of the beat's time, at rest at t = 1, light mode still, names escaped", () => {
  for (const p of PACKS) {
    const dir = path.join(ART, p, "golden");
    const cases = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".json") && !f.endsWith(".out.json")).sort() : [];
    assert.ok(cases.length >= 2, p + ": golden cases");
    for (const f of cases) {
      const c = readJson(path.join(dir, f));
      const run = (SLK) => {
        const L = lessonAt("film/gallery/sample-" + c.lang + ".lesson.json", SLK), ctx = SLK.film.ctx(L), beat = Object.assign({}, c.beat);
        beat.say = SLK.film.sayBeat(beat, { base: c.base });
        const plan = SLK.film.scenePlan(beat, L, ctx, { index: c.index });
        return plain({ area: plan.area, room: plan.room, actors: plan.actors.map((a) => [a.name, a.x, a.y, a.w, a.h, a.flip]),
          // the pictures themselves are long data: URLs: the golden keeps their place and motion
          frames: c.t.map((t) => SLK.film.sceneActors(plan, beat, L, ctx, t, { light: !!c.light, base: c.base }).replace(/src="data:[^"]*"/g, "src=\"…\"")) });
      };
      const out = run(S), gold = path.join(dir, f.replace(/\.json$/, ".out.json"));
      if (UPDATE === "all" || UPDATE === "film" || UPDATE.split(",").includes(p) || UPDATE.split(",").includes("art")) fs.writeFileSync(gold, JSON.stringify(out, null, 1) + "\n");
      assert.ok(fs.existsSync(gold), "run SLK_UPDATE_GOLDEN=art node tests/run.mjs to write " + path.relative(ROOT, gold));
      assert.deepEqual(out, readJson(gold), p + "/" + f + " golden");
      assert.deepEqual(run(loadKit()), out, "another context, the same layer");
      const all = out.frames.join("");
      assert.doesNotMatch(all, /NaN|undefined|Infinity|\[object/);
      const rest = out.frames[out.frames.length - 1];
      assert.doesNotMatch(rest, /class="fs-actor" [^>]*opacity:0\.[0-9]/, "everyone is there at the end");
      if (c.light) {
        assert.equal(new Set(out.frames.filter((x) => x)).size <= 1, true, "light mode: still");
        assert.doesNotMatch(all, /fs-actor-sh/);
      }
    }
  }
  // a hostile name never reaches the page as markup (the outline reader refuses it; the layer escapes what it gets)
  const L = SAMPLE.ar, ctx = Object.assign(S.film.ctx(L), { art: () => ({ src: "x\" onerror=\"alert(1)", size: [100, 100] }) });
  const beat = { id: "b", items: [], art: [{ sprite: "a\"><script>" }] };
  const html = S.film.sceneActors(S.film.scenePlan(beat, L, ctx, { index: 1 }), beat, L, ctx, 1, {});
  assert.doesNotMatch(html, /<script|" onerror="/);
});

test("the outline keeps a beat's art (both readers: tests/fixtures/filmkit/11, 12); film() and plan() carry it", () => {
  const L = lessonAt("packs/dz/3ap/history/t1-d1/lesson.json");
  const o = S.film.outline({ slk: 1, kind: "outline", lesson: L.id, beats: [{ id: "b1", intent: "x", items: [], art: ["heart", { sprite: "stopwatch", size: 0.5, nope: 1 }] }] }, { lesson: L });
  assert.equal(o.ok, true);
  assert.deepEqual(plain(o.outline.beats[0].art), [{ sprite: "heart" }, { sprite: "stopwatch", size: 0.5 }]);
  assert.deepEqual(plain(S.film.film(o.outline, { beats: [{ id: "b1", text: "x" }] })[0].art), plain(o.outline.beats[0].art));
  assert.deepEqual(plain(S.film.plan(o.outline, L).beats[0].art), plain(o.outline.beats[0].art));
});

// ------------------------------------------------------------------ book pictures

test("book pictures: never past their own pixels × 1.25 on the 1080p frame; the print from my book; a light soften only above their own size", () => {
  const m = { image: "sources/p19.jpg", size: [1239, 1754], crop: [9, 23, 20, 22], alt: "تِلْميذَةٌ <b>" }, H = S.film.HONEST;
  assert.ok(Math.abs(H - 1.25 / 1.5) < 1e-9);
  const pw = 0.20 * 1239, ph = 0.22 * 1754, hb = S.film.honest(m, [900, 500]);
  assert.ok(hb[0] <= pw * H + 0.1 && hb[1] <= ph * H + 0.1, JSON.stringify(hb));
  assert.deepEqual(plain(S.film.honest(m, [100, 100])), [100, 100], "a small box stays");
  assert.deepEqual(plain(S.film.honest({ image: "x.jpg" }, [900, 500])), [900, 500], "no size known: the box");
  const z = S.film.printSize(m, [900, 500]);
  assert.ok(z[0] / pw <= H + 0.001 && z[1] / ph <= H + 0.001 && Math.abs(z[0] / z[1] - pw / ph) < 0.01);
  const ctx = S.film.ctx(SAMPLE.ar, null, (p) => "pictures/" + p), fig = S.film.bookPrint(m, "pictures/p19.jpg", ctx, [900, 500], {});
  assert.match(fig, /^<figure class="fs-print" style="width:[0-9.]+px;transform:rotate\(1\.6deg\)"><span class="fs-print-tag">مِنْ كِتابي<\/span>/);
  assert.match(fig, /<figcaption>تِلْميذَةٌ &lt;b&gt;<\/figcaption>/);
  assert.match(fig, /fs-print-img fs-soft/, "drawn at × 1.25: softened");
  assert.doesNotMatch(S.film.bookPrint(m, "u", ctx, [120, 180], {}), /fs-soft/, "under its own size: as it is");
  assert.equal(S.film.softPic(m, [pw / 1.5, ph / 1.5]), false);
  assert.equal(S.film.bookPrint(m, "", ctx, [900, 500]), "");
  // every layout that shows a book picture keeps it honest: the sharp picture's box never exceeds its pixels × H
  const L = SAMPLE.ar, text = "هذا رَسْمٌ مِنَ الكِتاب. أَتَذَكَّرُ القاعِدَة.";
  for (const name of ["side", "zoom", "bleed", "card"]) {
    const beat = { id: "b", layout: name, items: ["k1"], media: [m], text };
    beat.say = S.film.sayBeat(beat, { base: 10 });
    for (const t of [0.05, 0.3, 0.6, 1]) {
      const html = S.film.compose(beat, L, ctx, t, { title: "t", index: 1 }).board.html;
      for (const mm of html.matchAll(/<span class="slk-pic (?!fl-region|fl-zoom-img)[^"]*"[^>]*style="[^"]*width:([0-9.]+)px;height:([0-9.]+)px/g)) {
        assert.ok(+mm[1] <= pw * H + 0.6 && +mm[2] <= ph * H + 0.6, name + " t=" + t + ": " + mm[1] + " × " + mm[2]);
      }
    }
  }
  // the picture slide on the stage is the print
  assert.match(S.film.picSlide(m, ctx, 1), /sl-pic-book[\s\S]*fs-print/);
});

// ------------------------------------------------------------------ moments

test("moments: an effect's room, the voice's cues and the illustrations reach it; nothing is drawn over the top row or the caption", () => {
  const L = SAMPLE.ar, ctx = S.film.ctx(L);
  for (const n of ["sound_pills", "key_pill", "counter", "heartbeat"]) assert.ok(S.filmkit.effects[n].room, n + " has its room");
  // sound pills: each pops when the voice says the word that time
  const b3 = { id: "b3", items: [], text: "هَلْ تَسْمَعينَه؟ دُق، دُق، دُق!", art: [{ sprite: "child_sit_girl", glow: true }, { sprite: "heart" }], effect: "sound_pills", params: { word: "دُق", count: 3 } };
  b3.say = S.film.sayBeat(b3, { base: 8 });
  const cue = (k) => S.film.cueOf(b3, L, "دُق", k), shown = (t) => (S.film.compose(b3, L, ctx, t, { index: 2, seconds: 8 }).over.html.match(/class="fx-sound_pills-p[^"]*"(?! style="opacity:0")/g) || []).length;
  assert.equal(shown(cue(1) - 0.01), 0);
  assert.equal(shown((cue(1) + cue(2)) / 2), 1);
  assert.equal(shown((cue(2) + cue(3)) / 2), 2);
  assert.equal(shown(1), 3);
  const c3 = S.film.compose(b3, L, ctx, 1, { index: 2 });
  assert.doesNotMatch(c3.board.html, /sl-title/, "a scene: no title card under the illustrations");
  assert.match(c3.board.html, /fs-actors[\s\S]*fs-actor-glow[\s\S]*<div class="fs-area"/);
  const box = /class="fx-sound_pills"[^>]*style="left:([0-9.]+)px;top:([0-9.]+)px;width:([0-9.]+)px;height:([0-9.]+)px/.exec(c3.over.html);
  assert.ok(+box[2] >= 74 && +box[2] + +box[4] <= 578, "inside the area: " + box.slice(1));
  // the counter counts on the voice's numbers, then its operation card
  const b6 = { id: "b6", items: [], text: "نَعُدُّ مَعًا: عَشَرَة، عِشْرون، ثَلاثون، أَرْبَعون! إِذَنْ ثَمانونَ في الدَّقيقَة!", effect: "counter", params: { from: 10, to: 40, step: 10, equals: "80 = 2 × 40", unit: "دَقَّة" } };
  b6.say = S.film.sayBeat(b6, { base: 10 });
  const val = (t) => /<b class="fx-counter-n"[^>]*><i[^>]*>([0-9]+)<\/i>/.exec(S.film.compose(b6, L, ctx, t, { index: 5, seconds: 10 }).over.html)[1];
  const c40 = S.film.cueOf(b6, L, "40"), c80 = S.film.cueOf(b6, L, "80");
  assert.equal(val(S.film.cueOf(b6, L, "20") + 0.01), "20");
  assert.equal(val(c40 + 0.01), "40");
  const eqAt = (t) => /class="fx-counter-eq"( style="opacity:0[;"])?/.exec(S.film.compose(b6, L, ctx, t, { index: 5, seconds: 10 }).over.html);
  assert.ok(eqAt(c40 + 0.02)[1], "no operation before its result is said");
  assert.match(S.film.compose(b6, L, ctx, 1, { index: 5 }).over.html, /<div class="fx-counter-eq"><b dir="ltr"><span>80<\/span> <span>=<\/span> <span>2<\/span> <span>×<\/span> <span>40<\/span><\/b><span class="fx-counter-u">دَقَّة<\/span>/);
  assert.ok(c80 > c40);
  // the travelling dots run between the two illustrations
  const b10 = { id: "b10", items: ["k1"], text: "يَخْرُجُ الدَّمُ إِلى الجِسْم.", art: [{ sprite: "heart" }, { sprite: "child_sit_girl", glow: true }], effect: "dot_trail" };
  const c10 = S.film.compose(b10, L, ctx, 1, { index: 9 }), plan = c10.plan, ln = /<line x1="([0-9.]+)" y1="([0-9.]+)" x2="([0-9.]+)" y2="([0-9.]+)"/.exec(c10.over.html);
  assert.ok(+ln[1] > plan.actors[0].x && +ln[1] < plan.actors[0].x + plan.actors[0].w, "it leaves the first drawing");
  assert.equal(+ln[3], plan.actors[1].gx, "and reaches the second at its glow point");
  assert.equal((c10.over.html.match(/<circle/g) || []).length, 4, "three dots at rest and the line's end");
});
