/* trace_write — sample(item, rng) -> variant (contract §4) and the drawing every view reuses. Pure.
 * The text is never changed (no normalising, no digit change inside it beyond the lesson's digits on screen): it is
 * cut into lines on "\n" only, so each line keeps its letters joined as the font joins them (Arabic is never split
 * into letters or spans inside a word). The variant: the item with its defaults, drawn: true, lines, checks (the
 * checklist, or the language's default four). Problems: more than 8 lines, a line over 60 letters, an empty text.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.trace_write = SLK.components.trace_write || {};

  C.MAX_LINES = 8;
  C.MAX_LETTERS = 60;
  var MARK = /[ؐ-ًؚ-ٰٟۖ-ۭ]/g;

  C.sample = function (item, rng) {
    var v = {};
    Object.keys(item).forEach(function (k) { v[k] = item[k]; });
    v.drawn = true;
    v.lines = String(v.text || "").split("\n").map(function (l) { return l.replace(/\s+$/, ""); }).filter(function (l) { return /\S/.test(l); });
    if (!v.lines.length) v.problem = "the text is empty";
    else if (v.lines.length > C.MAX_LINES) v.problem = "the text has " + v.lines.length + " lines: keep it to " + C.MAX_LINES + " (cut it into two items)";
    else {
      var long = v.lines.filter(function (l) { return Array.from(l.replace(MARK, "")).length > C.MAX_LETTERS; })[0];
      if (long !== undefined) v.problem = "a line has more than " + C.MAX_LETTERS + " letters: cut it with \\n (one short line to trace at a time)";
    }
    if (rng && rng.seed !== undefined && rng.seed !== null) v.id = item.id + "#" + rng.seed;
    return v;
  };
  C.view = function (v) { return v && v.drawn ? v : C.sample(v || {}, null); };
  C.checks = function (v, ctx) { return Array.isArray(v.checklist) && v.checklist.length ? v.checklist : C.text(ctx).checks; };

  // THE drawing (paper, the key, the slide's card): o.trace: hollow grey letters to write over; o.lines: writing
  // lines after each line (copies); o.reveal(i) -> 0..1 for the slide
  C.draw = function (v, ctx, o) {
    o = o || {};
    var K = SLK.kit, copies = typeof v.copies === "number" ? Math.max(1, Math.min(3, v.copies)) : 1, wl = "";
    for (var k = 0; k < copies; k++) wl += "<span class=\"tw-wl\"></span>";
    return "<div class=\"tw-lines\" dir=\"auto\">" + v.lines.map(function (l, i) {
      var r = typeof o.reveal === "function" ? o.reveal(i) : 1;
      return "<div class=\"tw-row\"" + (r < 1 ? " style=\"opacity:" + (Math.round(Math.max(0, r) * 1000) / 1000) + "\"" : "") + ">" +
        "<p class=\"tw-model" + (o.trace ? " tw-trace" : "") + "\" dir=\"auto\">" + K.show(l, ctx) + "</p>" + (o.lines ? wl : "") + "</div>";
    }).join("") + "</div>";
  };
  C.checklist = function (v, ctx) {
    var K = SLK.kit;
    return "<ul class=\"tw-checks\">" + C.checks(v, ctx).map(function (c) {
      return "<li><i class=\"tw-box\" aria-hidden=\"true\"></i><span dir=\"auto\">" + K.show(c, ctx) + "</span></li>";
    }).join("") + "</ul>";
  };

  var TEXT = {
    ar: { prompt: "أَخُطُّ فَوْقَ الحُروفِ الرَّمادِيَّة، ثُمَّ أَكْتُبُ السَّطْرَ تَحْتَها.", check: "أَتَحَقَّقُ:",
      checks: ["خَطَطْتُ فَوْقَ كُلِّ الحُروف", "وَصَلْتُ الحُروفَ كَما في النَّموذَج", "كَتَبْتُ الحَرَكاتِ وَالشَّدَّةَ وَالتَّنْوين", "كَتَبْتُ عَلى السَّطْر"],
      key: "يُقارِنُ الكَبيرُ الكِتابَةَ بِالنَّموذَج: الحُروف، الوَصْل، الحَرَكات.", notebook: "أَكْتُبُ النَّصَّ في كُرّاسي، ثُمَّ أُعْطي الهاتِفَ لِلْكَبير.",
      ask: "لِلْكَبير: هَلِ الكِتابَةُ صَحيحَة، بِحُروفِها وَحَرَكاتِها؟", right: "صَحيح ✓", notyet: "لَيْسَ بَعْد",
      broken: "⚠ يَحْتاجُ هذا السُّؤالُ إِلى تَصْحيحٍ قَبْلَ اسْتِعْمالِه." },
    fr: { prompt: "Je repasse sur les lettres grises, puis j’écris la ligne en dessous.", check: "Je vérifie :",
      checks: ["J’ai repassé toutes les lettres", "J’ai bien attaché les lettres", "J’ai mis les accents et les points", "J’ai écrit sur la ligne"],
      key: "L’adulte compare avec le modèle : lettres, liaisons, accents.", notebook: "J’écris le texte dans mon cahier, puis je donne le téléphone à l’adulte.",
      ask: "Pour l’adulte : l’écriture est-elle juste, lettre par lettre ?", right: "Juste ✓", notyet: "Pas encore",
      broken: "⚠ Cette question est à corriger avant usage." },
    en: { prompt: "I trace over the grey letters, then I write the line below.", check: "I check:",
      checks: ["I traced every letter", "I joined the letters", "I wrote the capital letters and full stops", "I wrote on the line"],
      key: "The adult compares the writing with the model: letters, joins, punctuation.", notebook: "I write the text in my notebook, then I give the phone to the adult.",
      ask: "For the adult: is the writing right, letter by letter?", right: "Right ✓", notyet: "Not yet",
      broken: "⚠ This question needs fixing before use." }
  };
  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
