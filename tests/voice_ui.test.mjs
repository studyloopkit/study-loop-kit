// Study Loop Kit — Settings → Voice logic without a browser (app/ui/voice.js in a vm with a fake localStorage, fetch
// and network state): the key kept while offline (F3), a new key starts afresh after a used-up day (F4/F39), lines
// that fail are not asked again the same day (F36), Redo keeps the old clip (F6/F45), a lesson file's clip must be a
// WAV with sound (F31). Imported by tests/run.mjs. The network is always a mock.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const ROOT = globalThis.SLK_TEST ? globalThis.SLK_TEST.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const FILES = ["core/slk.js", "core/compare.js", "core/assets.js", "core/voice.js", "ui/voice.js"];
const KEY_A = "AIzaSyTEST-key-A-not-real-0123456789abc";
const KEY_B = "AIzaSyTEST-key-B-not-real-0123456789abc";

function tone(ms) {
  const n = Math.floor(24000 * ms / 1000), s = new Int16Array(n);
  for (let i = 0; i < n; i++) s[i] = Math.round(8000 * Math.sin(i / 7));
  return s;
}

function world(lesson) {
  const ls = new Map(), calls = [];
  const sandbox = {
    console, setTimeout: (f) => { calls.timers = (calls.timers || 0) + 1; return 0; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    localStorage: { getItem: (k) => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => ls.set(k, String(v)), removeItem: (k) => ls.delete(k) },
    navigator: { onLine: true }, location: { protocol: "https:" }
  };
  const ctx = vm.createContext(sandbox);
  for (const f of FILES) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", f), "utf8"), ctx, { filename: f });
  const SLK = sandbox.SLK, V = SLK.voice;
  const audio = Buffer.from(V.wav(tone(600), 24000)).toString("base64");
  const net = { mode: "ok", models: 200 };
  sandbox.fetch = (u, o) => {
    calls.push({ u: String(u), post: !!(o && o.method === "POST") });
    if (net.mode === "down") return Promise.reject(new Error("offline"));
    const body = /models\?/.test(u) ? { status: net.models, text: "{}" } :
      net.mode === "noaudio" ? { status: 200, text: JSON.stringify({ candidates: [{ content: { parts: [{ text: "no" }] }, finishReason: "OTHER" }] }) } :
      { status: 200, text: JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: "audio/wav", data: audio } }] } }] }) };
    return Promise.resolve({ status: body.status, text: () => Promise.resolve(body.text) });
  };
  const st = { lessons: { all: () => [lesson], get: () => lesson } };
  SLK.app = { store: () => st, lang: () => "ar" };
  return { SLK, V, ui: SLK.voiceUi, ls, calls, net, sandbox };
}
const LESSON = { id: "xx/3ap/test/v", lang: "ar", items: [{ id: "a1", type: "fact", front: "مَرْحَبًا يا أَصْدِقاء" }] };
const posts = (w) => w.calls.filter((c) => c.post).length;

test("F3: a key pasted offline is kept and tested by itself when the connection is back", async () => {
  const w = world(LESSON);
  w.sandbox.navigator.onLine = false;
  w.net.mode = "down";
  const r = await w.ui.test(KEY_A);
  assert.equal(r.code, "offline_saved");
  assert.equal(w.ls.get("slk-voice-key"), KEY_A);
  assert.equal(w.ls.get("slk-voice-check"), "1");
  w.sandbox.navigator.onLine = true;
  w.net.mode = "ok";
  await w.ui.checkSaved();
  assert.equal(w.ls.has("slk-voice-check"), false);
  assert.equal(w.ui.counts().n, 1, "the waiting line was recorded once the key was tested");
  // a refused saved key is forgotten, with a plain message
  const w2 = world(LESSON);
  w2.sandbox.navigator.onLine = false; w2.net.mode = "down";
  await w2.ui.test(KEY_A);
  w2.sandbox.navigator.onLine = true; w2.net.mode = "ok"; w2.net.models = 400;
  await w2.ui.checkSaved();
  assert.equal(w2.ls.has("slk-voice-key"), true, "a 400 without a key error keeps it");
  w2.net.models = 403;
  await w2.ui.checkSaved();
  assert.equal(w2.ls.has("slk-voice-key"), false);
});

test("F4/F39: after a used-up day, a new key is not told to wait until tomorrow", async () => {
  const w = world(LESSON);
  w.ls.set("slk-voice-key", KEY_A);
  const day = w.V.pacificDay(Date.now());
  // the old key's day is out on every model (fingerprint of key A, never the key itself)
  await w.ui.test(KEY_A); // the same key: works, records the sentence
  w.ls.set("slk-voice-day", JSON.stringify({ day, k: JSON.parse(w.ls.get("slk-voice-day") || "{}").k || w.V.hash16("slk-voice-key\n" + KEY_A).slice(0, 8), out: w.V.MODELS }));
  assert.ok(!w.ls.get("slk-voice-day").includes(KEY_A), "the day state never holds the key");
  const before = posts(w);
  const r = await w.ui.run();
  assert.equal(r.stop, "daily");
  assert.equal(posts(w), before, "a used-up key sends nothing");
  const r2 = await w.ui.test(KEY_B);
  assert.equal(r2.code, "ok", "the new key works and the sentence plays");
  const r3 = await w.ui.run();
  assert.notEqual(r3.stop, "daily");
  assert.ok(posts(w) > before, "the new key records the waiting lines");
  assert.equal(w.ui.counts().n, 1);
});

test("F36: a line the service answers without audio is not asked again the same day", async () => {
  const w = world(LESSON);
  w.ls.set("slk-voice-key", KEY_A);
  w.net.mode = "noaudio";
  const r1 = await w.ui.run();
  assert.equal(r1.failed.length, 1);
  const n1 = posts(w);
  const r2 = await w.ui.run();
  assert.equal(posts(w), n1, "no request for a line that failed today");
  assert.equal(r2.total, 0);
});

test("F6/F45: Redo keeps the old clip when no new one can be made", async () => {
  const w = world(LESSON);
  w.ls.set("slk-voice-key", KEY_A);
  await w.ui.run();
  assert.equal(w.ui.counts().n, 1);
  const line = w.V.lessonLines(LESSON)[0];
  w.net.mode = "noaudio";
  const r = await w.ui.redo(line);
  assert.equal(r.ok, false);
  assert.equal(w.ui.counts().n, 1, "the old clip is still there");
  w.ls.set("slk-voice-day", JSON.stringify({ day: w.V.pacificDay(Date.now()), k: w.V.hash16("slk-voice-key\n" + KEY_A).slice(0, 8), out: w.V.MODELS }));
  const n = posts(w);
  const r2 = await w.ui.redo(line);
  assert.equal(r2.code, "daily");
  assert.equal(posts(w), n);
  assert.equal(w.ui.counts().n, 1);
  w.ls.delete("slk-voice-day");
  w.net.mode = "ok";
  const r3 = await w.ui.redo(line);
  assert.equal(r3.ok, true, "a new take replaces the old one");
});

test("F31: a lesson file's clip is kept only when it is a WAV with sound, for a line of that lesson", async () => {
  const w = world(LESSON);
  const line = w.V.lessonLines(LESSON)[0];
  const good = w.V.wav(tone(500), 24000), silent = w.V.wav(new Int16Array(24000), 24000);
  const L1 = w.V.withClips(LESSON, [{ key: w.V.clipKey(line.spoken, "Kore", "ar"), text: line.spoken, voice: "Kore", lang: "ar" }]);
  await w.ui.keepFiles(L1, { ["assets/audio/" + w.V.clipKey(line.spoken, "Kore", "ar") + ".wav"]: new TextEncoder().encode("not a wav") });
  assert.equal(w.ui.clipCount(LESSON), 0, "junk bytes are not a clip");
  await w.ui.keepFiles(L1, { ["assets/audio/" + w.V.clipKey(line.spoken, "Kore", "ar") + ".wav"]: silent });
  assert.equal(w.ui.clipCount(LESSON), 0, "a silent take is not a clip");
  const other = { id: "xx/3ap/test/other", lang: "ar", items: [{ id: "b1", type: "fact", front: "سُؤالٌ آخَر" }] };
  const L2 = w.V.withClips(other, [{ key: w.V.clipKey(line.spoken, "Kore", "ar"), text: line.spoken, voice: "Kore", lang: "ar" }]);
  await w.ui.keepFiles(L2, { ["assets/audio/" + w.V.clipKey(line.spoken, "Kore", "ar") + ".wav"]: good });
  assert.equal(w.ui.clipCount(LESSON), 0, "another lesson's file cannot bring sound for this lesson's line");
  await w.ui.keepFiles(L1, { ["assets/audio/" + w.V.clipKey(line.spoken, "Kore", "ar") + ".wav"]: good });
  assert.equal(w.ui.clipCount(LESSON), 1);
});

test("F44: the quota day follows Pacific daylight saving time", () => {
  const w = world(LESSON);
  const d = (y, mo, da, h, mi) => w.V.pacificDay(Date.UTC(y, mo, da, h, mi || 0));
  assert.notEqual(d(2026, 5, 30, 20), d(2026, 6, 1, 7, 30), "30 Jun 13:00 PDT and 1 Jul 00:30 PDT are two days");
  assert.equal(d(2026, 0, 10, 7, 59) + 1, d(2026, 0, 10, 8, 1), "winter: midnight PST is 08:00 UTC");
  assert.equal(d(2026, 6, 10, 6, 59) + 1, d(2026, 6, 10, 7, 1), "summer: midnight PDT is 07:00 UTC");
});

// ------------------------------------------------------------------ core fixes (app/core/voice.js, assets.js)

function core() {
  const sandbox = { console };
  const ctx = vm.createContext(sandbox);
  for (const f of ["core/slk.js", "core/compare.js", "core/assets.js", "core/voice.js"]) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", f), "utf8"), ctx, { filename: f });
  return sandbox.SLK;
}
function reply(status, json) { return Promise.resolve({ status, text: () => Promise.resolve(typeof json === "string" ? json : JSON.stringify(json)) }); }

test("F37: a single line whose take is silent is not kept as a clip", async () => {
  const S = core(), V = S.voice, saved = [];
  const silent = Buffer.from(V.wav(new Int16Array(48000), 24000)).toString("base64");
  const res = await V.makeClips({ lines: [{ spoken: "أ", lang: "ar" }], key: "k", gapMs: 0,
    fetch: () => reply(200, { candidates: [{ content: { parts: [{ inlineData: { mimeType: "audio/wav", data: silent } }] } }] }),
    save: (k, b) => { saved.push(k); return Promise.resolve({ ok: true }); } });
  assert.equal(saved.length, 0);
  assert.equal(res.failed.length, 1);
  assert.equal(res.made, 0);
});

test("F38: a 429 that does not name the day is waited out, not a lost day", async () => {
  const S = core(), V = S.voice;
  const body = { error: { code: 429, message: "Resource has been exhausted (e.g. check quota).", status: "RESOURCE_EXHAUSTED" } };
  assert.equal(V.errorKind(429, JSON.stringify(body)), "minute");
  const res = await V.makeClips({ lines: [{ spoken: "أ", lang: "ar" }], key: "k", gapMs: 0, busyWaits: [0, 0],
    sleep: () => Promise.resolve(), fetch: () => reply(429, body), save: () => Promise.resolve({ ok: true }) });
  assert.equal(res.stop, "busy");
  assert.deepEqual(Array.from(res.exhausted), [], "no model is taken out for the day");
});

test("F36: a region refusal (400 FAILED_PRECONDITION) stops the run after one request", async () => {
  const S = core(), V = S.voice;
  let n = 0;
  const res = await V.makeClips({ lines: [1, 2, 3, 4, 5].map((i) => ({ spoken: "سَطْرٌ " + "أبتثج"[i - 1], lang: "ar" })), key: "k", gapMs: 0,
    fetch: () => { n++; return reply(400, { error: { code: 400, message: "User location is not supported for the API use.", status: "FAILED_PRECONDITION" } }); },
    save: () => Promise.resolve({ ok: true }) });
  assert.equal(res.stop, "region");
  assert.equal(n, 1);
});

test("F42: writes at the same time cannot pass the device's limit", async () => {
  const S = core();
  const A = S.assets.open(null, { limits: { total: 100, file: 100 } });
  const r = await Promise.all([1, 2, 3].map((i) => A.put("x/" + i, new Uint8Array(60).fill(i))));
  assert.deepEqual(r.map((x) => x.ok), [true, false, false]);
  assert.ok(A.usage().bytes <= 100);
});

test("docs/PARENTS.md names the Stage 5 buttons (shared lessons, report, offer, voice) in the app's own words (F18)", () => {
  const doc = fs.readFileSync(path.join(ROOT, "docs/PARENTS.md"), "utf8");
  const sandbox = { console };
  const ctx = vm.createContext(sandbox);
  for (const f of FILES.concat(["ui/i18n.js"])) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", f), "utf8"), ctx, { filename: f });
  const S = sandbox.SLK;
  for (const lang of ["ar", "fr", "en"]) {
    S.app = { lang: () => lang };
    for (const k of ["way_find", "class_title", "later_add", "lesson_offer", "report_btn", "report_go", "offer_btn", "try_again", "backup_btn", "settings"]) {
      assert.ok(doc.includes(S.i18n.t(lang, k)), lang + " " + k + ": " + S.i18n.t(lang, k));
    }
    for (const k of ["title", "open", "paste_btn", "link", "listen_title", "play_all", "redo", "forget"]) {
      assert.ok(doc.includes(S.voiceUi.t(k)), lang + " voice " + k + ": " + S.voiceUi.t(k));
    }
    assert.ok(doc.includes(S.voiceUi.t("tomorrow", { n: 12, m: 30 })), lang + " the daily limit line");
  }
});

// ------------------------------------------------------------------ one key for both: the films' KIT/.env

// the page served by the kit on this computer: location http://127.0.0.1, SLK.app.state.api = "/api/"; the kit's
// answers are mocked (api.json says film_key; POST voice-key answers {ok})
function kitWorld(loc, filmKey) {
  const w = world(LESSON);
  w.sandbox.location = loc;
  w.SLK.app.state = { api: "/api/" };
  w.kit = { filmKey: !!filmKey, posts: [] };
  const google = w.sandbox.fetch;
  w.sandbox.fetch = (u, o) => {
    if (String(u) === "/api/voice-key") {
      w.kit.posts.push({ method: o && o.method, headers: o && o.headers, body: o && o.body });
      w.kit.filmKey = true;
      return Promise.resolve({ status: 200, text: () => Promise.resolve('{"ok": true}') });
    }
    if (String(u) === "api.json") {
      return Promise.resolve({ status: 200, text: () => Promise.resolve(JSON.stringify({ ok: true, app: "slk", api: "/api/", film_key: w.kit.filmKey })) });
    }
    return google(u, o);
  };
  return w;
}
const LOCAL = { protocol: "http:", hostname: "127.0.0.1" };

test("one key for both: a key that tests OK goes to the kit's own server (KIT/.env for the films)", async () => {
  const w = kitWorld(LOCAL, false);
  assert.equal(w.ui.kitApi(), "/api/");
  const r = await w.ui.test(KEY_A);
  assert.equal(r.ok, true);
  assert.equal(r.films, true, "the page knows the films use it too");
  assert.equal(w.kit.posts.length, 1);
  const p = w.kit.posts[0];
  assert.equal(p.method, "POST");
  assert.equal(p.headers["Content-Type"], "application/json");
  assert.deepEqual(JSON.parse(p.body), { key: KEY_A }, "only the key, nothing about the child");
  assert.equal(w.ui._state.filmKey, true);
  // localhost is the same computer
  const w2 = kitWorld({ protocol: "http:", hostname: "localhost" }, false);
  await w2.ui.test(KEY_B);
  assert.equal(w2.kit.posts.length, 1);
});

test("one key for both: never sent from file://, the public site, another computer or without the kit", async () => {
  for (const loc of [{ protocol: "https:", hostname: "owner.github.io" }, { protocol: "file:", hostname: "" },
                     { protocol: "http:", hostname: "192.168.1.20" }, { protocol: "http:", hostname: "127.0.0.1.evil.example" }]) {
    const w = kitWorld(loc, false);
    assert.equal(w.ui.kitApi(), null, JSON.stringify(loc));
    const r = await w.ui.test(KEY_A);
    assert.equal(r.ok, true, "the key still works on this device");
    assert.equal(w.kit.posts.length, 0, JSON.stringify(loc));
    assert.ok(!w.calls.some((c) => /voice-key|api\.json/.test(c.u)), "nothing asked of a kit");
  }
  // served by plain static hosting: no API detected
  const w = kitWorld(LOCAL, false);
  w.SLK.app.state = { api: null };
  await w.ui.test(KEY_A);
  assert.equal(w.kit.posts.length, 0);
});

test("one key for both: only the strict key form goes to the kit (the twin of tools/slk_voicekey.py)", async () => {
  const w = kitWorld(LOCAL, false);
  assert.equal(w.ui.filmKeyOk(KEY_A), true);
  for (const bad of ["", KEY_A.slice(0, -1), KEY_A + "x", "BIza" + KEY_A.slice(4), KEY_A + "\n", null, 42]) {
    assert.equal(w.ui.filmKeyOk(bad), false, String(bad));
  }
  const other = "x".repeat(40); // looks like a key to the page (30-60 characters), but not a Google one
  assert.equal(await w.ui.shareKey(other), false);
  assert.equal(w.kit.posts.length, 0);
});

test("one key for both: a key kept from an earlier visit is sent once, only when the kit holds none", async () => {
  const w = kitWorld(LOCAL, false);
  w.ls.set("slk-voice-key", KEY_A);
  assert.equal(await w.ui.syncFilms(), true);
  assert.equal(w.kit.posts.length, 1);
  const w2 = kitWorld(LOCAL, true);
  w2.ls.set("slk-voice-key", KEY_A);
  assert.equal(await w2.ui.syncFilms(), false);
  assert.equal(w2.kit.posts.length, 0, "the kit already has one: nothing sent");
  const w3 = kitWorld(LOCAL, false);
  w3.ls.set("slk-voice-key", KEY_A);
  w3.ls.set("slk-voice-check", "1"); // kept offline, not tested yet: never sent before it tests OK
  assert.equal(await w3.ui.syncFilms(), false);
  assert.equal(w3.kit.posts.length, 0);
});

test("one key for both: the films line in ar / fr / en, and the #voice link opens the Voice page", () => {
  const w = world(LESSON);
  for (const lang of ["ar", "fr", "en"]) {
    w.SLK.app.lang = () => lang;
    for (const k of ["films_on", "films_only"]) {
      const s = w.ui.t(k);
      assert.ok(s && s !== k && !/[٠-٩]/.test(s), lang + " " + k);
    }
  }
  const screens = fs.readFileSync(path.join(ROOT, "app", "ui", "screens.js"), "utf8");
  assert.match(screens, /hash === "#voice"[\s\S]{0,400}SLK\.voiceUi\.render\(vs,/, "the app opens the Voice page at #voice");
  const py = fs.readFileSync(path.join(ROOT, "tools", "slk_voicekey.py"), "utf8");
  assert.match(py, /\+ "\/#voice"/, "the link the assistant gives is that route");
});
