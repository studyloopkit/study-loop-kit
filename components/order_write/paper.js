/* order_write — paper.render / paper.key (contract §4). Pure strings, no DOM; every lesson text through SLK.kit.show.
 * The sheet: the ordering instruction, the mixed events (a box before each to write its rank, or, with timeline, the
 * events with letters and a time arrow of empty boxes running in the reading direction), then the paragraph
 * instruction and ruled lines. The key: the right order, then the model paragraph (or a marking hint). 2 points:
 * the order 1, the paragraph 1.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.order_write = SLK.components.order_write || {};

  C.paper = {
    render: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx), cards = C.cards(v);
      var how = C.fill(K.esc(K.digits(v.timeline ? tx.howLine : tx.how, ctx)), { first: K.esc(C.firstWord(v, ctx)) });
      var order;
      if (v.timeline) {
        var slots = cards.map(function () { return "<i class=\"ow-slot\"></i>"; }).join("");
        order = "<ol class=\"ow-letters\">" + cards.map(function (s, i) {
          return "<li><b class=\"ow-let\">" + K.esc(C.letter(i, ctx)) + "</b><span dir=\"auto\">" + K.show(s, ctx) + "</span></li>";
        }).join("") + "</ol>" +
          "<div class=\"ow-line\"><span class=\"ow-end\">" + K.esc(tx.old) + "</span><span class=\"ow-track\">" + slots +
          "<b class=\"ow-arrow\" aria-hidden=\"true\">" + (ctx.dir === "rtl" ? "◀" : "▶") + "</b></span>" +
          "<span class=\"ow-end\">" + K.esc(tx.new_) + "</span></div>";
      } else {
        order = "<ol class=\"ow-rows\">" + cards.map(function (s) {
          return "<li><i class=\"ow-box\"></i><span dir=\"auto\">" + K.show(s, ctx) + "</span></li>";
        }).join("") + "</ol>";
      }
      return "<div class=\"c-order_write ow-paper" + (v.timeline ? " ow-tl" : "") + "\">" +
        "<p class=\"ow-q\" dir=\"auto\">" + K.show(v.prompt || tx.prompt, ctx) + "</p>" +
        "<p class=\"ow-how\">" + how + "</p>" + order +
        "<p class=\"ow-w\" dir=\"auto\">" + K.show(v.write || "", ctx) + "</p>" + C.writeLines(C.nLines(v)) + "</div>";
    },

    key: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx), cards = C.cards(v);
      var warn = v.problem ? "<p class=\"ow-warn\">" + K.esc(tx.broken) + "</p>" : "";
      var list = "<ol class=\"ow-order ow-korder\">" + C.events(v).map(function (s, k) {
        return "<li><b class=\"ow-n\">" + K.esc(K.digits(String(k + 1), ctx)) + "</b>" +
          (v.timeline ? "<b class=\"ow-kl\">" + K.esc(C.letter(cards.indexOf(s), ctx)) + "</b>" : "") +
          "<span dir=\"auto\">" + K.show(s, ctx) + "</span></li>";
      }).join("") + "</ol>";
      var para = v.model ? "<p class=\"ow-kh\">" + K.esc(tx.model) + "</p><p class=\"ow-model\" dir=\"auto\">" + K.show(v.model, ctx) + "</p>"
        : "<p class=\"ow-hint\">" + K.esc(tx.hint) + "</p>";
      return "<div class=\"c-order_write ow-key\">" + warn + list + para + "</div>";
    },

    points: function () { return 2; }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
