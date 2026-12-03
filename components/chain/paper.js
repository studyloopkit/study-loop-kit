/* chain — paper.render / paper.key (contract §4). Pure strings, no DOM. Every lesson text goes through
 * SLK.kit.show (escape + digits). The sheet: the instruction, the cards with letters (أ ب ج… / A B C…), then the
 * chain as boxes joined by arrows in the reading direction (in Arabic the chain runs right to left), the first box
 * filled in when `first` is true; the child writes a letter in each empty box. The arrow word, when given, sits on
 * every arrow. The key: the chain in order, each box with its card's letter; the wrong cards are named.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.chain = SLK.components.chain || {};

  function arrow(v, ctx) {
    var K = SLK.kit, a = ctx.dir === "rtl" ? "←" : "→";
    return "<span class=\"chn-arr\" aria-hidden=\"true\">" + (v.arrow ? "<small dir=\"auto\">" + K.show(v.arrow, ctx) + "</small>" : "") +
      "<b>" + a + "</b></span>";
  }

  C.paper = {
    render: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx);
      v = C.view(v);
      var first = v.first !== false;
      var cards = v.cards.map(function (s, i) {
        return "<li><b class=\"chn-let\">" + K.esc(C.letter(i, ctx)) + "</b><span dir=\"auto\">" + K.show(s, ctx) + "</span></li>";
      }).join("");
      var boxes = v.steps.map(function (s, k) {
        var box = k === 0 && first ? "<span class=\"chn-box chn-given\" dir=\"auto\">" + K.show(s, ctx) + "</span>" : "<span class=\"chn-box\"></span>";
        return (k ? arrow(v, ctx) : "") + box;
      }).join("");
      return "<div class=\"c-chain chn-paper\">" +
        "<p class=\"chn-q\" dir=\"auto\">" + K.show(v.prompt || tx.prompt, ctx) + "</p>" +
        "<p class=\"chn-how\">" + K.esc(tx.how) + "</p>" +
        "<ul class=\"chn-cards\">" + cards + "</ul>" +
        "<div class=\"chn-row\">" + boxes + "</div></div>";
    },

    key: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx);
      v = C.view(v);
      if (v.problem) return "<div class=\"c-chain chn-key\"><p class=\"chn-warn\">" + K.esc(tx.broken) + "</p></div>";
      var a = ctx.dir === "rtl" ? " ← " : " → ";
      var chain = v.steps.map(function (s) {
        var i = v.cards.indexOf(s);
        return (i >= 0 ? "<b class=\"chn-klet\">" + K.esc(C.letter(i, ctx)) + "</b> " : "") + "<span dir=\"auto\">" + K.show(s, ctx) + "</span>";
      }).join("<span class=\"chn-ka\">" + a + "</span>");
      var wrong = v.cards.filter(function (s) { return v.steps.indexOf(s) < 0; });
      return "<div class=\"c-chain chn-key\"><p>" + chain + "</p>" +
        (wrong.length ? "<p class=\"chn-kx\">✗ " + wrong.map(function (s) {
          return "<b class=\"chn-klet\">" + K.esc(C.letter(v.cards.indexOf(s), ctx)) + "</b> <span dir=\"auto\">" + K.show(s, ctx) + "</span>";
        }).join(" · ") + "</p>" : "") + "</div>";
    },

    // one point per link
    points: function (v) { return C.links(C.view(v)); }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
