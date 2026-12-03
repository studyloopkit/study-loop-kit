/* Study Loop Kit — core namespace (contract §2, C1–C3).
 * Classic script, no modules. Adds to window.SLK in the browser and to globalThis.SLK in Node (vm).
 * Pure: no DOM, no network, no storage.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};

  SLK.version = "0.1.0";

  // ---------------------------------------------------------------- small helpers

  function isObject(v) {
    return v !== null && typeof v === "object" && !Array.isArray(v);
  }

  function clone(v) {
    if (Array.isArray(v)) return v.map(clone);
    if (isObject(v)) {
      var out = {};
      Object.keys(v).forEach(function (k) {
        // an own "__proto__" key (possible after JSON.parse) must stay a plain key
        if (k === "__proto__") Object.defineProperty(out, k, { value: clone(v[k]), enumerable: true, writable: true, configurable: true });
        else out[k] = clone(v[k]);
      });
      return out;
    }
    return v;
  }

  // JSON equality: true/false are never equal to 1/0; 1 and 1.0 are the same number.
  function deepEqual(a, b) {
    if (a === b) return true;
    if (Array.isArray(a) || Array.isArray(b)) {
      if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
      for (var i = 0; i < a.length; i++) if (!deepEqual(a[i], b[i])) return false;
      return true;
    }
    if (isObject(a) && isObject(b)) {
      var ka = Object.keys(a), kb = Object.keys(b);
      if (ka.length !== kb.length) return false;
      for (var j = 0; j < ka.length; j++) {
        if (!Object.prototype.hasOwnProperty.call(b, ka[j])) return false;
        if (!deepEqual(a[ka[j]], b[ka[j]])) return false;
      }
      return true;
    }
    return false;
  }

  function has(obj, key) {
    return isObject(obj) && Object.prototype.hasOwnProperty.call(obj, key);
  }

  // Length in code points (Python's len), not UTF-16 units.
  function strLen(s) {
    var n = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length) {
        var d = s.charCodeAt(i + 1);
        if (d >= 0xDC00 && d <= 0xDFFF) i++;
      }
      n++;
    }
    return n;
  }

  // First n code points.
  function strHead(s, n) {
    return Array.from(s).slice(0, n).join("");
  }

  // Numbers written the same way in JS and Python (1.0 -> "1", 0.5 -> "0.5").
  function fmtNum(n) {
    return String(n);
  }

  SLK.util = {
    isObject: isObject, clone: clone, deepEqual: deepEqual, has: has,
    strLen: strLen, strHead: strHead, fmtNum: fmtNum
  };

  // ---------------------------------------------------------------- digits
  // Eastern Arabic-Indic U+0660–0669 and Persian (Extended) U+06F0–06F9 -> 0-9 (C6).

  var EASTERN = "٠١٢٣٤٥٦٧٨٩";
  var PERSIAN = "۰۱۲۳۴۵۶۷۸۹";
  var NON_WESTERN_RE = /[٠-٩۰-۹]/;

  SLK.digits = {
    toWestern: function (s) {
      if (typeof s !== "string" || !NON_WESTERN_RE.test(s)) return s;
      return s.replace(/[٠-٩۰-۹]/g, function (ch) {
        var i = EASTERN.indexOf(ch);
        return String(i >= 0 ? i : PERSIAN.indexOf(ch));
      });
    },
    toEastern: function (s) {
      if (typeof s !== "string") return s;
      return s.replace(/[0-9]/g, function (ch) { return EASTERN.charAt(+ch); });
    },
    hasNonWestern: function (s) {
      return typeof s === "string" && NON_WESTERN_RE.test(s);
    },
    // For display: Western unless the lesson asks for "eastern".
    show: function (s, digits) {
      return digits === "eastern" ? SLK.digits.toEastern(SLK.digits.toWestern(s)) : SLK.digits.toWestern(s);
    }
  };

  // ---------------------------------------------------------------- seeded rng
  // SLK.rng(seed) -> next() in [0, 1). mulberry32; string seeds hashed with FNV-1a 32.

  function hashSeed(seed) {
    if (typeof seed === "number" && isFinite(seed)) return (Math.floor(seed) >>> 0);
    var s = String(seed == null ? "" : seed), h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  }

  SLK.rng = function (seed) {
    var a = hashSeed(seed);
    function next() {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    next.int = function (n) { return Math.floor(next() * n); };
    next.pick = function (arr) { return arr.length ? arr[next.int(arr.length)] : undefined; };
    next.shuffle = function (arr) {
      var out = arr.slice();
      for (var i = out.length - 1; i > 0; i--) {
        var j = next.int(i + 1), tmp = out[i];
        out[i] = out[j]; out[j] = tmp;
      }
      return out;
    };
    next.sample = function (arr, k) { return next.shuffle(arr).slice(0, Math.max(0, k)); };
    return next;
  };
  SLK.rng.hashSeed = hashSeed;

  // ---------------------------------------------------------------- ids
  // SLK.makeId("e") -> "e-" + 12 base36 characters. Pass an rng for deterministic ids.

  var B36 = "0123456789abcdefghijklmnopqrstuvwxyz";

  function randomUnit() {
    var c = root.crypto;
    if (c && typeof c.getRandomValues === "function") {
      var buf = new Uint32Array(1);
      c.getRandomValues(buf);
      return buf[0] / 4294967296;
    }
    return Math.random();
  }

  SLK.makeId = function (prefix, rng) {
    var r = typeof rng === "function" ? rng : randomUnit, out = "";
    for (var i = 0; i < 12; i++) out += B36.charAt(Math.floor(r() * 36));
    if (!prefix) return out;
    return prefix.charAt(prefix.length - 1) === "-" ? prefix + out : prefix + "-" + out;
  };

  // ---------------------------------------------------------------- text

  SLK.text = {
    // trim + collapse runs of white space (comparison-level normalisation lives in compare.js)
    squash: function (s) {
      return typeof s === "string" ? s.replace(/\s+/g, " ").trim() : s;
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
