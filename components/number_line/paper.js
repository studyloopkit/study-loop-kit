/* number_line — paper.render / paper.key (contract §4). Pure strings, no DOM.
 * read: the line with numbered arrows, then "1 = ……" lines; place: the numbers to place, then the bare line (the
 * child draws the arrows); compare: "a ◯ b" lines, always written left to right. The key gives the numbers, the
 * line with every number on its arrow, or the signs. add / sub: "340 + 30 = ……" lines over the line (the child
 * may draw the jumps); the key writes the results and draws a numbered arrow on each. One point per question.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.number_line = SLK.components.number_line || {};

  function sheet(v, ctx, fill) {
    var K = SLK.kit, tx = C.text(ctx), qs = v.qs || [], body = "";
    if (v.problem) body = "<p class=\"nl-problem\">" + K.esc(v.problem) + "</p>";
    else if (v.task === "compare") {
      body = "<div class=\"nl-pairs\">" + qs.map(function (q) {
        return "<span class=\"nl-pair\" dir=\"ltr\">" + K.show(String(q.a), ctx) + " <span class=\"nl-sign\">" +
          (fill ? K.esc(q.sign) : "") + "</span> " + K.show(String(q.b), ctx) + "</span>";
      }).join("") + "</div>";
    } else if (v.task === "read") {
      var marks = qs.map(function (q, i) { return { k: q.k, text: String(i + 1) }; });
      body = "<div class=\"nl-line\">" + C.svgHtml(C.line(v, marks, ctx)) + "</div><div class=\"nl-answers\">" +
        qs.map(function (q, i) {
          return "<span class=\"nl-ans\"><b>" + K.show(String(i + 1), ctx) + "</b> = <span class=\"nl-dots\" dir=\"ltr\">" +
            (fill ? K.show(String(q.x), ctx) : "") + "</span></span>";
        }).join("") + "</div>";
    } else if (v.task === "add" || v.task === "sub") {
      body = "<div class=\"nl-answers\">" + qs.map(function (q, i) {
        return "<span class=\"nl-ans\"><b>" + K.show(String(i + 1), ctx) + ".</b> <span dir=\"ltr\">" + K.show(q.from + " " + q.op + " " + q.d, ctx) +
          " = <span class=\"nl-dots\">" + (fill ? K.show(String(q.x), ctx) : "") + "</span></span></span>";
      }).join("") + "</div><div class=\"nl-line\">" +
        C.svgHtml(C.line(v, fill ? qs.map(function (q, i) { return { k: q.k, text: String(i + 1) }; }) : [], ctx)) + "</div>";
    } else {
      var shown = qs.slice().sort(function (a, b) { return a.x - b.x; });
      body = (fill ? "" : "<p class=\"nl-nums\" dir=\"ltr\">" + shown.map(function (q) { return K.show(String(q.x), ctx); }).join(" · ") + "</p>") +
        "<div class=\"nl-line\">" + C.svgHtml(C.line(v, fill ? qs.map(function (q) { return { k: q.k, text: String(q.x) }; }) : [], ctx)) + "</div>";
    }
    var ask = v.task === "place" ? tx.placePaper : v.task === "add" || v.task === "sub" ? tx.jumpPaper : tx[v.task] || "";
    return "<div class=\"c-number_line" + (fill ? " nl-key" : "") + "\">" +
      (fill ? "" : "<p class=\"nl-q\">" + K.show(v.prompt || tx.prompt, ctx) + "</p><p class=\"nl-how\">" + K.esc(ask) + "</p>") + body + "</div>";
  }

  C.paper = {
    render: function (v, ctx) { return sheet(v, ctx, false); },
    key: function (v, ctx) { return sheet(v, ctx, true); },
    points: function (v) { return Math.max(1, (v.qs || []).length); }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
