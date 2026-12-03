/* match — sample(item, rng) -> variant (contract §4). Pure, deterministic for a given rng.
 * The variant has the item's shape, with "pairs" cut to the drawn pairs in the order of the first column, plus
 * "second": the second column, mixed so that no partner sits on its own row (when there are 2+ pairs).
 * Two drawn pairs never share a text, so every link has one right answer; when texts repeat across pairs, any of
 * those pairs may be drawn (not always the first one written).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.match = SLK.components.match || {};

  // the usable pairs of an item or variant: [first, second] texts, no text used twice in a column
  C.pairs = function (v) {
    var out = [], a = [], b = [];
    (Array.isArray(v && v.pairs) ? v.pairs : []).forEach(function (p) {
      if (!Array.isArray(p) || typeof p[0] !== "string" || typeof p[1] !== "string" || !p[0] || !p[1]) return;
      if (a.indexOf(p[0]) >= 0 || b.indexOf(p[1]) >= 0) return;
      a.push(p[0]); b.push(p[1]);
      out.push([p[0], p[1]]);
    });
    return out;
  };

  function mixSecond(pairs, rng) {
    var right = pairs.map(function (p) { return p[1]; });
    var out = rng.shuffle(right), n = out.length;
    // no partner on its own row: swap each one that is with its neighbour (one pass is enough, texts are unique)
    if (n > 1) {
      for (var i = 0; i < n; i++) {
        if (out[i] === right[i]) { var j = (i + 1) % n, tmp = out[i]; out[i] = out[j]; out[j] = tmp; }
      }
    }
    return out;
  }

  // every well-formed pair once (an exact repeat dropped), texts may repeat across pairs
  function wellFormed(item) {
    var out = [], seen = Object.create(null);
    (Array.isArray(item && item.pairs) ? item.pairs : []).forEach(function (p) {
      if (!Array.isArray(p) || typeof p[0] !== "string" || typeof p[1] !== "string" || !p[0] || !p[1]) return;
      var key = JSON.stringify([p[0], p[1]]);
      if (seen[key]) return;
      seen[key] = true;
      out.push([p[0], p[1]]);
    });
    return out;
  }

  C.sample = function (item, rng) {
    var all = C.pairs(item), raw = wellFormed(item);
    var show = typeof item.show === "number" && item.show >= 1 ? Math.floor(item.show) : 4;
    var pairs;
    if (raw.length === all.length) {
      pairs = rng.sample(all, Math.min(show, all.length)); // drawn and mixed: the first column's order
    } else {
      // a text repeats (two monuments in one city): any of those pairs may be drawn, never two that share a text
      pairs = [];
      var a = [], b = [];
      rng.shuffle(raw).forEach(function (p) {
        if (pairs.length >= show || a.indexOf(p[0]) >= 0 || b.indexOf(p[1]) >= 0) return;
        a.push(p[0]); b.push(p[1]);
        pairs.push(p);
      });
      // an unlucky draw left fewer pairs than the first-come list gives: use that list
      if (pairs.length < Math.min(show, all.length)) pairs = rng.sample(all, Math.min(show, all.length));
    }
    var v = {};
    Object.keys(item).forEach(function (k) { if (k !== "pairs") v[k] = item[k]; });
    v.pairs = pairs;
    v.second = mixSecond(pairs, rng);
    if (rng.seed !== undefined && rng.seed !== null) v.id = item.id + "#" + rng.seed;
    return v;
  };

  // Helpers shared by paper.js and play.js (same folder).
  // {first: [texts], second: [texts], partner: [index in second for each first]}
  C.board = function (v) {
    var pairs = C.pairs(v), second = null;
    if (Array.isArray(v.second) && v.second.length === pairs.length &&
        pairs.every(function (p) { return v.second.indexOf(p[1]) >= 0; })) {
      second = v.second.slice();
    } else {
      // no sample was made (the item itself): mix both columns deterministically
      var r = SLK.rng(String(v.id || "match"));
      pairs = r.shuffle(pairs);
      second = mixSecond(pairs, r);
    }
    return {
      first: pairs.map(function (p) { return p[0]; }),
      second: second,
      partner: pairs.map(function (p) { return second.indexOf(p[1]); })
    };
  };

  var TEXT = {
    ar: { prompt: "أَرْبِطُ بِسَهْمٍ كُلَّ عُنْصُرٍ بِما يُناسِبُه.", how: "أَرْسُمُ خَطًّا مِنْ كُلِّ نُقْطَةٍ إِلى النُّقْطَةِ المُناسِبَة.",
      tap: "أَلْمِسُ نَصًّا، ثُمَّ أَلْمِسُ ما يُناسِبُهُ في العَمودِ الآخَر.", undo: "أَلْمِسُ نَصًّا مَرْبوطًا لِأَفُكَّه.",
      letters: ["أ", "ب", "ج", "د", "هـ", "و", "ز", "ح"] },
    fr: { prompt: "Je relie chaque élément à ce qui va avec.", how: "Je trace un trait de chaque point au bon point.",
      tap: "Je touche un texte, puis ce qui va avec dans l’autre colonne.", undo: "Je touche un texte relié pour le détacher.",
      letters: ["a", "b", "c", "d", "e", "f", "g", "h"] },
    en: { prompt: "I match each one with its partner.", how: "I draw a line from each dot to the right dot.",
      tap: "I tap a text, then its partner in the other column.", undo: "I tap a linked text to undo it.",
      letters: ["a", "b", "c", "d", "e", "f", "g", "h"] }
  };

  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };

  C.letter = function (i, ctx) {
    var L = C.text(ctx).letters;
    return i < L.length ? L[i] : String(i + 1);
  };

  C.heads = function (v) {
    return Array.isArray(v.columns) && v.columns.length === 2 && typeof v.columns[0] === "string" &&
      typeof v.columns[1] === "string" ? v.columns : null;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
