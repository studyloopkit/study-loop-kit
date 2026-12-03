/* sequence — sample(item, rng) -> variant (contract §4). Pure, deterministic for a given rng.
 * The variant has the item's shape, with "steps" cut to the drawn steps (still in the right order), plus "order":
 * the same steps in the order the child sees them (never already in the right order). A text written twice is
 * kept once (two equal cards cannot be ordered).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.sequence = SLK.components.sequence || {};

  // the steps of an item or variant, in the right order, each text once
  C.steps = function (v) {
    var out = [];
    (Array.isArray(v && v.steps) ? v.steps : []).forEach(function (s) {
      if (typeof s === "string" && s !== "" && out.indexOf(s) < 0) out.push(s);
    });
    return out;
  };

  // a mixed order that is not the right order (when there are 2+ steps)
  function mix(list, rng) {
    var out = rng.shuffle(list);
    if (out.length > 1 && out.every(function (s, i) { return s === list[i]; })) out.push(out.shift());
    return out;
  }

  C.sample = function (item, rng) {
    var all = C.steps(item);
    var show = typeof item.show === "number" && item.show >= 1 ? Math.floor(item.show) : 5;
    var want = Math.min(show, all.length);
    // draw `want` positions, keep them in the right order
    var idx = rng.sample(all.map(function (_, i) { return i; }), want).sort(function (a, b) { return a - b; });
    var steps = idx.map(function (i) { return all[i]; });
    var v = {};
    Object.keys(item).forEach(function (k) { if (k !== "steps") v[k] = item[k]; });
    v.steps = steps;
    v.order = mix(steps, rng);
    if (rng.seed !== undefined && rng.seed !== null) v.id = item.id + "#" + rng.seed;
    return v;
  };

  // Helpers shared by paper.js and play.js (same folder).
  // The cards in the order the child sees them.
  C.cards = function (v) {
    var steps = C.steps(v);
    if (Array.isArray(v.order) && v.order.length === steps.length &&
        v.order.every(function (s) { return steps.indexOf(s) >= 0; })) return v.order.slice();
    // no sample was made (the item itself): mix deterministically
    return mix(steps, SLK.rng(String(v.id || "sequence")));
  };

  // The place (0-based) of a card in the right order.
  C.rank = function (v, card) { return C.steps(v).indexOf(card); };

  var TEXT = {
    ar: { prompt: "أُرَتِّبُ ما يَلي.", first: "الأَوَّل", last: "الأَخير", old: "الأَقْدَم", new_: "الأَحْدَث",
      letters: ["أ", "ب", "ج", "د", "هـ", "و", "ز", "ح"],
      how: "أَكْتُبُ في كُلِّ مُرَبَّعٍ رُتْبَتَه: 1 = {first} … {n} = {last}.",
      howLine: "أَكْتُبُ حَرْفَ كُلِّ بِطاقَةٍ في مَكانِها عَلى خَطِّ الزَّمَن.",
      tap: "أَلْمِسُ البِطاقاتِ بِالتَّرْتيب: 1 = {first} … {n} = {last}.",
      back: "أَلْمِسُ بِطاقَةً في مَكانِها لِأُعيدَها." },
    fr: { prompt: "Je range dans l’ordre.", first: "premier", last: "dernier", old: "plus ancien", new_: "plus récent",
      letters: ["A", "B", "C", "D", "E", "F", "G", "H"],
      how: "J’écris dans chaque case son rang : 1 = {first} … {n} = {last}.",
      howLine: "J’écris la lettre de chaque étiquette à sa place sur la ligne du temps.",
      tap: "Je touche les étiquettes dans l’ordre : 1 = {first} … {n} = {last}.",
      back: "Je touche une étiquette placée pour la reprendre." },
    en: { prompt: "I put these in order.", first: "first", last: "last", old: "oldest", new_: "newest",
      letters: ["A", "B", "C", "D", "E", "F", "G", "H"],
      how: "I write each card's place in its box: 1 = {first} … {n} = {last}.",
      howLine: "I write each card's letter in its place on the time line.",
      tap: "I tap the cards in order: 1 = {first} … {n} = {last}.",
      back: "I tap a placed card to take it back." }
  };

  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };

  // [first end, last end]: the lesson's words, else first/last (oldest/newest on a time line)
  C.ends = function (v, ctx) {
    if (Array.isArray(v.ends) && v.ends.length === 2 && typeof v.ends[0] === "string" && typeof v.ends[1] === "string" &&
        v.ends[0] && v.ends[1]) return { lesson: true, first: v.ends[0], last: v.ends[1] };
    var tx = C.text(ctx);
    return v.timeline ? { lesson: false, first: tx.old, last: tx.new_ } : { lesson: false, first: tx.first, last: tx.last };
  };

  C.fill = function (s, vars) {
    return String(s).replace(/\{(\w+)\}/g, function (m, k) { return vars[k] !== undefined ? String(vars[k]) : m; });
  };

  C.letter = function (i, ctx) {
    var L = C.text(ctx).letters;
    return i < L.length ? L[i] : String(i + 1);
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
