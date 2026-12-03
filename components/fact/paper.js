/* fact — paper.render / paper.key (contract §4). Pure strings, no DOM. Every lesson text goes through
 * SLK.kit.show (escape + digits). The sheet: the front as a revision card, then lines where the child writes the
 * answer from memory. The key: the back (the fact) and the example. One point.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.fact = SLK.components.fact || {};

  var TEXT = {
    ar: { paper: "أَتَذَكَّرُ، ثُمَّ أَكْتُبُ الجَواب.", play: "أَقولُ الجَوابَ بِصَوْتٍ عالٍ، ثُمَّ أَقْلِبُ البِطاقَة.",
      turn: "أَقْلِبُ البِطاقَة", ask: "لِلْكَبير: هَلْ كانَ الجَوابُ صَحيحًا؟", right: "صَحيح ✓", notyet: "لَيْسَ بَعْد",
      example: "مِثال:" },
    fr: { paper: "Je me souviens, puis j’écris la réponse.", play: "Je dis la réponse à voix haute, puis je retourne la carte.",
      turn: "Je retourne la carte", ask: "Pour l’adulte : la réponse était-elle juste ?", right: "Juste ✓", notyet: "Pas encore",
      example: "Exemple\u00a0:" },
    en: { paper: "I remember, then I write the answer.", play: "I say the answer out loud, then I turn the card.",
      turn: "I turn the card", ask: "For the adult: was the answer right?", right: "Right ✓", notyet: "Not yet",
      example: "Example:" }
  };
  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };

  // lines to write on: one for a short fact, two for a longer one
  C.lines = function (v) { return String(v.back || "").length > 60 ? 2 : 1; };

  C.paper = {
    render: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx), lines = "";
      for (var i = 0; i < C.lines(v); i++) lines += "<span class=\"fc-line\"></span>";
      return "<div class=\"c-fact\">" +
        "<p class=\"fc-how\">" + K.esc(tx.paper) + "</p>" +
        "<div class=\"fc-card\"><p class=\"fc-front\">" + K.show(v.front, ctx) + "</p></div>" +
        "<div class=\"fc-lines\">" + lines + "</div>" +
        "</div>";
    },

    key: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx);
      return "<div class=\"c-fact fc-key\">" +
        "<p class=\"fc-kq\">" + K.show(v.front, ctx) + "</p>" +
        "<p class=\"fc-back\">" + K.show(v.back, ctx) + "</p>" +
        (v.example ? "<p class=\"fc-ex\"><b>" + K.esc(tx.example) + "</b> " + K.show(v.example, ctx) + "</p>" : "") +
        "</div>";
    },

    points: function () { return 1; }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
