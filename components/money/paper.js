/* money — paper.render / paper.key (contract §4). Pure strings, no DOM.
 * count: each group of coins and notes, then "= …… DA"; make: each amount with its own row of the currency's coins
 * and notes to circle, and a space to write them. The key gives the totals, or one way with the fewest pieces
 * (any way that adds up is right). One point per amount.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.money = SLK.components.money || {};

  function sheet(v, ctx, fill) {
    var K = SLK.kit, tx = C.text(ctx), qs = v.qs || [], body = "";
    if (v.problem) body = "<p class=\"mo-problem\">" + K.esc(v.problem) + "</p>";
    else if (v.task === "make") {
      // one row of the currency's coins and notes under each amount: the child circles the pieces of that amount
      var row = "<div class=\"mo-bank\" dir=\"ltr\">" + v.bank.map(function (p) { return C.svgHtml(C.piece(p, v, ctx)); }).join("") + "</div>";
      body = "<div class=\"mo-list\">" + qs.map(function (q, i) {
          return "<div class=\"mo-one\"><p class=\"mo-amt\"><b>" + K.show(String(i + 1), ctx) + ".</b> " + K.show(C.amount(q.total, v, ctx), ctx) + "</p>" +
            (fill ? "<p class=\"mo-way\" dir=\"ltr\">" + K.show(q.fewest.map(function (p) { return p.v; }).join(" + ") + " = " + q.total, ctx) + "</p>"
              : row + "<div class=\"mo-space\"></div>") + "</div>";
        }).join("") + "</div>";
    } else {
      body = "<div class=\"mo-list\">" + qs.map(function (q, i) {
        return "<div class=\"mo-one\"><b class=\"mo-no\">" + K.show(String(i + 1), ctx) + ".</b><div class=\"mo-pieces\" dir=\"ltr\">" +
          q.pieces.map(function (p) { return C.svgHtml(C.piece(p, v, ctx)); }).join("") + "</div>" +
          "<p class=\"mo-total\">= <span class=\"mo-dots\">" + (fill ? K.show(String(q.total), ctx) : "") + "</span> " + K.esc(C.sym(v, ctx)) + "</p></div>";
      }).join("") + "</div>";
    }
    return "<div class=\"c-money" + (fill ? " mo-key" : "") + "\">" +
      (fill ? "" : "<p class=\"mo-q\">" + K.show(v.prompt || tx.prompt, ctx) + "</p><p class=\"mo-how\">" +
        K.esc(v.task === "make" ? tx.makePaper : tx.count) + "</p>") + body + "</div>";
  }

  C.paper = {
    render: function (v, ctx) { return sheet(v, ctx, false); },
    key: function (v, ctx) { return sheet(v, ctx, true); },
    points: function (v) { return Math.max(1, (v.qs || []).length); }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
