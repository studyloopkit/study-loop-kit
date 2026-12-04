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

  // the sizes that fill the board (an estimate from the pieces: no DOM here): the largest piece height h and sum size
  // fs at which every amount's pieces, running sum and total fit a card of cw x ch px
  var SIZES = [[150, 58], [132, 54], [116, 50], [104, 46], [92, 42], [82, 38], [72, 34], [64, 30], [56, 28], [48, 26], [42, 24], [36, 22]];
  function need(q, task, h, fs, cw) {
    var pieces = task === "make" ? (q.fewest || []) : (q.pieces || []), rows = 1, x = 0, em = 0;
    pieces.forEach(function (p, j) {
      var w = (p.kind === "note" ? 1.94 : 1) * h + 4;
      if (x > 0 && x + 6 + w > cw) { rows++; x = 0; }
      x += (x > 0 ? 6 : 0) + w;
      em += String(p.v).length * 0.6 + (j ? 1 : 0) + 0.3;
    });
    var sumLines = Math.max(1, Math.ceil(em * fs * 1.06 / cw));
    return (task === "make" ? fs * 1.5 * 1.2 + 6 : 0) + rows * (h + 4) + (rows - 1) * 6 + 8 + sumLines * fs * 1.3 + fs * 1.7 * 1.15;
  }
  function sizes(qs, task, cw, ch) {
    for (var i = 0; i < SIZES.length; i++) {
      var h = SIZES[i][0], fs = SIZES[i][1];
      if (qs.every(function (q) { return need(q, task, h, fs, cw) <= ch; })) return SIZES[i];
    }
    return SIZES[SIZES.length - 1];
  }

  // the heading: 44 px, smaller (down to 36 px) when a long prompt would not fit one line of w px; h = its height
  function heading(text, w) {
    var s = String(text === undefined || text === null ? "" : text), ar = /[\u0600-\u06ff]/.test(s);
    var len = Array.from(s.replace(/[ً-ٰٟـ]/g, "")).length * (ar ? 0.46 : 0.52), fs = len * 44 <= w ? 44 : len * 40 <= w ? 40 : 36;
    return { h: Math.ceil(len * fs / w) * fs * 1.3, style: fs === 44 ? "" : "font-size:" + fs + "px" };
  }
  function styled(css, enter) { return !css ? enter : enter ? enter.replace(" style=\"", " style=\"" + css + ";") : " style=\"" + css + "\""; }

  C.slide = {
    css: [
      /* each amount is a tall tile (up to four side by side, then two rows of three): its pieces, the running sum, the total large */
      ".sl-money{gap:18px}",
      ".smo-list{flex:1;min-height:0;display:grid;gap:16px 20px;align-content:stretch}",
      ".smo-one{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:14px 20px 16px;min-width:0;border-radius:26px}",
      ".smo-no{position:absolute;top:-9px;inset-inline-start:-7px;min-width:36px;height:36px;box-shadow:0 6px 10px -5px rgba(0,60,50,.7);border-radius:999px;background:#0b6e60;color:#fff;font-size:22px;line-height:36px;text-align:center;font-weight:700}",
      ".smo-body{display:flex;flex-direction:column;align-items:center;gap:8px;min-width:0;width:100%}",
      ".smo-ask{font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;font-size:1.5em;line-height:1.2;color:#0b6e60}",
      ".smo-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px;min-height:var(--smo-h,70px)}",
      ".smo-p{display:inline-block;border-radius:14px;padding:2px}",
      ".smo-p svg{display:block;height:var(--smo-h,70px);width:auto;filter:drop-shadow(0 5px 5px rgba(90,50,10,.28))}",
      ".smo-p.lit{background:rgba(183,121,31,.28)}",
      ".smo-p.wait{opacity:.55}",
      ".smo-sum{font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;line-height:1.3;display:flex;flex-wrap:wrap;justify-content:center;gap:0 .1em;min-height:1.3em}",
      ".smo-sum span{display:inline-block;white-space:pre}",
      ".smo-sum .smo-tot{flex:0 0 100%;text-align:center;font-size:1.7em;line-height:1.15;color:#0b6e60}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    // the zoom at which the slide (drawn for the board's area, 1152 x 482 px) fits a w x h slot of a layout
    fit: function (v, ctx, w, h) { return Math.max(0.3, Math.min(1, w / 1152, h / 482)); },

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, tx = C.text(ctx);
      if (v.problem || !Array.isArray(v.qs) || !v.qs.length) return F.paperSlide(v, ctx, t);
      var qs = v.qs, n = qs.length, task = v.task === "make" ? "make" : "count";
      var head = F.ease(F.phase(t, 0, 0.1)), posed = F.ease(F.phase(t, 0.04, 0.16));
      // the board's area is about 1136 x 476 px, the heading in it: one tile per amount, as large as its pieces allow
      var prompt = v.prompt || tx[task] || tx.prompt, hd = heading(prompt, 1136), H = 476 - 18 - hd.h;
      var cols = n <= 4 ? n : 3, rws = Math.ceil(n / cols);
      var sz = sizes(qs, task, (1136 - (cols - 1) * 20) / cols - 44, (H - (rws - 1) * 16) / rws - 34), fs = sz[1], h = sz[0];
      var a = 0.18, b = 0.96, slot = (b - a) / n;
      var list = qs.map(function (q, k) {
        var P = clamp01((t - a - slot * k) / (slot * 0.94));
        return "<div class=\"sl-card smo-one\"" + F.enter(posed, 12) + ">" + one(q, v, P, k, ctx, task) + "</div>";
      }).join("");
      return "<div class=\"sl sl-money\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + styled(hd.style, F.enter(head, 12)) + ">" + K.show(prompt, ctx) + "</div>" +
        "<div class=\"smo-list\" style=\"grid-template-columns:repeat(" + cols + ",minmax(0,1fr));font-size:" + fs + "px;--smo-h:" + h + "px\">" + list + "</div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
