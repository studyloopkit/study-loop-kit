/* order_write — draw.js: the shared drawing and words of "put in order, then write a paragraph", reused by paper.js,
 * play.js, slide.js and summary.js. Pure strings, no DOM; every lesson text through SLK.kit.show (escape + digits).
 *   C.text(ctx)            this component's own words, ar / fr / en, first person for the child
 *   C.events(v)            the events in the right order, each text once
 *   C.mix(list, rng)       a mixed order that is never the right one (2+ events)
 *   C.cards(v)             the events in the order the child sees them (variant.order, else mixed from the id)
 *   C.letter(i, ctx)       the letter of the i-th card on a time line sheet (أ ب ج… / A B C…)
 *   C.ordered(v, ctx)      the right order as a numbered list (the key, the summary)
 *   C.writeLines(n)        n ruled lines to write on
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.order_write = SLK.components.order_write || {};

  var TEXT = {
    ar: { prompt: "أُرَتِّبُ الأَحْداثَ.", old: "الأَقْدَم", new_: "الأَحْدَث", first: "الأَوَّل", last: "الأَخير",
      letters: ["أ", "ب", "ج", "د", "هـ", "و", "ز", "ح"],
      how: "أَكْتُبُ في كُلِّ مُرَبَّعٍ رُتْبَتَه: 1 = {first}.",
      howLine: "أَكْتُبُ حَرْفَ كُلِّ حَدَثٍ في مَكانِهِ عَلى خَطِّ الزَّمَن.",
      tap: "أَلْمِسُ الأَحْداثَ بِالتَّرْتيب: 1 = {first}.",
      back: "أَلْمِسُ حَدَثًا في مَكانِهِ لِأُعيدَه.",
      then: "ثُمَّ:", notebook: "أَكْتُبُ الفِقْرَةَ في كُرّاسي.", finished: "انْتَهَيْتُ",
      orderOk: "التَّرْتيبُ صَحيح ✓", orderBad: "التَّرْتيبُ الصَّحيح:",
      give: "أُعْطي الهاتِفَ لِلْكَبير لِيَحْكُم.", hold: "لِلْكَبير: اِضْغَطْ مُطَوَّلًا هُنا",
      ask: "لِلْكَبير: هَلِ الفِقْرَةُ صَحيحَة: الأَحْداثُ بِالتَّرْتيبِ في جُمَلٍ تامَّة؟",
      model: "فِقْرَةٌ نَموذَجِيَّة:", hint: "تُقْبَلُ الفِقْرَةُ إِذا ذَكَرَتِ الأَحْداثَ بِهذا التَّرْتيبِ في جُمَلٍ تامَّة.",
      right: "صَحيح ✓", notyet: "لَيْسَ بَعْد", order: "التَّرْتيب", paragraph: "الفِقْرَة",
      broken: "⚠ يَحْتاجُ هذا السُّؤالُ إِلى تَصْحيحٍ قَبْلَ اسْتِعْمالِه." },
    fr: { prompt: "Je range les événements dans l’ordre.", old: "plus ancien", new_: "plus récent", first: "premier", last: "dernier",
      letters: ["A", "B", "C", "D", "E", "F", "G", "H"],
      how: "J’écris dans chaque case son rang : 1 = {first}.",
      howLine: "J’écris la lettre de chaque événement à sa place sur la ligne du temps.",
      tap: "Je touche les événements dans l’ordre : 1 = {first}.",
      back: "Je touche un événement placé pour le reprendre.",
      then: "Ensuite :", notebook: "J’écris le paragraphe dans mon cahier.", finished: "J’ai fini",
      orderOk: "L’ordre est juste ✓", orderBad: "Le bon ordre :",
      give: "Je donne le téléphone à l’adulte.", hold: "Pour l’adulte : appuyez longuement ici",
      ask: "Pour l’adulte : le paragraphe est-il juste (les événements dans l’ordre, en phrases complètes) ?",
      model: "Paragraphe modèle :", hint: "Le paragraphe est juste s’il raconte les événements dans cet ordre, en phrases complètes.",
      right: "Juste ✓", notyet: "Pas encore", order: "L’ordre", paragraph: "Le paragraphe",
      broken: "⚠ Cette question est à corriger avant usage." },
    en: { prompt: "I put the events in order.", old: "oldest", new_: "newest", first: "first", last: "last",
      letters: ["A", "B", "C", "D", "E", "F", "G", "H"],
      how: "I write each event's place in its box: 1 = {first}.",
      howLine: "I write each event's letter in its place on the time line.",
      tap: "I tap the events in order: 1 = {first}.",
      back: "I tap a placed event to take it back.",
      then: "Then:", notebook: "I write the paragraph in my notebook.", finished: "I've finished",
      orderOk: "The order is right ✓", orderBad: "The right order:",
      give: "I give the phone to the adult.", hold: "For the adult: press and hold here",
      ask: "For the adult: is the paragraph right (the events in order, in full sentences)?",
      model: "Model paragraph:", hint: "The paragraph is right when it tells the events in this order, in full sentences.",
      right: "Right ✓", notyet: "Not yet", order: "The order", paragraph: "The paragraph",
      broken: "⚠ This question needs fixing before use." }
  };
  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };
  C.HOLD_MS = 800; // the adult's press and hold before the verdict buttons show

  C.events = function (v) {
    var out = [];
    (Array.isArray(v && v.events) ? v.events : []).forEach(function (s) {
      if (typeof s === "string" && s.trim() && out.indexOf(s) < 0) out.push(s);
    });
    return out;
  };

  C.mix = function (list, rng) {
    var out = rng.shuffle(list);
    if (out.length > 1 && out.every(function (s, i) { return s === list[i]; })) out.push(out.shift());
    return out;
  };

  C.cards = function (v) {
    var ev = C.events(v);
    if (Array.isArray(v.order) && v.order.length === ev.length &&
        v.order.every(function (s) { return ev.indexOf(s) >= 0; })) return v.order.slice();
    return C.mix(ev, SLK.rng(String(v.id || "order_write")));
  };

  C.letter = function (i, ctx) {
    var L = C.text(ctx).letters;
    return i < L.length ? L[i] : String(i + 1);
  };

  C.fill = function (s, vars) {
    return String(s).replace(/\{(\w+)\}/g, function (m, k) { return vars[k] !== undefined ? String(vars[k]) : m; });
  };

  // the first end's word: the oldest on a time line, else the first
  C.firstWord = function (v, ctx) { var tx = C.text(ctx); return v.timeline ? tx.old : tx.first; };

  C.ordered = function (v, ctx, cls) {
    var K = SLK.kit;
    return "<ol class=\"ow-order" + (cls ? " " + cls : "") + "\">" + C.events(v).map(function (s, k) {
      return "<li><b class=\"ow-n\">" + K.esc(K.digits(String(k + 1), ctx)) + "</b><span dir=\"auto\">" + K.show(s, ctx) + "</span></li>";
    }).join("") + "</ol>";
  };

  C.writeLines = function (n) {
    var out = "";
    for (var i = 0; i < n; i++) out += "<span class=\"ow-wl\"></span>";
    return "<div class=\"ow-lines\">" + out + "</div>";
  };

  C.nLines = function (v) {
    return typeof v.lines === "number" && v.lines >= 2 ? Math.min(10, Math.floor(v.lines)) : 4;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
