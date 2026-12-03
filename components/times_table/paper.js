/* times_table — paper.render / paper.key (contract §4). Pure strings, no DOM.
 * sprint: the facts in two columns, "3 × 4 = ……" (or "3 × …… = 12"), always written left to right;
 * grid: a table, one column per table and one row per multiplier, with the asked boxes left empty.
 * The key fills them. One point per fact or box.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.times_table = SLK.components.times_table || {};

  function blank(x, ctx, fill) {
    return "<span class=\"tt-blank\">" + (fill ? SLK.kit.show(String(x), ctx) : "") + "</span>";
  }

  function sheet(v, ctx, fill) {
    var K = SLK.kit, tx = C.text(ctx), qs = v.qs || [], body;
    if (v.problem) body = "<p class=\"tt-problem\">" + K.esc(v.problem) + "</p>";
    else if (v.task === "grid") {
      var holes = Object.create(null);
      qs.forEach(function (q) { holes[q.a + "x" + q.b] = q; });
      var head = "<tr><th>×</th>" + v.cols.map(function (a) { return "<th>" + K.show(String(a), ctx) + "</th>"; }).join("") + "</tr>";
      var rows = "";
      for (var b = 1; b <= v.upto; b++) {
        rows += "<tr><th>" + K.show(String(b), ctx) + "</th>" + v.cols.map(function (a) {
          var hole = holes[a + "x" + b];
          return "<td" + (hole ? " class=\"tt-hole\"" : "") + ">" + (hole && !fill ? "" : K.show(String(a * b), ctx)) + "</td>";
        }).join("") + "</tr>";
      }
      body = "<table class=\"tt-grid\" dir=\"ltr\">" + head + rows + "</table>";
    } else {
      body = "<div class=\"tt-facts\" dir=\"ltr\">" + qs.map(function (q) {
        var b = q.hide === "b" ? blank(q.b, ctx, fill) : K.show(String(q.b), ctx);
        var p = q.hide === "b" ? K.show(String(q.p), ctx) : blank(q.p, ctx, fill);
        return "<span class=\"tt-fact\">" + K.show(String(q.a), ctx) + " × " + b + " = " + p + "</span>";
      }).join("") + "</div>";
    }
    return "<div class=\"c-times_table" + (fill ? " tt-key" : "") + "\">" +
      (fill ? "" : "<p class=\"tt-q\">" + K.show(v.prompt || tx[v.task] || tx.sprint, ctx) + "</p>") + body + "</div>";
  }

  C.paper = {
    render: function (v, ctx) { return sheet(v, ctx, false); },
    key: function (v, ctx) { return sheet(v, ctx, true); },
    points: function (v) { return Math.max(1, (v.qs || []).length); }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
