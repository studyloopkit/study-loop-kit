/* truefalse — sample(item, rng) -> variant (contract §4). Pure, deterministic for a given rng.
 * The variant keeps the item's other fields and replaces "true" / "false" by "statements": the drawn sentences in the
 * order the child sees them, each {text, answer: true|false, fix?}. About half are true and half false (as far as
 * the lists allow; both kinds whenever `show` ≥ 2 and both exist), so guessing one answer for all never pays.
 * A text written twice is kept once (a text that is both "true" and "false" is kept as true). A true sentence that
 * is the correction ("fix") of a drawn false one is never drawn with it (it would give the answer away).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.truefalse = SLK.components.truefalse || {};

  // every usable sentence of an item: [{text, answer, fix?}], true ones first
  C.pool = function (item) {
    var out = [], seen = Object.create(null);
    (Array.isArray(item && item["true"]) ? item["true"] : []).forEach(function (s) {
      if (typeof s !== "string" || !s || seen[s]) return;
      seen[s] = true;
      out.push({ text: s, answer: true });
    });
    (Array.isArray(item && item["false"]) ? item["false"] : []).forEach(function (f) {
      var text = Array.isArray(f) ? f[0] : f, fix = Array.isArray(f) ? f[1] : undefined;
      if (typeof text !== "string" || !text || seen[text]) return;
      seen[text] = true;
      var st = { text: text, answer: false };
      if (typeof fix === "string" && fix) st.fix = fix;
      out.push(st);
    });
    return out;
  };

  // a sentence as compared for "the same words": spaces and the closing full stop do not count
  C.norm = function (t) {
    return String(t || "").replace(/[\s\u00a0]+/g, " ").replace(/^ | $/g, "").replace(/[.。؟?!]+$/, "").replace(/ $/, "");
  };

  C.sample = function (item, rng) {
    var pool = C.pool(item);
    var show = typeof item.show === "number" && item.show >= 1 ? Math.floor(item.show) : 4;
    var want = Math.min(show, pool.length);
    var yes = pool.filter(function (s) { return s.answer; }), no = pool.filter(function (s) { return !s.answer; });
    // about half of each kind (an odd one goes either way), so answering "false" to all never pays
    var k = Math.floor(want / 2) + (want % 2 ? rng.int(2) : 0);
    if (want >= 2 && yes.length && no.length) k = Math.max(1, Math.min(k, want - 1));
    k = Math.max(want - no.length, Math.min(k, yes.length));
    var ys = rng.sample(yes, k), ns = rng.sample(no, want - k);
    // a true sentence that is the correction of a drawn false one gives the answer away: swap it for another true
    // sentence (never drawn by the rng: the same seed draws the same sheet), or leave it out
    var fixes = Object.create(null);
    ns.forEach(function (s) { if (typeof s.fix === "string" && s.fix) fixes[C.norm(s.fix)] = true; });
    var clash = function (s) { return fixes[C.norm(s.text)] === true; };
    if (ys.some(clash)) {
      var spare = yes.filter(function (s) { return !clash(s) && !ys.some(function (y) { return y.text === s.text; }); });
      ys = ys.map(function (s) { return clash(s) ? spare.shift() : s; }).filter(function (s) { return !!s; });
    }
    var picked = rng.shuffle(ys.concat(ns));
    var v = {};
    Object.keys(item).forEach(function (k) { if (k !== "true" && k !== "false") v[k] = item[k]; });
    v.statements = picked.map(function (s) { return SLK.util.clone(s); });
    if (rng.seed !== undefined && rng.seed !== null) v.id = item.id + "#" + rng.seed;
    return v;
  };

  // Helpers shared by paper.js and play.js (same folder).
  // The sentences in the order the child sees them.
  C.list = function (v) {
    if (Array.isArray(v.statements)) {
      return v.statements.filter(function (s) { return s && typeof s.text === "string" && typeof s.answer === "boolean"; });
    }
    // no sample was made (the item itself): mix deterministically
    return SLK.rng(String(v.id || "truefalse")).shuffle(C.pool(v));
  };

  var TEXT = {
    ar: { prompt: "أَضَعُ العَلامَةَ ✗ في الخانَةِ المُناسِبَة.", yes: "صَحيح", no: "خَطَأ", sentence: "الجُمْلَة",
      how: "أُؤَشِّرُ ✗ تَحْتَ «صَحيح» أَوْ «خَطَأ» لِكُلِّ جُمْلَة.",
      rewrite: "ثُمَّ أَكْتُبُ كُلَّ جُمْلَةٍ خاطِئَةٍ صَحيحَةً عَلى السَّطْرِ الَّذي تَحْتَها.",
      tap: "أَقْرَأُ كُلَّ جُمْلَة، ثُمَّ أَخْتارُ: صَحيح أَوْ خَطَأ.",
      write: "أَكْتُبُ الجُمْلَةَ صَحيحَة", fixed: "الصَّواب:" },
    fr: { prompt: "Je coche vrai ou faux.", yes: "Vrai", no: "Faux", sentence: "Phrase",
      how: "Je coche (✗) « Vrai » ou « Faux » pour chaque phrase.",
      rewrite: "Puis je réécris juste chaque phrase fausse sur la ligne en dessous.",
      tap: "Je lis chaque phrase, puis je choisis : vrai ou faux.",
      write: "J’écris la phrase juste", fixed: "La phrase juste :" },
    en: { prompt: "I mark true or false.", yes: "True", no: "False", sentence: "Sentence",
      how: "I tick (✗) “True” or “False” for each sentence.",
      rewrite: "Then I write each false sentence correctly on the line below it.",
      tap: "I read each sentence, then choose: true or false.",
      write: "I write the true sentence", fixed: "The true sentence:" }
  };

  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
