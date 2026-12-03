// Study Loop Kit — the Android app's web side (Stage 6): the release notice (app/core/release.js, shared fixtures
// tests/fixtures/release/cases.json, also run by tests/test_android.py with a parity check) and SLK.native
// (app/ui/native.js) in a vm: the plugin when the page runs in the app, the web way elsewhere. The browser check
// with a stub Capacitor (Save a backup, Share, Paste the answer, opened files, the release card) is described in
// docs/ANDROID.md ("What was checked"). Imported by tests/run.mjs.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const ROOT = globalThis.SLK_TEST ? globalThis.SLK_TEST.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const APP = path.join(ROOT, "app");
const CASES = JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures/release/cases.json"), "utf8"));
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

function load(files, extra = {}) {
  const sandbox = Object.assign({ console, setTimeout: () => 0, clearTimeout() {} }, extra);
  const ctx = vm.createContext(sandbox);
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(APP, f), "utf8"), ctx, { filename: f });
  return sandbox;
}

// the same runner shape as tools/slk_release.py run_cases()
export function releaseResults(R, cases) {
  return {
    parse: cases.parse.map((c) => plain(R.parse(c.in))),
    compare: cases.compare.map((c) => R.compare(c.a, c.b)),
    versionCode: cases.versionCode.map((c) => R.versionCode(c.in)),
    normalizeRepo: cases.normalizeRepo.map((c) => R.normalizeRepo(c.in)),
    apiUrl: cases.apiUrl.map((c) => R.apiUrl(c.in)),
    parseLatest: cases.parseLatest.map((c) => plain(R.parseLatest(c.text, c.repo))),
    due: cases.due.map((c) => R.due(c.saved, c.now)),
    notice: cases.notice.map((c) => plain(R.notice(c.current, c.saved))),
    active: cases.active.map((c) => R.active(c.ctx))
  };
}

test("release: every shared fixture case gives its expected result", () => {
  const R = load(["core/release.js"]).SLK.release;
  const got = releaseResults(R, CASES);
  for (const k of Object.keys(got)) {
    CASES[k].forEach((c, i) => assert.deepEqual(got[k][i], c.out, k + "#" + i + " " + JSON.stringify(c)));
  }
});

test("release: the app's own version reads and has an Android versionCode", () => {
  const S = load(["core/slk.js", "core/release.js"]).SLK;
  assert.ok(S.release.parse(S.version), S.version);
  assert.ok(Number.isInteger(S.release.versionCode(S.version)) && S.release.versionCode(S.version) >= 1);
});

// ------------------------------------------------------------------ SLK.native

function nativeWorld(o = {}) {
  const ls = new Map(), calls = [];
  const plugin = {
    writeClipboard: (a) => { calls.push(["writeClipboard", a]); return Promise.resolve(); },
    readClipboard: () => { calls.push(["readClipboard"]); return Promise.resolve({ text: o.clip || "" }); },
    shareText: (a) => { calls.push(["shareText", a]); return Promise.resolve({ ok: true }); },
    shareFile: (a) => { calls.push(["shareFile", a]); return Promise.resolve({ ok: true }); },
    saveFile: (a) => { calls.push(["saveFile", a]); return Promise.resolve(o.cancel ? { ok: false, cancelled: true } : { ok: true }); },
    openUrl: (a) => { calls.push(["openUrl", a]); return Promise.resolve(); },
    keepAwake: (a) => { calls.push(["keepAwake", a]); return Promise.resolve(); }
  };
  const web = [];
  const sb = load(["core/slk.js", "core/release.js", "ui/native.js"], {
    location: { hostname: o.host || "localhost", protocol: "https:", hash: "" },
    localStorage: { getItem: (k) => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => ls.set(k, String(v)), removeItem: (k) => ls.delete(k) },
    navigator: { onLine: true, clipboard: { readText: () => { web.push("readText"); return Promise.resolve("web"); },
      writeText: () => { web.push("writeText"); return Promise.resolve(); } } },
    open: (u) => { web.push("open " + u); return null; },
    Capacitor: o.web ? undefined : { isNativePlatform: () => true, Plugins: { SlkNative: plugin } }
  });
  sb.SLK.config = { repo: o.repo || "", pages: o.pages || "" };
  return { SLK: sb.SLK, calls, web, ls, sb };
}

test("native: base64 both ways (Arabic text, bytes, every length)", () => {
  const N = nativeWorld().SLK.native;
  const text = "حَلْقَةُ المُراجَعَة · Study Loop 😀 \u0000";
  assert.equal(N.toBase64(text), Buffer.from(text, "utf8").toString("base64"));
  for (let n = 0; n < 9; n++) {
    const b = Uint8Array.from({ length: n }, (_, i) => (i * 97 + 13) & 255);
    const s = N.toBase64(b);
    assert.equal(s, Buffer.from(b).toString("base64"));
    assert.deepEqual(Array.from(N.fromBase64(s)), Array.from(b));
  }
  assert.equal(N.fromBase64("a$b"), null);
  assert.equal(N.toBase64("\ud800x"), Buffer.from("�x", "utf8").toString("base64"), "a lone surrogate becomes U+FFFD");
});

test("native: the app's own files keep their names in Save to… (no .zip added)", () => {
  const N = nativeWorld().SLK.native;
  assert.equal(N.saveMime("dz-3ap-history-t1-d1.slkpack", "application/zip"), "application/octet-stream");
  assert.equal(N.saveMime("x.SLKSYNC", "application/zip"), "application/octet-stream");
  assert.equal(N.saveMime("study-loop-backup-2026-12-02.json", "application/json"), "application/json");
  assert.equal(N.saveMime("a.zip", "bad mime"), "application/octet-stream");
});

test("native: only plain http to a private address with a port counts as the same-Wi-Fi laptop", () => {
  const N = nativeWorld().SLK.native;
  for (const u of ["http://192.168.1.20:8765/", "http://10.0.0.5:8765/api/sync", "http://172.16.0.1:9000", "http://172.31.255.254:1024/x"]) assert.ok(N.lanUrlOk(u), u);
  for (const u of ["http://8.8.8.8:8765/", "https://192.168.1.20:8765/", "http://192.168.1.20/", "http://172.32.0.1:8765/",
    "http://192.168.1.300:8765/", "http://localhost:8765/", "http://192.168.1.20:80/", "http://example.com:8765/", "javascript:1"]) assert.ok(!N.lanUrlOk(u), u);
  // F7: a part with a leading zero is read as octal by the URL parser (010.1.2.3 is 8.1.2.3, public): refused; the
  // ports match SLK.lan's rule (1024 and up)
  for (const u of ["http://010.1.2.3:8080/lan/hello", "http://172.016.0.1:8766/", "http://172.017.9.9:8766/", "http://192.168.01.5:8766/",
    "http://192.168.1.5:0080/", "http://192.168.1.5:1023/"]) assert.ok(!N.lanUrlOk(u), u);
  assert.ok(N.lanUrlOk("http://10.0.0.1:1024/lan/hello") && N.lanUrlOk("http://192.168.0.10:65535/lan/reply?id=s-1"));
});

test("native: lesson links from the app's own copy name the published site, or none (a file is shared)", () => {
  assert.equal(nativeWorld().SLK.native.linkBase(), null);
  assert.equal(nativeWorld({ pages: "https://owner-name.github.io/study-loop-kit" }).SLK.native.linkBase(),
    "https://owner-name.github.io/study-loop-kit/app/index.html");
  assert.equal(nativeWorld({ host: "owner-name.github.io", pages: "https://owner-name.github.io/x/" }).SLK.native.linkBase(), undefined,
    "the hosted shell keeps the page's own address");
  assert.equal(nativeWorld({ web: true }).SLK.native.linkBase(), undefined);
});

test("native: in the app every call goes to SlkNative; in a browser to the web", async () => {
  const w = nativeWorld({ clip: "the reply" });
  const N = w.SLK.native;
  assert.ok(N.isNative() && N.bundled() && N.canShare());
  assert.equal(await N.copyText("abc"), true);
  assert.equal(await N.readText(), "the reply");
  assert.equal(await N.shareText({ title: "T", url: "https://x/app/#lesson=1" }), "shared");
  assert.equal(await N.saveFile("study-loop-backup-2026-12-02.json", "{\"slk\":1}", "application/json"), true);
  assert.equal(await N.saveFile("a.slkpack", new Uint8Array([80, 75, 3, 4]), "application/zip", { share: true, text: "open it" }), true);
  assert.equal(N.openUrl("https://github.com/o/r/releases/latest"), true);
  assert.equal(N.openUrl("javascript:alert(1)"), false);
  assert.equal(await N.keepAwake(true), true);
  const names = w.calls.map((c) => c[0]);
  assert.deepEqual(names, ["writeClipboard", "readClipboard", "shareText", "saveFile", "shareFile", "openUrl", "keepAwake"]);
  assert.deepEqual(plain(w.calls[2][1]), { text: "https://x/app/#lesson=1", title: "T" });
  assert.deepEqual(plain(w.calls[3][1]), { name: "study-loop-backup-2026-12-02.json", mime: "application/json", data: Buffer.from("{\"slk\":1}").toString("base64") });
  assert.deepEqual(plain(w.calls[4][1]), { name: "a.slkpack", mime: "application/zip", data: "UEsDBA==", text: "open it" });
  assert.deepEqual(w.web, []);
  assert.equal(await nativeWorld({ cancel: true }).SLK.native.saveFile("b.json", "{}", "application/json"), false, "Save to… cancelled");

  const b = nativeWorld({ web: true });
  assert.ok(!b.SLK.native.isNative() && !b.SLK.native.bundled());
  assert.equal(await b.SLK.native.readText(), "web");
  assert.equal(await b.SLK.native.copyText("x"), true);
  b.SLK.native.openUrl("https://github.com/o/r/issues/new");
  assert.deepEqual(b.web, ["readText", "writeText", "open https://github.com/o/r/issues/new"]);
  assert.deepEqual(b.calls, []);
});

test("native: the release check runs only in the app's own copy with a repository, once a week, silently offline", async () => {
  let fetched = [];
  const answer = { status: 200, ok: true, text: () => Promise.resolve(JSON.stringify({ tag_name: "v99.0.0", html_url: "https://github.com/o/r/releases/tag/v99.0.0" })) };
  const mk = (o) => { const w = nativeWorld(o); w.sb.fetch = (u, opt) => { fetched.push([u, plain(opt)]); return o.down ? Promise.reject(new Error("offline")) : Promise.resolve(answer); }; return w; };
  const NOW = 1764000000000;
  let w = mk({ repo: "o/r" });
  const n = await w.SLK.native.releaseCheck(NOW);
  assert.deepEqual(plain(n), { version: "99.0.0", url: "https://github.com/o/r/releases/tag/v99.0.0" });
  assert.deepEqual(fetched, [["https://api.github.com/repos/o/r/releases/latest", { method: "GET", cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" }]]);
  assert.deepEqual(plain(w.SLK.native.notice()), plain(n));
  assert.equal(await w.SLK.native.releaseCheck(NOW + 3600e3), null);
  assert.equal(fetched.length, 1, "once a week");
  await w.SLK.native.releaseCheck(NOW + 7 * 86400e3);
  assert.equal(fetched.length, 2, "a week later");
  fetched = [];
  assert.equal(await mk({ repo: "" }).SLK.native.releaseCheck(NOW), null);
  assert.equal(await mk({ repo: "o/r", web: true }).SLK.native.releaseCheck(NOW), null);
  assert.equal(await mk({ repo: "o/r", host: "o.github.io" }).SLK.native.releaseCheck(NOW), null, "hosted shell");
  assert.equal(fetched.length, 0);
  const off = mk({ repo: "o/r", down: true });
  assert.equal(await off.SLK.native.releaseCheck(NOW), null);
  assert.equal(off.ls.get("slk-release"), undefined, "offline: nothing remembered, tried at the next opening");
});

test("native: the page loads release.js and native.js (after screens.js, before boot.js) and nothing calls the web APIs directly", () => {
  const html = fs.readFileSync(path.join(APP, "index.html"), "utf8");
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  const at = (f) => scripts.indexOf(f);
  assert.ok(at("core/release.js") >= 0 && at("core/release.js") < at("ui/native.js"));
  assert.ok(at("ui/screens.js") < at("ui/native.js") && at("ui/native.js") < at("ui/boot.js"));
  for (const f of ["ui/screens.js", "ui/voice.js", "ui/play.js", "ui/paper.js"]) {
    const src = fs.readFileSync(path.join(APP, f), "utf8");
    for (const bad of [/navigator\.share\b/, /\bnav\.share\(/, /clipboard\.(readText|writeText)\(/, /\.download\s*=/, /root\.open\(/]) {
      const lines = src.split("\n").filter((l) => bad.test(l) && !/SLK\.native|\? N\.readText|N \? N\./.test(l));
      // voice.js keeps the browser's clipboard as the fallback when native.js is not loaded (its Node tests)
      const allowed = f === "ui/voice.js" ? lines.filter((l) => !/c\.readText\(\)/.test(l)) : lines;
      assert.deepEqual(allowed, [], f + " calls " + bad + " directly");
    }
  }
});
