/* word_order — sample(item, rng) -> variant (contract §4). Pure, deterministic for a given rng.
 * Each entry of `sentences` is "right sentence | another right order | …". A sentence is cut into tiles at spaces,
 * or at " / " when it has one ("Le petit chat / dort / sur le lit."). The end mark (. ! ? ؟ …) is not a tile: it is
 * printed after the last place. A comma stays on its word.
 * The variant has the item's fields plus:
 *   lines  [{sentence, also, tiles, end, dir, cap}] for `show` entries drawn at random (default 1):
 *          sentence = the first right order as written (with its end mark), also = the other right orders,
 *          tiles = the tiles mixed (never in a right order), dir = "rtl" for Arabic script, else "ltr",
 *          cap = true when the first capital was taken off its tile (French/English, hide_capital not false): the
 *          app shows a capital on whatever tile is placed first, and the sheet asks for it.
 *   drawn  true. problem: an entry with fewer than 3 or more than 12 tiles, an "other order" with other words,
 *          or words that every order makes right.
 * Answers are compared word by word with SLK.compare.normalize (vowel marks, hamza forms, case forgiven) and
 * without punctuation, so a comma never decides.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.word_order = SLK.components.word_order || {};

  var END = /\s*([.!?؟…]+)\s*$/;
  var PUNCT = /[.,،؛;:!?؟…«»"“”()\[\]]/g;
  var ARABIC = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/;

  function squash(s) { return String(s).replace(/\s+/g, " ").trim(); }

  function norm(s) {
    var t = SLK.compare && typeof SLK.compare.normalize === "function" ? SLK.compare.normalize(s, "") : squash(s).toLowerCase();
    return t.replace(PUNCT, "");
  }

  // one written order -> {text, end, tiles}
  function cut(text) {
    var s = squash(text), m = END.exec(s), end = "";
    if (m) { end = m[1]; s = s.slice(0, m.index); }
    var tiles = (/\s\/\s/.test(s) ? s.split(/\s+\/\s+/) : s.split(" "))
      .map(function (x) { return squash(x.replace(/^\/+|\/+$/g, "")); }).filter(Boolean);
    // as it is read: the " / " that keep words together are not shown
    return { text: squash(String(text).replace(/\s+\/\s+/g, " ")), end: end, tiles: tiles };
  }

  // the words of a list of tiles, compared form: ["hier", "je", "joue"]
  C.words = function (tiles) {
    return tiles.join(" ").split(" ").map(norm).filter(Boolean);
  };
  C.key = function (tiles) { return C.words(tiles).join(" "); };

  function sameWords(a, b) {
    return C.words(a).sort().join(" ") === C.words(b).sort().join(" ");
  }

  // a capital at the start of a French/English sentence, unless it is "I" or a word with other capitals (ONU)
  function lowerFirst(tile) {
    var w = tile.split(" ")[0], c = tile.charAt(0);
    if (c === c.toLowerCase() || c.toLowerCase() === c.toUpperCase()) return null;
    if (w === "I" || /^I['’]/.test(w) || /[A-ZÀ-Þ]/.test(w.slice(1))) return null;
    return c.toLowerCase() + tile.slice(1);
  }

  // an entry -> {line} or {problem}
  C.parse = function (entry, n, hideCapital) {
    var orders = String(entry).split("|").map(squash).filter(Boolean).map(cut);
    if (!orders.length) return { problem: "sentence " + n + " is empty" };
    var first = orders[0];
    if (first.tiles.length < 3) return { problem: "sentence " + n + " has fewer than 3 words to put in order" };
    if (first.tiles.length > 12) return { problem: "sentence " + n + " has more than 12 tiles: shorten it, or keep words together with \" / \"" };
    for (var i = 1; i < orders.length; i++) {
      if (!sameWords(orders[i].tiles, first.tiles)) {
        return { problem: "sentence " + n + ": the order after | («" + orders[i].text + "») does not use the same words" };
      }
    }
    var dir = ARABIC.test(first.text) ? "rtl" : "ltr";
    var tiles = first.tiles.slice(), cap = false;
    if (dir === "ltr" && hideCapital !== false) {
      var low = lowerFirst(tiles[0]);
      if (low !== null) { tiles[0] = low; cap = true; }
    }
    return { line: {
      sentence: first.text, also: orders.slice(1).map(function (o) { return o.text; }),
      tiles: tiles, keys: orders.map(function (o) { return C.key(o.tiles); }), end: first.end, dir: dir, cap: cap
    } };
  };

  C.sample = function (item, rng) {
    var list = Array.isArray(item.sentences) ? item.sentences : [], ok = [], problems = [];
    list.forEach(function (s, i) {
      if (typeof s !== "string") return;
      var p = C.parse(s, i + 1, item.hide_capital);
      if (p.problem) { problems.push(p.problem); return; }
      // mix the tiles: never in a right order (some tries, then give up)
      var idx = p.line.tiles.map(function (_, k) { return k; }), mixed = null;
      for (var t = 0; t < 30 && !mixed; t++) {
        var o = rng.shuffle(idx), k = C.key(o.map(function (j) { return p.line.tiles[j]; }));
        if (p.line.keys.indexOf(k) < 0) mixed = o;
      }
      if (!mixed) { problems.push("sentence " + (i + 1) + ": every order of its words is right; use another sentence"); return; }
      ok.push({ sentence: p.line.sentence, also: p.line.also, tiles: mixed.map(function (j) { return p.line.tiles[j]; }),
        end: p.line.end, dir: p.line.dir, cap: p.line.cap });
    });
    var n = typeof item.show === "number" && item.show >= 1 ? Math.min(Math.floor(item.show), ok.length) : Math.min(1, ok.length);
    var v = {};
    Object.keys(item).forEach(function (k) { v[k] = item[k]; });
    v.lines = rng.sample(ok, n);
    v.drawn = true;
    if (problems.length) v.problem = problems.join("; ");
    else if (!v.lines.length) v.problem = "there is no sentence to put in order";
    if (rng.seed !== undefined && rng.seed !== null) v.id = item.id + "#" + rng.seed;
    return v;
  };

  C.view = function (v) {
    return v && v.drawn ? v : C.sample(v || {}, SLK.rng(String((v && v.id) || "word_order")));
  };

  // is this order of tiles right? (compared with every right order of the line)
  C.right = function (line, tiles) {
    var k = C.key(tiles);
    return [line.sentence].concat(line.also || []).some(function (s) { return C.key(cut(s).tiles) === k; });
  };

  // the tile as shown at place `pos`: the first place takes the capital back
  C.atPlace = function (line, tile, pos) {
    return pos === 0 && line.cap ? tile.charAt(0).toUpperCase() + tile.slice(1) : tile;
  };

  var TEXT = {
    ar: {
      prompt: "أُرَتِّبُ الكَلِماتِ لِأُكَوِّنَ جُمْلَةً مُفيدَة.",
      paper: "أُرَتِّبُ الكَلِماتِ ثُمَّ أَكْتُبُ الجُمْلَةَ عَلى السَّطْر.",
      cap: "أَبْدَأُ الجُمْلَةَ بِحَرْفٍ كَبيرٍ وَأَخْتِمُها بِالعَلامَة.",
      how: "أَلْمِسُ الكَلِماتِ بِالتَّرْتيب. أَلْمِسُ كَلِمَةً في جُمْلَتي لِأُعيدَها.",
      mine: "جُمْلَتي",
      words: "الكَلِمات",
      right: "الجُمْلَةُ الصَّحيحَة:",
      broken: "⚠ يَحْتاجُ هذا السُّؤالُ إِلى تَصْحيح: جُمْلَةٌ قَصيرَةٌ جِدًّا أَوْ طَويلَةٌ جِدًّا أَوْ تَرْتيبٌ آخَرُ بِكَلِماتٍ أُخْرى."
    },
    fr: {
      prompt: "Je range les mots pour faire une phrase.",
      paper: "Je range les mots, puis j’écris la phrase sur la ligne.",
      cap: "Je n’oublie pas la majuscule et le point.",
      how: "Je touche les mots dans l’ordre. Je touche un mot de ma phrase pour le reprendre.",
      mine: "ma phrase",
      words: "les mots",
      right: "La bonne phrase :",
      broken: "⚠ Question à corriger : une phrase est trop courte ou trop longue, ou un autre ordre a d’autres mots."
    },
    en: {
      prompt: "I put the words in order to make a sentence.",
      paper: "I put the words in order, then write the sentence on the line.",
      cap: "I start with a capital letter and end with the full stop.",
      how: "I tap the words in order. I tap a word in my sentence to take it back.",
      mine: "my sentence",
      words: "the words",
      right: "The right sentence:",
      broken: "⚠ This question needs fixing: a sentence is too short or too long, or another order has other words."
    }
  };
  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
