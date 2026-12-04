/* sequence — paper.render / paper.key (contract §4). Pure strings, no DOM. Every lesson text goes through
 * SLK.kit.show (escape + digits). Two sheets:
 *   default    one row per card (mixed), an empty box before it: the child writes 1, 2, 3… in the boxes.
 *   timeline   the cards (mixed) with letters, then a time line of empty boxes running in the reading direction
 *              (in Arabic: right = oldest, left = newest); the child writes each letter in its place.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.sequence = SLK.components.sequence || {};

  function how(v, ctx, tpl) {
    var K = SLK.kit, e = C.ends(v, ctx);
    return C.fill(K.esc(K.digits(tpl, ctx)), {
      first: K.show(e.first, ctx), last: K.show(e.last, ctx), n: K.esc(K.digits(String(C.steps(v).length), ctx))
    });
  }

  C.paper = {
    render: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx), cards = C.cards(v), e = C.ends(v, ctx);
      var head = "<p class=\"sq-q\">" + K.show(v.prompt || tx.prompt, ctx) + "</p>";
      if (v.timeline) {
        var list = cards.map(function (s, i) {
          return "<li><b class=\"sq-let\">" + K.esc(C.letter(i, ctx)) + "</b><span>" + K.show(s, ctx) + "</span></li>";
        }).join("");
        var slots = cards.map(function () { return "<i class=\"sq-slot\"></i>"; }).join("");
        // the line runs the way the country draws it (SLK.conventions: dz oldest on the right), else the reading way
        var tdir = SLK.conventions ? SLK.conventions.timelineDir(ctx) : ctx.dir;
        var arrow = tdir === "rtl" ? "◀" : "▶";
        return "<div class=\"c-sequence sq-paper sq-tl\">" + head +
          "<p class=\"sq-how\">" + how(v, ctx, tx.howLine) + "</p>" +
          "<ol class=\"sq-letters\">" + list + "</ol>" +
          "<div class=\"sq-line\"" + (tdir !== ctx.dir ? " dir=\"" + K.esc(tdir) + "\"" : "") + "><span class=\"sq-end\">" + K.show(e.first, ctx) + "</span>" +
          "<span class=\"sq-track\">" + slots + "<b class=\"sq-arrow\" aria-hidden=\"true\">" + arrow + "</b></span>" +
          "<span class=\"sq-end\">" + K.show(e.last, ctx) + "</span></div>" +
          "</div>";
      }
      var rows = cards.map(function (s) {
        return "<li><i class=\"sq-box\"></i><span>" + K.show(s, ctx) + "</span></li>";
      }).join("");
      return "<div class=\"c-sequence sq-paper\">" + head +
        "<p class=\"sq-how\">" + how(v, ctx, tx.how) + "</p>" +
        "<ol class=\"sq-rows\">" + rows + "</ol></div>";
    },

    key: function (v, ctx) {
      var K = SLK.kit, cards = C.cards(v);
      if (v.timeline) {
        // the right order: each place on the line (numbered in the lesson's digits, not by a CSS list marker,
        // which would always print Western digits) with the letter of its card on the sheet
        return "<div class=\"c-sequence sq-key sq-ktl\"><ul>" + C.steps(v).map(function (s, k) {
          return "<li><b class=\"sq-kn\">" + K.esc(K.digits(String(k + 1), ctx)) + "</b><b class=\"sq-kl\">" +
            K.esc(C.letter(cards.indexOf(s), ctx)) + "</b> " + K.show(s, ctx) + "</li>";
        }).join("") + "</ul></div>";
      }
      // the sheet's rows, each with the number the child should have written: easy to mark box by box
      return "<div class=\"c-sequence sq-key\"><ul>" + cards.map(function (s) {
        return "<li><b class=\"sq-kn\">" + K.esc(K.digits(String(C.rank(v, s) + 1), ctx)) + "</b> " + K.show(s, ctx) + "</li>";
      }).join("") + "</ul></div>";
    },

    // one point per card
    points: function (v) { return C.steps(v).length; }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
