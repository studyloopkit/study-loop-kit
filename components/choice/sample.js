/* choice — sample(item, rng) -> variant (contract §4). Pure, deterministic for a given rng.
 * The variant has the item's fields, with "options" cut to the drawn ones, as objects {text, image?, alt?, right},
 * in the order the child sees them, "answer" = the right texts (a list), "multi" (several right) and "drawn": true.
 * Every right option is always drawn; wrong ones fill up to `show` (at least one). shuffle: false keeps the
 * written order. Options are told apart by their exact text (كَتَبَ and كُتِبَ are two options); the answer finds
 * its option exactly, or forgiving vowel marks and hamza forms when that leaves only one option.
 * A broken item (an answer that is not one of the options or fits several, no wrong option) gets "problem": the
 * paper and play views then throw, so the shells skip it and say so, instead of showing a question with no answer.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.choice = SLK.components.choice || {};

  // the form used to compare an answer with the options (compare.js when loaded: tashkeel, hamza, case…)
  function norm(s) {
    if (SLK.compare && typeof SLK.compare.normalize === "function") return SLK.compare.normalize(s, "");
    return String(s).replace(/\s+/g, " ").trim().toLowerCase();
  }

  function option(o) {
    if (typeof o === "string") return o.trim() ? { text: o } : null;
    if (!o || typeof o !== "object" || typeof o.text !== "string" || !o.text.trim()) return null;
    var out = { text: o.text };
    if (typeof o.image === "string" && o.image) out.image = o.image;
    if (typeof o.alt === "string" && o.alt) out.alt = o.alt;
    return out;
  }

  // the written form: only spaces are forgiven. Options that differ by a vowel mark, a hamza, ى/ي, ة/ه, a capital
  // or an accent are different options (كَتَبَ / كُتِبَ, على / علي, a / à, Paris / paris).
  function same(s) { return String(s).replace(/\s+/g, " ").trim(); }

  // the option the answer names: its exact text first; else the one option equal to it once vowel marks, hamza
  // forms and capitals are forgiven (-1: none; -2: several, so the answer must be copied exactly)
  function find(options, text) {
    var i, s = same(text), n = norm(text), hit = -1;
    for (i = 0; i < options.length; i++) if (same(options[i].text) === s) return i;
    for (i = 0; i < options.length; i++) {
      if (!n || norm(options[i].text) !== n) continue;
      if (hit >= 0) return -2;
      hit = i;
    }
    return hit;
  }

  // {options (no duplicates), right: [index], missing: [answer texts not found], unclear: [answer texts that
  // match several options]}
  C.read = function (item) {
    var options = [], seen = Object.create(null);
    (Array.isArray(item.options) ? item.options : []).forEach(function (o) {
      var x = option(o);
      if (!x) return;
      var k = same(x.text);
      if (seen[k]) return;
      seen[k] = true;
      options.push(x);
    });
    var answers = Array.isArray(item.answer) ? item.answer : [item.answer];
    var right = [], missing = [], unclear = [];
    answers.forEach(function (a) {
      if (typeof a !== "string" || !a.trim()) return;
      var i = find(options, a);
      if (i === -2) unclear.push(a);
      else if (i < 0) missing.push(a);
      else if (right.indexOf(i) < 0) right.push(i);
    });
    return { options: options, right: right, missing: missing, unclear: unclear };
  };

  C.sample = function (item, rng) {
    var r = C.read(item), problem = null;
    var wrong = [];
    r.options.forEach(function (_, i) { if (r.right.indexOf(i) < 0) wrong.push(i); });
    if (r.missing.length) problem = "the answer \"" + r.missing.join("\", \"") + "\" is not one of the options";
    else if (r.unclear.length) problem = "the answer \"" + r.unclear.join("\", \"") + "\" fits several options: copy it exactly, with its vowel marks";
    else if (!r.right.length) problem = "the item has no answer";
    else if (!wrong.length) problem = "every option is right: add at least one wrong option";

    var show = typeof item.show === "number" && item.show >= 2 ? Math.floor(item.show) : 4;
    var nWrong = Math.min(wrong.length, Math.max(1, show - r.right.length));
    var drawn = r.right.concat(rng.sample(wrong, nWrong));
    if (item.shuffle === false) drawn.sort(function (a, b) { return a - b; });
    else drawn = rng.shuffle(drawn);

    var v = {};
    Object.keys(item).forEach(function (k) { if (k !== "options" && k !== "answer") v[k] = item[k]; });
    v.options = drawn.map(function (i) {
      var o = SLK.util && SLK.util.clone ? SLK.util.clone(r.options[i]) : JSON.parse(JSON.stringify(r.options[i]));
      o.right = r.right.indexOf(i) >= 0;
      return o;
    });
    v.answer = r.right.map(function (i) { return r.options[i].text; });
    v.multi = r.right.length > 1;
    v.drawn = true;
    if (problem) v.problem = problem;
    if (rng.seed !== undefined && rng.seed !== null) v.id = item.id + "#" + rng.seed;
    return v;
  };

  // The drawn variant; an item that was not sampled is drawn with its own id as the seed (never in written order,
  // so the place of the right option is not given away). A broken item still prints (its key says what is wrong);
  // play.mount refuses it, so nothing is recorded for a question that has no right option.
  C.view = function (v) {
    return v && v.drawn ? v : C.sample(v || {}, SLK.rng(String((v && v.id) || "choice")));
  };

  // A picture's address, only through the shell (ctx.assetUrl); without it the option shows its text only.
  C.imageUrl = function (o, ctx) {
    if (!o || !o.image || !ctx || typeof ctx.assetUrl !== "function") return null;
    try {
      var u = ctx.assetUrl(o.image);
      return typeof u === "string" && u ? u : null;
    } catch (e) { return null; }
  };

  // Short options sit side by side; long ones, one per line.
  C.short = function (v) {
    return v.options.every(function (o) { return Array.from(o.text).length <= 18; });
  };

  var TEXT = {
    ar: {
      paper1: "أَضَعُ العَلامَةَ ✗ في خانَةِ الجَوابِ الصَّحيح.",
      paperN: "أَضَعُ العَلامَةَ ✗ في خانَةِ كُلِّ جَوابٍ صَحيح.",
      tap1: "أَلْمِسُ الجَوابَ الصَّحيح، ثُمَّ أَتَحَقَّق.",
      tapN: "أَلْمِسُ كُلَّ جَوابٍ صَحيح، ثُمَّ أَتَحَقَّق.",
      was: "الجَوابُ الصَّحيح",
      broken: "⚠ يَحْتاجُ هذا السُّؤالُ إِلى تَصْحيح: يَجِبُ أَنْ يَكونَ الجَوابُ أَحَدَ الاِقْتِراحات، وَأَنْ يَكونَ بَيْنَها اِقْتِراحٌ خاطِئٌ عَلى الأَقَلّ."
    },
    fr: {
      paper1: "Je coche (✗) la case de la bonne réponse.",
      paperN: "Je coche (✗) la case de chaque bonne réponse.",
      tap1: "Je touche la bonne réponse, puis je vérifie.",
      tapN: "Je touche chaque bonne réponse, puis je vérifie.",
      was: "la bonne réponse",
      broken: "⚠ Question à corriger : la réponse doit être une des propositions, et au moins une proposition doit être fausse."
    },
    en: {
      paper1: "I tick (✗) the box of the right answer.",
      paperN: "I tick (✗) the box of each right answer.",
      tap1: "I tap the right answer, then check.",
      tapN: "I tap each right answer, then check.",
      was: "the right answer",
      broken: "⚠ This question needs fixing: the answer must be one of the options, and at least one option must be wrong."
    }
  };
  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
