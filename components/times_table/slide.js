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

  // the heading: 44 px, smaller (down to 36 px) when a long prompt would not fit one line of w px; h = its height
  function heading(text, w) {
    var s = String(text === undefined || text === null ? "" : text), ar = /[\u0600-\u06ff]/.test(s);
    var len = Array.from(s.replace(/[ً-ٰٟـ]/g, "")).length * (ar ? 0.46 : 0.52), fs = len * 44 <= w ? 44 : len * 40 <= w ? 40 : 36;
    return { h: Math.ceil(len * fs / w) * fs * 1.3, style: fs === 44 ? "" : "font-size:" + fs + "px" };
  }
  function styled(css, enter) { return !css ? enter : enter ? enter.replace(" style=\"", " style=\"" + css + ";") : " style=\"" + css + "\""; }

  C.slide = {
    css: [
      /* sprint: the facts as large tiles that fill the board (the product is the subject: 80 px and more up to six
         facts); grid: the table as wide and as tall as the board, on a card */
      ".sl-times_table{gap:16px}",
      ".stt-facts{flex:1;min-height:0;display:grid;gap:14px 20px;align-content:stretch;font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700}",
      ".stt-fact{display:flex;align-items:center;justify-content:center;gap:.28em;padding:4px 14px 8px;line-height:1.2;border-radius:26px;min-width:0}",
      ".stt-gap{display:inline-block;min-width:1.6em;text-align:center;border-bottom:.08em dashed #cbbfa9;color:#0b6e60}",
      ".stt-gap.done{border-bottom-style:solid;border-bottom-color:#0b6e60}",
      ".stt-gap span,.stt-grid td span{display:inline-block}",
      ".stt-fact.stt-lit{background:#fdf0d5;border-color:#e2b866}",
      ".stt-wrap{flex:1;min-height:0;display:flex;align-items:center;justify-content:center}",
      ".stt-grid{border-collapse:separate;border-spacing:0;overflow:hidden;border:2px solid #d9ccb4;border-radius:22px;background:linear-gradient(180deg,#fff 0%,#fffaf0 100%);box-shadow:0 18px 30px -18px rgba(110,60,10,.42),0 4px 10px -6px rgba(110,60,10,.2);font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;text-align:center;color:#2b2620}",
      ".stt-grid th,.stt-grid td{border:0 solid rgba(128,118,100,.38);border-right-width:2px;border-bottom-width:2px;padding:0 .3em;height:1.3em;line-height:1.2}",
      ".stt-grid tr>:last-child{border-right-width:0}",
      ".stt-grid tr:last-child>*{border-bottom-width:0}",
      ".stt-grid th{color:#0b6e60;background:#e3f1ec}",
      ".stt-grid td.hole{color:var(--fs-accent,#0b6e60);background:#fffdf6;box-shadow:inset 0 0 0 2px rgba(203,191,169,.55)}",
      ".stt-grid td.given{color:rgba(43,38,32,.78)}",
      ".stt-grid th.stt-lit,.stt-grid td.stt-lit{background:#fbe7bd}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    // the zoom at which the slide (drawn for the board's area, 1152 x 482 px) fits a w x h slot of a layout
    fit: function (v, ctx, w, h) { return Math.max(0.3, Math.min(1, w / 1152, h / 482)); },

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, tx = C.text(ctx);
      if (v.problem || !Array.isArray(v.qs) || !v.qs.length) return F.paperSlide(v, ctx, t);
      var qs = v.qs, n = qs.length, head = F.ease(F.phase(t, 0, 0.1)), posed = F.ease(F.phase(t, 0.04, 0.16));
      var ps = F.steps(t, n, 0.2, 0.95), cur = -1;
      // the board's area is about 1136 x 476 px, the heading in it
      var prompt = v.prompt || tx[v.task] || tx.sprint, hd = heading(prompt, 1136), H = 476 - 16 - hd.h;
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
        // the table fills the board's area under the heading: its rows share the height, its
        // columns the width (a box is never wider than 6 times its digits' size)
        var nc = v.cols.length + 1, gfs = Math.max(22, Math.min(84, Math.floor((H - 6) / (upto + 1) / 1.3 - 0.5), Math.floor(1100 / nc / 2.3)));
        var cw = Math.floor(Math.min(1100 / nc, gfs * 6));
        body = "<div class=\"stt-wrap\"" + F.enter(posed, 10) + "><table class=\"stt-grid\" dir=\"ltr\" style=\"font-size:" + gfs + "px\">" +
          "<colgroup>" + new Array(nc + 1).join("<col style=\"width:" + cw + "px\">") + "</colgroup>" + hrow + rows + "</table></div>";
      } else {
        // the layout (1 to 4 columns) that gives the largest facts in the board's area under the heading
        var em = qs.reduce(function (m, q) { return Math.max(m, (String(q.a).length + Math.max(String(q.b).length, q.hide === "b" ? 2.7 : 0) +
          Math.max(String(q.p).length, q.hide === "b" ? 0 : 2.7)) * 0.62 + 2.5); }, 0);
        var cols = 1, fs = 0;
        [1, 2, 3, 4].forEach(function (c) {
          var rws = Math.ceil(n / c), f = Math.floor(Math.min(((1136 - (c - 1) * 20) / c - 34) / em, ((H - (rws - 1) * 14) / rws - 16) / 1.2, 150));
          if (c <= n && f > fs) { fs = f; cols = c; }
        });
        fs = Math.max(22, fs);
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
        "<div class=\"sl-head\"" + styled(hd.style, F.enter(head, 12)) + ">" + K.show(prompt, ctx) + "</div>" + body + "</div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
