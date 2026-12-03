/* Study Loop Kit — a QR code reader for "Connect to the laptop" (plan §5.4 "Same Wi-Fi", §11 phase 6: one scan).
 * Pure: no DOM (Node-testable: tests/qrread.test.mjs; tests/test_lan.py feeds it codes made by tools/slk_qr.py).
 *
 * Why: the Android app's WebView and most browsers outside Chrome have no BarcodeDetector, so a photo of the laptop's
 * code (or a camera frame) is read here. It reads what tools/slk_qr.py makes and what a phone camera sees of it:
 * versions 1-10, levels L/M/Q/H, every mask, byte (and numeric / alphanumeric) mode, light or dark terminals,
 * a tilted or turned photo.
 *
 * SLK.qrread.decode(img) -> {ok: true, text, version, ecl} | {ok: false, error}   img = {width, height, data}
 *   (RGBA bytes, ImageData-like, or {channels: 1} for grey). Steps: grey copy at most 1200 px · local threshold
 *   (8 px blocks) · finder patterns (1:1:3:1:1 rows, checked down and across) · the three that make a square ·
 *   size · alignment pattern (version 2+, by template) · perspective · modules · format bits · Reed-Solomon.
 * SLK.qrread.decodeMatrix(rows) -> the same, from modules already read: rows = [[bool|0|1…]…] or ["0101…"]
 * SLK.qrread.rsCorrect(codewords, eccCount) -> errors corrected, or -1 (exposed for tests)
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};

  // ------------------------------------------------------------------ GF(256), polynomial 0x11D (QR's field)

  var EXP = [], LOG = [];
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
    for (i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
    LOG[0] = -1;
  })();
  function mul(a, b) { return a && b ? EXP[LOG[a] + LOG[b]] : 0; }
  function div(a, b) { return a ? EXP[(LOG[a] + 255 - LOG[b]) % 255] : 0; }
  function pw(i) { return EXP[((i % 255) + 255) % 255]; }

  // Reed-Solomon with the generator's roots α^0 … α^(ecc-1) (as tools/slk_qr.py): syndromes, Berlekamp-Massey,
  // Chien search, Forney. cw: data then ecc codewords, highest power first; corrected in place.
  function rsCorrect(cw, ecc) {
    var n = cw.length, S = [], any = false, i, j, k;
    for (j = 0; j < ecc; j++) {
      var a = pw(j), v = 0;
      for (k = 0; k < n; k++) v = mul(v, a) ^ cw[k];
      S.push(v);
      if (v) any = true;
    }
    if (!any) return 0;
    var C = [1], B = [1], L = 0, m = 1, b = 1;
    for (var r = 0; r < ecc; r++) {
      var d = S[r];
      for (i = 1; i <= L; i++) d ^= mul(C[i] || 0, S[r - i]);
      if (d === 0) { m++; continue; }
      var coef = div(d, b), T = C.slice();
      for (i = 0; i < B.length; i++) {
        while (C.length <= i + m) C.push(0);
        C[i + m] ^= mul(coef, B[i]);
      }
      if (2 * L <= r) { L = r + 1 - L; B = T; b = d; m = 1; } else m++;
    }
    while (C.length > 1 && C[C.length - 1] === 0) C.pop();
    if (L === 0 || 2 * L > ecc || C.length - 1 !== L) return -1;
    var pos = [];
    for (var p = 0; p < n; p++) {
      var x = pw(-p), y = 0;
      for (i = C.length - 1; i >= 0; i--) y = mul(y, x) ^ C[i];
      if (y === 0) pos.push(p);
    }
    if (pos.length !== L) return -1;
    var O = [];
    for (i = 0; i < ecc; i++) {
      var o = 0;
      for (j = 0; j <= i && j < C.length; j++) o ^= mul(S[i - j], C[j]);
      O.push(o);
    }
    for (k = 0; k < pos.length; k++) {
      var P = pos[k], Xi = pw(-P), om = 0, dd = 0;
      for (i = O.length - 1; i >= 0; i--) om = mul(om, Xi) ^ O[i];
      for (i = 1; i < C.length; i += 2) dd ^= mul(C[i], pw(-P * (i - 1)));
      if (!dd) return -1;
      cw[n - 1 - P] ^= mul(pw(P), div(om, dd));
    }
    for (j = 0; j < ecc; j++) { // the result must be a codeword
      var a2 = pw(j), v2 = 0;
      for (k = 0; k < n; k++) v2 = mul(v2, a2) ^ cw[k];
      if (v2) return -1;
    }
    return pos.length;
  }

  // ------------------------------------------------------------------ the symbol's layout (as tools/slk_qr.py)

  var ECL_BITS = { L: 1, M: 0, Q: 3, H: 2 };
  var ECL_OF = ["M", "L", "H", "Q"];
  var EC = { // codewords per block, blocks; index = version
    L: [[0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18], [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4]],
    M: [[0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26], [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5]],
    Q: [[0, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24], [0, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8]],
    H: [[0, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28], [0, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8]]
  };
  var ALIGN = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
  var MAX_VERSION = 10;
  var MASKS = [
    function (x, y) { return (x + y) % 2 === 0; },
    function (x, y) { return y % 2 === 0; },
    function (x, y) { return x % 3 === 0; },
    function (x, y) { return (x + y) % 3 === 0; },
    function (x, y) { return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; },
    function (x, y) { return (x * y) % 2 + (x * y) % 3 === 0; },
    function (x, y) { return ((x * y) % 2 + (x * y) % 3) % 2 === 0; },
    function (x, y) { return ((x + y) % 2 + (x * y) % 3) % 2 === 0; }
  ];

  function rawModules(v) {
    var r = (16 * v + 128) * v + 64;
    if (v >= 2) { var n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; }
    return r;
  }

  var FORMATS = [];
  (function () {
    for (var e = 0; e < 4; e++) {
      for (var mk = 0; mk < 8; mk++) {
        var data = (e << 3) | mk, rem = data;
        for (var i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
        FORMATS.push({ bits: ((data << 10) | (rem & 0x3ff)) ^ 0x5412, ecl: ECL_OF[e], mask: mk });
      }
    }
  })();
  function popcount(x) { var c = 0; while (x) { c += x & 1; x >>>= 1; } return c; }

  function functionMap(v) {
    var n = 17 + 4 * v, fn = [], x, y, i, j;
    for (y = 0; y < n; y++) { fn.push([]); for (x = 0; x < n; x++) fn[y].push(false); }
    function set(x0, y0) { if (x0 >= 0 && y0 >= 0 && x0 < n && y0 < n) fn[y0][x0] = true; }
    for (i = 0; i < n; i++) { set(6, i); set(i, 6); }
    [[3, 3], [n - 4, 3], [3, n - 4]].forEach(function (c) {
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) set(c[0] + dx, c[1] + dy);
    });
    var pos = ALIGN[v], last = pos.length - 1;
    for (i = 0; i < pos.length; i++) {
      for (j = 0; j < pos.length; j++) {
        if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) continue;
        for (var ay = -2; ay <= 2; ay++) for (var ax = -2; ax <= 2; ax++) set(pos[j] + ax, pos[i] + ay);
      }
    }
    for (i = 0; i < 9; i++) { set(8, i); set(i, 8); }
    for (i = 0; i < 8; i++) { set(n - 1 - i, 8); set(8, n - 1 - i); }
    if (v >= 7) for (i = 0; i < 18; i++) { set(n - 11 + i % 3, Math.floor(i / 3)); set(Math.floor(i / 3), n - 11 + i % 3); }
    return fn;
  }

  function readFormat(M) {
    var n = M.length, a = 0, b = 0, i;
    function at(x, y) { return M[y][x] ? 1 : 0; }
    for (i = 0; i < 6; i++) a |= at(8, i) << i;
    a |= at(8, 7) << 6; a |= at(8, 8) << 7; a |= at(7, 8) << 8;
    for (i = 9; i < 15; i++) a |= at(14 - i, 8) << i;
    for (i = 0; i < 8; i++) b |= at(n - 1 - i, 8) << i;
    for (i = 8; i < 15; i++) b |= at(8, n - 15 + i) << i;
    var best = null, bestD = 99;
    FORMATS.forEach(function (f) {
      var d = Math.min(popcount(f.bits ^ a), popcount(f.bits ^ b));
      if (d < bestD) { bestD = d; best = f; }
    });
    return bestD <= 3 ? best : null;
  }

  function utf8(bytes) {
    var out = "", i = 0;
    while (i < bytes.length) {
      var c = bytes[i++];
      if (c < 0x80) { out += String.fromCharCode(c); continue; }
      var need = c >= 0xf0 ? 3 : c >= 0xe0 ? 2 : c >= 0xc0 ? 1 : -1, cp = need === 3 ? c & 7 : need === 2 ? c & 15 : c & 31;
      if (need < 0 || i + need > bytes.length) return null;
      for (var k = 0; k < need; k++) { var d = bytes[i++]; if ((d & 0xc0) !== 0x80) return null; cp = (cp << 6) | (d & 63); }
      out += String.fromCodePoint(cp);
    }
    return out;
  }

  var ALNUM = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";

  function parseData(data, v) {
    var bit = 0, total = data.length * 8, out = "", bytes = [];
    function take(nb) {
      if (bit + nb > total) return null;
      var x = 0;
      for (var i = 0; i < nb; i++) { x = (x << 1) | ((data[(bit >> 3)] >> (7 - (bit & 7))) & 1); bit++; }
      return x;
    }
    function flush() { if (bytes.length) { var s = utf8(bytes); if (s === null) s = String.fromCharCode.apply(null, bytes); out += s; bytes = []; } }
    while (bit + 4 <= total) {
      var mode = take(4);
      if (mode === 0) break;
      var big = v >= 10, n, i;
      if (mode === 4) {
        n = take(big ? 16 : 8);
        if (n === null) return null;
        for (i = 0; i < n; i++) { var c = take(8); if (c === null) return null; bytes.push(c); }
      } else if (mode === 1) {
        flush();
        n = take(big ? 12 : 10);
        if (n === null) return null;
        while (n >= 3) { var t3 = take(10); if (t3 === null || t3 > 999) return null; out += ("00" + t3).slice(-3); n -= 3; }
        if (n === 2) { var t2 = take(7); if (t2 === null || t2 > 99) return null; out += ("0" + t2).slice(-2); }
        else if (n === 1) { var t1 = take(4); if (t1 === null || t1 > 9) return null; out += t1; }
      } else if (mode === 2) {
        flush();
        n = take(big ? 11 : 9);
        if (n === null) return null;
        while (n >= 2) { var p = take(11); if (p === null || p >= 45 * 45) return null; out += ALNUM[Math.floor(p / 45)] + ALNUM[p % 45]; n -= 2; }
        if (n === 1) { var q = take(6); if (q === null || q >= 45) return null; out += ALNUM[q]; }
      } else if (mode === 7) {
        var e = take(8); // ECI: the app's codes have none; UTF-8 is read either way
        if (e === null) return null;
        if (e & 0x80) { if (take(e & 0x40 ? 16 : 8) === null) return null; }
      } else return null;
    }
    flush();
    return out;
  }

  function decodeMatrix(rows) {
    if (!Array.isArray(rows) || !rows.length) return { ok: false, error: "empty" };
    var M = rows.map(function (r) {
      return (typeof r === "string" ? r.split("") : Array.prototype.slice.call(r)).map(function (c) { return c === true || c === 1 || c === "1"; });
    });
    var n = M.length, v = (n - 17) / 4;
    if (v !== Math.floor(v) || v < 1 || v > MAX_VERSION || M.some(function (r) { return r.length !== n; })) return { ok: false, error: "size" };
    var f = readFormat(M);
    if (!f) return { ok: false, error: "format" };
    var fn = functionMap(v), mask = MASKS[f.mask], bits = [], x, y;
    for (var right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      var up = ((right + 1) & 2) === 0;
      for (var vert = 0; vert < n; vert++) {
        for (var j = 0; j < 2; j++) {
          x = right - j; y = up ? n - 1 - vert : vert;
          if (!fn[y][x]) bits.push(M[y][x] !== mask(x, y) ? 1 : 0);
        }
      }
    }
    var raw = Math.floor(rawModules(v) / 8), cw = [];
    for (var i = 0; i < raw; i++) {
      var b = 0;
      for (var k = 0; k < 8; k++) b = (b << 1) | (bits[i * 8 + k] || 0);
      cw.push(b);
    }
    var ecc = EC[f.ecl][0][v], num = EC[f.ecl][1][v], numShort = num - raw % num, shortLen = Math.floor(raw / num);
    var blocks = [], q = 0;
    for (i = 0; i < num; i++) blocks.push([]);
    for (i = 0; i <= shortLen; i++) {
      for (var bj = 0; bj < num; bj++) {
        if (i === shortLen - ecc && bj < numShort) continue; // a short block has one data codeword less
        if (q < cw.length) blocks[bj][i] = cw[q++];
      }
    }
    var data = [];
    for (bj = 0; bj < num; bj++) {
      var blk = blocks[bj];
      blk = blk.filter(function (z) { return z !== undefined; });
      if (rsCorrect(blk, ecc) < 0) return { ok: false, error: "damaged" };
      data = data.concat(blk.slice(0, blk.length - ecc));
    }
    var text = parseData(data, v);
    if (text === null) return { ok: false, error: "data" };
    return { ok: true, text: text, version: v, ecl: f.ecl };
  }

  // ------------------------------------------------------------------ from a picture

  function greyOf(img, long) {
    var W = img.width, H = img.height, d = img.data, ch = img.channels === 1 ? 1 : 4;
    var s = Math.min(1, long / Math.max(W, H)), w = Math.max(1, Math.round(W * s)), h = Math.max(1, Math.round(H * s));
    var sum = new Float64Array(w * h), cnt = new Float64Array(w * h), x, y;
    for (y = 0; y < H; y++) {
      var row = Math.min(h - 1, Math.floor(y * h / H)) * w;
      for (x = 0; x < W; x++) {
        var i = (y * W + x) * ch, g = ch === 1 ? d[i] : (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
        var k = row + Math.min(w - 1, Math.floor(x * w / W));
        sum[k] += g; cnt[k] += 1;
      }
    }
    var out = new Uint8Array(w * h);
    for (var j = 0; j < out.length; j++) out[j] = cnt[j] ? Math.round(sum[j] / cnt[j]) : 255;
    return { w: w, h: h, g: out };
  }

  // a local threshold: each 8 px block against the mean of the blocks around it (flat blocks borrow their
  // neighbours' level, so a light module area is not turned into noise)
  function binarize(G) {
    var w = G.w, h = G.h, g = G.g, R = 8, bw = Math.ceil(w / R), bh = Math.ceil(h / R), bp = new Float64Array(bw * bh);
    var bx, by, x, y;
    for (by = 0; by < bh; by++) {
      for (bx = 0; bx < bw; bx++) {
        var sum = 0, n = 0, mn = 255, mx = 0;
        for (y = by * R; y < Math.min(h, by * R + R); y++) {
          for (x = bx * R; x < Math.min(w, bx * R + R); x++) {
            var v = g[y * w + x];
            sum += v; n++;
            if (v < mn) mn = v;
            if (v > mx) mx = v;
          }
        }
        var avg = sum / n;
        if (mx - mn <= 24) {
          avg = mn / 2;
          if (by > 0 && bx > 0) {
            var nb = (bp[(by - 1) * bw + bx] + 2 * bp[by * bw + bx - 1] + bp[(by - 1) * bw + bx - 1]) / 4;
            if (mn < nb) avg = nb;
          }
        }
        bp[by * bw + bx] = avg;
      }
    }
    var B = new Uint8Array(w * h);
    for (by = 0; by < bh; by++) {
      for (bx = 0; bx < bw; bx++) {
        var s2 = 0, c2 = 0;
        for (var yy = Math.max(0, by - 2); yy <= Math.min(bh - 1, by + 2); yy++) {
          for (var xx = Math.max(0, bx - 2); xx <= Math.min(bw - 1, bx + 2); xx++) { s2 += bp[yy * bw + xx]; c2++; }
        }
        var th = s2 / c2;
        for (y = by * R; y < Math.min(h, by * R + R); y++) {
          for (x = bx * R; x < Math.min(w, bx * R + R); x++) B[y * w + x] = g[y * w + x] <= th ? 1 : 0;
        }
      }
    }
    return B;
  }

  function ratioOk(s) {
    var total = s[0] + s[1] + s[2] + s[3] + s[4];
    if (total < 7) return false;
    var m = total / 7, v = m / 1.5;
    return Math.abs(s[0] - m) < v && Math.abs(s[1] - m) < v && Math.abs(s[2] - 3 * m) < 3 * v &&
      Math.abs(s[3] - m) < v && Math.abs(s[4] - m) < v;
  }

  // the five runs of a finder through (cx, cy) along (dx, dy) -> {center, total} | null
  function cross(B, w, h, cx, cy, dx, dy, maxTotal) {
    function dark(x, y) { return x >= 0 && y >= 0 && x < w && y < h && B[y * w + x] === 1; }
    function inside(x, y) { return x >= 0 && y >= 0 && x < w && y < h; }
    if (!dark(cx, cy)) return null;
    var s = [0, 0, 0, 0, 0], x = cx, y = cy;
    while (inside(x, y) && dark(x, y)) { s[2]++; x -= dx; y -= dy; }
    while (inside(x, y) && !dark(x, y) && s[1] <= maxTotal) { s[1]++; x -= dx; y -= dy; }
    while (inside(x, y) && dark(x, y) && s[0] <= maxTotal) { s[0]++; x -= dx; y -= dy; }
    x = cx + dx; y = cy + dy;
    while (inside(x, y) && dark(x, y)) { s[2]++; x += dx; y += dy; }
    var endCenter = (dx ? x : y);
    while (inside(x, y) && !dark(x, y) && s[3] <= maxTotal) { s[3]++; x += dx; y += dy; }
    while (inside(x, y) && dark(x, y) && s[4] <= maxTotal) { s[4]++; x += dx; y += dy; }
    if (!s[0] || !s[1] || !s[3] || !s[4] || !ratioOk(s)) return null;
    var total = s[0] + s[1] + s[2] + s[3] + s[4];
    if (total > maxTotal * 1.6) return null;
    return { center: endCenter - s[2] / 2 - (dx ? 0.5 * Math.sign(dx) : 0.5 * Math.sign(dy)) + 0.5, total: total };
  }

  function findFinders(B, w, h) {
    var found = [];
    function add(x, y, ms, dg) {
      for (var i = 0; i < found.length; i++) {
        var f = found[i];
        if (Math.abs(f.x - x) <= Math.max(2, f.ms * 1.5) && Math.abs(f.y - y) <= Math.max(2, f.ms * 1.5) &&
          Math.abs(f.ms - ms) <= Math.max(1, f.ms * 0.5)) {
          var c = f.count;
          f.x = (f.x * c + x) / (c + 1); f.y = (f.y * c + y) / (c + 1); f.ms = (f.ms * c + ms) / (c + 1); f.count++;
          f.diag += dg;
          return;
        }
      }
      found.push({ x: x, y: y, ms: ms, count: 1, diag: dg });
    }
    for (var y = 0; y < h; y++) {
      var runs = [], start = 0, col = B[y * w];
      for (var x = 1; x <= w; x++) {
        var c = x < w ? B[y * w + x] : 2;
        if (c !== col) { runs.push([col, start, x - start]); start = x; col = c; }
      }
      for (var i = 0; i + 4 < runs.length; i++) {
        if (runs[i][0] !== 1) continue;
        var s = [runs[i][2], runs[i + 1][2], runs[i + 2][2], runs[i + 3][2], runs[i + 4][2]];
        if (!ratioOk(s)) continue;
        var total = s[0] + s[1] + s[2] + s[3] + s[4];
        var cx = Math.floor(runs[i + 2][1] + runs[i + 2][2] / 2);
        var vy = cross(B, w, h, cx, y, 0, 1, total * 1.5);
        if (!vy) continue;
        var cy = Math.round(vy.center - 0.5);
        var hx = cross(B, w, h, cx, cy, 1, 0, total * 1.5);
        if (!hx) continue;
        // and across the diagonal: a run of data modules rarely passes all three (counted, not required: a tilted
        // photo can spoil the diagonal of a real finder)
        var dg = cross(B, w, h, Math.round(hx.center - 0.5), cy, 1, 1, total * 2) ? 1 : 0;
        add(hx.center, vy.center, (hx.total + vy.total) / 14, dg);
      }
    }
    return found;
  }

  function dist(a, b) { return Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y)); }

  // the three finders that best make a right isosceles triangle, as [topLeft, topRight, bottomLeft]
  function pickThree(found) {
    var strong = found.filter(function (f) { return f.diag >= 2 && f.diag >= 0.3 * f.count; });
    var list = (strong.length >= 3 ? strong : found).slice().sort(function (a, b) { return (b.count + 2 * b.diag) - (a.count + 2 * a.diag); }).slice(0, 16), best = null, bs = 1e9;
    for (var i = 0; i < list.length; i++) for (var j = i + 1; j < list.length; j++) for (var k = j + 1; k < list.length; k++) {
      var p = [list[i], list[j], list[k]];
      var mss = p.map(function (q) { return q.ms; }), mn = Math.min.apply(null, mss), mx = Math.max.apply(null, mss);
      if (mx > mn * 1.6) continue;
      var d = [[dist(p[0], p[1]), 2], [dist(p[0], p[2]), 1], [dist(p[1], p[2]), 0]].sort(function (a, b) { return b[0] - a[0]; });
      var hyp = d[0][0], a1 = d[1][0], a2 = d[2][0], ms = (mn + mx) / 2;
      if (a2 < 9 * ms) continue;
      var sc = Math.abs(a1 - a2) / a1 + Math.abs(hyp * hyp - a1 * a1 - a2 * a2) / (hyp * hyp) + (mx - mn) / mx -
        Math.min(3, p[0].count + p[1].count + p[2].count) * 0.01;
      if (sc < bs) { bs = sc; best = { tl: p[d[0][1]], others: p.filter(function (q, n) { return n !== d[0][1]; }) }; }
    }
    if (!best || bs > 0.6) return null;
    var tl = best.tl, a = best.others[0], b = best.others[1];
    var cr = (a.x - tl.x) * (b.y - tl.y) - (a.y - tl.y) * (b.x - tl.x);
    return cr > 0 ? [tl, a, b] : [tl, b, a];
  }

  // a homography from module space to the picture by four point pairs (solved directly)
  function homography(src, dst) {
    var A = [], i, j, k;
    for (i = 0; i < 4; i++) {
      var u = src[i][0], v = src[i][1], x = dst[i][0], y = dst[i][1];
      A.push([u, v, 1, 0, 0, 0, -u * x, -v * x, x]);
      A.push([0, 0, 0, u, v, 1, -u * y, -v * y, y]);
    }
    for (i = 0; i < 8; i++) {
      var piv = i;
      for (j = i + 1; j < 8; j++) if (Math.abs(A[j][i]) > Math.abs(A[piv][i])) piv = j;
      if (Math.abs(A[piv][i]) < 1e-12) return null;
      var t = A[i]; A[i] = A[piv]; A[piv] = t;
      for (j = 0; j < 8; j++) {
        if (j === i) continue;
        var f = A[j][i] / A[i][i];
        for (k = i; k < 9; k++) A[j][k] -= f * A[i][k];
      }
    }
    var hgm = [];
    for (i = 0; i < 8; i++) hgm.push(A[i][8] / A[i][i]);
    return function (u, v) {
      var z = hgm[6] * u + hgm[7] * v + 1;
      return [(hgm[0] * u + hgm[1] * v + hgm[2]) / z, (hgm[3] * u + hgm[4] * v + hgm[5]) / z];
    };
  }

  // the alignment pattern near where the three finders say it is (5x5: dark ring, light ring, dark centre)
  function findAlign(B, w, h, tl, tr, bl, dim) {
    var mb = dim - 7, ux = { x: (tr.x - tl.x) / mb, y: (tr.y - tl.y) / mb }, uy = { x: (bl.x - tl.x) / mb, y: (bl.y - tl.y) / mb };
    var c = 1 - 3 / mb, ex = tl.x + c * (tr.x - tl.x + bl.x - tl.x), ey = tl.y + c * (tr.y - tl.y + bl.y - tl.y);
    var ms = (Math.sqrt(ux.x * ux.x + ux.y * ux.y) + Math.sqrt(uy.x * uy.x + uy.y * uy.y)) / 2, R = Math.ceil(ms * 4);
    var best = null, bs = -1, step = ms > 6 ? 1 : 0.5;
    // near the estimate at the finders' scale first; then, for a tilted photo (the far corner's modules smaller or
    // larger, the pattern further away), wider and at a few scales
    var passes = [[1, Math.ceil(ms * 4)], [0.85, Math.ceil(ms * 9)], [1.15, Math.ceil(ms * 9)], [0.72, Math.ceil(ms * 9)], [1.3, Math.ceil(ms * 9)]];
    for (var ps = 0; ps < passes.length && bs < 23; ps++) {
      var sc = passes[ps][0];
      R = passes[ps][1];
      step = ps === 0 ? (ms > 6 ? 1 : 0.5) : Math.max(1, ms / 4);
      for (var dy = -R; dy <= R; dy += step) {
        for (var dx = -R; dx <= R; dx += step) {
          var cx = ex + dx, cy = ey + dy, score = 0;
          for (var j = -2; j <= 2; j++) {
            for (var i = -2; i <= 2; i++) {
              var px = Math.floor(cx + sc * (i * ux.x + j * uy.x)), py = Math.floor(cy + sc * (i * ux.y + j * uy.y));
              var want = Math.max(Math.abs(i), Math.abs(j)) !== 1 ? 1 : 0;
              if (px >= 0 && py >= 0 && px < w && py < h && B[py * w + px] === want) score++;
            }
          }
          if (score > bs || (score === bs && dx * dx + dy * dy < (best.x - ex) * (best.x - ex) + (best.y - ey) * (best.y - ey))) {
            bs = score; best = { x: cx, y: cy };
          }
        }
      }
    }
    return bs >= 23 ? best : null;
  }

  function sample(B, w, h, map, dim) {
    var rows = [];
    for (var r = 0; r < dim; r++) {
      var row = [];
      for (var c = 0; c < dim; c++) {
        var p = map(c + 0.5, r + 0.5), x = Math.floor(p[0]), y = Math.floor(p[1]);
        if (x < -1 || y < -1 || x > w || y > h) return null;
        x = Math.max(0, Math.min(w - 1, x)); y = Math.max(0, Math.min(h - 1, y));
        row.push(B[y * w + x] === 1);
      }
      rows.push(row);
    }
    return rows;
  }

  function transpose(rows) { return rows.map(function (r, i) { return rows.map(function (q) { return q[i]; }); }); }

  function fromBits(B, w, h) {
    var three = pickThree(findFinders(B, w, h));
    if (!three) return { ok: false, error: "no_code" };
    var tl = three[0], tr = three[1], bl = three[2];
    // the runs were measured along rows and columns: on a turned code they are longer than a module by
    // 1 / max(|cos|, |sin|) of the turn
    var th = Math.atan2(tr.y - tl.y, tr.x - tl.x), k0 = Math.max(Math.abs(Math.cos(th)), Math.abs(Math.sin(th)));
    var est = ((dist(tl, tr) / ((tl.ms + tr.ms) / 2)) + (dist(tl, bl) / ((tl.ms + bl.ms) / 2))) / 2 / k0 + 7;
    var dims = [];
    for (var d = 21; d <= 17 + 4 * MAX_VERSION; d += 4) dims.push(d);
    dims.sort(function (a, b) { return Math.abs(a - est) - Math.abs(b - est); });
    var last = { ok: false, error: "no_code" };
    // the nearest sizes (one is enough when the estimate falls close to it)
    var tries0 = Math.abs(dims[0] - est) < 1.2 ? 2 : 4;
    for (var k = 0; k < Math.min(tries0, dims.length); k++) {
      var dim = dims[k], src = [[3.5, 3.5], [dim - 3.5, 3.5], [3.5, dim - 3.5]], dst = [[tl.x, tl.y], [tr.x, tr.y], [bl.x, bl.y]];
      var al = dim > 21 ? findAlign(B, w, h, tl, tr, bl, dim) : null;
      var tries = [];
      if (al) tries.push([src.concat([[dim - 6.5, dim - 6.5]]), dst.concat([[al.x, al.y]])]);
      tries.push([src.concat([[dim - 3.5, dim - 3.5]]), dst.concat([[tr.x + bl.x - tl.x, tr.y + bl.y - tl.y]])]);
      for (var t = 0; t < tries.length; t++) {
        var map = homography(tries[t][0], tries[t][1]);
        if (!map) continue;
        var rows = sample(B, w, h, map, dim);
        if (!rows) continue;
        var r = decodeMatrix(rows);
        if (r.ok) return r;
        r = decodeMatrix(transpose(rows)); // a mirrored picture
        if (r.ok) return r;
        last = r;
      }
    }
    return last;
  }

  function decode(img) {
    if (!img || !(img.width > 0) || !(img.height > 0) || !img.data) return { ok: false, error: "empty" };
    var last = { ok: false, error: "no_code" };
    var sizes = Math.max(img.width, img.height) > 1300 ? [1200, 800] : [Math.max(img.width, img.height), 600];
    for (var s = 0; s < sizes.length; s++) {
      var G = greyOf(img, sizes[s]), B = binarize(G);
      var r = fromBits(B, G.w, G.h);
      if (r.ok) return r;
      for (var i = 0; i < B.length; i++) B[i] = 1 - B[i]; // light modules on a dark terminal
      r = fromBits(B, G.w, G.h);
      if (r.ok) return r;
      last = r;
      if (G.w === img.width && sizes[s] <= 600) break;
    }
    return last;
  }

  SLK.qrread = { decode: decode, decodeMatrix: decodeMatrix, rsCorrect: rsCorrect, binarize: binarize, greyOf: greyOf };
})(typeof globalThis !== "undefined" ? globalThis : this);
