/* passage — sample(item, rng) -> variant (contract §4). Pure, deterministic for a given rng.
 * The variant keeps the item's fields and adds "qs": the sub-questions in order, one plain object each:
 *   {kind: "short", ask, answer}        a text (braces list other accepted answers), compared with SLK.compare
 *   {kind: "tf", ask, answer}           true / false
 *   {kind: "choice", ask, options, right}   options mixed by the rng; right = the first option of the lesson
 *   {kind: "find", ask, words}          words to underline in the text (only words that are really in it)
 * "questions" come first, in the lesson's order, then "find". A find whose words are not in the text is left out
 * (listed in "dropped", like a word to find that is not in the text), so the sheet, the key and the screen never
 * ask for something that cannot be done. When nothing is left to ask, the variant gets "problem": play refuses it
 * (the shell skips it and records nothing) and the app's loader check rejects the item, so the fix request lists it.
 * Helpers for paper.js and play.js: C.qs(v), C.paragraphs(text), C.targets(v, q), C.targetWords(v, q). Words match after
 * SLK.compare.normalize (no vowel marks, one hamza form…) and without the punctuation around them.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.passage = SLK.components.passage || {};

  // punctuation that may stick to a word (kept on screen, ignored when matching)
  var EDGE = /^[\s.,;:!?،؛؟«»"'“”‘’()[\]{}…\-–—_*\/]+|[\s.,;:!?،؛؟«»"'“”‘’()[\]{}…\-–—_*\/]+$/g;

  function norm(s) {
    var core = String(s).replace(EDGE, "");
    return SLK.compare ? SLK.compare.normalize(core) : core.toLowerCase();
  }

  // the text as paragraphs of words: [[{w: "shown word", k: "match key", i: index in the whole text}, …], …]
  C.paragraphs = function (text) {
    var n = 0;
    return String(text || "").split(/\n+/).map(function (p) {
      return p.split(/\s+/).filter(function (w) { return w !== ""; }).map(function (w) {
        return { w: w, k: norm(w), i: n++ };
      });
    }).filter(function (p) { return p.length; });
  };

  // a word of the text matches a word to find when equal, or with what may be glued in front of it:
  //   Arabic: و or ف, then ب ك or ل: «وَالمُدُن», «بِالجَزائِر», «وَبِالجِلْدِ» match «المُدُن», «الجَزائِر», «الجِلْد»;
  //           ل before ال drops the alif: «لِلإِنْسانِ» matches «الإِنْسان».
  //   French: an elided word: «l'école», «C'est», «qu'il» match «école», «est», «il».
  // Only for words of 3 letters or more.
  var ELISION = /^(l|d|j|m|t|s|n|c|qu|jusqu|lorsqu|puisqu|quoiqu|presqu)'$/;
  function same(textKey, key) {
    if (textKey === key) return true;
    if (key.length < 3) return false;
    var a = textKey.indexOf("'");
    if (a > 0 && textKey.slice(a + 1) === key && ELISION.test(textKey.slice(0, a + 1))) return true;
    var rest = "وف".indexOf(textKey.charAt(0)) >= 0 ? textKey.slice(1) : textKey;
    if (rest !== textKey && rest === key) return true;
    var c = rest.charAt(0);
    if ("بكل".indexOf(c) < 0) return false;
    if (rest.slice(1) === key) return true;
    return c === "ل" && key.slice(0, 2) === "ال" && rest.slice(1) === key.slice(1);
  }

  function flat(paras) {
    return paras.reduce(function (a, p) { return a.concat(p); }, []);
  }

  // indexes of every word of the text that belongs to one of the words (or groups of words) to find
  function indexes(words, list) {
    var hit = [], found = [], missing = [];
    (list || []).forEach(function (entry) {
      var keys = String(entry).split(/\s+/).map(function (w) { return norm(w); })
        .filter(function (k) { return k !== ""; });
      if (!keys.length) { missing.push(entry); return; }
      var any = false;
      for (var s = 0; s + keys.length <= words.length; s++) {
        var ok = true;
        for (var j = 0; j < keys.length && ok; j++) ok = same(words[s + j].k, keys[j]);
        if (!ok) continue;
        any = true;
        for (j = 0; j < keys.length; j++) if (hit.indexOf(s + j) < 0) hit.push(s + j);
      }
      (any ? found : missing).push(entry);
    });
    return { hit: hit.sort(function (a, b) { return a - b; }), found: found, missing: missing };
  }

  // the word indexes the child must underline for a "find" sub-question
  C.targets = function (v, q) {
    return indexes(flat(C.paragraphs(v.text)), q.words).hit;
  };

  // what the child must underline, as written in the text (words next to each other form one group, the
  // punctuation around them is left out): the key shows it, so the parent sees every place («C’est», «est»)
  C.targetWords = function (v, q) {
    var words = flat(C.paragraphs(v.text)), out = [], last = -2;
    C.targets(v, q).forEach(function (i) {
      var w = words[i].w.replace(EDGE, "") || words[i].w;
      if (i === last + 1 && out.length) out[out.length - 1] += " " + w; else out.push(w);
      last = i;
    });
    return out;
  };

  function build(item, rng) {
    var qs = [], dropped = [];
    var questions = item.questions && typeof item.questions === "object" && !Array.isArray(item.questions) ? item.questions : {};
    Object.keys(questions).forEach(function (ask) {
      var a = questions[ask];
      if (typeof a === "boolean") qs.push({ kind: "tf", ask: ask, answer: a });
      else if (typeof a === "number" && isFinite(a)) qs.push({ kind: "short", ask: ask, answer: String(a) });
      else if (typeof a === "string" && a.trim() !== "") qs.push({ kind: "short", ask: ask, answer: a });
      else if (Array.isArray(a)) {
        var opts = [];
        a.forEach(function (o) { if (typeof o === "string" && o !== "" && opts.indexOf(o) < 0) opts.push(o); });
        if (opts.length >= 2) qs.push({ kind: "choice", ask: ask, options: rng.shuffle(opts), right: opts[0] });
        else dropped.push(ask);
      } else dropped.push(ask);
    });
    var find = item.find && typeof item.find === "object" && !Array.isArray(item.find) ? item.find : {};
    var words = flat(C.paragraphs(item.text));
    Object.keys(find).forEach(function (ask) {
      var got = indexes(words, Array.isArray(find[ask]) ? find[ask] : []);
      if (got.found.length) {
        qs.push({ kind: "find", ask: ask, words: got.found });
        dropped = dropped.concat(got.missing);
      } else dropped.push(ask);
    });
    return { qs: qs, dropped: dropped };
  }

  C.sample = function (item, rng) {
    var v = {};
    Object.keys(item).forEach(function (k) { v[k] = item[k]; });
    var b = build(item, rng);
    v.qs = b.qs;
    if (b.dropped.length) v.dropped = b.dropped;
    if (!b.qs.length) {
      v.problem = "no question is left to ask: a choice needs 2 different options, and words to find must be in the text";
    }
    if (rng.seed !== undefined && rng.seed !== null) v.id = item.id + "#" + rng.seed;
    return v;
  };

  // the sub-questions of a variant (or of the item itself, when no sample was made: options mixed by its id)
  C.qs = function (v) {
    if (Array.isArray(v.qs)) return v.qs;
    return build(v, SLK.rng(String(v.id || "passage"))).qs;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
