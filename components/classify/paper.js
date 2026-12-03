/* classify — paper.render / paper.key (contract §4). Pure strings, no DOM. Every lesson text goes through
 * SLK.kit.show (escape + digits). The sheet: one row per card, one column per group; the child ticks one box per row.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.classify = SLK.components.classify || {};

  var TEXT = {
    ar: { prompt: "أُصَنِّفُ ما يَلي.", how: "أَضَعُ العَلامَةَ ✗ في الخانَةِ المُناسِبَةِ لِكُلِّ سَطْر.", card: "البِطاقَة" },
    fr: { prompt: "Je classe.", how: "Je coche (✗) la bonne colonne pour chaque ligne.", card: "Étiquette" },
    en: { prompt: "I sort.", how: "I tick (✗) the right column for each line.", card: "Card" }
  };
  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };

  C.paper = {
    render: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx), groups = C.groupNames(v), cards = C.cards(v);
      var head = "<tr><th class=\"cl-m\">" + K.esc(tx.card) + "</th>" +
        groups.map(function (g) { return "<th>" + K.show(g, ctx) + "</th>"; }).join("") + "</tr>";
      var rows = cards.map(function (m) {
        return "<tr><td class=\"cl-m\">" + K.show(m, ctx) + "</td>" +
          groups.map(function () { return "<td class=\"cl-b\"><i></i></td>"; }).join("") + "</tr>";
      }).join("");
      return "<div class=\"c-classify\">" +
        "<p class=\"cl-q\">" + K.show(v.prompt || tx.prompt, ctx) + "</p>" +
        "<p class=\"cl-how\">" + K.esc(tx.how) + "</p>" +
        "<table class=\"cl-grid cl-n" + groups.length + "\"><thead>" + head + "</thead><tbody>" + rows + "</tbody></table>" +
        "</div>";
    },

    key: function (v, ctx) {
      var K = SLK.kit, cards = C.cards(v);
      return "<div class=\"c-classify cl-key\">" + C.groupNames(v).map(function (g) {
        var in_ = cards.filter(function (m) { return (v.groups[g] || []).indexOf(m) >= 0; });
        return "<p><b>" + K.show(g, ctx) + ":</b> " +
          (in_.length ? in_.map(function (m) { return K.show(m, ctx); }).join(" · ") : "—") + "</p>";
      }).join("") + "</div>";
    },

    // one point per card
    points: function (v) { return C.cards(v).length; }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
