/* times_table — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the
 * same t, every text escaped. Facts are always written left to right. sprint: every fact stands with its gap
 * (3 × 4 = …, or 3 × … = 12); then the gaps fill one after the other. grid: the table of the lesson's tables, the
 * asked boxes empty; box by box, its row and its column light up and the product drops in. At t = 1 every answer
 * is written.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.times_table = SLK.components.times_table || {};

  C.slide = {
    css: [
      ".stt-facts{flex:1;min-height:0;display:grid;gap:14px 26px;align-content:center;font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700}",
      ".stt-fact{display:flex;align-items:center;justify-content:center;gap:.28em;padding:6px 14px;line-height:1.2}",
      ".stt-gap{display:inline-block;min-width:1.6em;text-align:center;border-bottom:.08em dashed #cbbfa9;color:#0b6e60}",
      ".stt-gap.done{border-bottom-style:solid;border-bottom-color:#0b6e60}",
      ".stt-gap span,.stt-grid td span{display:inline-block}",
      ".stt-lit{background:rgba(183,121,31,.2)}",
      ".stt-wrap{flex:1;min-height:0;display:flex;align-items:center;justify-content:center}",
      ".stt-grid{border-collapse:collapse;font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;text-align:center}",
      ".stt-grid th,.stt-grid td{border:2px solid rgba(128,118,100,.5);padding:0 .3em;min-width:2.1em;height:1.3em;line-height:1.2}",
      ".stt-grid th{color:var(--fs-muted,#6b6257)}",
      ".stt-grid td.hole{color:var(--fs-accent,#0b6e60);border-style:dashed}",
      ".stt-grid td.given{opacity:.8}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, tx = C.text(ctx);
      if (v.problem || !Array.isArray(v.qs) || !v.qs.length) return F.paperSlide(v, ctx, t);
      var qs = v.qs, n = qs.length, head = F.ease(F.phase(t, 0, 0.1)), posed = F.ease(F.phase(t, 0.04, 0.16));
      var ps = F.steps(t, n, 0.2, 0.95), cur = -1;
      ps.forEach(function (p, i) { if (p > 0 && p < 1) cur = i; });
      var body;
      if (v.task === "grid" && Array.isArray(v.cols)) {
        var holes = Object.create(null);
        qs.forEach(function (q, i) { holes[q.a + "x" + q.b] = i; });
        var lit = cur >= 0 ? qs[cur] : null, upto = v.upto || 10;
        var hrow = "<tr><th>×</th>" + v.cols.map(function (a) {
          return "<th class=\"" + (lit && lit.a === a ? "stt-lit" : "") + "\">" + K.show(String(a), ctx) + "</th>";
        }).join("") + "</tr>";
        var rows = "";
        for (var b = 1; b <= upto; b++) {
          rows += "<tr><th class=\"" + (lit && lit.b === b ? "stt-lit" : "") + "\">" + K.show(String(b), ctx) + "</th>" + v.cols.map(function (a) {
            var hi = holes[a + "x" + b], on = lit && (lit.a === a || lit.b === b);
            if (hi === undefined) return "<td class=\"given" + (on ? " stt-lit" : "") + "\">" + K.show(String(a * b), ctx) + "</td>";
            return "<td class=\"hole" + (hi === cur ? " stt-lit" : "") + "\"><span" + SLK.act.land(ps[hi], 28) + ">" + K.show(String(a * b), ctx) + "</span></td>";
          }).join("") + "</tr>";
        }
        var gfs = upto <= 5 ? 52 : upto <= 8 ? 44 : 35;
        body = "<div class=\"stt-wrap\"" + F.enter(posed, 10) + "><table class=\"stt-grid\" dir=\"ltr\" style=\"font-size:" + gfs + "px\">" + hrow + rows + "</table></div>";
      } else {
        var cols = n <= 4 ? 1 : n <= 8 ? 2 : n <= 15 ? 3 : 4;
        var fs = n <= 4 ? 60 : n <= 8 ? 50 : n <= 15 ? 40 : 34;
        var facts = qs.map(function (q, i) {
          var ans = String(q.hide === "b" ? q.b : q.p);
          var gap = "<span class=\"stt-gap" + (ps[i] >= 1 ? " done" : "") + "\"><span" + SLK.act.land(ps[i], 28) + ">" + K.show(ans, ctx) + "</span></span>";
          var bb = q.hide === "b" ? gap : K.show(String(q.b), ctx), pp = q.hide === "b" ? K.show(String(q.p), ctx) : gap;
          return "<div class=\"sl-card stt-fact" + (i === cur ? " stt-lit" : "") + "\" dir=\"ltr\"" + F.enter(posed, 10) + ">" +
            K.show(String(q.a), ctx) + " <span>×</span> " + bb + " <span>=</span> " + pp + "</div>";
        }).join("");
        body = "<div class=\"stt-facts\" style=\"grid-template-columns:repeat(" + cols + ",minmax(0,1fr));font-size:" + fs + "px\">" + facts + "</div>";
      }
      return "<div class=\"sl sl-times_table\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(v.prompt || tx[v.task] || tx.sprint, ctx) + "</div>" + body + "</div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
