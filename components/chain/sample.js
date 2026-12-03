/* chain — sample(item, rng) -> variant (contract §4). Pure, deterministic for a given rng.
 * A chain is scored by its links, not by places: a link "a → b" is right when b comes right after a in the item's
 * steps. That is what makes it different from sequence (dates and routines, scored by place).
 * The variant has the item's fields, with:
 *   steps  the run of `show` consecutive steps drawn from the chain (all of them when the chain is short enough)
 *   cards  the cards to place, shuffled: the run's steps (without the first one when `first` is true) plus the
 *          `extra` wrong cards (an extra card equal to a step is dropped)
 *   drawn  true. problem: two steps that are the same once vowel marks, case and punctuation are ignored.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.chain = SLK.components.chain || {};

  function norm(s) {
    if (SLK.compare && typeof SLK.compare.normalize === "function") return SLK.compare.normalize(String(s), "");
    return String(s).replace(/\s+/g, " ").trim().toLowerCase();
  }
  C.norm = norm;

  C.sample = function (item, rng) {
    var all = (Array.isArray(item.steps) ? item.steps : []).filter(function (s) { return typeof s === "string" && s !== ""; });
    var show = typeof item.show === "number" && item.show >= 2 ? Math.floor(item.show) : 6;
    var n = Math.min(show, all.length), start = all.length > n ? rng.int(all.length - n + 1) : 0;
    var steps = all.slice(start, start + n);
    var first = item.first !== false;

    var seen = Object.create(null), problem = "";
    all.forEach(function (s) {
      var k = norm(s);
      if (seen[k] && !problem) problem = "two steps are the same (\"" + s + "\"): each step must appear once";
      seen[k] = true;
    });
    var cards = steps.slice(first ? 1 : 0), have = Object.create(null);
    cards.forEach(function (s) { have[norm(s)] = true; });
    (Array.isArray(item.extra) ? item.extra : []).forEach(function (w) {
      if (typeof w !== "string" || !w.trim() || seen[norm(w)] || have[norm(w)]) return;
      have[norm(w)] = true;
      cards.push(w.trim());
    });

    var v = {};
    Object.keys(item).forEach(function (k) { v[k] = item[k]; });
    v.steps = steps;
    v.cards = rng.shuffle(cards);
    v.drawn = true;
    if (all.length < 3) problem = problem || "a chain needs at least 3 steps";
    if (problem) v.problem = problem;
    if (rng.seed !== undefined && rng.seed !== null) v.id = item.id + "#" + rng.seed;
    return v;
  };

  C.view = function (v) {
    return v && v.drawn ? v : C.sample(v || {}, SLK.rng(String((v && v.id) || "chain")));
  };

  // the links to find: n - 1 for n steps
  C.links = function (v) { return Math.max(1, v.steps.length - 1); };

  // is "a → b" a link of the chain? (texts, compared as written: the cards are the item's own texts)
  C.isLink = function (v, a, b) {
    var i = v.steps.indexOf(a);
    return i >= 0 && i + 1 < v.steps.length && v.steps[i + 1] === b;
  };

  // letters for the cards on paper: أ ب ج د… in Arabic, A B C… otherwise
  var AR = ["أ", "ب", "ج", "د", "هـ", "و", "ز", "ح", "ط", "ي", "ك", "ل", "م"];
  C.letter = function (i, ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return l === "ar" ? (AR[i] || String(i + 1)) : String.fromCharCode(65 + i);
  };

  var TEXT = {
    ar: {
      prompt: "أُكَوِّنُ السِّلْسِلَة.",
      how: "أَكْتُبُ في كُلِّ إِطارٍ حَرْفَ البِطاقَةِ الَّتي تَأْتي بَعْدَ السَّهْم.",
      tap: "أَلْمِسُ بِطاقَةً فَتَذْهَبُ إِلى الإِطارِ المُلَوَّن. أَلْمِسُ إِطارًا مَمْلوءًا لِأُعيدَ بِطاقَتَه.",
      cards: "البِطاقات:",
      box: "الإِطار {n}",
      start: "البِداية",
      broken: "⚠ يَحْتاجُ هذا السُّؤالُ إِلى تَصْحيحٍ قَبْلَ اسْتِعْمالِه."
    },
    fr: {
      prompt: "Je construis la chaîne.",
      how: "J’écris dans chaque case la lettre de l’étiquette qui vient après la flèche.",
      tap: "Je touche une étiquette : elle va dans la case en couleur. Je touche une case remplie pour reprendre son étiquette.",
      cards: "Les étiquettes :",
      box: "case {n}",
      start: "Départ",
      broken: "⚠ Cette question est à corriger avant usage."
    },
    en: {
      prompt: "I build the chain.",
      how: "I write in each box the letter of the card that comes after the arrow.",
      tap: "I tap a card: it goes into the coloured box. I tap a filled box to take its card back.",
      cards: "Cards:",
      box: "box {n}",
      start: "Start",
      broken: "⚠ This question needs fixing before use."
    }
  };
  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
