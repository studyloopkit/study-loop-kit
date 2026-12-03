/* Study Loop Kit — forgiving answer comparison (contract §7). Pure: no DOM, no network, no storage.
 *
 * SLK.compare.normalize(text, lang, opts) -> string      the form used for comparison only (never shown)
 * SLK.compare.match(given, expected, lang, opts) -> "exact" | "near" | "wrong"
 * SLK.compare.blanks(text) -> [{text: "…"} | {blank: ["alt", …]}, …]   cloze text "… {a|b} …" split into parts
 * SLK.compare.alternatives(expected) -> ["…", …]           every accepted answer, braces expanded
 * SLK.compare.oneEdit(a, b) -> bool                        a and b are at most one edit apart
 *
 * Folding works by script, so an Arabic lesson can expect a French word and the other way round; `lang` is kept
 * for later language-specific rules. opts.accents === false also strips Latin accents (é -> e).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};

  // Invisible marks pasted with text: bidi marks, zero-width joiners, BOM, Arabic letter mark, soft hyphen.
  var INVISIBLE_RE = /[­؜​-‏‪-‮⁦-⁩﻿]/g;
  // Tashkeel U+064B–U+065F, superscript alef U+0670, tatweel U+0640.
  var TASHKEEL_RE = /[ً-ٰٟـ]/g;
  var LETTER_MAP = {
    "أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا", // أ إ آ ٱ -> ا
    "ى": "ي",                                                                 // ى -> ي
    "ة": "ه",                                                                 // ة -> ه
    "ؤ": "و",                                                                 // ؤ -> و
    "ئ": "ي",                                                                 // ئ -> ي
    "ی": "ي", "ک": "ك",                                             // Persian ی ک -> ي ك
    "’": "'", "‘": "'", "ʼ": "'", "´": "'", "`": "'"           // typographic apostrophes
  };
  var LETTER_RE = /[أإآٱىةؤئیک’‘ʼ´`]/g;
  var COMBINING_RE = /[̀-ͯ]/g;
  var DIGIT_RE = /[0-9]/g;
  var MAX_ALTERNATIVES = 64;

  function toText(v) {
    if (typeof v === "string") return v;
    if (typeof v === "number" && isFinite(v)) return String(v);
    return "";
  }

  function nfc(s, form) {
    return typeof s.normalize === "function" ? s.normalize(form) : s;
  }

  function normalize(text, lang, opts) {
    var s = toText(text);
    if (!s) return "";
    s = nfc(s, "NFC").replace(INVISIBLE_RE, "");
    s = SLK.digits.toWestern(s);
    s = s.replace(TASHKEEL_RE, "").replace(LETTER_RE, function (ch) { return LETTER_MAP[ch]; });
    s = s.toLowerCase();
    if (opts && opts.accents === false) s = nfc(nfc(s, "NFD").replace(COMBINING_RE, ""), "NFC");
    return s.replace(/\s+/g, " ").trim();
  }

  // ---------------------------------------------------------------- braces

  // Split text at unescaped braces. \{ \} \| \\ are literal characters. A "{" with no closing "}" (or with
  // another "{" before it) stays literal; so does a blank whose alternatives are all empty.
  function blanks(text) {
    if (typeof text !== "string") return [];
    var parts = [], buf = "", i = 0, n = text.length;
    function pushText(t) {
      if (!t) return;
      var last = parts[parts.length - 1];
      if (last && "text" in last) last.text += t;
      else parts.push({ text: t });
    }
    while (i < n) {
      var ch = text.charAt(i);
      if (ch === "\\" && i + 1 < n && "{}|\\".indexOf(text.charAt(i + 1)) >= 0) {
        buf += text.charAt(i + 1); i += 2; continue;
      }
      if (ch !== "{") { buf += ch; i++; continue; }
      // look for the closing brace
      var j = i + 1, alts = [], cur = "", raw = "{", closed = false;
      while (j < n) {
        var c = text.charAt(j);
        if (c === "\\" && j + 1 < n && "{}|\\".indexOf(text.charAt(j + 1)) >= 0) {
          cur += text.charAt(j + 1); raw += c + text.charAt(j + 1); j += 2; continue;
        }
        if (c === "{") break;
        if (c === "}") { closed = true; break; }
        if (c === "|") { alts.push(cur); cur = ""; } else cur += c;
        raw += c; j++;
      }
      if (!closed) { buf += "{"; i++; continue; }
      alts.push(cur);
      alts = alts.map(function (a) { return SLK.text.squash(a); }).filter(function (a) { return a !== ""; });
      if (!alts.length) { buf += unescapeRaw(raw) + "}"; i = j + 1; continue; }
      pushText(buf); buf = "";
      parts.push({ blank: alts });
      i = j + 1;
    }
    pushText(buf);
    return parts;
  }

  function unescapeRaw(s) {
    return s.replace(/\\([{}|\\])/g, "$1");
  }

  // Every accepted answer. expected: a text (braces expand: "{1|un} kg" -> "1 kg", "un kg") or a list of texts.
  function alternatives(expected) {
    if (Array.isArray(expected)) {
      var all = [];
      expected.forEach(function (e) { alternatives(e).forEach(function (a) { if (all.indexOf(a) < 0) all.push(a); }); });
      return all.slice(0, MAX_ALTERNATIVES);
    }
    var s = toText(expected);
    if (!s) return [];
    var out = [""];
    blanks(s).forEach(function (p) {
      var opts = "text" in p ? [p.text] : p.blank, next = [];
      for (var i = 0; i < out.length && next.length < MAX_ALTERNATIVES; i++) {
        for (var k = 0; k < opts.length && next.length < MAX_ALTERNATIVES; k++) next.push(out[i] + opts[k]);
      }
      out = next;
    });
    return out;
  }

  // ---------------------------------------------------------------- distance

  // At most one insertion, deletion, substitution or swap of two neighbours, in code points. Linear time.
  function oneEdit(a, b) {
    var x = Array.from(toText(a)), y = Array.from(toText(b));
    if (x.length > y.length) { var t = x; x = y; y = t; }
    var m = x.length, n = y.length;
    if (n - m > 1) return false;
    var i = 0;
    while (i < m && x[i] === y[i]) i++;
    if (i === m) return true;                          // equal, or one extra character at the end
    if (m === n) {
      if (x.slice(i + 1).join("") === y.slice(i + 1).join("")) return true;          // one substitution
      return i + 1 < m && x[i] === y[i + 1] && x[i + 1] === y[i] &&
        x.slice(i + 2).join("") === y.slice(i + 2).join("");                          // one swap
    }
    return x.slice(i).join("") === y.slice(i + 1).join("");                           // one insertion
  }

  function letterCount(s) {
    var n = 0, chars = Array.from(s);
    for (var i = 0; i < chars.length; i++) if (chars[i].toLowerCase() !== chars[i].toUpperCase() || /[ء-يٮ-ۓۺ-ۿ]/.test(chars[i])) n++;
    return n;
  }

  function digitsOf(s) {
    return (s.match(DIGIT_RE) || []).join("");
  }

  // exact: equal after normalize. near: one edit from an accepted answer that has >= 4 letters, with the same
  // digits (a number is never "almost"). Empty answers are wrong.
  function match(given, expected, lang, opts) {
    var g = normalize(given, lang, opts);
    if (!g) return "wrong";
    var alts = alternatives(expected).map(function (a) { return normalize(a, lang, opts); })
      .filter(function (a) { return a !== ""; });
    var i;
    for (i = 0; i < alts.length; i++) if (alts[i] === g) return "exact";
    for (i = 0; i < alts.length; i++) {
      var a = alts[i];
      if (letterCount(a) >= 4 && digitsOf(a) === digitsOf(g) && oneEdit(g, a)) return "near";
    }
    return "wrong";
  }

  SLK.compare = {
    normalize: normalize, match: match, blanks: blanks, alternatives: alternatives, oneEdit: oneEdit,
    letterCount: letterCount
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
