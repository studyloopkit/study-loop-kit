/* Study Loop Kit — lesson files and lesson links (contract §8; plan §8, §15.1 A1, A3, H1, H2).
 * Mirrored in tools/slk_pack.py; both run tests/fixtures/pack/*.json. Pure: no DOM, no storage, no network.
 *
 * Lesson file (.slkpack) = a zip with lesson.json + assets/… (written with the store method; read: store and
 * deflate). A lesson without pictures may also travel as plain lesson.json text; readers accept both.
 *
 * SLK.pack.zip(files) -> Uint8Array            files = [{path, data: Uint8Array | text}], store method, fixed time
 * SLK.pack.entries(bytes, kind?, limits?) -> {ok, entries: [{path, method, csize, usize, crc, at}], skipped, errors}
 *                                               reads the zip's directory only and applies every limit below
 * SLK.pack.unzipSync(bytes, kind?, limits?) -> {ok, files: {path: Uint8Array}, skipped, errors}   pure-JS inflate
 * SLK.pack.unzip(bytes, kind?, limits?) -> Promise<same>   DecompressionStream("deflate-raw") when the browser has
 *                                               it, else the pure-JS inflate
 * SLK.pack.read(bytesOrText, limits?) -> Promise<{ok, text, assets: {path: Uint8Array}, skipped, errors}>
 *                                               text = lesson.json as text (give it to SLK.lesson.load)
 * SLK.pack.make(lesson, assets?, opts?) -> {ok, bytes, errors, skipped}   assets = {path: Uint8Array};
 *                                               opts.withAudio false (default) leaves audio out (and its entries in
 *                                               "assets": withoutAudio); adds "needs"
 * SLK.pack.check(lesson, assets, registry, opts?) -> {ok, errors, warnings, sizes}   `slk pack check` (H2)
 * SLK.pack.inflateRaw(bytes, maxOut) -> Uint8Array   throws Error("too_big" | "bad_data" | "truncated")
 * SLK.pack.crc32(bytes) · utf8(text) · fromUtf8(bytes) · b64url(bytes) · fromB64url(text)
 * SLK.pack.pathProblem(path, kind?) -> null | code    kind "lesson" (default) or "sync"
 *
 * Lesson links (A1, A3, H1):
 * SLK.pack.link(lesson, base?, opts?) -> Promise<{ok, url, hash, length, form} | {ok: false, reason, length?}>
 *   #lesson=<base64url(deflate-raw(json))> (form "deflate", needs CompressionStream) or, when the browser has no
 *   CompressionStream, the marked plain form #lesson=u.<base64url(utf-8 json)> (form "plain"). The whole URL (base +
 *   hash) must be ≤ 1800 characters; else reason "too_long" ("use the file"). A lesson that names pictures or sounds
 *   (assets/…) cannot travel in a link: reason "has_assets".
 * SLK.pack.linkSync(lesson, base?) -> the same, plain form only (no promise)
 * SLK.pack.parseHash(hash) -> null | {kind: "lesson", text, form} | {kind: "open", id} | {kind: "error", reason}
 *   reasons: bad_link (not base64url / not deflate / not text) · too_big (over LIMITS.link bytes once opened)
 * SLK.pack.hashHook(hash) -> lesson text | null      ready for SLK.screens.hash (the app shows "Add this lesson?")
 *
 * Limits (zip bombs and path tricks): at most 200 entries; each file ≤ 16 MB, all files ≤ 40 MB once opened;
 * lesson.json ≤ 2 MB; no absolute path, drive letter, backslash, "." or ".." or empty segment, control character,
 * path over 200 characters, or the same name twice (ignoring case). Only expected kinds: lesson.json, and
 * assets/<name>.(png|jpg|jpeg|gif|webp|mp3|ogg|oga|m4a|wav|opus); in a sync file: sync.json and
 * photos/<name>.(jpg|jpeg|png|webp). A path trick, encryption, an unknown method, a size that lies or a bad
 * checksum refuses the whole file; an unexpected kind of file is skipped and listed (`skipped`). SVG is never
 * taken: it can hold scripts, and a lesson file is data only.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};

  var LIMITS = {
    entries: 200, file: 16 * 1048576, total: 40 * 1048576, lesson: 2 * 1048576,
    path: 200, url: 1800, link: 2 * 1048576, audioWarn: 5 * 1048576, lessonWarn: 1048576
  };
  var IMG = ["png", "jpg", "jpeg", "gif", "webp"];
  var AUDIO = ["mp3", "ogg", "oga", "m4a", "wav", "opus"];
  var PHOTO = ["jpg", "jpeg", "png", "webp"];

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v) && !isBytes(v); }
  // bytes from any realm (a Uint8Array made by another window, a Node Buffer)
  function isBytes(v) {
    return v !== null && typeof v === "object" && typeof v.length === "number" && typeof v.subarray === "function" &&
      v.BYTES_PER_ELEMENT === 1;
  }
  function lim(limits) {
    var out = {};
    Object.keys(LIMITS).forEach(function (k) {
      out[k] = isObj(limits) && typeof limits[k] === "number" && limits[k] >= 0 ? limits[k] : LIMITS[k];
    });
    return out;
  }

  // ------------------------------------------------------------ bytes and text

  function utf8(s) {
    s = String(s);
    var out = [], i = 0;
    for (; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length) {
        var d = s.charCodeAt(i + 1);
        if (d >= 0xDC00 && d <= 0xDFFF) { c = 0x10000 + ((c - 0xD800) << 10) + (d - 0xDC00); i++; }
      }
      if (c >= 0xD800 && c <= 0xDFFF) c = 0xFFFD; // a lone surrogate cannot be written in UTF-8
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xC0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xF0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return new Uint8Array(out);
  }

  // Strict UTF-8 -> text; null when the bytes are not UTF-8 (a lesson must be text).
  function fromUtf8(b) {
    var s = "", i = 0, n = b.length, chunk = [];
    function flush() { if (chunk.length) { s += String.fromCharCode.apply(null, chunk); chunk = []; } }
    while (i < n) {
      var c = b[i], cp, need;
      if (c < 0x80) { cp = c; need = 0; }
      else if (c >= 0xC2 && c <= 0xDF) { cp = c & 31; need = 1; }
      else if (c >= 0xE0 && c <= 0xEF) { cp = c & 15; need = 2; }
      else if (c >= 0xF0 && c <= 0xF4) { cp = c & 7; need = 3; }
      else return null;
      for (var k = 1; k <= need; k++) {
        var cc = b[i + k];
        if (cc === undefined || (cc & 0xC0) !== 0x80) return null;
        cp = (cp << 6) | (cc & 63);
      }
      if ((need === 2 && (cp < 0x800 || (cp >= 0xD800 && cp <= 0xDFFF))) || (need === 3 && (cp < 0x10000 || cp > 0x10FFFF))) return null;
      i += need + 1;
      if (cp >= 0x10000) { cp -= 0x10000; chunk.push(0xD800 + (cp >> 10), 0xDC00 + (cp & 1023)); }
      else chunk.push(cp);
      if (chunk.length > 8000) flush();
    }
    flush();
    return s;
  }

  var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  function b64url(b) {
    var out = "", i = 0;
    for (; i + 2 < b.length; i += 3) {
      var v = (b[i] << 16) | (b[i + 1] << 8) | b[i + 2];
      out += B64.charAt(v >> 18) + B64.charAt((v >> 12) & 63) + B64.charAt((v >> 6) & 63) + B64.charAt(v & 63);
    }
    if (b.length - i === 1) { var x = b[i] << 16; out += B64.charAt(x >> 18) + B64.charAt((x >> 12) & 63); }
    else if (b.length - i === 2) {
      var y = (b[i] << 16) | (b[i + 1] << 8);
      out += B64.charAt(y >> 18) + B64.charAt((y >> 12) & 63) + B64.charAt((y >> 6) & 63);
    }
    return out;
  }
  // base64url (also standard + / and = padding, which some chats produce) -> bytes, or null
  function fromB64url(s) {
    if (typeof s !== "string") return null;
    s = s.replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
    if (!/^[A-Za-z0-9_-]*$/.test(s) || s.length % 4 === 1) return null;
    var out = new Uint8Array(Math.floor(s.length * 3 / 4)), o = 0, acc = 0, bits = 0;
    for (var i = 0; i < s.length; i++) {
      acc = (acc << 6) | B64.indexOf(s.charAt(i));
      bits += 6;
      if (bits >= 8) { bits -= 8; out[o++] = (acc >> bits) & 255; }
    }
    return out.subarray(0, o);
  }

  var CRC = (function () {
    var t = new Int32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c;
    }
    return t;
  })();
  function crc32(b) {
    var c = -1;
    for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
    return (c ^ -1) >>> 0;
  }

  // ------------------------------------------------------------ inflate (RFC 1951), small and strict

  var LBASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
  var LEXT = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  var DBASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073,
    4097, 6145, 8193, 12289, 16385, 24577];
  var DEXT = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  var ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

  // kind: "codes" (the code length code), "lens" (literals/lengths or distances), "fixed". As zlib: an over-full set
  // is bad; an incomplete one too, except a single code of one bit for lens (zlib's rule), or no code at all.
  function huff(lengths, n, kind) {
    var count = new Uint16Array(16), symbol = new Uint16Array(n), offs = new Uint16Array(16), i, max = 0;
    for (i = 0; i < n; i++) { count[lengths[i]]++; if (lengths[i] > max) max = lengths[i]; }
    count[0] = 0;
    var left = 1;
    for (i = 1; i < 16; i++) { left <<= 1; left -= count[i]; if (left < 0) throw new Error("bad_data"); }
    if (kind !== "fixed" && max > 0 && left > 0 && (kind === "codes" || max !== 1)) throw new Error("bad_data");
    for (i = 1; i < 15; i++) offs[i + 1] = offs[i] + count[i];
    for (i = 0; i < n; i++) if (lengths[i]) symbol[offs[lengths[i]]++] = i;
    return { count: count, symbol: symbol };
  }

  var FIXED = null;
  function fixed() {
    if (FIXED) return FIXED;
    var l = new Uint8Array(288), i;
    for (i = 0; i < 144; i++) l[i] = 8;
    for (; i < 256; i++) l[i] = 9;
    for (; i < 280; i++) l[i] = 7;
    for (; i < 288; i++) l[i] = 8;
    var d = new Uint8Array(30);
    for (i = 0; i < 30; i++) d[i] = 5;
    FIXED = { lit: huff(l, 288, "fixed"), dist: huff(d, 30, "fixed") };
    return FIXED;
  }

  function inflateRaw(src, maxOut) {
    maxOut = typeof maxOut === "number" && maxOut >= 0 ? maxOut : LIMITS.file;
    var pos = 0, bitbuf = 0, bitcnt = 0;
    var out = new Uint8Array(Math.min(maxOut, Math.max(1024, src.length * 4))), o = 0;
    function need(k) {
      while (bitcnt < k) {
        if (pos >= src.length) throw new Error("truncated");
        bitbuf |= src[pos++] << bitcnt;
        bitcnt += 8;
      }
    }
    function bits(k) {
      need(k);
      var v = bitbuf & ((1 << k) - 1);
      bitbuf >>>= k; bitcnt -= k;
      return v;
    }
    function put(byte) {
      if (o >= out.length) {
        if (o >= maxOut) throw new Error("too_big");
        var bigger = new Uint8Array(Math.min(maxOut, out.length * 2));
        bigger.set(out); out = bigger;
      }
      out[o++] = byte;
    }
    function decode(h) {
      var code = 0, first = 0, index = 0;
      for (var len = 1; len < 16; len++) {
        code |= bits(1);
        var count = h.count[len];
        if (code - count < first) return h.symbol[index + (code - first)];
        index += count; first += count; first <<= 1; code <<= 1;
      }
      throw new Error("bad_data");
    }
    function codes(lit, dist) {
      for (;;) {
        var sym = decode(lit);
        if (sym < 256) put(sym);
        else if (sym === 256) return;
        else {
          sym -= 257;
          if (sym >= 29) throw new Error("bad_data");
          var len = LBASE[sym] + bits(LEXT[sym]);
          var ds = decode(dist);
          if (ds >= 30) throw new Error("bad_data");
          var d = DBASE[ds] + bits(DEXT[ds]);
          if (d > o) throw new Error("bad_data");
          for (var k = 0; k < len; k++) put(out[o - d]);
        }
      }
    }
    var last;
    do {
      last = bits(1);
      var type = bits(2);
      if (type === 0) {
        bitbuf = 0; bitcnt = 0;
        if (pos + 4 > src.length) throw new Error("truncated");
        var len = src[pos] | (src[pos + 1] << 8), nlen = src[pos + 2] | (src[pos + 3] << 8);
        pos += 4;
        if (len !== (~nlen & 0xFFFF)) throw new Error("bad_data");
        if (pos + len > src.length) throw new Error("truncated");
        for (var k = 0; k < len; k++) put(src[pos++]);
      } else if (type === 1) {
        var f = fixed();
        codes(f.lit, f.dist);
      } else if (type === 2) {
        var nlit = bits(5) + 257, ndist = bits(5) + 1, ncode = bits(4) + 4, i;
        if (nlit > 286 || ndist > 30) throw new Error("bad_data");
        var lengths = new Uint8Array(320);
        for (i = 0; i < ncode; i++) lengths[ORDER[i]] = bits(3);
        var lencode = huff(lengths, 19, "codes");
        var idx = 0, all = new Uint8Array(nlit + ndist);
        while (idx < nlit + ndist) {
          var sym = decode(lencode), rep, val = 0;
          if (sym < 16) { all[idx++] = sym; continue; }
          if (sym === 16) { if (idx === 0) throw new Error("bad_data"); val = all[idx - 1]; rep = 3 + bits(2); }
          else if (sym === 17) rep = 3 + bits(3);
          else rep = 11 + bits(7);
          if (idx + rep > nlit + ndist) throw new Error("bad_data");
          while (rep--) all[idx++] = val;
        }
        if (all[256] === 0) throw new Error("bad_data");
        codes(huff(all.subarray(0, nlit), nlit, "lens"), huff(all.subarray(nlit), ndist, "lens"));
      } else throw new Error("bad_data");
    } while (!last);
    // bytes after the end of the stream: refused, as the browser's DecompressionStream does (and Python now)
    if (pos < src.length) throw new Error("bad_data");
    return out.slice(0, o);
  }

  // ------------------------------------------------------------ paths

  function ext(path) {
    var m = /\.([A-Za-z0-9]+)$/.exec(path);
    return m ? m[1].toLowerCase() : "";
  }

  // null = a safe path of an expected kind; else a code. "unsafe:*" codes refuse the whole file;
  // "unexpected" and "dir" only skip the entry.
  var WIN_DEVICE = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\.|$)/i;
  function pathProblem(path, kind) {
    if (typeof path !== "string" || path === "") return "unsafe:empty";
    if (/[\u0000-\u001f\u007f]/.test(path)) return "unsafe:control";
    if (path.indexOf("\\") >= 0) return "unsafe:backslash";
    if (path.charAt(0) === "/" || /^[A-Za-z]:/.test(path)) return "unsafe:absolute";
    if (path.length > LIMITS.path) return "unsafe:too_long";
    var isDir = path.charAt(path.length - 1) === "/";
    var segs = (isDir ? path.slice(0, -1) : path).split("/");
    for (var i = 0; i < segs.length; i++) {
      if (segs[i] === "" || segs[i] === "." || segs[i] === "..") return "unsafe:dot_segment";
      // names Windows cannot hold (a stream "a:b", a device "con.png", a trailing dot or space): refused everywhere
      if (/[:<>"|?*]/.test(segs[i]) || /[. ]$/.test(segs[i]) || WIN_DEVICE.test(segs[i])) return "unsafe:reserved";
    }
    if (isDir) return "dir";
    if (kind === "sync") {
      if (path === "sync.json") return null;
      if (segs.length === 2 && segs[0] === "photos" && PHOTO.indexOf(ext(path)) >= 0) return null;
      return "unexpected";
    }
    if (path === "lesson.json") return null;
    if (segs.length >= 2 && segs[0] === "assets" && (IMG.indexOf(ext(path)) >= 0 || AUDIO.indexOf(ext(path)) >= 0)) return null;
    return "unexpected";
  }

  // ------------------------------------------------------------ zip

  function u16(b, i) { return b[i] | (b[i + 1] << 8); }
  function u32(b, i) { return (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0; }

  function zip(files) {
    var parts = [], central = [], offset = 0;
    function w16(a, v) { a.push(v & 255, (v >>> 8) & 255); }
    function w32(a, v) { a.push(v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255); }
    files.forEach(function (f) {
      var name = utf8(f.path), data = typeof f.data === "string" ? utf8(f.data) : new Uint8Array(f.data);
      var crc = crc32(data), h = [];
      w32(h, 0x04034b50); w16(h, 20); w16(h, 0x0800); w16(h, 0); w16(h, 0); w16(h, 0x21);
      w32(h, crc); w32(h, data.length); w32(h, data.length); w16(h, name.length); w16(h, 0);
      var head = new Uint8Array(h.length + name.length);
      head.set(h); head.set(name, h.length);
      var c = [];
      w32(c, 0x02014b50); w16(c, 20); w16(c, 20); w16(c, 0x0800); w16(c, 0); w16(c, 0); w16(c, 0x21);
      w32(c, crc); w32(c, data.length); w32(c, data.length); w16(c, name.length); w16(c, 0); w16(c, 0);
      w16(c, 0); w16(c, 0); w32(c, 0); w32(c, offset);
      var cen = new Uint8Array(c.length + name.length);
      cen.set(c); cen.set(name, c.length);
      parts.push(head, data);
      central.push(cen);
      offset += head.length + data.length;
    });
    var cdSize = central.reduce(function (n, x) { return n + x.length; }, 0), e = [];
    w32(e, 0x06054b50); w16(e, 0); w16(e, 0); w16(e, files.length); w16(e, files.length);
    w32(e, cdSize); w32(e, offset); w16(e, 0);
    var all = parts.concat(central, [new Uint8Array(e)]);
    var out = new Uint8Array(offset + cdSize + e.length), p = 0;
    all.forEach(function (x) { out.set(x, p); p += x.length; });
    return out;
  }

  function isZip(b) { return isBytes(b) && b.length >= 4 && b[0] === 0x50 && b[1] === 0x4B && b[2] === 0x03 && b[3] === 0x04; }

  // The zip's directory, every limit applied; nothing is decompressed here.
  function entries(b, kind, limits) {
    var L = lim(limits), res = { ok: false, entries: [], skipped: [], errors: [] };
    function fail(code, path) { res.errors.push({ code: code, path: path || "" }); return res; }
    if (!isBytes(b) || b.length < 22) return fail("not_zip");
    var e = -1;
    for (var i = b.length - 22; i >= Math.max(0, b.length - 22 - 65535); i--) {
      if (u32(b, i) === 0x06054b50) { e = i; break; }
    }
    if (e < 0) return fail("not_zip");
    var n = u16(b, e + 10), cdSize = u32(b, e + 12), cdOff = u32(b, e + 16);
    if (u16(b, e + 4) !== 0 || u16(b, e + 6) !== 0 || u16(b, e + 8) !== n) return fail("multi_disk");
    if (n === 0xFFFF || cdOff === 0xFFFFFFFF || cdSize === 0xFFFFFFFF) return fail("zip64");
    if (n > L.entries) return fail("too_many");
    if (cdOff + cdSize > e) return fail("bad_zip");
    var p = cdOff, seen = Object.create(null), total = 0;
    for (var k = 0; k < n; k++) {
      if (p + 46 > e || u32(b, p) !== 0x02014b50) return fail("bad_zip");
      var flags = u16(b, p + 8), method = u16(b, p + 10), crc = u32(b, p + 16), csize = u32(b, p + 20), usize = u32(b, p + 24);
      var nl = u16(b, p + 28), xl = u16(b, p + 30), cl = u16(b, p + 32), at = u32(b, p + 42);
      if (p + 46 + nl > e) return fail("bad_zip");
      var nameBytes = b.subarray(p + 46, p + 46 + nl);
      var name = fromUtf8(nameBytes); // names are read as UTF-8 (ASCII names are the same in CP437)
      p += 46 + nl + xl + cl;
      if (name === null) return fail("unsafe:name");
      var prob = pathProblem(name, kind);
      if (prob && prob.indexOf("unsafe:") === 0) return fail(prob, name);
      if (prob === "dir") continue;
      if (/^__MACOSX\//.test(name) || /(^|\/)\.DS_Store$/.test(name)) { res.skipped.push({ path: name, code: "system" }); continue; }
      if (prob === "unexpected") { res.skipped.push({ path: name, code: "unexpected" }); continue; }
      // the same name in two Unicode forms (é as one or two code points) is the same file on macOS
      var low = (typeof name.normalize === "function" ? name.normalize("NFC") : name).toLowerCase();
      if (seen[low]) return fail("duplicate", name);
      seen[low] = true;
      if (flags & 1) return fail("encrypted", name);
      if (method !== 0 && method !== 8) return fail("method", name);
      if (method === 0 && csize !== usize) return fail("bad_zip", name);
      if (usize > L.file || (name === "lesson.json" && usize > L.lesson) || (name === "sync.json" && usize > L.lesson)) return fail("too_big", name);
      total += usize;
      if (total > L.total) return fail("too_big", name);
      if (at + 30 > b.length || u32(b, at) !== 0x04034b50) return fail("bad_zip", name);
      var start = at + 30 + u16(b, at + 26) + u16(b, at + 28);
      if (start + csize > b.length) return fail("bad_zip", name);
      res.entries.push({ path: name, method: method, csize: csize, usize: usize, crc: crc, at: start });
    }
    res.ok = true;
    return res;
  }

  function finish(res, e, data) {
    if (data.length !== e.usize) { res.errors.push({ code: "size_lie", path: e.path }); return false; }
    if (crc32(data) !== e.crc) { res.errors.push({ code: "crc", path: e.path }); return false; }
    res.files[e.path] = data;
    return true;
  }

  function unzipSync(b, kind, limits) {
    var d = entries(b, kind, limits), res = { ok: false, files: {}, skipped: d.skipped, errors: d.errors };
    if (!d.ok) return res;
    for (var i = 0; i < d.entries.length; i++) {
      var e = d.entries[i], raw = b.subarray(e.at, e.at + e.csize), data;
      if (e.method === 0) data = raw.slice();
      else {
        try { data = inflateRaw(raw, e.usize); } catch (err) { res.errors.push({ code: err.message === "too_big" ? "size_lie" : "bad_data", path: e.path }); return res; }
      }
      if (!finish(res, e, data)) return res;
    }
    res.ok = true;
    return res;
  }

  // Decompress with the browser's DecompressionStream, stopping once more than `max` bytes came out.
  function streamInflate(raw, max) {
    var DS = root.DecompressionStream;
    var ds = new DS("deflate-raw"), writer = ds.writable.getWriter(), reader = ds.readable.getReader();
    writer.write(raw).catch(function () { /* the reader reports it */ });
    writer.close().catch(function () { /* the reader reports it */ });
    var chunks = [], n = 0;
    function pump() {
      return reader.read().then(function (r) {
        if (r.done) {
          var out = new Uint8Array(n), p = 0;
          chunks.forEach(function (c) { out.set(c, p); p += c.length; });
          return out;
        }
        n += r.value.length;
        if (n > max) { try { reader.cancel(); } catch (e) { /* ignore */ } throw new Error("too_big"); }
        chunks.push(r.value);
        return pump();
      });
    }
    return pump();
  }

  function unzip(b, kind, limits) {
    if (typeof root.DecompressionStream !== "function") return Promise.resolve(unzipSync(b, kind, limits));
    var d = entries(b, kind, limits), res = { ok: false, files: {}, skipped: d.skipped, errors: d.errors };
    if (!d.ok) return Promise.resolve(res);
    var chain = Promise.resolve(true);
    d.entries.forEach(function (e) {
      chain = chain.then(function (go) {
        if (!go) return false;
        var raw = b.subarray(e.at, e.at + e.csize);
        if (e.method === 0) return finish(res, e, raw.slice());
        return streamInflate(raw, e.usize).then(function (data) { return finish(res, e, data); }, function (err) {
          res.errors.push({ code: err && err.message === "too_big" ? "size_lie" : "bad_data", path: e.path });
          return false;
        });
      });
    });
    return chain.then(function (go) { res.ok = !!go && res.errors.length === 0; return res; });
  }

  // A lesson file: a zip (.slkpack) or plain lesson.json text (or its bytes).
  function read(input, limits) {
    var L = lim(limits);
    if (typeof input === "string") {
      if (input.length > L.lesson) return Promise.resolve({ ok: false, text: null, assets: {}, skipped: [], errors: [{ code: "too_big", path: "lesson.json" }] });
      return Promise.resolve({ ok: true, text: input, assets: {}, skipped: [], errors: [] });
    }
    if (!isBytes(input)) return Promise.resolve({ ok: false, text: null, assets: {}, skipped: [], errors: [{ code: "not_zip", path: "" }] });
    if (!isZip(input)) {
      if (input.length > L.lesson) return Promise.resolve({ ok: false, text: null, assets: {}, skipped: [], errors: [{ code: "too_big", path: "lesson.json" }] });
      var t = fromUtf8(input);
      return Promise.resolve(t === null ? { ok: false, text: null, assets: {}, skipped: [], errors: [{ code: "not_text", path: "" }] } :
        { ok: true, text: t.replace(/^\ufeff/, ""), assets: {}, skipped: [], errors: [] });
    }
    return unzip(input, "lesson", limits).then(function (r) {
      var out = { ok: false, text: null, assets: {}, skipped: r.skipped, errors: r.errors };
      if (!r.ok) return out;
      if (!r.files["lesson.json"]) { out.errors.push({ code: "no_lesson", path: "lesson.json" }); return out; }
      var t = fromUtf8(r.files["lesson.json"]);
      if (t === null) { out.errors.push({ code: "not_text", path: "lesson.json" }); return out; }
      out.text = t.replace(/^\ufeff/, "");
      Object.keys(r.files).forEach(function (k) { if (k !== "lesson.json") out.assets[k] = r.files[k]; });
      out.ok = true;
      return out;
    });
  }

  // ------------------------------------------------------------ JSON text, as both languages write it

  // JSON.stringify with the keys in their own order (Python twin: slk_pack.js_stringify).
  function stringify(v) { return JSON.stringify(v); }

  // The asset paths a lesson names: every text in the lesson (outside "assets" keys) that looks like a file under
  // assets/, plus the keys of "assets".
  var ASSET_RE = /^assets\/[^\s"<>]+\.([A-Za-z0-9]+)$/;
  function referenced(lesson) {
    var out = [], seen = Object.create(null);
    function add(p) { if (!seen[p]) { seen[p] = true; out.push(p); } }
    function walk(v) {
      if (typeof v === "string") { var s = v.replace(/^\.\//, ""); if (ASSET_RE.test(s)) add(s); }
      else if (Array.isArray(v)) v.forEach(walk);
      else if (isObj(v)) Object.keys(v).forEach(function (k) { walk(v[k]); });
    }
    if (!isObj(lesson)) return out;
    Object.keys(lesson).forEach(function (k) {
      if (k === "assets" && isObj(lesson.assets)) Object.keys(lesson.assets).forEach(function (p) { add(p.replace(/^\.\//, "")); });
      else walk(lesson[k]);
    });
    return out;
  }

  function needs(lesson, registry) {
    var reg = SLK.lesson.registry(registry || {}), names = [];
    (Array.isArray(lesson.items) ? lesson.items : []).forEach(function (it) {
      if (!isObj(it)) return;
      // an item's own type, and the types of the questions it holds (source_doc "questions": [{"type": …}])
      var types = [it.type];
      Object.keys(it).forEach(function (k) {
        if (Array.isArray(it[k])) it[k].forEach(function (x) { if (isObj(x)) types.push(x.type); });
      });
      types.forEach(function (t) {
        var n = typeof t === "string" ? SLK.lesson.resolveType(t, reg) : null;
        if (n && names.indexOf(n) < 0) names.push(n);
      });
    });
    names.sort();
    var out = {};
    names.forEach(function (n) { out[n] = typeof reg[n].version === "number" ? reg[n].version : 1; });
    return out;
  }

  // Keys that hold data about a child: never in a lesson (C7, H2). "name" is allowed (skills have names).
  var CHILD_KEYS = ["events", "evidence", "child", "children", "student", "students", "pupil", "pupils", "profile",
    "gender", "exam_date", "requests", "answers", "photos", "marks", "child_name", "student_name", "pupil_name",
    "first_name", "last_name", "full_name", "surname", "birthday", "birth_date", "email", "phone", "address"];
  // Second person (a shared lesson speaks in the first person, plan §8): a warning, never an error.
  var YOU = {
    ar: /(^|[^\u0621-\u064a])(أنت|انت|أنتم|لديك|عندك|منك|إليك)(?=$|[^\u0621-\u064a])/,
    fr: /(^|[^A-Za-z\u00c0-\u00ff])(tu|toi|ton|ta|tes|vous|votre|vos)(?=$|[^A-Za-z\u00c0-\u00ff])/i,
    en: /(^|[^A-Za-z])(you|your|yours)(?=$|[^A-Za-z])/i
  };
  var MARKS = /[\u064b-\u0652\u0670]/g;
  var YOU_FIELDS = ["prompt", "question", "front", "title", "teacher_wording"];

  // slk pack check: everything a shared lesson must hold before it travels (plan §8, H2).
  // lesson: the parsed object; assets: [{path, size}] (what the file would hold); registry: the components.
  var SCENE_CODE = /function\s+scene\s*\(/;
  function check(lesson, assets, registry, opts) {
    opts = opts || {};
    var out = { ok: true, errors: [], warnings: [], sizes: { lesson: 0, assets: 0, audio: 0, total: 0 } };
    function err(code, path, detail) { out.errors.push({ code: code, path: path || "", detail: detail === undefined ? null : detail }); }
    function warn(code, path, detail) { out.warnings.push({ code: code, path: path || "", detail: detail === undefined ? null : detail }); }
    if (!isObj(lesson)) { err("not_a_lesson", "", null); out.ok = false; return out; }
    var r = SLK.lesson.load(lesson, registry || {});
    if (!r.ok) err("lesson", "", "the lesson does not load");
    r.errors.forEach(function (e) { err("lesson", e.path, e.rule); });
    r.rejected.forEach(function (x) { err("item", "items." + (x.id === null ? "#" + (x.index + 1) : x.id), x.errors.length ? x.errors[0].rule : null); });
    // child data anywhere (keys only: texts are the lesson's own content); a creative film's scene code anywhere
    // (contract §8.11: lessons and packs stay data only)
    (function walk(v, path) {
      if (Array.isArray(v)) v.forEach(function (x, i) { walk(x, path + "[" + i + "]"); });
      else if (isObj(v)) Object.keys(v).forEach(function (k) {
        var p = path ? path + "." + k : k;
        if (CHILD_KEYS.indexOf(k.toLowerCase()) >= 0) err("child_data", p, k);
        if (k === "custom" && isObj(v[k]) && ["js", "html", "css"].some(function (x) { return typeof v[k][x] === "string"; })) err("scene_code", p, k);
        walk(v[k], p);
      });
      else if (typeof v === "string" && SCENE_CODE.test(v)) err("scene_code", path, null);
    })(lesson, "");
    // the second person in instructions
    var lang = typeof lesson.lang === "string" ? lesson.lang.slice(0, 2).toLowerCase() : "";
    var re = YOU[lang];
    if (re) {
      var test = function (s, p) { if (typeof s === "string" && re.test(s.replace(MARKS, ""))) warn("second_person", p, null); };
      (Array.isArray(lesson.items) ? lesson.items : []).forEach(function (it, i) {
        if (!isObj(it)) return;
        YOU_FIELDS.forEach(function (f) { test(it[f], "items[" + i + "]." + f); });
      });
      (Array.isArray(lesson.skills) ? lesson.skills : []).forEach(function (s, i) {
        if (isObj(s)) test(s.teacher_wording, "skills[" + i + "].teacher_wording");
      });
    }
    // sizes and assets
    out.sizes.lesson = utf8(stringify(lesson)).length;
    if (out.sizes.lesson > LIMITS.lesson) err("too_big", "lesson.json", out.sizes.lesson);
    else if (out.sizes.lesson > LIMITS.lessonWarn) warn("big_lesson", "lesson.json", out.sizes.lesson);
    var have = Object.create(null);
    (Array.isArray(assets) ? assets : []).forEach(function (a) {
      if (!isObj(a) || typeof a.path !== "string") return;
      var prob = pathProblem(a.path, "lesson");
      if (prob) { err(prob === "unexpected" ? "asset_kind" : "asset_path", a.path, prob); return; }
      var size = typeof a.size === "number" && a.size >= 0 ? a.size : 0;
      have[a.path] = true;
      out.sizes.assets += size;
      if (AUDIO.indexOf(ext(a.path)) >= 0) out.sizes.audio += size;
      if (size > LIMITS.file) err("too_big", a.path, size);
    });
    var refs = referenced(lesson);
    refs.forEach(function (p) {
      var prob = pathProblem(p, "lesson");
      if (prob) err(prob === "unexpected" ? "asset_kind" : "asset_path", p, prob);
      else if (!have[p]) err("asset_missing", p, null);
    });
    Object.keys(have).forEach(function (p) { if (refs.indexOf(p) < 0) warn("asset_unused", p, null); });
    out.sizes.total = out.sizes.lesson + out.sizes.assets;
    if (out.sizes.total > LIMITS.total) err("too_big", "", out.sizes.total);
    if (out.sizes.audio > LIMITS.audioWarn) warn("audio_big", "", out.sizes.audio);
    if (opts.withAudio === false && out.sizes.audio > 0) warn("audio_left_out", "", out.sizes.audio);
    out.ok = out.errors.length === 0;
    return out;
  }

  // The lesson without sound entries in "assets" (a recorded clip's mapping, 4c): what a file without audio and a link
  // carry, so neither names a sound it does not hold.
  function withoutAudio(lesson) {
    if (!isObj(lesson) || !isObj(lesson.assets)) return lesson;
    var L = SLK.util.clone(lesson);
    Object.keys(L.assets).forEach(function (p) { if (AUDIO.indexOf(ext(p)) >= 0) delete L.assets[p]; });
    if (!Object.keys(L.assets).length) delete L.assets;
    return L;
  }

  // A .slkpack from a lesson object and its assets {path: bytes}. Audio only with opts.withAudio.
  function make(lesson, assets, opts) {
    opts = opts || {};
    var res = { ok: false, bytes: null, errors: [], skipped: [] };
    if (!isObj(lesson)) { res.errors.push({ code: "not_a_lesson", path: "" }); return res; }
    var L = SLK.util.clone(opts.withAudio ? lesson : withoutAudio(lesson));
    if (opts.registry) L.needs = needs(L, opts.registry);
    var files = [{ path: "lesson.json", data: utf8(JSON.stringify(L, null, 1)) }];
    var refs = referenced(L);
    Object.keys(assets || {}).sort().forEach(function (p) {
      var prob = pathProblem(p, "lesson");
      if (prob) { res.errors.push({ code: prob.indexOf("unsafe:") === 0 ? prob : "asset_kind", path: p }); return; }
      if (AUDIO.indexOf(ext(p)) >= 0 && !opts.withAudio) { res.skipped.push({ path: p, code: "audio" }); return; }
      if (refs.indexOf(p) < 0) { res.skipped.push({ path: p, code: "unused" }); return; }
      files.push({ path: p, data: assets[p] });
    });
    if (res.errors.length) return res;
    res.bytes = zip(files);
    res.ok = true;
    return res;
  }

  // ------------------------------------------------------------ lesson links

  function linkBase(base) { return typeof base === "string" ? base.replace(/#.*$/, "") : ""; }

  function linkCheck(lesson) {
    if (!isObj(lesson)) return "not_a_lesson";
    return referenced(lesson).length ? "has_assets" : null;
  }

  function finishLink(base, payload, form) {
    var hash = "#lesson=" + payload, url = linkBase(base) + hash;
    if (url.length > LIMITS.url) return { ok: false, reason: "too_long", length: url.length, form: form };
    return { ok: true, url: url, hash: hash, length: url.length, form: form };
  }

  function linkSync(lesson, base) {
    lesson = withoutAudio(lesson);
    var why = linkCheck(lesson);
    if (why) return { ok: false, reason: why };
    return finishLink(base, "u." + b64url(utf8(stringify(lesson))), "plain");
  }

  function deflateStream(bytes) {
    var cs = new root.CompressionStream("deflate-raw"), writer = cs.writable.getWriter(), reader = cs.readable.getReader();
    writer.write(bytes); writer.close();
    var chunks = [], n = 0;
    function pump() {
      return reader.read().then(function (r) {
        if (r.done) {
          var out = new Uint8Array(n), p = 0;
          chunks.forEach(function (c) { out.set(c, p); p += c.length; });
          return out;
        }
        chunks.push(r.value); n += r.value.length;
        return pump();
      });
    }
    return pump();
  }

  function link(lesson, base, opts) {
    opts = opts || {};
    lesson = withoutAudio(lesson); // links never carry sound
    var why = linkCheck(lesson);
    if (why) return Promise.resolve({ ok: false, reason: why });
    if (opts.plain || typeof root.CompressionStream !== "function") return Promise.resolve(linkSync(lesson, base));
    return deflateStream(utf8(stringify(lesson))).then(function (z) {
      return finishLink(base, b64url(z), "deflate");
    }, function () { return linkSync(lesson, base); });
  }

  function parseHash(hash) {
    if (typeof hash !== "string") return null;
    var h = hash.replace(/^[^#]*#/, "");
    var m = /^open=(.*)$/.exec(h);
    if (m) {
      var id;
      try { id = decodeURIComponent(m[1]); } catch (e) { return { kind: "error", reason: "bad_link" }; }
      return /^[a-z0-9-]+(\/[a-z0-9-]+){3}$/.test(id) ? { kind: "open", id: id } : { kind: "error", reason: "bad_link" };
    }
    m = /^lesson=(.*)$/.exec(h);
    if (!m) return null;
    var payload = m[1].replace(/&.*$/, ""), plain = payload.slice(0, 2) === "u.";
    var bytes = fromB64url(plain ? payload.slice(2) : payload);
    if (!bytes || !bytes.length) return { kind: "error", reason: "bad_link" };
    if (!plain) {
      try { bytes = inflateRaw(bytes, LIMITS.link); } catch (e) { return { kind: "error", reason: e.message === "too_big" ? "too_big" : "bad_link" }; }
    } else if (bytes.length > LIMITS.link) return { kind: "error", reason: "too_big" };
    var text = fromUtf8(bytes);
    if (text === null) return { kind: "error", reason: "bad_link" };
    return { kind: "lesson", text: text, form: plain ? "plain" : "deflate" };
  }

  function hashHook(hash) {
    var r = parseHash(hash);
    return r && r.kind === "lesson" ? r.text : null;
  }

  // A copy of the lesson without any key that carries child data (CHILD_KEYS, at any depth): what the app's Share
  // sends (H2). The loader keeps unknown item fields, so an assistant's item may hold one; check() refuses those.
  function withoutChildData(v) {
    if (Array.isArray(v)) return v.map(withoutChildData);
    if (!isObj(v)) return v;
    var o = {};
    Object.keys(v).forEach(function (k) { if (CHILD_KEYS.indexOf(k.toLowerCase()) < 0) o[k] = withoutChildData(v[k]); });
    return o;
  }

  SLK.pack = {
    withoutChildData: withoutChildData,
    LIMITS: LIMITS, IMG: IMG, AUDIO: AUDIO, CHILD_KEYS: CHILD_KEYS,
    utf8: utf8, fromUtf8: fromUtf8, b64url: b64url, fromB64url: fromB64url, crc32: crc32,
    inflateRaw: inflateRaw, isBytes: isBytes, pathProblem: pathProblem, isZip: isZip,
    zip: zip, entries: entries, unzipSync: unzipSync, unzip: unzip, read: read,
    referenced: referenced, needs: needs, check: check, make: make, stringify: stringify, withoutAudio: withoutAudio,
    link: link, linkSync: linkSync, parseHash: parseHash, hashHook: hashHook
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
