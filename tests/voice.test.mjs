// Study Loop Kit — recorded read-aloud clips (plan §7.2, §15.1 F1–F3) and the device's asset store. Imported by
// tests/run.mjs. Shared fixtures: tests/fixtures/voice/*.json (tools/slk_voice.py runs the same ones in
// tests/test_voice.py, which also compares both languages case by case). The network is always a mock here: the
// live check against Google is a separate script, never part of the suite.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const { ROOT, FIX, plain, readJson } = globalThis.SLK_TEST;
const DIR = path.join(FIX, "voice");
const FILES = ["core/slk.js", "core/schema.js", "core/lesson.js", "core/evidence.js", "core/compare.js", "core/kit.js",
  "core/scheduler.js", "core/store.js", "core/pack.js", "core/exchange.js", "core/assets.js", "core/voice.js"];

function load(more) {
  const sandbox = { console };
  const ctx = vm.createContext(sandbox);
  for (const f of FILES.concat(more || [])) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", f), "utf8"), ctx, { filename: f });
  return sandbox.SLK;
}
const SLK = load();
const V = SLK.voice;
const b64 = (u8) => Buffer.from(u8).toString("base64");
const fromB64 = (s) => new Uint8Array(Buffer.from(s, "base64"));
const FAKE_KEY = "AIzaSyTEST-not-a-real-key-0123456789abcd";

// the signal generator of fixtures/voice/wav.json (tests/test_voice.py has the same one)
function gen(spec) {
  const out = []; let x = 1;
  for (const [kind, ms, a, b] of spec.segments) {
    const n = Math.floor(spec.rate * ms / 1000);
    for (let i = 0; i < n; i++) {
      if (kind === "tone") out.push(Math.floor((i % b) * 2 * a / b) - a);
      else { x = (x * 75 + 74) % 65537; out.push(a ? (x % (2 * a + 1)) - a : 0); }
    }
  }
  return Int16Array.from(out);
}

// ------------------------------------------------------------------ shared fixtures

const numbers = readJson(path.join(DIR, "numbers.json")).cases;
test(`voice numbers: ${numbers.length} cases (ar fully vowelled, fr, en)`, () => {
  for (const c of numbers) {
    assert.equal(V.words(c.n, c.lang, { ordinal: !!c.ordinal, feminine: !!c.feminine, year: !!c.year }), c.words, JSON.stringify(c));
  }
});

test("voice numbers: 1954 in Arabic is the example of the plan, word for word", () => {
  assert.equal(V.words(1954, "ar"), "أَلْفٌ وَتِسْعُمِائَةٍ وَأَرْبَعَةٌ وَخَمْسُونَ");
  for (let n = 0; n <= 9999; n++) for (const L of ["ar", "fr", "en"]) {
    const w = V.words(n, L);
    assert.ok(typeof w === "string" && w.length > 0 && !/[0-9]|undefined|  /.test(w), L + " " + n + ": " + w);
  }
});

const spoken = readJson(path.join(DIR, "spoken.json")).cases;
test(`voice spoken: ${spoken.length} cases — digits become words, nothing else changes`, () => {
  for (const c of spoken) assert.equal(V.spoken(c.text, c.lang), c.spoken, c.text);
});

const lines = readJson(path.join(DIR, "lines.json"));
test(`voice lines: ${lines.cases.length} cases — what is read aloud, in order; a cloze gap is never the answer`, () => {
  for (const c of lines.cases) {
    assert.deepEqual(plain(V.lines(c.value, c.all)), c.lines, c.name);
    if (c.speech !== undefined) assert.equal(V.speechText(c.value, "ar"), c.speech, c.name);
  }
  assert.deepEqual(plain(V.lessonLines(lines.lesson.value)), lines.lesson.lines);
  const cloze = lines.cases.find((c) => c.name === "c1 item");
  assert.ok(!cloze.lines.some((l) => l.includes("{")), "no brace is read");
});

test("voice lines: what a variant shows is always among the clips made for its item (all = true)", () => {
  const items = lines.cases.filter((c) => c.all).map((c) => c.value);
  const APP = load(["components.js"]);
  for (const it of items) {
    const comp = APP.components[it.type];
    if (!comp || typeof comp.sample !== "function") continue;
    const all = new Set(APP.voice.lines(it, true));
    for (let seed = 1; seed <= 12; seed++) {
      const r = APP.rng("s" + seed); r.seed = "s" + seed;
      let v;
      try { v = comp.sample(APP.util.clone(it), r); } catch (e) { continue; }
      if (v.problem) continue;
      if (it.type === "cloze" && (v.parts || []).some((p) => p.blank && p.hide === false)) continue; // shown blanks
      for (const l of APP.voice.lines(v, false)) assert.ok(all.has(l), it.id + " seed " + seed + ": " + l);
    }
  }
});

const keys = readJson(path.join(DIR, "keys.json"));
test("voice keys: clipKey and hash16, prompt shape (notes + transcript, no systemInstruction), request body", () => {
  for (const c of keys.keys) assert.equal(V.clipKey(c.spoken, c.voice, c.lang), c.key);
  for (const c of keys.hashes) { assert.equal(V.hash16(c.text), c.hash); assert.equal(SLK.assets.hash(Buffer.from(c.text, "utf8")), c.hash); }
  for (const c of keys.prompts) {
    assert.equal(V.prompt(c.texts, c.lang), c.prompt);
    assert.deepEqual(plain(V.request(Array.isArray(c.texts) ? c.texts : [c.texts], "Kore", c.lang)), c.request);
    assert.ok(c.prompt.startsWith("## Director's notes\n") && c.prompt.includes("\n\n## Transcript:\n"));
    assert.ok(!("systemInstruction" in c.request));
  }
  assert.equal(V.url(keys.url.model), keys.url.url);
});

const errors = readJson(path.join(DIR, "errors.json"));
test("voice errors: wrong key, daily limit, per-minute limit, busy, no connection; batches", () => {
  for (const c of errors.errors) {
    assert.equal(V.errorKind(c.status, c.text), c.kind, c.status + " " + c.text);
    assert.equal(V.retryDelay(c.text), c.retryDelay);
  }
  for (const c of errors.batches) assert.deepEqual(plain(V.batches(errors.batch_lines, c.opts)).map((b) => b.map((l) => l.spoken.charAt(0))), c.sizes);
});

const wav = readJson(path.join(DIR, "wav.json"));
test("voice WAV: raw PCM gets a 44-byte header, a RIFF is never wrapped twice; audio parts are joined", () => {
  const pcm = fromB64(wav.wrap.pcm_b64);
  const w = V.toWav(pcm, "audio/L16;codec=pcm;rate=24000");
  assert.equal(b64(w), wav.wrap.wav_b64);
  assert.equal(w.length, 44 + 6);
  assert.equal(b64(V.toWav(pcm, "audio/L16;rate=16000")), wav.wrap.rate16_b64);
  assert.equal(b64(V.toWav(w, "audio/L16;rate=16000")), wav.wrap.wav_b64);
  const info = V.readWav(w);
  assert.deepEqual([info.rate, info.channels, info.bits, Array.from(info.samples)], [wav.wrap.info.rate, wav.wrap.info.channels, wav.wrap.info.bits, wav.wrap.info.samples]);
  assert.equal(b64(V.audioOf(wav.response).bytes), wav.response_wav_b64);
  assert.deepEqual(plain(V.audioOf({ candidates: [{ content: { parts: [{ text: "x" }] } }] })), wav.no_audio);
  // a streaming WAV whose data size is 0xFFFFFFFF still reads to the end
  const big = V.wav(Int16Array.from([1, 2, 3]), 24000); big[40] = big[41] = big[42] = big[43] = 255;
  assert.deepEqual(Array.from(V.readWav(big).samples), [1, 2, 3]);
});

test(`voice split: ${wav.split.length} takes cut at the clearest pauses, or refused (count, unclear, silent)`, () => {
  for (const c of wav.split) {
    const s = wav.signals[c.signal];
    const r = V.split(V.wav(gen(s), s.rate), c.n);
    assert.equal(r.ok, c.ok, c.signal + " " + c.n);
    assert.equal(r.reason || null, c.reason, c.signal + " " + c.n);
    assert.equal(r.found, c.found);
    assert.deepEqual(plain(r.cuts), c.cuts);
    assert.deepEqual(plain(r.pieces.map((p) => V.readWav(p).samples.length)), c.durations);
  }
});

const clips = readJson(path.join(DIR, "clips.json"));
test("voice clips in lesson files: withClips / withoutAudio / clipsOf (a lying mapping is ignored)", () => {
  assert.deepEqual(plain(V.withClips(clips.lesson, [{ key: clips.clips_of_with[0].key, text: "أَلْفٌ", voice: "Sulafat", lang: "ar" }, { key: "bad", text: "x" }])), clips.with);
  assert.deepEqual(plain(V.withoutAudio(clips.with)), clips.without);
  assert.deepEqual(plain(V.clipsOf(clips.lying)), clips.clips_of_lying);
  assert.deepEqual(plain(V.clipsOf(clips.with)), clips.clips_of_with);
  assert.deepEqual(plain(V.withoutAudio({ a: 1, assets: { "assets/x.wav": {} } })), clips.without_plain);
});

// ------------------------------------------------------------------ the queue, with a mocked Google

const RATE = 8000;
function take(n, opts) {
  // n lines read with clear pauses, as a finished WAV (gemini-3.8) or raw PCM (older models)
  const segs = [["sil", 200, 40]];
  for (let i = 0; i < n; i++) { segs.push(["tone", 500 + 100 * i, 9000, 31]); segs.push(["sil", (opts && opts.gap) || 1200, 40]); }
  const s = gen({ rate: RATE, segments: segs });
  return opts && opts.raw ? new Uint8Array(V.wav(s, RATE).subarray(44)) : V.wav(s, RATE);
}

function mock(script) {
  const calls = [];
  const fetch = (url, o) => {
    calls.push({ url, headers: o.headers, body: JSON.parse(o.body) });
    const step = script.length ? script.shift() : { status: 500, text: "no more" };
    if (step.throw) return Promise.reject(new TypeError("Failed to fetch"));
    return Promise.resolve({ status: step.status, text: () => Promise.resolve(step.text) });
  };
  return { fetch, calls };
}
function ok(bytes, mime) {
  return { status: 200, text: JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: mime || "audio/wav", data: b64(bytes) } }] } }] }) };
}
const DAILY = { status: 429, text: '{"error":{"code":429,"message":"Quota exceeded for metric: generate_requests_per_model_per_day, limit: 10","status":"RESOURCE_EXHAUSTED"}}' };

function memStore() {
  const A = SLK.assets.open(SLK.assets.memory());
  return {
    A,
    have: (k) => A.has("clip/" + k),
    save: (k, bytes, meta) => A.put("clip/" + k, bytes, { type: "audio/wav", meta })
  };
}
const L3 = ["السَّطْرُ الأَوَّل", "السَّطْرُ الثّاني", "السَّطْرُ الثّالِث"].map((s) => ({ spoken: s, lang: "ar" }));

test("F2 queue: three lines in one request, split into three clips; the key only in the header", async () => {
  const m = mock([ok(take(3))]), st = memStore();
  await st.A.ready;
  const seen = [];
  const res = await V.makeClips({ lines: L3, key: FAKE_KEY, fetch: m.fetch, have: st.have, save: st.save,
    onProgress: (r) => seen.push(JSON.stringify(r)), onRequest: (i) => seen.push(JSON.stringify(i)) });
  assert.deepEqual([res.total, res.done, res.made, res.requests, res.stop], [3, 3, 3, 1, null]);
  assert.equal(m.calls.length, 1);
  assert.equal(m.calls[0].headers["x-goog-api-key"], FAKE_KEY);
  assert.ok(!m.calls[0].url.includes(FAKE_KEY));
  assert.ok(m.calls[0].url.endsWith("models/gemini-3.8-flash-tts:generateContent"));
  assert.deepEqual(plain(m.calls[0].body.generationConfig.responseModalities), ["AUDIO"]);
  assert.equal(m.calls[0].body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, "Sulafat");
  assert.ok(m.calls[0].body.contents[0].parts[0].text.includes(L3[1].spoken));
  assert.ok(!JSON.stringify(res).includes(FAKE_KEY) && !seen.join("").includes(FAKE_KEY));
  assert.equal(st.A.list("clip/").length, 3);
  for (const l of L3) assert.ok(st.A.has("clip/" + V.clipKey(l.spoken, "Sulafat", "ar")));
  assert.deepEqual(plain(res.splits), [{ lines: 3, ok: true, found: 3, reason: null }]);
});

test("F2 queue: a take that runs on (silence, repeated words) is recorded again once, then never kept", async () => {
  const long = () => V.wav(gen({ rate: RATE, segments: [["sil", 200, 40], ["tone", 30000, 9000, 31], ["sil", 1200, 40]] }), RATE);
  const one = [{ spoken: "السَّطْرُ الأَوَّل", lang: "ar" }];
  assert.ok(V.tooLong(30, one[0].spoken));
  assert.ok(!V.tooLong(11, Array(24).fill("كَلِمَة").join(" ")));
  assert.ok(V.tooLong(163, Array(24).fill("كَلِمَة").join(" ")));
  let m = mock([ok(long()), ok(take(1))]), st = memStore();
  let res = await V.makeClips({ lines: one, key: FAKE_KEY, fetch: m.fetch, have: st.have, save: st.save, sleep: () => Promise.resolve() });
  assert.deepEqual([res.made, res.requests, res.failed.length, res.tooLong.length], [1, 2, 0, 1]);
  m = mock([ok(long()), ok(long())]); st = memStore();
  res = await V.makeClips({ lines: one, key: FAKE_KEY, fetch: m.fetch, have: st.have, save: st.save, sleep: () => Promise.resolve() });
  assert.deepEqual([res.made, res.requests, res.failed.length], [0, 2, 1]);
  assert.equal(st.A.list("clip/").length, 0);
});

test("F2 queue: a take whose pieces do not match the lines is asked again one line per request (raw PCM wrapped once)", async () => {
  const pcm1 = take(1, { raw: true });
  const m = mock([ok(take(2)), ok(pcm1, "audio/L16;rate=8000"), ok(take(1)), ok(take(1))]), st = memStore();
  const res = await V.makeClips({ lines: L3, key: FAKE_KEY, fetch: m.fetch, have: st.have, save: st.save });
  assert.deepEqual([res.made, res.requests, res.stop], [3, 4, null]);
  assert.equal(res.splits[0].ok, false);
  const k0 = V.clipKey(L3[0].spoken, "Sulafat", "ar");
  const got = await st.A.get("clip/" + k0);
  assert.equal(String.fromCharCode(...got.bytes.subarray(0, 4)), "RIFF");
  assert.notEqual(String.fromCharCode(...got.bytes.subarray(44, 48)), "RIFF");
  assert.deepEqual(m.calls.slice(1).map((c) => c.body.contents[0].parts[0].text.split("## Transcript:\n")[1]), L3.map((l) => l.spoken));
});

test("F2 queue: 30 lines, the daily limits run out after 10 — they are kept, stop daily, no model asked again; F3 the next day", async () => {
  const lines = Array.from({ length: 30 }, (_, i) => ({ spoken: "سَطْرٌ رَقْمُ " + V.words(i + 1, "ar"), lang: "ar" }));
  // model 1: two batches of 5, then its daily limit; model 2 hears the 3rd batch but it splits in 2 pieces for 5 lines
  const script = [ok(take(5)), ok(take(5)), DAILY, ok(take(2)), DAILY, DAILY];
  const m = mock(script), st = memStore();
  const res = await V.makeClips({ lines, key: FAKE_KEY, fetch: m.fetch, have: st.have, save: st.save, batch: 5 });
  // the 3rd batch got 2 pieces for 5 lines: asked one by one; the first single line hit model 2's limit, then model 3's
  assert.equal(res.stop, "daily");
  assert.deepEqual(plain(res.exhausted), plain(V.MODELS));
  assert.equal(res.made, 10);
  const models = m.calls.map((c) => c.url.split("/models/")[1].split(":")[0]);
  assert.deepEqual(models, ["gemini-3.8-flash-tts", "gemini-3.8-flash-tts", "gemini-3.8-flash-tts", "gemini-3.1-flash-tts-preview", "gemini-3.1-flash-tts-preview", "gemini-2.5-flash-preview-tts"]);
  // the next day: the clips made are never asked again (F3), the queue resumes at line 11
  const m2 = mock([ok(take(5)), ok(take(5))]);
  const res2 = await V.makeClips({ lines, key: FAKE_KEY, fetch: m2.fetch, have: st.have, save: st.save, batch: 5, maxRequests: 2 });
  assert.equal(res2.done, 20);
  assert.equal(res2.stop, "budget");
  for (const c of m2.calls) for (const l of lines.slice(0, 10)) assert.ok(!c.body.contents[0].parts[0].text.includes(l.spoken + "\n") && !c.body.contents[0].parts[0].text.endsWith(l.spoken));
  // exhausted models passed back in are never asked that day
  const m3 = mock([]);
  const res3 = await V.makeClips({ lines, key: FAKE_KEY, fetch: m3.fetch, have: st.have, save: st.save, exhausted: V.MODELS });
  assert.deepEqual([res3.stop, m3.calls.length, res3.done], ["daily", 0, 20]);
});

test("F1 queue errors: wrong key, no connection, busy (backs off, then stops), per-minute limit waits, full store", async () => {
  const st = memStore(), waits = [];
  const sleep = (ms) => { waits.push(ms); return Promise.resolve(); };
  let r = await V.makeClips({ lines: L3, key: FAKE_KEY, fetch: mock([{ status: 400, text: "API key not valid. API_KEY_INVALID" }]).fetch, have: st.have, save: st.save, sleep });
  assert.deepEqual([r.stop, r.made, r.requests], ["key", 0, 1]);
  r = await V.makeClips({ lines: L3, key: FAKE_KEY, fetch: mock([{ throw: true }]).fetch, have: st.have, save: st.save, sleep });
  assert.equal(r.stop, "offline");
  waits.length = 0;
  r = await V.makeClips({ lines: L3, key: FAKE_KEY, fetch: mock([{ status: 503, text: "overloaded" }, { status: 503, text: "x" }, { status: 500, text: "x" }]).fetch, have: st.have, save: st.save, sleep });
  assert.deepEqual([r.stop, r.requests], ["busy", 3]);
  assert.deepEqual(waits, [30000, 90000]);
  waits.length = 0;
  r = await V.makeClips({ lines: L3, key: FAKE_KEY, fetch: mock([{ status: 429, text: "PerMinute quota. Please retry in 12.5s." }, ok(take(3))]).fetch, have: st.have, save: st.save, sleep });
  assert.deepEqual([r.stop, r.made], [null, 3]);
  assert.deepEqual(waits, [13000]);
  const full = SLK.assets.open(SLK.assets.memory({ capacity: 10 }));
  r = await V.makeClips({ lines: L3.map((l) => ({ spoken: l.spoken + " ٢", lang: "ar" })), key: FAKE_KEY, fetch: mock([ok(take(3))]).fetch,
    have: (k) => full.has("clip/" + k), save: (k, b, meta) => full.put("clip/" + k, b, { meta }) });
  assert.deepEqual([r.stop, r.made], ["quota", 0]);
});

test("F2 queue: maxRequests counts refused calls too (a daily 429 moving to the next model)", async () => {
  const st = memStore();
  const m = mock([DAILY, DAILY, ok(take(3))]);
  const r = await V.makeClips({ lines: L3, key: FAKE_KEY, fetch: m.fetch, have: st.have, save: st.save, maxRequests: 2 });
  assert.deepEqual([r.stop, r.requests, m.calls.length, r.made], ["budget", 2, 2, 0]);
});

test("F2 queue: stopped() ends the run before the next request; sequential requests 21 s apart", async () => {
  const st = memStore(), waits = [];
  let n = 0;
  const lines = Array.from({ length: 4 }, (_, i) => ({ spoken: "line " + i, lang: "en" }));
  const r = await V.makeClips({ lines, key: FAKE_KEY, batch: 1, fetch: mock([ok(take(1)), ok(take(1)), ok(take(1))]).fetch, have: st.have, save: st.save,
    sleep: (ms) => { waits.push(ms); return Promise.resolve(); }, stopped: () => ++n > 3 });
  assert.equal(r.stop, "stopped");
  assert.ok(r.made >= 1 && r.made < 4);
  assert.ok(waits.every((w) => w === 21000));
});

// ------------------------------------------------------------------ the asset store

test("assets: kept once per content hash, sizes counted, removed when nothing points at them", async () => {
  const A = SLK.assets.open(SLK.assets.memory());
  await A.ready;
  const a = new Uint8Array([1, 2, 3, 4]), b = new Uint8Array([9, 9]);
  const r1 = await A.put("lesson/x/assets/a.png", a, { type: "image/png" });
  const r2 = await A.put("lesson/y/assets/a.png", a, { type: "image/png" });
  assert.equal(r1.hash, r2.hash);
  assert.deepEqual(plain(A.usage()), { count: 2, bytes: 4 });
  await A.put("clip/v0000000000000001", b, { type: "audio/wav", meta: { text: "t", voice: "Kore", lang: "en" } });
  assert.deepEqual(plain(A.usage()), { count: 3, bytes: 6 });
  assert.deepEqual(plain(A.list("lesson/").map((x) => x.name)), ["lesson/x/assets/a.png", "lesson/y/assets/a.png"]);
  const got = await A.get("clip/v0000000000000001");
  assert.deepEqual([Array.from(got.bytes), got.meta.voice], [[9, 9], "Kore"]);
  await A.remove("lesson/x/assets/a.png");
  assert.deepEqual(plain(A.usage()), { count: 2, bytes: 6 });
  await A.remove("lesson/y/assets/a.png");
  assert.deepEqual(plain(A.usage()), { count: 1, bytes: 2 });
  assert.equal((await A.removePrefix("clip/")).removed, 1);
  assert.deepEqual(plain(A.usage()), { count: 0, bytes: 0 });
});

test("assets: a full device says quota, a huge file says too_big, nothing half-written", async () => {
  const A = SLK.assets.open(SLK.assets.memory({ capacity: 5 }), { limits: { file: 8, total: 100 } });
  assert.equal((await A.put("a", new Uint8Array(9))).code, "too_big");
  assert.equal((await A.put("a", new Uint8Array(6))).code, "quota");
  assert.equal(A.has("a"), false);
  const B = SLK.assets.open(SLK.assets.memory(), { limits: { total: 10 } });
  assert.equal((await B.put("a", new Uint8Array(8))).ok, true);
  assert.equal((await B.put("b", new Uint8Array(8).fill(1))).code, "quota");
  assert.equal((await B.put("c", new Uint8Array(8))).ok, true, "the same bytes cost nothing more");
  assert.equal((await B.put("d", "text")).code, "bad");
});

// ------------------------------------------------------------------ the key never travels

test("F1 the voice key never goes into a backup, a sync file, the paste text or a snapshot", () => {
  const APP = load(["components.js"]);
  const mem = new Map([["slk-voice-key", FAKE_KEY], ["slk-voice-prefs", '{"voice":"Kore"}']]);
  const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k),
    key: (i) => Array.from(mem.keys())[i] || null, get length() { return mem.size; } };
  const st = APP.store.open(storage, { clock: () => Date.parse("2026-12-05T18:00:00Z"), tz: 60 });
  const lesson = JSON.parse(fs.readFileSync(path.join(ROOT, "packs/dz/3ap/history/t1-d1/lesson.json"), "utf8"));
  st.lessons.add(lesson, "2026-12-05T17:00:00Z");
  st.events.add(APP.evidence.make({ lesson: lesson.id, skill: "S1", item: "a1#k1", component: "classify", score: 0, max: 1,
    support: "none", response: "selected", where: "app", by: "auto" }, { now: "2026-12-05T17:30:00Z" }));
  const sent = APP.exchange.send(st, "2026-12-05T18:00:00Z", { tzOffsetMinutes: 60, lang: "ar" });
  const backup = APP.exchange.fileText(APP.exchange.backup(st, "2026-12-05T18:00:00Z", { tzOffsetMinutes: 60 }));
  const snap = JSON.stringify(st.snapshot("2026-12-05T18:00:00Z"));
  for (const [name, text] of [["paste", sent.paste], ["sync file", sent.file], ["backup", backup], ["snapshot", snap]]) {
    assert.ok(!text.includes(FAKE_KEY), name + " holds the key");
    assert.ok(!text.includes("slk-voice"), name + " names the voice notes");
  }
  // and a lesson file or link made from that lesson: data only
  const m = APP.pack.make(lesson, {}, {});
  assert.ok(!Buffer.from(m.bytes).toString("latin1").includes(FAKE_KEY));
});

test("H2 F3 packs: without audio a file drops the clip mapping; with audio it carries clips the app can read back", async () => {
  const k = V.clipKey("أَلْفٌ", "Sulafat", "ar");
  const lesson = V.withClips({ slk: 1, kind: "lesson", id: "xx/3ap/test/voice", version: "1.0.0", title: "t", lang: "ar",
    skills: [{ id: "S1", name: "s" }], items: [{ id: "f1", skill: "S1", type: "fact", front: "1000", back: "b" }] },
  [{ key: k, text: "أَلْفٌ", voice: "Sulafat", lang: "ar" }]);
  const clip = take(1);
  const files = { ["assets/audio/" + k + ".wav"]: clip };
  const plainFile = SLK.pack.make(lesson, files, {});
  const r1 = await SLK.pack.read(plainFile.bytes);
  assert.deepEqual(Object.keys(r1.assets), []);
  assert.ok(!("assets" in JSON.parse(r1.text)));
  assert.ok(plainFile.bytes.length < 2000);
  const withAudio = SLK.pack.make(lesson, files, { withAudio: true });
  const r2 = await SLK.pack.read(withAudio.bytes);
  assert.deepEqual(Object.keys(r2.assets), ["assets/audio/" + k + ".wav"]);
  assert.deepEqual(plain(V.clipsOf(JSON.parse(r2.text))).map((c) => c.key), [k]);
  assert.equal(b64(r2.assets["assets/audio/" + k + ".wav"]), b64(clip));
  // links never carry sound, and a lesson with only clips still travels as a link
  const ln = SLK.pack.linkSync(lesson, "https://x.example/app/");
  assert.equal(ln.ok, true);
  const back = JSON.parse(SLK.pack.parseHash(ln.hash).text);
  assert.ok(!back.assets);
  const chk = SLK.pack.check(lesson, [{ path: "assets/audio/" + k + ".wav", size: 6 * 1048576 }], {}, { withAudio: true });
  assert.ok(chk.warnings.some((w) => w.code === "audio_big"));
});

test("B8 play: the device voice reads SLK.voice.speechText (numbers as words); clips stop with the item", () => {
  const sandbox = { console };
  const spoken = [];
  sandbox.speechSynthesis = { getVoices: () => [{ lang: "ar-SA", localService: true }], speak: (u) => spoken.push(u.text), cancel: () => {} };
  sandbox.SpeechSynthesisUtterance = function (t) { this.text = t; };
  const ctx = vm.createContext(sandbox);
  for (const f of ["core/slk.js", "core/compare.js", "core/voice.js", "ui/play.js"]) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", f), "utf8"), ctx, { filename: f });
  const S = sandbox.SLK;
  S.play.deviceVoice.speak({ type: "choice", question: "مَتى؟", options: [{ text: "1954" }, { text: "1962" }] }, { lang: "ar" }, { innerText: "ignored" });
  assert.deepEqual(spoken, ["مَتى؟ أَلْفٌ وَتِسْعُمِائَةٍ وَأَرْبَعَةٌ وَخَمْسُونَ أَلْفٌ وَتِسْعُمِائَةٍ وَاثْنَانِ وَسِتُّونَ"]);
  S.play.deviceVoice.speak({ type: "new_thing" }, { lang: "ar" }, { innerText: "من البطاقة" });
  assert.equal(spoken[1], "من البطاقة");
});
