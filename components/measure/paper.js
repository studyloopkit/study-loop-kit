/* measure — paper.render / paper.key (contract §4). Pure strings, no DOM.
 * read: the ruler, scale or jug, then "…… cm …… mm"; convert: "3 m 25 cm = …… cm". Units are written as the
 * lesson's language writes them (م، سم، كغ… on an Arabic page). The key fills the dots. One point per question.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.measure = SLK.components.measure || {};

  function blanks(q, ctx, fill) {
    var K = SLK.kit;
    return q.ask.map(function (u, i) {
      return "<span class=\"ms-dots\">" + (fill ? K.show(String(q.answer[i]), ctx) : "") + "</span> " + K.esc(C.unit(u, ctx));
    }).join(" ");
  }

  function sheet(v, ctx, fill) {
    var K = SLK.kit, tx = C.text(ctx);
    var list = (v.qs || []).map(function (q, i) {
      var no = "<b class=\"ms-no\">" + K.show(String(i + 1), ctx) + ".</b> ";
      if (q.task === "read") {
        return "<div class=\"ms-one ms-read\"><p class=\"ms-ask\">" + no + K.esc(tx.read[q.qty]) + "</p>" +
          "<div class=\"ms-picbox\">" + C.svgHtml(C.pic(q.pic, ctx)) + "</div><p class=\"ms-line\" dir=\"ltr\">" + blanks(q, ctx, fill) + "</p></div>";
      }
      // the measures are written left to right, as in the book (18 mm = …… cm), also on an Arabic page
      return "<div class=\"ms-one ms-conv\">" + no + "<p class=\"ms-line\" dir=\"ltr\">" + K.show(C.given(q, ctx), ctx) + " = " + blanks(q, ctx, fill) + "</p></div>";
    }).join("");
    return "<div class=\"c-measure" + (fill ? " ms-key" : "") + "\">" +
      (fill ? "" : "<p class=\"ms-q\">" + K.show(C.prompt(v, ctx), ctx) + "</p>") +
      (v.problem ? "<p class=\"ms-problem\">" + K.esc(v.problem) + "</p>" : "") +
      "<div class=\"ms-list\">" + list + "</div></div>";
  }

  C.paper = {
    render: function (v, ctx) { return sheet(v, ctx, false); },
    key: function (v, ctx) { return sheet(v, ctx, true); },
    points: function (v) { return Math.max(1, (v.qs || []).length); }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
