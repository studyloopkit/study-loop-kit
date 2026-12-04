/* number_line — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the
 * same t, every text escaped. The line is drawn here in the stage's ink (currentColor), always left to right with the
 * smallest number on the left, as in the book (also on an Arabic page), its ticks and labels first. Then question by
 * question:
 *   read     the arrow lights and its number appears over it, and in the answer row (1 = 340);
 *   place    the number drops onto its tick;
 *   compare  both numbers are marked on the line, then the sign is written between them;
 *   add/sub  a jump grows from the start to where it lands (+30 over it), then the result is written.
 * At t = 1 every answer is shown.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.number_line = SLK.components.number_line || {};

  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function r1(x) { return String(Math.round(x * 10) / 10); }
  function X(v, k) { return 30 + k * (540 / v.m); }
  function XV(v, x) { return 30 + (x - v.min) / (v.max - v.min) * 540; }

  // the bare line: axis, arrowhead, ticks, labels (SVG string, currentColor)
  function base(v, ctx) {
    var K = SLK.kit, s = "<line x1=\"14\" y1=\"74\" x2=\"590\" y2=\"74\" stroke=\"currentColor\" stroke-width=\"3\"/>" +
      "<path d=\"M588 65 L603 74 L588 83 Z\" fill=\"currentColor\"/>";
    for (var k = 0; k <= v.m; k++) {
      var x = r1(X(v, k)), big = (v.labels || []).indexOf(k) >= 0;
      s += "<line x1=\"" + x + "\" y1=\"" + (big ? 60 : 65) + "\" x2=\"" + x + "\" y2=\"" + (big ? 88 : 83) + "\" stroke=\"currentColor\" stroke-width=\"" + (big ? 3.5 : 2.5) + "\"/>";
      if (big) s += "<text x=\"" + x + "\" y=\"120\" text-anchor=\"middle\" font-size=\"27\" font-weight=\"700\" fill=\"currentColor\">" +
        K.show(String(v.min + k * v.step), ctx) + "</text>";
    }
    return s;
  }

  // an arrow down to x with a text over it; p = 0..1 (fades and drops in)
  function arrow(x, txt, p, cls, row) {
    var K = SLK.kit, top = row ? 4 : 30, op = p >= 1 ? "" : " opacity=\"" + r1(p) + "\"";
    var dy = p >= 1 ? "" : " transform=\"translate(0 " + r1(-18 * (1 - p)) + ")\"";
    return "<g class=\"snl-mk " + cls + "\"" + op + dy + "><path d=\"M" + r1(x) + " 60 L" + r1(x - 9) + " 46 L" + r1(x - 3) + " 46 L" + r1(x - 3) + " " +
      (top + 8) + " L" + r1(x + 3) + " " + (top + 8) + " L" + r1(x + 3) + " 46 L" + r1(x + 9) + " 46 Z\"/>" +
      (txt === "" ? "" : "<text x=\"" + r1(x) + "\" y=\"" + top + "\" text-anchor=\"middle\" font-size=\"27\" font-weight=\"700\">" + K.esc(txt) + "</text>") + "</g>";
  }

  // texts of close marks go up a row so they never print over each other: row per mark index
  function rows(xs, texts) {
    var order = xs.map(function (x, i) { return i; }).sort(function (a, b) { return xs[a] - xs[b]; }), last = [-1e9, -1e9], out = [];
    order.forEach(function (i) {
      var half = String(texts[i]).length * 8 + 4, x = xs[i], row = x - half < last[0] ? (x - half < last[1] ? 0 : 1) : 0;
      last[row] = x + half;
      out[i] = row;
    });
    return out;
  }

  function svg(inner, maxH) {
    return "<svg class=\"snl-svg\" viewBox=\"0 -40 606 172\" role=\"img\" aria-hidden=\"true\" style=\"max-height:" + maxH + "px\">" + inner + "</svg>";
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
      /* the line as wide as the board, its answers in one row of large cards under it */
      ".sl-number_line{gap:16px}",
      ".snl-wrap{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:16px}",
      ".snl-svg{display:block;width:100%;height:auto;max-height:322px;direction:ltr;font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;overflow:visible}",
      ".snl-mk{fill:var(--fs-accent,#0b6e60)}",
      ".snl-mk.on{filter:drop-shadow(0 0 5px rgba(183,121,31,.95))}",
      ".snl-jump{fill:none;stroke:var(--fs-accent,#0b6e60);stroke-width:4;stroke-linecap:round}",
      ".snl-jt{fill:var(--fs-accent,#0b6e60)}",
      ".snl-dot{fill:currentColor}.snl-dot.on{fill:var(--fs-accent,#0b6e60)}",
      ".snl-row{display:flex;flex-wrap:wrap;justify-content:center;gap:12px 24px;font-size:38px;line-height:1.3;font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700}",
      ".snl-row .sl-card{padding:7px .6em 9px;display:inline-flex;align-items:center;gap:.3em;border-radius:20px}",
      ".snl-n{color:#6b6257;font-size:.7em}",
      ".snl-a{color:#0b6e60;display:inline-block;min-width:1.2em;text-align:center}",
      ".snl-sign{display:inline-block;min-width:1.3em;text-align:center;color:#0b6e60;border:3px dashed #d8cdb9;border-radius:999px;line-height:1.2}",
      ".snl-sign.done{border-style:solid;border-color:#0b6e60}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    // the zoom at which the slide (drawn for the board's area, 1152 x 482 px) fits a w x h slot of a layout
    fit: function (v, ctx, w, h) { return Math.max(0.3, Math.min(1, w / 1152, h / 482)); },

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, tx = C.text(ctx);
      if (v.problem || !v.m || !Array.isArray(v.qs)) return F.paperSlide(v, ctx, t);
      var qs = v.qs, n = qs.length, head = F.ease(F.phase(t, 0, 0.1)), lineIn = F.ease(F.phase(t, 0.04, 0.16));
      var a = 0.2, b = 0.95, slot = n ? (b - a) / n : 1;
      var P = qs.map(function (q, i) { return clamp01((t - a - slot * i) / (slot * 0.9)); });
      var cur = -1;
      P.forEach(function (p, i) { if (p > 0 && p < 1) cur = i; });
      var marks = "", row = "", num = function (i) { return "<span class=\"snl-n\">" + K.show(String(i + 1), ctx) + "</span>"; };
      if (v.task === "compare") {
        var shownI = -1;
        P.forEach(function (p, i) { if (p > 0) shownI = i; });
        if (shownI >= 0) {
          var q = qs[shownI], pA = F.ease(F.phase(P[shownI], 0, 0.35)), pB = F.ease(F.phase(P[shownI], 0.2, 0.55));
          var xa = XV(v, q.a), xb = XV(v, q.b), rr = rows([xa, xb], [q.a, q.b]);
          marks = arrow(xa, K.digits(String(q.a), ctx), pA, "on", rr[0]) + arrow(xb, K.digits(String(q.b), ctx), pB, "", rr[1]);
        }
        row = qs.map(function (q, i) {
          var ps = F.ease(F.phase(P[i], 0.6, 0.9));
          return "<span class=\"sl-card\" dir=\"ltr\"" + F.enter(lineIn, 10) + ">" + K.show(String(q.a), ctx) +
            " <span class=\"snl-sign" + (ps >= 1 ? " done" : "") + "\"><span" + SLK.act.land(ps, 20) + ">" + K.esc(q.sign) + "</span></span> " +
            K.show(String(q.b), ctx) + "</span>";
        }).join("");
      } else if (v.task === "add" || v.task === "sub") {
        var lastI = -1;
        P.forEach(function (p, i) { if (p > 0) lastI = i; });
        qs.forEach(function (q, i) {
          if (i !== lastI) return; // one jump at a time: the answers stay in the row below
          var k0 = (q.from - v.min) / v.step, x0 = X(v, k0), x1 = X(v, q.k);
          var grow = F.ease(F.phase(P[i], 0.15, 0.65)), h = Math.min(70, 26 + Math.abs(x1 - x0) * 0.25), mid = (x0 + x1) / 2;
          marks += "<circle class=\"snl-dot\" cx=\"" + r1(x0) + "\" cy=\"74\" r=\"8\"" + (P[i] >= 1 ? "" : " opacity=\"" + r1(F.ease(F.phase(P[i], 0, 0.15))) + "\"") + "/>" +
            "<path class=\"snl-jump\" pathLength=\"1\" stroke-dasharray=\"1\" stroke-dashoffset=\"" + r1(1 - grow) + "\" d=\"M" + r1(x0) + " 66 Q" + r1(mid) + " " + r1(66 - 2 * h) + " " + r1(x1) + " 66\"/>";
          if (grow > 0.5) marks += "<text class=\"snl-jt\" x=\"" + r1(mid) + "\" y=\"" + r1(66 - h - 8) + "\" text-anchor=\"middle\" font-size=\"24\" font-weight=\"700\"" +
            (grow >= 1 ? "" : " opacity=\"" + r1((grow - 0.5) * 2) + "\"") + ">" + K.esc(K.digits(q.op + q.d, ctx)) + "</text>";
          var land = F.ease(F.phase(P[i], 0.65, 0.9));
          if (land > 0) marks += "<circle class=\"snl-dot on\" cx=\"" + r1(x1) + "\" cy=\"74\" r=\"8\"" + (land >= 1 ? "" : " opacity=\"" + r1(land) + "\"") + "/>";
        });
        row = qs.map(function (q, i) {
          var ps = F.ease(F.phase(P[i], 0.7, 0.95));
          return "<span class=\"sl-card\"" + F.enter(lineIn, 10) + ">" + num(i) + " <span dir=\"ltr\">" + K.show(q.from + " " + q.op + " " + q.d, ctx) +
            " = <span class=\"snl-a\"><span" + SLK.act.land(ps, 20) + ">" + K.show(String(q.x), ctx) + "</span></span></span></span>";
        }).join("");
      } else if (v.task === "place") {
        var xs = qs.map(function (q) { return X(v, q.k); }), rr2 = rows(xs, qs.map(function (q) { return q.x; }));
        qs.forEach(function (q, i) {
          var p = F.ease(F.phase(P[i], 0.1, 0.8));
          if (p > 0) marks += arrow(xs[i], K.digits(String(q.x), ctx), p, i === cur ? "on" : "", rr2[i]);
        });
        row = qs.slice().sort(function (x, y) { return x.x - y.x; }).map(function (q) {
          var i = qs.indexOf(q), placed = P[i] >= 0.8;
          return "<span class=\"sl-card" + (placed ? " sl-dim" : "") + "\" dir=\"ltr\"" + F.enter(lineIn, 10) + ">" + K.show(String(q.x), ctx) + "</span>";
        }).join("");
        if (t >= 1) row = "";
      } else { // read
        var xs2 = qs.map(function (q) { return X(v, q.k); });
        qs.forEach(function (q, i) {
          var ans = F.ease(F.phase(P[i], 0.2, 0.75));
          var txt = ans >= 0.5 ? K.digits(String(q.x), ctx) : K.digits(String(i + 1), ctx);
          marks += arrow(xs2[i], txt, Math.max(lineIn, 0), i === cur ? "on" : "", rows(xs2, qs.map(function (x) { return x.x; }))[i]);
        });
        row = qs.map(function (q, i) {
          var ps = F.ease(F.phase(P[i], 0.4, 0.9));
          return "<span class=\"sl-card\"" + F.enter(lineIn, 10) + ">" + num(i) + " = <span class=\"snl-a\" dir=\"ltr\"><span" + SLK.act.land(ps, 20) + ">" +
            K.show(String(q.x), ctx) + "</span></span></span>";
        }).join("");
      }
      var ask = v.task === "add" || v.task === "sub" ? tx[v.task] : v.task === "place" ? tx.place : tx[v.task] || "";
      // the answers' size: the largest at which their cards stand in one row of the board (else two rows), and the
      // line takes the height that is left (the area under the heading: about 1136 x 400 px)
      var em = qs.reduce(function (sum, q) {
        var len = function (x) { return String(x === undefined ? "" : x).length * 0.6; };
        return sum + 1.2 + (v.task === "compare" ? len(q.a) + len(q.b) + 2.3 : v.task === "add" || v.task === "sub" ? len(q.from) + len(q.d) + len(q.x) + 3.4 :
          v.task === "place" ? len(q.x) : len(q.x) + 1.8);
      }, 0);
      var rfs = [44, 40, 36, 32].filter(function (f) { return em * f + (n - 1) * 24 <= 1120; })[0] || 30;
      var rrows = rfs > 30 ? 1 : Math.max(1, Math.ceil((em * 30 + (n - 1) * 24) / 1120));
      var prompt = v.prompt || ask || tx.prompt, hd = heading(prompt, 1136), H = 476 - 16 - hd.h;
      var lineH = Math.max(150, Math.min(322, H - 16 - rrows * (rfs * 1.3 + 20) - (rrows - 1) * 12));
      return "<div class=\"sl sl-number_line\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + styled(hd.style, F.enter(head, 12)) + ">" + K.show(prompt, ctx) + "</div>" +
        "<div class=\"snl-wrap\"><div" + F.enter(lineIn, 10) + ">" + svg(base(v, ctx) + marks, row ? lineH : Math.min(322, H)) + "</div>" +
        (row ? "<div class=\"snl-row\" style=\"font-size:" + rfs + "px\">" + row + "</div>" : "") + "</div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
