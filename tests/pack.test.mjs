// Study Loop Kit — lesson files and lesson links (contract §8; plan §15.1 A1, A3, H1, H2).
// Imported by tests/run.mjs. Shared fixtures: tests/fixtures/pack/*.json (tools/slk_pack.py runs the same ones in
// tests/test_pack.py, which also compares both languages case by case).

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const { ROOT, FIX, plain, readJson, registry } = globalThis.SLK_TEST;
const DIR = path.join(FIX, "pack");
const CORE = ["slk.js", "schema.js", "lesson.js", "evidence.js", "pack.js"];

// A fresh app context; `streams` gives it the browser's DecompressionStream / CompressionStream (Node has them).
function load(streams) {
  const sandbox = { console };
  if (streams) { sandbox.DecompressionStream = DecompressionStream; sandbox.CompressionStream = CompressionStream; }
  const ctx = vm.createContext(sandbox);
  for (const f of CORE) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", "core", f), "utf8"), ctx, { filename: f });
  return sandbox.SLK;
}
const SLK = load(false);
const SLKS = load(true);
const P = SLK.pack;
const bytes = (b64) => new Uint8Array(Buffer.from(b64, "base64"));
const zips = readJson(path.join(DIR, "zips.json")).cases;
const links = readJson(path.join(DIR, "links.json"));
const reg = registry();

function zipResult(r) {
  return { ok: r.ok, files: r.ok ? Object.keys(r.files).sort() : [], skipped: plain(r.skipped),
    errors: plain(r.errors).map((e) => [e.code, e.path]) };
}
function same(got, exp) {
  assert.equal(got.ok, exp.ok);
  assert.deepEqual(got.files, exp.files);
  assert.deepEqual(got.errors, exp.errors);
  if (exp.skipped) assert.deepEqual(got.skipped, exp.skipped);
}

for (const c of readJson(path.join(DIR, "paths.json")).cases) {
  test(`pack path ${JSON.stringify(c.path).slice(0, 40)} (${c.kind})`, () => {
    assert.equal(P.pathProblem(c.path, c.kind), c.expect);
  });
}

async function dsRefusesTrailing() {
  try {
    const raw = new Uint8Array([3, 0, 1, 2, 3]); // an empty fixed block, then 3 stray bytes
    const ds = new DecompressionStream("deflate-raw"), w = ds.writable.getWriter();
    w.write(raw).catch(() => {}); w.close().catch(() => {});
    const r = ds.readable.getReader();
    for (;;) { const x = await r.read(); if (x.done) return false; }
  } catch (e) { return true; }
}

for (const c of zips) {
  test(`pack zip (pure inflate): ${c.name}`, () => same(zipResult(P.unzipSync(bytes(c.b64), c.kind, c.limits)), c.expect));
  test(`pack zip (DecompressionStream): ${c.name}`, async (t) => {
    // Chrome's DecompressionStream refuses bytes after the end of a stream (checked headless in Stage 4); Node's
    // accepts them, so that one case is only checked where the runtime refuses too.
    if (/after the end of a deflate stream/.test(c.name) && !(await dsRefusesTrailing())) return t.skip("this runtime's DecompressionStream accepts trailing bytes");
    same(zipResult(await SLKS.pack.unzip(bytes(c.b64), c.kind, c.limits)), c.expect);
  });
}

test("pack zip: what pack.zip writes, Python's zipfile and this reader read back (store method)", () => {
  const z = P.zip([{ path: "lesson.json", data: "{\"a\":\"ب\"}" }, { path: "assets/x.png", data: new Uint8Array([1, 2, 3]) }]);
  const r = P.unzipSync(z);
  assert.equal(r.ok, true);
  assert.equal(P.fromUtf8(r.files["lesson.json"]), "{\"a\":\"ب\"}");
  assert.deepEqual(Array.from(r.files["assets/x.png"]), [1, 2, 3]);
  assert.equal(z[8], 0, "method 0 (store)");
});

test("pack inflate: fixed and dynamic blocks, a cap on the output, broken data", () => {
  const z = zips.find((c) => c.name.startsWith("deflate:"));
  assert.equal(P.unzipSync(bytes(z.b64)).ok, true);
  assert.throws(() => P.inflateRaw(new Uint8Array([0x63, 0x00, 0x00]), 0), /too_big|truncated|bad_data/);
  assert.throws(() => P.inflateRaw(new Uint8Array([0xff, 0xff]), 100), /bad_data/);
  assert.throws(() => P.inflateRaw(new Uint8Array([]), 100), /truncated/);
  // a stored block: BFINAL=1 BTYPE=00, LEN=3, NLEN=~3, "abc"
  assert.equal(P.fromUtf8(P.inflateRaw(new Uint8Array([1, 3, 0, 0xfc, 0xff, 97, 98, 99]), 10)), "abc");
  assert.throws(() => P.inflateRaw(new Uint8Array([1, 3, 0, 0xfc, 0xff, 97, 98, 99]), 2), /too_big/);
});

test("pack read: a .slkpack, plain lesson.json text and its bytes", async () => {
  const c = zips[0];
  const r = await P.read(bytes(c.b64));
  assert.equal(r.ok, true);
  assert.equal(JSON.parse(r.text).id, "xx/1/test/u1");
  assert.deepEqual(Object.keys(r.assets), ["assets/clock.png"]);
  const t = await P.read("{\"slk\":1}");
  assert.equal(t.text, "{\"slk\":1}");
  const b = await P.read(P.utf8("﻿{\"slk\":1}"));
  assert.equal(b.text, "{\"slk\":1}");
  const bad = await P.read(new Uint8Array([0xff, 0xfe, 0x00]));
  assert.deepEqual(plain(bad.errors), [{ code: "not_text", path: "" }]);
  const nol = await P.read(P.zip([{ path: "assets/a.png", data: new Uint8Array([1]) }]));
  assert.deepEqual(plain(nol.errors), [{ code: "no_lesson", path: "lesson.json" }]);
});

test("pack make: the lesson with its needs, only named assets, audio only when asked", () => {
  const L = JSON.parse(fs.readFileSync(path.join(ROOT, "packs/dz/3ap/history/t1-d1/lesson.json"), "utf8"));
  L.items[0].media = { image: "assets/clock.png", alt: "x" };
  L.assets = { "assets/voice/a1.mp3": { license: "CC0" } };
  const m = P.make(L, { "assets/clock.png": new Uint8Array([1]), "assets/voice/a1.mp3": new Uint8Array([2]),
    "assets/unused.png": new Uint8Array([3]) }, { registry: SLK.specs && Object.keys(SLK.specs).length ? SLK.specs : reg });
  assert.equal(m.ok, true);
  assert.deepEqual(plain(m.skipped), [{ path: "assets/unused.png", code: "unused" }, { path: "assets/voice/a1.mp3", code: "audio" }]);
  const r = P.unzipSync(m.bytes);
  assert.deepEqual(Object.keys(r.files).sort(), ["assets/clock.png", "lesson.json"]);
  const back = JSON.parse(P.fromUtf8(r.files["lesson.json"]));
  assert.equal(typeof back.needs, "object");
  const evil = P.make(L, { "../x.png": new Uint8Array([1]) });
  assert.equal(evil.ok, false);
});

for (const c of readJson(path.join(DIR, "check.json")).cases) {
  test(`pack check${c.id ? " " + c.id : ""}: ${c.name}`, () => {
    const r = plain(P.check(c.lesson, c.assets, reg, c.opts || {}));
    assert.deepEqual({ ok: r.ok, errors: r.errors.map((e) => [e.code, e.path]), warnings: r.warnings.map((e) => [e.code, e.path]) }, c.expect);
  });
}

for (const c of links.parse) {
  test(`pack link parse: ${c.name}`, () => assert.deepEqual(plain(P.parseHash(c.hash)), c.expect));
}

for (const c of links.make) {
  test(`pack link make: ${c.name}`, async () => {
    for (const S of [SLK, SLKS]) {
      const r = plain(await S.pack.link(c.lesson, c.base));
      for (const [k, v] of Object.entries(c.expect)) assert.deepEqual(r[k], v, k);
      if (r.ok) {
        assert.ok(r.url.length <= 1800);
        const back = S.pack.parseHash(r.url);
        assert.deepEqual(JSON.parse(back.text), c.lesson);
        assert.equal(back.form, S === SLKS ? "deflate" : "plain", "plain form without CompressionStream (A3 fallback)");
      }
    }
  });
}

test("A1 A3 a lesson link opens with no network: parseHash is synchronous and the hook gives the lesson text", () => {
  const c = links.parse[0];
  const r = P.parseHash(c.hash);
  assert.equal(r.kind, "lesson");
  assert.equal(P.hashHook(c.hash), c.expect.text);
  assert.equal(P.hashHook("#open=dz/3ap/history/t1-d1"), null);
});

test("H2 a shared lesson link holds no profile, events or photos", async () => {
  const L = JSON.parse(fs.readFileSync(path.join(ROOT, "packs/dz/3ap/history/t1-d1/lesson.json"), "utf8"));
  const small = { ...L, items: L.items.filter((it) => it.type === "choice").slice(0, 2) };
  const r = await SLKS.pack.link(small, "https://example.github.io/app/");
  assert.equal(r.ok, true, r.reason);
  const text = SLKS.pack.parseHash(r.hash).text;
  for (const k of ["events", "child", "profile", "photos", "requests", "gender", "exam_date"]) assert.ok(!text.includes("\"" + k + "\""), k);
  assert.deepEqual(plain(P.check(small, [], reg).errors.filter((e) => e.code === "child_data")), []);
});

test("pack base64url and UTF-8 helpers round-trip", () => {
  for (const s of ["", "a", "ab", "abc", "عربي 😀 é"]) {
    const b = P.utf8(s);
    assert.equal(P.fromUtf8(P.fromB64url(P.b64url(b))), s);
  }
  assert.equal(P.fromB64url("a"), null);
  assert.equal(P.fromUtf8(new Uint8Array([0xc0, 0x80])), null, "overlong");
  assert.equal(P.fromUtf8(new Uint8Array([0xed, 0xa0, 0x80])), null, "surrogate");
  assert.equal(P.crc32(P.utf8("123456789")), 0xcbf43926);
});

test("H2 Share sends the lesson without child-data keys at any depth (same fixture as Python)", () => {
  for (const c of readJson(path.join(DIR, "strip.json")).cases) {
    const got = plain(P.withoutChildData(c.input));
    assert.deepEqual(got, c.expect, c.name);
    assert.equal(P.check(got, {}, registry()).errors.filter((e) => e.code === "child_data").length, 0);
  }
});
