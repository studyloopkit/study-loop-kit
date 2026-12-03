// Study Loop Kit — the one-scan exchange with a laptop (phase 6, contract §8.4): app/core/lan.js against the shared
// fixtures (tests/fixtures/lan/cases.json, also run by tests/test_lan.py with tools/slk_lan.py), the requests the
// page makes, where connecting can work, the kept connection, and the words of app/ui/lan.js. The browser story
// (scan, photo, typed code, send, not ready, get, apply, already added; hosted https refused) is scripted with
// headless Chrome outside the repo, like the earlier stages' stories.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

function load(files) {
  const ctx = { console };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", f), "utf8"), ctx, { filename: f });
  return ctx.SLK;
}
const L = load(["core/lan.js"]).lan;
const C = JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures/lan/cases.json"), "utf8"));
const TOKEN = "AbCdEfGhIjKlMnOpQrStUv";

test("lan: the shared fixtures (same results as tools/slk_lan.py)", () => {
  for (const [x, want] of C.payload) assert.deepEqual(plain(L.parsePayload(x)), want, String(x));
  for (const [x, want] of C.code) assert.equal(L.normalizeCode(x), want, String(x));
  for (const [x, want] of C.address) assert.deepEqual(plain(L.parseAddress(x)), want, String(x));
  for (const [x, want] of C.private) assert.equal(L.isPrivate(x), want, String(x));
  for (const [a, want] of C.origin) assert.equal(L.originAllowed(a[0], a[1], a[2]), want, JSON.stringify(a));
});

test("lan: payload round trip, typed code and address", () => {
  assert.deepEqual(plain(L.parsePayload(L.makePayload("10.1.2.3", 8766, TOKEN))), { ok: true, ip: "10.1.2.3", port: 8766, token: TOKEN });
  assert.equal(L.formatCode("ABCDEFGHJK"), "ABCDE-FGHJK");
  assert.deepEqual(plain(L.manual("192.168.1.5:8766", "abcde fghjk")), { ok: true, ip: "192.168.1.5", port: 8766, token: "ABCDEFGHJK" });
  assert.deepEqual(plain(L.manual("8.8.8.8:80", "ABCDEFGHJK")), { ok: false, error: "address" });
  assert.deepEqual(plain(L.manual("192.168.1.5:8766", "ABCD")), { ok: false, error: "code" });
});

test("lan: where connecting can work (file://, http, the Android app; not a page from an internet address)", () => {
  assert.equal(L.where({ protocol: "file:", hostname: "" }), "ok");
  assert.equal(L.where({ protocol: "http:", hostname: "127.0.0.1" }), "ok");
  assert.equal(L.where({ protocol: "https:", hostname: "localhost" }), "ok", "the Android app's own copy");
  assert.equal(L.where({ protocol: "https:", hostname: "owner.github.io" }), "web", "mixed content: refused by the browser");
  assert.equal(L.where(null), "web");
});

test("lan: the requests carry the token in a header, never in the address", () => {
  const conn = { ip: "192.168.1.5", port: 8766, token: TOKEN };
  const h = L.request(conn, "hello");
  assert.equal(h.url, "http://192.168.1.5:8766/lan/hello");
  assert.equal(h.init.headers["X-SLK-Token"], TOKEN);
  assert.equal(h.init.credentials, "omit");
  assert.ok(!h.url.includes(TOKEN));
  const s = L.request(conn, "sync", '{"slk":1}');
  assert.equal(s.init.method, "POST");
  assert.equal(s.init.headers["Content-Type"], "application/json");
  assert.equal(s.init.body, '{"slk":1}');
  const z = L.request(conn, "sync", new Uint8Array([80, 75, 3, 4]));
  assert.equal(z.init.headers["Content-Type"], "application/zip", "a .slksync with photos");
  assert.equal(z.init.body.byteLength, 4);
  const r = L.request(conn, "reply", ["s-abc123def456", "../x", "s-0000aaaa"]);
  assert.equal(r.url, "http://192.168.1.5:8766/lan/reply?id=s-abc123def456&id=s-0000aaaa");
  assert.equal(r.init.method, "GET");
});

test("lan: answers in plain states", () => {
  assert.equal(L.outcome("reply", 200), "ok");
  assert.equal(L.outcome("reply", 204), "not_ready");
  assert.equal(L.outcome("hello", 204), "bad");
  assert.equal(L.outcome("hello", 401), "wrong_code");
  assert.equal(L.outcome("hello", 410), "expired");
  assert.equal(L.outcome("sync", 413), "too_big");
  assert.equal(L.outcome("sync", 429), "wait");
  assert.equal(L.outcome("sync", 403), "refused");
  assert.equal(L.outcome("sync", 500), "bad");
});

test("lan: the connection is kept 12 hours, with the ids sent through it", () => {
  const t0 = Date.parse("2026-12-05T18:00:00Z");
  const rec = L.remember({ ip: "192.168.1.5", port: 8766, token: TOKEN }, t0);
  assert.deepEqual(plain(L.recall(JSON.stringify(rec), t0 + 3600e3)), plain(rec));
  assert.equal(L.recall(rec, t0 + L.LIFETIME_MS), null, "12 hours");
  assert.equal(L.recall(rec, t0 - 3600e3), null, "a clock set back");
  assert.equal(L.recall("not json", t0), null);
  assert.equal(L.recall(Object.assign({}, rec, { ip: "8.8.8.8" }), t0), null);
  assert.equal(L.recall(Object.assign({}, rec, { token: "short" }), t0), null);
  assert.ok(L.recall(Object.assign({}, rec, { token: "ABCDEFGHJK" }), t0), "a typed code");
  let r2 = L.addSent(rec, "s-aaaa1111");
  for (const id of ["s-bbbb", "s-cccc", "s-dddd", "s-eeee", "s-ffff", "s-bbbb", "bad id"]) r2 = L.addSent(r2, id);
  assert.deepEqual(plain(r2.sent), ["s-bbbb", "s-ffff", "s-eeee", "s-dddd", "s-cccc"]);
  assert.deepEqual(plain(L.remember({ ip: "192.168.1.5", port: 8766, token: TOKEN }, t0 + 5, r2).sent), plain(r2.sent), "same laptop: ids kept");
  assert.deepEqual(plain(L.remember({ ip: "192.168.1.6", port: 8766, token: TOKEN }, t0 + 5, r2).sent), [], "another laptop");
});

test("lan: words on screen in three languages, plain, Arabic vowelled, no internal words", () => {
  const S = load(["core/slk.js", "core/lan.js", "ui/lan.js"]);
  const STR = S.lanUi.STR;
  const keys = Object.keys(STR.en).sort();
  assert.deepEqual(Object.keys(STR.ar).sort(), keys);
  assert.deepEqual(Object.keys(STR.fr).sort(), keys);
  for (const lang of ["ar", "fr", "en"]) {
    for (const k of keys) {
      const s = STR[lang][k];
      assert.ok(typeof s === "string" && s.trim(), lang + " " + k);
      assert.ok(!/\b(sync|slksync|pack|json|token|payload|component|evidence|inbox|outbox|lan)\b/i.test(s), lang + " " + k + ": " + s);
      assert.ok(!/[٠-٩]/.test(s), "Western digits");
    }
  }
  for (const k of ["title", "scan", "send_lan", "get_lan", "not_ready", "connect"]) assert.ok(/[ً-ْ]/.test(STR.ar[k]), "vowelled: " + k);
  assert.match(STR.en.not_ready, /Not ready yet — tell your assistant: answer the phone/);
  assert.match(STR.ar.not_ready, /answer the phone/, "the assistant's word is the same in every language");
});

test("lan: the kept connection is outside the store's keys (never in a backup or a sync file)", () => {
  const src = fs.readFileSync(path.join(ROOT, "app/ui/lan.js"), "utf8");
  assert.match(src, /var KEY = "slk-lan";/);
  const store = fs.readFileSync(path.join(ROOT, "app/core/store.js"), "utf8");
  assert.match(store, /var P = "slk\.";/, "the store only reads and snapshots slk.* keys");
});

test("lan: index.html loads the scripts and the offline copy keeps them", () => {
  const html = fs.readFileSync(path.join(ROOT, "app/index.html"), "utf8");
  const sw = fs.readFileSync(path.join(ROOT, "app/sw.js"), "utf8");
  for (const f of ["core/lan.js", "ui/lan.js"]) {
    assert.ok(html.includes('<script src="' + f + '"></script>'), f);
    assert.ok(sw.includes('"' + f + '"'), f);
  }
  assert.ok(html.indexOf("core/lan.js") < html.indexOf("ui/lan.js"));
  assert.ok(html.indexOf("ui/lan.js") < html.indexOf("ui/boot.js"));
});
