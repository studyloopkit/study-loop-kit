/* read_aloud — sample(item, rng) -> variant (contract §4). Pure.
 * The text is shown as written (escaped, the lesson's digits); it is only split for display: paragraphs on "\n",
 * pieces on spaces. A piece counts as a word when it holds a letter or a digit (a lone dash or pause mark does not).
 * The variant is the item plus drawn: true and words (the count). problem: a text under 30 or over 150 words.
 * C.result({words, read, wrong, seconds, wpm}) -> {read, wrong, right, seconds, wpm, wcpm, accuracy, met}: the
 * numbers both views show. wcpm = words read right per minute, rounded; null under one second.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.read_aloud = SLK.components.read_aloud || {};

  var LETTER = /[A-Za-zÀ-ɏء-يٮ-ۓەۺ-ۿݐ-ݿ0-9٠-٩]/;

  // [[{space} | {word, n}]] per paragraph; n = the word's index in the whole text (only pieces that are words)
  C.paragraphs = function (v) {
    var n = 0;
    return String(v.text || "").split("\n").map(function (para) {
      var out = [];
      para.split(/(\s+)/).forEach(function (p) {
        if (p === "") return;
        if (/^\s+$/.test(p)) out.push({ space: p });
        else if (LETTER.test(p)) out.push({ word: p, n: n++ });
        else out.push({ word: p, n: -1 });
      });
      return out;
    });
  };

  C.MIN_WORDS = 30;   // a shorter text is over in seconds: no fair words-per-minute
  C.MIN_SECONDS = 10;
  C.HOLD_MS = 800;    // the adult's press and hold before a result is saved // a run stopped sooner is a slip of the finger, not a reading

  C.count = function (v) {
    var n = 0;
    C.paragraphs(v).forEach(function (p) { p.forEach(function (w) { if (w.n >= 0) n++; }); });
    return n;
  };

  C.sample = function (item, rng) {
    var v = {};
    Object.keys(item).forEach(function (k) { v[k] = item[k]; });
    v.drawn = true;
    v.words = C.count(v);
    if (v.words < C.MIN_WORDS) v.problem = "the text has " + v.words + " words: write " + C.MIN_WORDS + "-150 words, enough for a timed reading";
    else if (v.words > 150) v.problem = "the text has " + v.words + " words: keep it to 150 words or fewer (cut it into two items)";
    if (!v.problem && v.questions !== undefined) {
      var qs = C.questions(v);
      if (qs.length > C.MAX_QUESTIONS) v.problem = "give " + C.MAX_QUESTIONS + " oral questions at most (" + qs.length + " given)";
      else if (qs.some(function (q) { return q.q.length > 160; })) v.problem = "write each oral question in 160 characters or fewer";
    }
    if (rng && rng.seed !== undefined && rng.seed !== null) v.id = item.id + "#" + rng.seed;
    return v;
  };

  // the oral questions the adult asks after the reading: [{q, a}] in the order written ([] without any)
  C.MAX_QUESTIONS = 5;
  C.questions = function (v) {
    var o = v && v.questions, out = [];
    if (!o || typeof o !== "object" || Array.isArray(o)) return out;
    Object.keys(o).forEach(function (k) {
      if (typeof o[k] === "string" && k.trim() && o[k].trim()) out.push({ q: k, a: o[k] });
    });
    return out;
  };

  C.view = function (v) { return v && v.drawn ? v : C.sample(v || {}, null); };

  C.result = function (o) {
    var words = Math.max(0, o.words | 0), read = Math.max(0, Math.min(words, o.read | 0));
    var wrong = Math.max(0, Math.min(read, o.wrong | 0)), right = read - wrong, secs = Math.max(0, Number(o.seconds) || 0);
    var wcpm = secs >= 1 ? Math.round(right * 60 / secs) : null;
    return {
      read: read, wrong: wrong, right: right, seconds: Math.floor(secs), wcpm: wcpm,
      wpm: secs >= 1 ? Math.round(read * 60 / secs) : null,
      accuracy: read ? right / read : 0,
      met: typeof o.goal === "number" && o.goal > 0 && wcpm !== null ? wcpm >= o.goal : null
    };
  };

  // m:ss in the lesson's digits
  C.clock = function (secs, ctx) {
    var s = Math.max(0, Math.floor(secs)), m = Math.floor(s / 60), r = s % 60;
    return SLK.kit.digits(m + ":" + (r < 10 ? "0" : "") + r, ctx);
  };

  var TEXT = {
    ar: {
      prompt: "أَقْرَأُ النَّصَّ بِصَوْتٍ مُرْتَفِع.",
      oral: "أَسْئِلَةٌ شَفَهِيَّة (يَطْرَحُها الكَبير)", expected: "الجَوابُ المُنْتَظَر:",
      oralHow: "لِلْكَبير: اِطْرَحِ السُّؤالَ بِصَوْتٍ مُرْتَفِع، ثُمَّ اُحْكُمْ عَلى الجَواب.", qRight: "صَحيح ✓", qNot: "لَيْسَ بَعْد",
      reading: "القِراءَة", oralDone: "انْتَهَتِ الأَسْئِلَةُ الشَّفَهِيَّة.",
      adult: "لِلْكَبير: اِلْمِسْ «اِبْدَأْ» حينَ تَبْدَأُ القِراءَة، ثُمَّ اِلْمِسْ كُلَّ كَلِمَةٍ قُرِئَتْ خَطَأً، ثُمَّ «تَوَقَّفْ».",
      start: "اِبْدَأْ", stop: "تَوَقَّفْ",
      modeWrong: "✗ كَلِمَةٌ خاطِئَة", modeEnd: "⏹ آخِرُ كَلِمَةٍ قُرِئَت",
      endHelp: "إِذا لَمْ يُقْرَأِ النَّصُّ كُلُّه: اِخْتَرْ «آخِرُ كَلِمَةٍ قُرِئَت» ثُمَّ اِلْمِسْ تِلْكَ الكَلِمَة.",
      time: "الوَقْت", read: "الكَلِماتُ المَقْروءَة", wrong: "الأَخْطاء", wcpm: "كَلِماتٌ صَحيحَةٌ في الدَّقيقَة",
      goal: "الهَدَف: {n} كَلِمَةً في الدَّقيقَة", save: "لِلْكَبير: اِضْغَطْ مُطَوَّلًا لِحِفْظِ النَّتيجَة",
      short: "القِراءَةُ أَقْصَرُ مِنْ {n} ثَوانٍ فَلا تُحْسَب: اِلْمِسْ «اِبْدَأْ» مِنْ جَديدٍ حينَ تَبْدَأُ القِراءَة.",
      met: "أَحْسَنْتُ: بَلَغْتُ الهَدَف!", notYet: "أَقْرَأُ مَرَّةً أُخْرى قَريبًا لِأَبْلُغَ الهَدَف.",
      seconds: "ثانِيَة", formula: "(الكَلِماتُ المَقْروءَةُ − الأَخْطاء) × 60 ÷ الثَّواني",
      paperHow: { m: "لِلْكَبير: يَقْرَأُ التِّلْميذُ النَّصَّ بِصَوْتٍ مُرْتَفِع؛ قِسِ الوَقْتَ وَضَعْ خَطًّا تَحْتَ كُلِّ كَلِمَةٍ قُرِئَتْ خَطَأً.",
        f: "لِلْكَبير: تَقْرَأُ التِّلْميذَةُ النَّصَّ بِصَوْتٍ مُرْتَفِع؛ قِسِ الوَقْتَ وَضَعْ خَطًّا تَحْتَ كُلِّ كَلِمَةٍ قُرِئَتْ خَطَأً.",
        n: "لِلْكَبير: يَقْرَأُ التِّلْميذ(ة) النَّصَّ بِصَوْتٍ مُرْتَفِع؛ قِسِ الوَقْتَ وَضَعْ خَطًّا تَحْتَ كُلِّ كَلِمَةٍ قُرِئَتْ خَطَأً." },
      words: "عَدَدُ كَلِماتِ النَّصّ: {n}",
      broken: "⚠ يَحْتاجُ هذا السُّؤالُ إِلى تَصْحيحٍ قَبْلَ اسْتِعْمالِه."
    },
    fr: {
      prompt: "Je lis le texte à voix haute.",
      oral: "Questions orales (l’adulte les pose)", expected: "Réponse attendue :",
      oralHow: "Pour l’adulte : posez la question à voix haute, puis jugez la réponse.", qRight: "Juste ✓", qNot: "Pas encore",
      reading: "La lecture", oralDone: "Les questions orales sont finies.",
      adult: "Pour l’adulte : touchez « Départ » quand la lecture commence, touchez chaque mot mal lu, puis « Stop ».",
      start: "Départ", stop: "Stop",
      modeWrong: "✗ Mot mal lu", modeEnd: "⏹ Dernier mot lu",
      endHelp: "Si tout le texte n’a pas été lu : choisissez « Dernier mot lu », puis touchez ce mot.",
      time: "Temps", read: "Mots lus", wrong: "Erreurs", wcpm: "Mots justes par minute",
      goal: "Objectif : {n} mots par minute", save: "Pour l’adulte : appuyez longuement pour enregistrer",
      short: "Lecture de moins de {n} secondes, non comptée : touchez « Départ » quand la lecture commence.",
      met: "Bravo : j’ai atteint l’objectif !", notYet: "Je relirai bientôt pour atteindre l’objectif.",
      seconds: "secondes", formula: "(mots lus − erreurs) × 60 ÷ secondes",
      paperHow: { m: "Pour l’adulte : l’élève lit le texte à voix haute ; mesurez le temps et soulignez chaque mot mal lu." },
      words: "Nombre de mots du texte : {n}",
      broken: "⚠ Cette question est à corriger avant usage."
    },
    en: {
      prompt: "I read the text aloud.",
      oral: "Oral questions (the adult asks)", expected: "Expected answer:",
      oralHow: "For the adult: ask the question aloud, then judge the answer.", qRight: "Right ✓", qNot: "Not yet",
      reading: "The reading", oralDone: "The oral questions are done.",
      adult: "For the adult: tap “Start” when the reading begins, tap each word read wrong, then “Stop”.",
      start: "Start", stop: "Stop",
      modeWrong: "✗ Word read wrong", modeEnd: "⏹ Last word read",
      endHelp: "If the whole text was not read: choose “Last word read”, then tap that word.",
      time: "Time", read: "Words read", wrong: "Mistakes", wcpm: "Right words per minute",
      goal: "Goal: {n} words per minute", save: "For the adult: press and hold to save",
      short: "Under {n} seconds, not counted: tap “Start” when the reading begins.",
      met: "Well done: I reached the goal!", notYet: "I will read it again soon to reach the goal.",
      seconds: "seconds", formula: "(words read − mistakes) × 60 ÷ seconds",
      paperHow: { m: "For the adult: the pupil reads the text aloud; time it and underline each word read wrong." },
      words: "Words in the text: {n}",
      broken: "⚠ This question needs fixing before use."
    }
  };
  // the adult's line for the sheet, with the child's gender when the app knows it (m / f), else التِّلْميذ(ة)
  C.paperHow = function (ctx) {
    var h = C.text(ctx).paperHow, g = ctx && (ctx.g === "m" || ctx.g === "f") ? ctx.g : "n";
    return h[g] || h.n || h.m;
  };

  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
