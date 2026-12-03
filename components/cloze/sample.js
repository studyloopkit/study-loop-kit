/* cloze — sample(item, rng) -> variant (contract §4). Pure, deterministic for a given rng.
 * The variant has the item's fields plus:
 *   parts  [{text} | {blank: [accepted answers], hide: bool}]  from SLK.compare.blanks(text) (a small fallback
 *          parser is used when compare.js is not loaded). `show` blanks are hidden (default all), drawn at random;
 *          the others are printed filled in.
 *   tiles  only when `bank` is set: the first answer of each hidden blank plus the extra words of `bank` (minus any
 *          word that answers a blank), shuffled. With tiles the child taps; without, the child types.
 *   drawn  true. problem: a text with no blank (the views print it with a warning; play refuses it).
 *   With env (SLK.kit.variant's third argument: the lesson and the device's answers) fade.js sets `stage` (0-2),
 *   `response`, marks some hidden blanks `typed` and drops their tiles: see fade.js.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.cloze = SLK.components.cloze || {};

  function norm(s, accents) {
    if (SLK.compare && typeof SLK.compare.normalize === "function") {
      return SLK.compare.normalize(s, "", accents === false ? { accents: false } : undefined);
    }
    return String(s).replace(/\s+/g, " ").trim().toLowerCase();
  }
  C.norm = norm;

  // Only when compare.js is missing: {a|b} blanks, no escapes.
  function simpleBlanks(text) {
    var parts = [], re = /\{([^{}]*)\}/g, last = 0, m;
    while ((m = re.exec(text))) {
      var alts = m[1].split("|").map(function (a) { return a.replace(/\s+/g, " ").trim(); }).filter(Boolean);
      if (!alts.length) continue;
      if (m.index > last) parts.push({ text: text.slice(last, m.index) });
      parts.push({ blank: alts });
      last = re.lastIndex;
    }
    if (last < text.length) parts.push({ text: text.slice(last) });
    return parts;
  }

  C.parts = function (text) {
    if (typeof text !== "string") return [];
    return SLK.compare && typeof SLK.compare.blanks === "function" ? SLK.compare.blanks(text) : simpleBlanks(text);
  };

  C.sample = function (item, rng, env) {
    var parts = C.parts(item.text).map(function (p) {
      return "blank" in p ? { blank: p.blank.slice(), hide: false } : { text: p.text };
    });
    var idx = [];
    parts.forEach(function (p, i) { if (p.blank) idx.push(i); });
    var n = typeof item.show === "number" && item.show >= 1 ? Math.min(Math.floor(item.show), idx.length) : idx.length;
    rng.sample(idx, n).forEach(function (i) { parts[i].hide = true; });

    var v = {};
    Object.keys(item).forEach(function (k) { v[k] = item[k]; });
    v.parts = parts;
    if (item.bank === true || Array.isArray(item.bank)) {
      var answers = Object.create(null), tiles = [];
      parts.forEach(function (p) {
        if (!p.blank) return;
        p.blank.forEach(function (a) { answers[norm(a, item.accents)] = true; });
        if (p.hide) tiles.push(p.blank[0]);
      });
      var extra = Object.create(null);
      (Array.isArray(item.bank) ? item.bank : []).forEach(function (w) {
        if (typeof w !== "string" || !w.trim()) return;
        var k = norm(w, item.accents);
        if (answers[k] || extra[k]) return;
        extra[k] = true;
        tiles.push(w.trim());
      });
      v.tiles = rng.shuffle(tiles);
    }
    if (env) C.fade(v, item, rng, env); // the word box shrinks with the child's answers (fade.js)
    v.drawn = true;
    if (!idx.length) v.problem = "the text has no {blank}";
    if (rng.seed !== undefined && rng.seed !== null) v.id = item.id + "#" + rng.seed;
    return v;
  };

  // The drawn variant; an item that was not sampled is drawn with its own id as the seed.
  C.view = function (v) {
    return v && v.drawn ? v : C.sample(v || {}, SLK.rng(String((v && v.id) || "cloze")));
  };

  // A blank stays on one line with what touches it: [{part, before, after}]. "after" is punctuation right after the
  // blank (taken from the start of the next text part); "before" is a word piece written against the blank with no
  // space, such as the attached letters in وَبِ{الجِلْدِ} or l'{école} (taken from the end of the text before it).
  var PUNCT = /^[ \u00a0]?[.,،؛;:!?؟…»)\]]+/;
  var STUCK = /[^\s]+$/;
  C.glued = function (v) {
    var out = [];
    v.parts.forEach(function (p) {
      var last = out[out.length - 1];
      if (!p.blank && last && last.part.blank) {
        var m = PUNCT.exec(p.text);
        if (m) {
          last.after = m[0];
          if (m[0].length === p.text.length) return;
          p = { text: p.text.slice(m[0].length) };
        }
      }
      var g = { part: p, before: "", after: "" };
      if (p.blank && last && !last.part.blank) {
        var s = STUCK.exec(last.part.text);
        if (s) {
          g.before = s[0];
          if (s[0].length === last.part.text.length) out.pop();
          else last.part = { text: last.part.text.slice(0, -s[0].length) };
        }
      }
      out.push(g);
    });
    return out;
  };

  // The answers accepted in a typed blank: its alternatives, and the same with the letters stuck before the blank
  // typed again (بِالجِلْدِ or وَبِالجِلْدِ for وَبِ{الجِلْدِ}): the child often writes the whole word.
  var LETTERS = /[A-Za-z\u00c0-\u024f\u0621-\u065f\u0670-\u06d3'\u2019]+$/;
  C.accepts = function (g) {
    var alts = g.part.blank.slice(), m = LETTERS.exec(g.before || "");
    if (!m) return alts;
    var piece = Array.from(m[0]).slice(-6), out = alts.slice();
    for (var k = piece.length - 1; k >= 0; k--) {
      var pre = piece.slice(k).join("");
      alts.forEach(function (a) { out.push(pre + a); });
    }
    return out;
  };

  // some blanks typed, the others tapped from the box (a fading stage, fade.js)
  C.mixed = function (v) {
    return Array.isArray(v.tiles) && v.parts.some(function (p) { return p.blank && p.hide && p.typed; });
  };
  C.promptOf = function (v, tx) {
    return C.mixed(v) ? tx.promptMixed : Array.isArray(v.tiles) ? tx.promptBank : tx.prompt;
  };

  C.hidden = function (v) {
    return v.parts.filter(function (p) { return p.blank && p.hide; });
  };

  // A line long enough for the longest accepted answer: 1 (short) … 4 (long).
  C.width = function (alts) {
    var n = alts.reduce(function (m, a) { return Math.max(m, Array.from(a).length); }, 0);
    return n <= 4 ? 1 : n <= 8 ? 2 : n <= 14 ? 3 : 4;
  };

  // "exact" | "near" | "wrong"
  C.match = function (given, alts, v, ctx) {
    var opts = v.accents === false ? { accents: false } : undefined;
    if (SLK.compare && typeof SLK.compare.match === "function") return SLK.compare.match(given, alts, ctx && ctx.lang, opts);
    var g = norm(given, v.accents);
    if (!g) return "wrong";
    for (var i = 0; i < alts.length; i++) if (norm(alts[i], v.accents) === g) return "exact";
    return "wrong";
  };

  var TEXT = {
    ar: {
      prompt: "أُكْمِلُ الفَراغاتِ بِما يُناسِب.",
      promptBank: "أُكْمِلُ الفَراغاتِ بِالكَلِماتِ المُناسِبَة.",
      promptMixed: "أُكْمِلُ الفَراغات: بَعْضُ الكَلِماتِ في الصُّنْدوق، وَالباقي أَكْتُبُهُ بِنَفْسي.",
      mixed: "أَلْمِسُ كَلِمَةً فَتَذْهَبُ إِلى الفَراغِ المُلَوَّن، وَأَكْتُبُ في الخاناتِ البَيْضاء.",
      bank: "الكَلِمات:",
      example: "مِثال:",
      tap: "أَلْمِسُ كَلِمَةً فَتَذْهَبُ إِلى الفَراغِ المُلَوَّن. أَلْمِسُ كَلِمَةً في النَّصِّ لِأُعيدَها.",
      type: "أَكْتُبُ الكَلِمَةَ النّاقِصَةَ في كُلِّ فَراغ.",
      blank: "فَراغ {n}",
      near: "قَريبٌ جِدًّا! أَنْتَبِهُ إِلى الإِمْلاءِ ثُمَّ أَتَحَقَّقُ مَرَّةً أُخْرى.",
      broken: "⚠ يَحْتاجُ هذا السُّؤالُ إِلى تَصْحيح: لا يوجَدُ فيهِ فَراغٌ بَيْنَ {قَوْسَيْن}."
    },
    fr: {
      prompt: "Je complète avec le mot qui convient.",
      promptBank: "Je complète avec les mots de la liste.",
      promptMixed: "Je complète : certains mots sont dans la liste, j’écris les autres moi-même.",
      mixed: "Je touche un mot : il va dans le trou en couleur. J’écris dans les cases blanches.",
      bank: "Les mots :",
      example: "Exemple :",
      tap: "Je touche un mot : il va dans le trou en couleur. Je touche un mot du texte pour le reprendre.",
      type: "J’écris le mot qui manque dans chaque trou.",
      blank: "trou {n}",
      near: "Presque ! Je vérifie l’orthographe, puis je vérifie encore.",
      broken: "⚠ Question à corriger : le texte n’a aucun trou entre {accolades}."
    },
    en: {
      prompt: "I fill in the blanks.",
      promptBank: "I fill in the blanks with the words from the box.",
      promptMixed: "I fill in the blanks: some words are in the box, I write the others myself.",
      mixed: "I tap a word: it goes into the coloured blank. I write in the white boxes.",
      bank: "Words:",
      example: "Example:",
      tap: "I tap a word: it goes into the coloured blank. I tap a word in the text to take it back.",
      type: "I write the missing word in each blank.",
      blank: "blank {n}",
      near: "Almost! I check the spelling, then check again.",
      broken: "⚠ This question needs fixing: the text has no blank in {braces}."
    }
  };
  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
