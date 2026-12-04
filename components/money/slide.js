/* money — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the same t,
 * every text escaped. The pieces are the component's own plain shapes (a circle for a coin, a rectangle for a note,
 * never a copy of real money). Amount after amount, counted the way the book counts, the largest piece first:
 *   count  the pieces stand; each one lights in turn and joins the running sum (200 + 20 + 10 …), then the total;
 *   make   the amount stands; the fewest pieces that make it come in one by one with the running sum, then "= amount".
 * Sums are written left to right. At t = 1 every total (or one way to make it) is shown.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.money = SLK.components.money || {};

  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

  function one(q, v, P, i, ctx, task) {
    var F = SLK.film, K = SLK.kit;
    var pieces = task === "make" ? (q.fewest || []) : (q.pieces || []), k = pieces.length;
    var ps = pieces.map(function (p, j) { return F.ease(F.phase(P, j / (k + 1), (j + 0.85) / (k + 1))); });
    var pt = F.ease(F.phase(P, k / (k + 1), 1)), cur = -1;
    ps.forEach(function (p, j) { if (p > 0 && p < 1) cur = j; });
    var row = pieces.map(function (p, j) {
      var svg = typeof C.piece === "function" ? C.svgHtml(C.piece(p, v, ctx)) : K.show(String(p.v), ctx);
      var style = task === "make" ? SLK.act.drop(ps[j], 52) : "";
      return "<span class=\"smo-p" + (j === cur ? " lit" : task === "count" && ps[j] <= 0 && P > 0 ? " wait" : "") + "\"" + style + ">" + svg + "</span>";
    }).join("");
    var sum = pieces.map(function (p, j) {
      return "<span" + F.enter(ps[j], 8) + ">" + (j ? "+ " : "") + K.show(String(p.v), ctx) + " </span>";
    }).join("");
    var total = "<span class=\"smo-tot\"" + SLK.act.pop(pt, 0.6) + ">= <bdi dir=\"" + (ctx.dir === "rtl" ? "rtl" : "ltr") + "\">" + K.show(C.amount(q.total, v, ctx), ctx) + "</bdi></span>";
    var ask = task === "make" ? "<div class=\"smo-ask\">" + K.show(C.amount(q.total, v, ctx), ctx) + "</div>" : "";
    return "<b class=\"smo-no\">" + K.show(String(i + 1), ctx) + "</b><div class=\"smo-body\">" + ask +
      "<div class=\"smo-row\" dir=\"ltr\">" + row + "</div><div class=\"smo-sum\" dir=\"ltr\">" + sum + total + "</div></div>";
  }

  C.slide = {
    css: [
      ".smo-list{flex:1;min-height:0;display:grid;gap:12px 22px;align-content:center}",
      ".smo-one{display:flex;align-items:center;gap:16px;padding:8px 18px;min-width:0}",
      ".smo-no{color:#6b6257;font-size:.8em}",
      ".smo-body{display:flex;flex-direction:column;gap:6px;min-width:0;flex:1}",
      ".smo-ask{font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;color:#0b6e60}",
      ".smo-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-height:var(--smo-h,70px)}",
      ".smo-p{display:inline-block;border-radius:14px;padding:2px}",
      ".smo-p svg{display:block;height:var(--smo-h,70px);width:auto}",
      ".smo-p.lit{background:rgba(183,121,31,.28)}",
      ".smo-p.wait{opacity:.55}",
      ".smo-sum{font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;line-height:1.3;display:flex;flex-wrap:wrap;gap:0 .1em;min-height:1.3em}",
      ".smo-sum span{display:inline-block;white-space:pre}",
      ".smo-tot{color:#0b6e60}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, tx = C.text(ctx);
      if (v.problem || !Array.isArray(v.qs) || !v.qs.length) return F.paperSlide(v, ctx, t);
      var qs = v.qs, n = qs.length, task = v.task === "make" ? "make" : "count";
      var head = F.ease(F.phase(t, 0, 0.1)), posed = F.ease(F.phase(t, 0.04, 0.16));
      var cols = n <= 3 ? 1 : 2, fs = n <= 2 ? 44 : n <= 3 ? 38 : 32, h = n <= 2 ? 96 : n <= 3 ? 78 : 62;
      var a = 0.18, b = 0.96, slot = (b - a) / n;
      var list = qs.map(function (q, k) {
        var P = clamp01((t - a - slot * k) / (slot * 0.94));
        return "<div class=\"sl-card smo-one\"" + F.enter(posed, 12) + ">" + one(q, v, P, k, ctx, task) + "</div>";
      }).join("");
      return "<div class=\"sl sl-money\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(v.prompt || tx[task] || tx.prompt, ctx) + "</div>" +
        "<div class=\"smo-list\" style=\"grid-template-columns:repeat(" + cols + ",minmax(0,1fr));font-size:" + fs + "px;--smo-h:" + h + "px\">" + list + "</div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
