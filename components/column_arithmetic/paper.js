/* column_arithmetic — paper.render / paper.key (contract §4). Pure strings, no DOM.
 * Each sum is laid out in columns, one cell per digit, always left to right (as the Algerian books do, also on an
 * Arabic page): a row of small boxes for the carries, the two numbers, the operation sign on the left, a line and
 * empty answer boxes. A division is drawn as the book's bracket: the number to share on the left, the divisor on
 * the right with the quotient boxes under it, and a box for the remainder when there is one.
 * The key fills the boxes (and the carries, in small figures). One point per sum.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.column_arithmetic = SLK.components.column_arithmetic || {};

  function cells(str, width, ctx, cls) { // right-aligned digits in `width` cells
    var K = SLK.kit, s = str === null ? "" : String(str), out = "";
    for (var i = 0; i < width; i++) {
      var ch = i - (width - s.length) >= 0 ? s.charAt(i - (width - s.length)) : "";
      out += "<td class=\"" + cls + "\">" + K.show(ch, ctx) + "</td>";
    }
    return out;
  }

  // one sum as a table; fill = show the answer (key)
  C.sumHtml = function (q, ctx, fill) {
    var K = SLK.kit, tx = C.text(ctx);
    if (q.op === "div") {
      var ans = C.answers(q);
      var qt = "<table class=\"ca-cells\"><tr>" + cells(fill ? ans.q : "", q.width, ctx, "ca-box") + "</tr></table>";
      var rem = ans.rem === undefined ? "" :
        "<p class=\"ca-rem\"><span>" + K.esc(tx.rem) + "</span> <span class=\"ca-box ca-one\">" + (fill ? K.show(ans.rem, ctx) : "") + "</span></p>";
      return "<div class=\"ca-sum ca-div-sum\" dir=\"ltr\"><table class=\"ca-div\"><tr>" +
        "<td class=\"ca-dd\">" + K.show(String(q.a), ctx) + "</td><td class=\"ca-dv\">" + K.show(String(q.b), ctx) + "</td></tr>" +
        "<tr><td class=\"ca-work\"></td><td class=\"ca-qt\">" + qt + "</td></tr></table>" + rem + "</div>";
    }
    var w = q.width, carry = "", comp = "", i, two = q.p1 !== undefined;
    function mark(c, cls) { return "<td class=\"ca-cr " + cls + "\"><span>" + (fill && c ? K.show(String(c), ctx) : "") + "</span></td>"; }
    for (i = w - 1; i >= 0; i--) { // left to right
      if (q.method === "compensation") {
        // above column i: the 10 added to the top digit (shown "1"), when column i takes it; under column i (from the
        // tens): the 1 added to the bottom number's digit
        carry += i < q.comp.length - 1 || (i === q.comp.length - 1 && q.comp[i]) ? mark(q.comp[i], "ca-ten") : "<td></td>";
        comp += i >= 1 && i - 1 < q.comp.length ? mark(q.comp[i - 1], "ca-plus") : "<td></td>";
      } else {
        // the carry box over column i holds the carry from column i-1
        var c = i >= 1 ? q.carries[i - 1] : 0;
        carry += i >= 1 && i - 1 < q.carries.length ? mark(c, "") : "<td></td>";
      }
    }
    var rows = (two ? "" : "<tr class=\"ca-crow\"><td></td>" + carry + "</tr>") +
      "<tr><td class=\"ca-sign\"></td>" + cells(String(q.a), w, ctx, "ca-d") + "</tr>" +
      "<tr><td class=\"ca-sign\">" + K.esc(C.SIGN[q.op]) + "</td>" + cells(String(q.b), w, ctx, "ca-d") + "</tr>" +
      (q.method === "compensation" ? "<tr class=\"ca-crow ca-comprow\"><td></td>" + comp + "</tr>" : "");
    if (two) {
      var wk = C.work(q);
      rows += "<tr class=\"ca-line\"><td class=\"ca-sign\"></td>" + cells(fill ? wk.p1 : "", w, ctx, "ca-box ca-wk") + "</tr>" +
        "<tr><td class=\"ca-sign\">+</td>" + cells(fill ? wk.p2 : "", w, ctx, "ca-box ca-wk") + "</tr>";
    }
    return "<div class=\"ca-sum\" dir=\"ltr\"><table class=\"ca-cells\">" + rows +
      "<tr class=\"ca-line\"><td class=\"ca-sign\"></td>" + cells(fill ? C.answers(q).r : "", w, ctx, "ca-box") + "</tr>" +
      "</table></div>";
  };

  function sheet(v, ctx, fill) {
    var K = SLK.kit, tx = C.text(ctx);
    var list = (v.qs || []).map(function (q, i) {
      return "<div class=\"ca-cell\"><span class=\"ca-no\">" + K.show(String(i + 1), ctx) + "</span>" + C.sumHtml(q, ctx, fill) + "</div>";
    }).join("");
    return "<div class=\"c-column_arithmetic" + (fill ? " ca-key" : "") + "\">" +
      (fill ? "" : "<p class=\"ca-q\">" + K.show(v.prompt || tx[v.op] || tx.add, ctx) + "</p>" +
        (v.method === "compensation" && v.op === "sub" ? "<p class=\"ca-how\">" + K.esc(tx.howComp) + "</p>" :
          v.op === "mul" && v.by === 2 ? "<p class=\"ca-how\">" + K.esc(tx.howMul2) + "</p>" : "")) +
      (v.problem ? "<p class=\"ca-problem\">" + K.esc(v.problem) + "</p>" : "") +
      "<div class=\"ca-grid\">" + list + "</div></div>";
  }

  C.paper = {
    render: function (v, ctx) { return sheet(v, ctx, false); },
    key: function (v, ctx) { return sheet(v, ctx, true); },
    points: function (v) { return Math.max(1, (v.qs || []).length); }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
