/* transform — sample(item, rng) -> variant (contract §4). Pure, deterministic for a given rng.
 * The variant has the item's fields plus:
 *   rows   [{base, alts}]: `show` pairs drawn at random (default 4), in a random order; alts = every accepted result
 *          ("{a|b}" expanded by SLK.compare.alternatives).
 *   drawn  true. problem: a pair whose base is already its result, or a result with nothing in it.
 *
 * Marking (C.match) — the rule is the point, so some letters that the app's usual comparison folds count here:
 *   default   vowel marks, tatweel, hamza forms (أ إ آ → ا), capitals and spaces are forgiven, but ة ≠ ه and ى ≠ ي
 *             (the feminine ending and alef maqsura are what masculine → feminine, singular → dual… are about);
 *   strict    true: hamza forms count too (أ إ آ ؤ ئ are not folded);
 *   strict    false: the usual forgiving comparison, Latin accents forgiven too (like cloze accents: false).
 * French accents count unless strict is false. The kept letters are swapped for private-use characters before
 * SLK.compare.match, so app/core/compare.js (and its Python twin) stay unchanged: typed answers are only ever
 * marked in the app. An answer right except for a kept letter is "near": one more try, "I check the letters".
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.transform = SLK.components.transform || {};

  var KEEP = { "ة": "", "ى": "" };
  var KEEP_HAMZA = { "أ": "", "إ": "", "آ": "", "ؤ": "", "ئ": "" };

  function nfc(s) { return typeof s.normalize === "function" ? s.normalize("NFC") : s; }

  // the text with the letters that count swapped for characters that no folding touches
  C.protect = function (s, strict) {
    if (typeof s !== "string") return "";
    if (strict === false) return s;
    return nfc(s).replace(/[ةىأإآؤئ]/g, function (ch) {
      return KEEP[ch] || (strict === true ? KEEP_HAMZA[ch] : ch);
    });
  };

  function opts(v) { return v.strict === false ? { accents: false } : undefined; }

  C.norm = function (s, v) {
    var o = opts(v || {});
    if (SLK.compare && typeof SLK.compare.normalize === "function") return SLK.compare.normalize(s, "", o);
    return String(s).replace(/\s+/g, " ").trim().toLowerCase();
  };

  C.alts = function (result) {
    if (SLK.compare && typeof SLK.compare.alternatives === "function") return SLK.compare.alternatives(result);
    return typeof result === "string" && result.trim() ? [result.trim()] : [];
  };

  // "exact" | "near" | "wrong"
  C.match = function (given, alts, v, ctx) {
    var lang = ctx && ctx.lang, o = opts(v);
    if (!SLK.compare || typeof SLK.compare.match !== "function") {
      var g = C.norm(given, v);
      return g && alts.some(function (a) { return C.norm(a, v) === g; }) ? "exact" : "wrong";
    }
    var loose = SLK.compare.match(given, alts, lang, o);
    if (v.strict === false || loose === "wrong") return loose;
    var tight = SLK.compare.match(C.protect(given, v.strict), alts.map(function (a) { return C.protect(a, v.strict); }), lang, o);
    if (tight === "exact") return "exact";
    // right once the kept letters are folded: the letters are the slip, one more look
    if (loose === "exact") return "near";
    // an ordinary one-letter slip with the kept letters right (نَمْبَة for نَمْلَة) is near, as in cloze: the swapped
    // letters are not counted by the comparison, so `tight` alone would call a short word wrong
    return loose === "near" && keptSame(given, alts, v.strict) ? "near" : tight;
  };

  // the kept letters (ة ى, and hamza forms when strict), in order, vowel marks aside
  function kept(s, strict) {
    var re = strict === true ? /[ةىأإآؤئ]/g : /[ةى]/g;
    return (nfc(String(s || "")).match(re) || []).join("");
  }
  function keptSame(given, alts, strict) {
    var k = kept(given, strict);
    return alts.some(function (a) { return kept(a, strict) === k; });
  }

  // true when the slip is one of the kept letters (the "near" message names them), false for an ordinary typo
  C.letterSlip = function (given, alts, v, ctx) {
    if (!SLK.compare || typeof SLK.compare.match !== "function" || v.strict === false) return false;
    return SLK.compare.match(given, alts, ctx && ctx.lang, opts(v)) === "exact";
  };

  C.sample = function (item, rng) {
    var pairs = Array.isArray(item.pairs) ? item.pairs : [];
    var all = [], problems = [];
    pairs.forEach(function (p, i) {
      if (!Array.isArray(p) || typeof p[0] !== "string" || typeof p[1] !== "string") return;
      var base = SLK.text && SLK.text.squash ? SLK.text.squash(p[0]) : p[0].trim();
      var alts = C.alts(p[1]);
      if (!alts.length) { problems.push("pair " + (i + 1) + " has no result"); return; }
      if (C.match(base, alts, item, null) === "exact") {
        problems.push("pair " + (i + 1) + " («" + base + "») is already its own result: write a base that the rule changes");
        return;
      }
      all.push({ base: base, alts: alts });
    });
    var n = typeof item.show === "number" && item.show >= 1 ? Math.min(Math.floor(item.show), all.length) : Math.min(4, all.length);
    var v = {};
    Object.keys(item).forEach(function (k) { v[k] = item[k]; });
    v.rows = rng.sample(all, n);
    v.drawn = true;
    if (problems.length) v.problem = problems.join("; ");
    else if (!v.rows.length) v.problem = "there is no pair to transform";
    if (rng.seed !== undefined && rng.seed !== null) v.id = item.id + "#" + rng.seed;
    return v;
  };

  C.view = function (v) {
    return v && v.drawn ? v : C.sample(v || {}, SLK.rng(String((v && v.id) || "transform")));
  };

  // a box wide enough for the longest result: 1 (short) … 4 (long)
  C.width = function (alts) {
    var n = alts.reduce(function (m, a) { return Math.max(m, Array.from(a).length); }, 0);
    return n <= 6 ? 1 : n <= 12 ? 2 : n <= 22 ? 3 : 4;
  };

  // results that differ only by vowel marks are listed once in the key
  C.distinct = function (alts, v) {
    var seen = Object.create(null);
    return alts.filter(function (a) {
      var k = C.norm(C.protect(a, v.strict), v);
      if (seen[k]) return false;
      seen[k] = true;
      return true;
    });
  };

  var TEXT = {
    ar: {
      prompt: "أُحَوِّلُ مِنْ «{from}» إِلى «{to}».",
      how: "أَكْتُبُ الشَّكْلَ الجَديدَ أَمامَ كُلِّ كَلِمَة.",
      near: "قَريبٌ جِدًّا! أَنْتَبِهُ إِلى الحُروفِ (ة أَوْ ه، ى أَوْ ي، الهَمْزَة) ثُمَّ أَتَحَقَّقُ مَرَّةً أُخْرى.",
      nearTypo: "قَريبٌ جِدًّا! أُراجِعُ حُروفَ الكَلِمَةِ ثُمَّ أَتَحَقَّقُ مَرَّةً أُخْرى.",
      answer: "جَوابي",
      broken: "⚠ يَحْتاجُ هذا السُّؤالُ إِلى تَصْحيح: كَلِمَةٌ فيهِ لا تَتَغَيَّرُ أَوْ لا جَوابَ لَها."
    },
    fr: {
      prompt: "Je transforme : {from} → {to}.",
      how: "J’écris la nouvelle forme en face de chaque mot.",
      near: "Presque ! Je vérifie les lettres et les accents, puis je vérifie encore.",
      nearTypo: "Presque ! Je relis le mot lettre par lettre, puis je vérifie encore.",
      answer: "ma réponse",
      broken: "⚠ Question à corriger : un mot ne change pas, ou n’a pas de réponse."
    },
    en: {
      prompt: "I change each one: {from} → {to}.",
      how: "I write the new form next to each word.",
      near: "Almost! I check the letters, then check again.",
      nearTypo: "Almost! I read the word letter by letter, then check again.",
      answer: "my answer",
      broken: "⚠ This question needs fixing: a word does not change, or has no answer."
    }
  };
  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };

  // the instruction (the item's own prompt, or one built from its two forms); an arrow that points the reading way
  C.prompt = function (v, ctx) {
    if (v.prompt) return v.prompt;
    var w = { from: v.from || "", to: v.to || "" };
    return C.text(ctx).prompt.replace(/\{(from|to)\}/g, function (_, k) { return w[k]; });
  };
  C.arrow = function (ctx) { return ctx && ctx.dir === "rtl" ? "←" : "→"; };
})(typeof globalThis !== "undefined" ? globalThis : this);
