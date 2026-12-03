// Study Loop Kit — the QR reader of "Connect to the laptop" (app/core/qrread.js, phase 6 "one scan"; review F6/F13:
// the Android WebView has no BarcodeDetector). It must read the codes tools/slk_qr.py makes
// (tests/fixtures/lan/qr.json, frozen; tests/test_lan.py also feeds it every level × version × mask from Python) as a
// phone sees them: scaled, turned, tilted in perspective, blurred, noisy, on a dark terminal, mirrored.

import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";

const T = globalThis.SLK_TEST;
const ROOT = T ? T.ROOT : path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
function load(files) {
  const ctx = { console };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, "app", f), "utf8"), ctx, { filename: f });
  return ctx.SLK;
}
const Q = load(["core/qrread.js"]).qrread;
const V = JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures/lan/qr.json"), "utf8")).vectors;

// a "photo": the code drawn with a quiet zone, then seen through a camera (a homography from the picture to the code)
function photo(rows, o = {}) {
  const n = rows.length, quiet = 4, mod = o.mod || 8, W = o.w || (n + 2 * quiet) * mod + 80, H = o.h || W;
  const ang = (o.turn || 0) * Math.PI / 180, cx = W / 2, cy = H / 2, persp = o.persp || 0;
  const data = new Uint8ClampedArray(W * H * 4);
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const size = (n + 2 * quiet) * mod;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      // inverse map: picture -> code plane (turn about the centre, then a perspective squeeze)
      let dx = x - cx, dy = y - cy;
      const z = 1 + persp * dy / H;
      dx /= z; dy /= z;
      const u = Math.cos(-ang) * dx - Math.sin(-ang) * dy + size / 2, v = Math.sin(-ang) * dx + Math.cos(-ang) * dy + size / 2;
      let c = 245;
      if (u >= 0 && v >= 0 && u < size && v < size) {
        const mx = Math.floor(u / mod) - quiet, my = Math.floor(v / mod) - quiet;
        if (mx >= 0 && my >= 0 && mx < n && my < n && rows[my][o.mirror ? n - 1 - mx : mx] === "1") c = 30;
      } else c = 180; // the laptop's frame around the code
      c += ((y * 0.15) | 0) % 3; // a little uneven light
      if (o.noise) c += (rnd() - 0.5) * o.noise;
      if (o.invert) c = 255 - c;
      const i = (y * W + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = c; data[i + 3] = 255;
    }
  }
  if (o.blur) { // a box blur, o.blur px each way
    const src = Uint8ClampedArray.from(data), r = o.blur;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let s = 0, k = 0;
      for (let yy = Math.max(0, y - r); yy <= Math.min(H - 1, y + r); yy++) for (let xx = Math.max(0, x - r); xx <= Math.min(W - 1, x + r); xx++) { s += src[(yy * W + xx) * 4]; k++; }
      const i = (y * W + x) * 4; data[i] = data[i + 1] = data[i + 2] = s / k;
    }
  }
  return { width: W, height: H, data };
}

test("qrread: every frozen code from the modules (same text as tools/slk_qr.py encoded)", () => {
  for (const v of V) {
    const r = Q.decodeMatrix(v.rows);
    assert.equal(r.ok, true, v.text);
    assert.equal(r.text, v.text);
    assert.equal(r.version, v.version);
    assert.equal(r.ecl, v.ecl);
  }
});

test("qrread: Reed-Solomon corrects up to half its spare codewords, and says when it cannot", () => {
  const v = V.find((x) => x.ecl === "M");
  const rows = v.rows.map((r) => r.split(""));
  // flip a few data modules far from the function patterns
  for (const [x, y] of [[12, 14], [13, 20], [20, 12], [15, 15]]) rows[y][x] = rows[y][x] === "1" ? "0" : "1";
  assert.equal(Q.decodeMatrix(rows.map((r) => r.join(""))).text, v.text, "a few damaged modules");
  const cw = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17, 196, 35, 39, 119, 235, 215, 231, 226, 93, 23];
  const bad = cw.slice(); bad[0] ^= 0x55; bad[7] ^= 1; bad[20] ^= 0xff;
  assert.equal(Q.rsCorrect(bad, 10), 3, "3 errors with 10 spare codewords (1-M 'HELLO WORLD')");
  assert.deepEqual(bad, cw);
  const worse = cw.slice(); for (const i of [0, 2, 4, 6, 8, 10]) worse[i] ^= 0x33;
  assert.equal(Q.rsCorrect(worse, 10), -1, "6 errors are too many: not a wrong text");
});

test("qrread: a phone's photo of the code — turned, tilted, blurred, noisy, dark terminal, mirrored", () => {
  const cases = [{}, { turn: 12 }, { turn: -35, mod: 6 }, { turn: 90 }, { turn: 180, mod: 5 }, { persp: 0.2 }, { turn: 8, persp: -0.2 },
    { blur: 1 }, { noise: 60 }, { invert: true }, { mirror: true }, { mod: 4, turn: 5 }];
  // every case on the app's own kind of code (version 4, level M); three on the others (time: about 100 ms each)
  for (const v of V) {
    for (const o of v === V[0] ? cases : [cases[2], cases[6], cases[9]]) {
      if (o.persp && v.version === 1) continue; // version 1 has no alignment pattern to undo a tilt (the app's: 3-4)
      const r = Q.decode(photo(v.rows, o));
      assert.equal(r.ok, true, v.text + " " + JSON.stringify(o) + " " + r.error);
      assert.equal(r.text, v.text);
    }
  }
  // a strong tilt (one side of the code 1.4 times the other): versions 2 and up, which have an alignment pattern
  // (the app's codes are versions 3-4)
  for (const v of [V[0], V[3]]) {
    for (const o of [{ persp: 0.35, w: (v.rows.length + 8) * 8 + 200 }, { turn: 8, persp: -0.3, w: (v.rows.length + 8) * 8 + 200 }]) {
      const r = Q.decode(photo(v.rows, o));
      assert.equal(r.text, v.text, JSON.stringify(o) + " " + r.error);
    }
  }
});

test("qrread: a large phone photo (made smaller first) and pictures without a code", () => {
  const v = V[0];
  const r = Q.decode(photo(v.rows, { mod: 30, turn: 20, w: 2400, h: 1800 }));
  assert.equal(r.text, v.text);
  const blank = { width: 300, height: 200, data: new Uint8ClampedArray(300 * 200 * 4).fill(200) };
  assert.equal(Q.decode(blank).ok, false);
  assert.equal(Q.decode(null).ok, false);
  assert.equal(Q.decodeMatrix(["0101"]).ok, false);
});
