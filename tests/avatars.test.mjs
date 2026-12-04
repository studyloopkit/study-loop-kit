// Study Loop Kit — the films' host (film/avatars/<name>/, app/core/filmhost.js, contract §8.18): every avatar folder is
// in app/filmkit.js with a picture class per frame, its goldens, determinism, the host never on the board (the room the
// board makes), RTL/LTR mirrored, light mode still, the choice (tests/fixtures/avatars/pick.json, Python twin in
// tests/test_avatars.py), which beats get a host, and the layer in SLK.film.compose. Imported by tests/run.mjs.
//
//   SLK_UPDATE_GOLDEN=<avatar name> node tests/run.mjs     rewrite that avatar's golden outputs (=film: every avatar)

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const AV = path.join(ROOT, "film", "avatars");
const CORE = ["slk.js", "schema.js", "lesson.js", "evidence.js", "compare.js", "kit.js", "voice.js", "film.js", "filmstage.js", "filmscene.js", "filmhost.js"];
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const UPDATE = process.env.SLK_UPDATE_GOLDEN || "";

function loadKit(withHost = true) {
  const ctx = vm.createContext({ console });
  for (const f of CORE) if (withHost || f !== "filmhost.js") vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "core", f), "utf8"), ctx, { filename: f });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "components.js"), "utf8"), ctx, { filename: "components.js" });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "filmkit.js"), "utf8"), ctx, { filename: "filmkit.js" });
  return ctx.SLK;
}
const S = loadKit();
const NAMES = fs.existsSync(AV) ? fs.readdirSync(AV).filter((n) => !/^[._]/.test(n) && fs.existsSync(path.join(AV, n, "avatar.json"))).sort() : [];
const ctxOf = (lang) => ({ lang, dir: lang === "ar" ? "rtl" : "ltr", digits: "western" });
function lessonAt(rel, SLK = S) {
  const r = SLK.lesson.load(fs.readFileSync(path.join(ROOT, rel), "utf8"), SLK.specs);
  return Object.assign({}, r.lesson, { items: r.lesson.items.filter((it) => r.accepted.includes(it.id)) });
}
const SAMPLE = { ar: lessonAt("film/gallery/sample-ar.lesson.json"), fr: lessonAt("film/gallery/sample-fr.lesson.json") };

// one golden case: the host layer at each of its seconds
function caseRun(SLK, name, c) {
  return c.times.map((s) => {
    const st = { role: c.role, s, dur: c.dur, first: !!c.first, last: !!c.last, talk: c.talk || null, env: c.env || "", text: c.text || "",
      point: c.point || [], quiz: c.quiz || null, light: !!c.light, seed: "golden" };
    return plain(SLK.film.hostFrame(name, st, ctxOf(c.lang)));
  });
}

test("avatars: every folder of film/avatars is in app/filmkit.js, with a picture class for every frame", () => {
  assert.ok(NAMES.includes("finch"), "the kit's own host");
  assert.deepEqual(plain(Object.keys(S.filmkit.avatars).sort()), NAMES);
  for (const n of NAMES) {
    const sp = S.filmkit.avatars[n], css = S.filmAvatars[n].css;
    assert.equal(sp.name, n);
    for (const p of ["idle", "talk", "cheer", "point"]) assert.ok(sp.poses[p] && sp.poses[p].length, n + " pose " + p);
    for (const [p, list] of Object.entries(sp.poses)) {
      list.forEach((f, k) => assert.ok(css.includes(".av-" + n + "-" + p + "-" + k + "{background-image:url(\"data:image/"), n + " " + p + k + " css"));
    }
    assert.ok(!/url\((?!"data:image\/)/.test(css), n + ": only data: pictures");
    for (const l of ["ar", "fr", "en"]) assert.ok(sp.label[l], n + " label " + l);
    assert.equal(sp.drawing, true);
  }
});

test("avatars: golden host layers (SLK_UPDATE_GOLDEN=<name> writes them)", () => {
  for (const n of NAMES) {
    const dir = path.join(AV, n, "golden");
    const cases = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".json") && !f.endsWith(".out.json")).sort() : [];
    assert.ok(cases.length >= 4, n + ": golden cases");
    for (const f of cases) {
      const c = readJson(path.join(dir, f)), got = caseRun(S, n, c), out = path.join(dir, f.replace(/\.json$/, ".out.json"));
      if (UPDATE === n || UPDATE === "film" || UPDATE === "avatars") fs.writeFileSync(out, JSON.stringify(got, null, 1) + "\n");
      assert.ok(fs.existsSync(out), n + "/" + f + ": no golden output (SLK_UPDATE_GOLDEN=" + n + ")");
      assert.deepEqual(got, readJson(out), n + "/" + f);
      const txt = JSON.stringify(got);
      assert.ok(!/NaN|undefined|Infinity/.test(txt), n + "/" + f + " numbers");
    }
  }
});

test("avatars: the same seconds give the same layer in a fresh context", () => {
  const S2 = loadKit();
  for (const n of NAMES) {
    const dir = path.join(AV, n, "golden");
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json") && !x.endsWith(".out.json"))) {
      const c = readJson(path.join(dir, f));
      assert.deepEqual(caseRun(S2, n, c), caseRun(S, n, c), n + "/" + f);
    }
  }
});

// the board after the room the host asks for: it scales toward its reading-start top corner
function boardRect(scale, rtl) { return rtl ? { x: 1280 * (1 - scale), y: 0, w: 1280 * scale, h: 720 * scale } : { x: 0, y: 0, w: 1280 * scale, h: 720 * scale }; }
const apart = (a, b) => a.x + a.w <= b.x + 0.01 || b.x + b.w <= a.x + 0.01 || a.y + a.h <= b.y + 0.01 || b.y + b.h <= a.y + 0.01;

test("the host never stands on the board's area: modest in the caption's row, big in the column the area leaves it (Arabic: left; French: right)", () => {
  const A = S.film.AREA, COL = S.film.QUIZ_COL;
  assert.ok(A && A.w > 1000 && COL > 150);
  for (const n of NAMES) {
    for (const lang of ["ar", "fr"]) {
      const rtl = lang === "ar";
      for (const role of ["title", "recap", "beat", "explain"]) {
        // the column a big host gets (hostRoom): the area starts after it
        const beat = role === "title" ? { id: "t", items: [] } : role === "recap" ? { id: "r", items: [], recap: true } : { id: "b", items: [SAMPLE[lang].items[0].id] };
        const col = S.film.hostRoom(beat, SAMPLE[lang], { host: { name: n } });
        if (role === "title" || role === "recap") assert.ok(col > 150 && col < 300, n + " " + role + " column " + col);
        else assert.equal(col, 0, "a modest host takes no column");
        const area = { x: rtl ? Math.max(A.x, col) : A.x, y: A.y, w: A.w - Math.max(0, col - A.x), h: A.h };
        for (const s of [0, 0.4, 1, 2.5, 5, 7.9]) {
          const r = S.film.hostFrame(n, { role, s, dur: 8, first: role === "title", last: role === "recap", talk: [0.3, 7], seed: "x" }, ctxOf(lang));
          assert.equal(r.room.scale, 1, "the board is never scaled for the host");
          if (s >= 1 && s <= 5) assert.ok(apart(r.box, area), n + " " + lang + " " + role + " @" + s + ": " + JSON.stringify(r.box));
          assert.ok(r.box.x >= 0 && r.box.x + r.box.w <= 1280 && r.box.y + r.box.h <= 720 - 20, n + " inside the stage, above the brand line");
          if (rtl) assert.ok(r.box.x < 200); else assert.ok(r.box.x + r.box.w > 1080);
        }
        // about 30 % of the frame on the title and the recap, modest while the board explains
        const h = S.film.hostFrame(n, { role, s: 3, dur: 8, seed: "x" }, ctxOf(lang)).box.h;
        if (role === "title" || role === "recap") assert.ok(h >= 0.28 * 720 && h <= 0.34 * 720, role + " " + h);
        else assert.ok(h <= 0.19 * 720, role + " " + h);
      }
      // a question: the area leaves its column (QUIZ_COL) for the whole beat; the ring sits at its foot while the child
      // thinks, the host big above it; then the host cheers big in the same column
      const q = [6, 5, 2.4], qa = { x: rtl ? COL : A.x, y: A.y, w: A.w - (COL - A.x), h: A.h };
      for (const s of [6.6, 8.5, 10.5]) {
        const r = S.film.hostFrame(n, { role: "beat", s, dur: 13.4, quiz: q, seed: "x" }, ctxOf(lang));
        const ring = rtl ? { x: 38, y: 548, w: 140, h: 140 } : { x: 1102, y: 548, w: 140, h: 140 };
        assert.ok(apart(r.box, ring), n + " " + lang + " above the ring @" + s + ": " + JSON.stringify(r.box));
        assert.ok(apart(r.box, qa), n + " in the question's column @" + s + ": " + JSON.stringify(r.box));
        assert.equal(r.pose, "point", "it asks: your turn");
      }
      assert.ok(S.film.hostFrame(n, { role: "beat", s: 8.5, dur: 13.4, quiz: q, seed: "x" }, ctxOf(lang)).box.h >= 0.27 * 720, "big at your turn");
      const rv = S.film.hostFrame(n, { role: "beat", s: 6 + 5 + 1.4, dur: 13.4, quiz: q, seed: "x" }, ctxOf(lang));
      assert.equal(rv.pose, "cheer", "a cheer on the star");
      assert.ok(rv.box.h >= 0.27 * 720 && apart(rv.box, qa), "big while it cheers, still in its column");
    }
  }
});

test("the host mirrors: it faces the board in Arabic and in French", () => {
  for (const n of NAMES) {
    const sp = S.filmkit.avatars[n];
    const ar = S.film.hostFrame(n, { role: "beat", s: 0.1, dur: 8 }, ctxOf("ar")).html, fr = S.film.hostFrame(n, { role: "beat", s: 0.1, dur: 8 }, ctxOf("fr")).html;
    assert.match(ar, /fs-host-l/); assert.match(fr, /fs-host-r/);
    assert.match(ar, /left:20px/); assert.match(fr, /right:20px/);
    // the board is on the right of an Arabic host: the drawing must look right
    assert.equal(/scaleX\(-1\)/.test(ar), sp.faces === "left");
    assert.equal(/scaleX\(-1\)/.test(fr), sp.faces === "right");
  }
});

test("the host's poses follow the film: talk with the voice (clip levels or the text), blink when still, point, wave, exit", () => {
  const n = "finch", ctx = ctxOf("ar");
  const at = (s, extra) => S.film.hostFrame(n, Object.assign({ role: "beat", s, dur: 8, seed: "p" }, extra || {}), ctx);
  // a clip's levels: 0 = shut
  const env = "0000333300003333";
  assert.equal(at(0.3 + 0.1, { talk: [0.3, 1.6], env }).pose, "idle");
  assert.equal(at(0.3 + 0.4, { talk: [0.3, 1.6], env }).pose, "talk");
  assert.match(at(0.3 + 0.4, { talk: [0.3, 1.6], env }).html, /av-finch-talk-2/);
  // after the voice: still (idle or a blink), never talking
  const after = new Set([2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7].map((s) => at(s, { talk: [0.3, 1.6], env }).pose));
  assert.ok(!after.has("talk"));
  // with no clip, the mouth follows the text's time: it moves, and shuts between two sentences
  const poses = []; for (let s = 0.3; s < 6; s += 0.07) poses.push(at(s, { talk: [0.3, 6], text: "جُمْلَةٌ أولى قَصيرَة. وَجُمْلَةٌ ثانِيَةٌ بَعْدَها." }).pose);
  assert.ok(poses.filter((p) => p === "talk").length > poses.length / 2);
  // blinks happen in a long still stretch
  let blinks = 0; for (let s = 0; s < 8; s += 0.04) if (at(s, {}).pose === "blink") blinks++;
  assert.ok(blinks >= 2 && blinks < 40, "blinks " + blinks);
  // a picture: it points
  assert.equal(at(1, { point: [[0.35, 2.3]] }).pose, "point");
  // the last beat: a wave, then it hops out (gone at the very end)
  assert.equal(at(6.5, { last: true }).pose, "wave");
  assert.match(at(7.8, { last: true }).html, /opacity:0\.\d+/);
  assert.match(at(8, { last: true }).html, /opacity:0[;"]/);
  // the first beat: an entrance from below
  assert.match(at(0.1, { first: true }).html, /translateY\(\d/);
  assert.doesNotMatch(at(1.2, { first: true }).html, /translateY/);
});

test("light mode: one still pose (no mouth, no hop, no exit), the same place", () => {
  for (const n of NAMES) {
    const ctx = ctxOf("fr"), outs = new Set(), rooms = new Set();
    for (const s of [0, 0.2, 0.5, 1, 3, 6.5, 7.9, 8]) {
      const r = S.film.hostFrame(n, { role: "beat", s, dur: 8, first: true, last: true, talk: [0.3, 7], env: "3333333333", light: true }, ctx);
      outs.add(r.html); rooms.add(r.room.scale);
    }
    assert.equal(outs.size, 1, n + ": still");
    assert.equal(rooms.size, 1);
    const one = [...outs][0];
    assert.match(one, /-idle-0/);
    assert.doesNotMatch(one, /class="fs-host-in[^"]*" style="[^"]*(transform|opacity)|fs-host-sh/);
  }
});

test("hostPick: the parent's choice, the film's, the kit's, then auto (none in maths): tests/fixtures/avatars/pick.json", () => {
  const fx = readJson(path.join(ROOT, "tests", "fixtures", "avatars", "pick.json"));
  for (const c of fx.cases) {
    const avatars = c.names ? Object.fromEntries(c.names.map((x) => [x, { name: x }])) : undefined;
    assert.equal(S.film.hostPick({ device: c.device, script: c.script, kit: c.kit, lesson: c.lesson, avatars }), c.expect === undefined ? null : c.expect, c.about);
  }
});

test("hostBeat: the host steps out of dense boards, stage effects and hand-made scenes; title and recap are its big moments", () => {
  const L = SAMPLE.ar;
  assert.deepEqual(plain(S.film.hostBeat({ id: "t", items: [] }, L)), { on: true, role: "title", why: "" });
  assert.deepEqual(plain(S.film.hostBeat({ id: "r", items: [], recap: true }, L)), { on: true, role: "recap", why: "" });
  const first = L.items[0].id;
  assert.equal(S.film.hostBeat({ id: "b", items: [first] }, L).on, true);
  assert.equal(S.film.hostBeat({ id: "b", items: [first], effect: "push_in" }, L).on, true, "a camera: the host stays, on the back plane");
  assert.equal(S.film.hostBeat({ id: "b", items: [first], effect: "kashida" }, L).on, true, "a text effect: stays");
  for (const fx of Object.keys(S.filmkit.effects)) {
    const sp = S.filmkit.effects[fx];
    if (sp.target !== "stage" || sp.auto) continue;
    // a stage effect owns the stage (the host steps out) unless it is a camera / banner the host stays with, or it
    // draws in its own room of the board's area (effect.json "room": the host keeps its corner)
    const stays = !!S.film.HOST.KEEP_FX[fx] || !!sp.room;
    assert.equal(S.film.hostBeat({ id: "b", items: [first], effect: fx }, L).on, stays, fx);
    if (!stays) assert.deepEqual(plain(S.film.hostBeat({ id: "b", items: [first], effect: fx }, L)), { on: false, role: "beat", why: "effect" }, fx);
  }
  assert.equal(S.film.hostBeat({ id: "b", items: [first], effect: "counter" }, L).on, true, "the counter has its room");
  assert.equal(S.film.hostBeat({ id: "b", items: [first], effect: "custom" }, L).why, "scene");
  const dense = { id: "d", lang: "ar", items: [{ id: "x1", skill: "S1", type: "compare", title: "ت", left: "أ", right: "ب", rows: [["أ", "ب"]] }], skills: [{ id: "S1", name: "s" }] };
  assert.equal(S.film.hostBeat({ id: "b", items: ["x1"] }, dense).why, "dense");
});

test("compose: the host layer under the board, which is never scaled for it; nothing without opts.host; never in light mode's way", () => {
  const L = SAMPLE.ar, ctx = S.film.ctx(L), beat = { id: "b2", items: [L.items[0].id], text: "نَصٌّ" };
  const plainOut = S.film.compose(beat, L, ctx, 0.5, { title: "t", style: "clean" });
  assert.equal(plainOut.host, undefined);
  const withHost = S.film.compose(beat, L, ctx, 0.5, { title: "t", style: "clean", host: { name: "finch", talk: [0.3, 7] }, base: 8 });
  assert.match(withHost.host.html, /fs-host-in fs-host-l/);
  assert.doesNotMatch(withHost.board.html, /fs-host-room|fs-qz-room/);
  assert.equal(withHost.board.html, plainOut.board.html, "a modest host: the board as it is");
  const html = S.film.stageHtml(withHost);
  assert.ok(html.indexOf("class=\"fs-host\"") > html.indexOf("class=\"fs-frame\"") && html.indexOf("class=\"fs-host\"") < html.indexOf("class=\"fs-board"), "back plane: on the panel, under the board");
  // the title: a big host, the board's area leaves it its column
  const tb = { id: "t", items: [], text: "نَصٌّ" }, t0 = S.film.compose(tb, L, ctx, 0.5, { title: "t" }), t1 = S.film.compose(tb, L, ctx, 0.5, { title: "t", host: { name: "finch" } });
  const left = (c) => +/class="fs-area" style="left:([0-9.]+)px/.exec(c.board.html)[1];
  assert.ok(left(t1) > left(t0) + 100, "the title's area starts after the host's column");
  // an unknown avatar, a dense beat or a stage effect: the plain frame
  assert.deepEqual(plain(S.film.compose(beat, L, ctx, 0.5, { title: "t", host: { name: "nobody" } })), plain(S.film.compose(beat, L, ctx, 0.5, { title: "t" })));
  const sp = Object.assign({}, beat, { effect: "spotlight" });
  assert.equal(S.film.compose(sp, L, ctx, 0.5, { title: "t", host: { name: "finch" } }).host, undefined);
  // push_in: the host softens with the background plane
  const pi = S.film.compose(Object.assign({}, beat, { effect: "push_in" }), L, ctx, 0.8, { title: "t", host: { name: "finch" } });
  assert.match(pi.host.style, /^filter:blur\(/);
  // without app/core/filmhost.js (an older page): compose ignores opts.host
  const S0 = loadKit(false);
  assert.equal(S0.film.compose(beat, L, S0.film.ctx(L), 0.5, { title: "t", host: { name: "finch" } }).host, undefined);
  // a question beat: the countdown's room and the host's do not shrink the board twice
  const qb = S.film.quizPlan([{ id: "q", items: L.items.filter((i) => ["choice", "truefalse", "cloze"].includes(i.type)).slice(0, 1).map((i) => i.id) }], L, {})[0];
  if (qb) {
    const qbeat = { id: "q", items: [qb.item] }, D = 8 + qb.think + qb.reveal;
    const think = S.film.compose(qbeat, L, ctx, (8 + 2.5) / D, { quiz: qb, base: 8, host: { name: "finch" } });
    assert.doesNotMatch(think.board.html, /fs-host-room|fs-qz-room|scale\(0\.8/, "the board is not scaled: the question's column is cut from its area");
    assert.ok(+/class="fs-area" style="left:([0-9.]+)px/.exec(think.board.html)[1] >= S.film.QUIZ_COL);
  }
});

test("app/ui/film.js paints the host layer and has the Settings row; filmkit pages carry only their host", () => {
  const src = fs.readFileSync(path.join(ROOT, "app", "ui", "film.js"), "utf8");
  assert.match(src, /var LAYERS0 = \["bg", "host", "board"/);
  assert.deepEqual(plain(S.film.LAYERS), ["bg", "frame", "host", "board", "band", "over", "quiz", "top", "cap", "mark"]);
  assert.match(src, /SLK\.screens\.settings\.push\(hostRow\)/);
  assert.match(src, /"slk-film-host"/);
  const idx = fs.readFileSync(path.join(ROOT, "app", "index.html"), "utf8");
  assert.ok(idx.indexOf("core/filmhost.js") > idx.indexOf("core/filmstage.js"));
  assert.match(fs.readFileSync(path.join(ROOT, "app", "sw.js"), "utf8"), /"core\/filmhost\.js"/);
  const cfg = fs.readFileSync(path.join(ROOT, "app", "config.js"), "utf8");
  assert.match(cfg, /filmHost: "(auto|none|[a-z][a-z0-9_]*)"/);
});
