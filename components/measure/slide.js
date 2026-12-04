/* measure — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the same
 * t, every text escaped. The ruler, scale and jug are the component's own pictures. Question after question:
 *   read     the picture stands; the reading is written unit by unit (the centimetres, then the millimetres);
 *   convert  the measure stands; the rule that links its two units comes in (1 m = 100 cm), then the answer,
 *            unit by unit.
 * Measures are written left to right, as in the book, units as the lesson's language writes them. At t = 1 every
 * answer is shown.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.measure = SLK.components.measure || {};

  var RULE = { "m|cm": 100, "cm|mm": 10, "m|mm": 1000, "kg|g": 1000, "L|cL": 100 };

  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

  // "1 m = 100 cm" for the two units of a conversion, or ""
  function rule(q, ctx) {
    var us = [];
    (q.given || []).forEach(function (g) { if (us.indexOf(g[1]) < 0) us.push(g[1]); });
    (q.ask || []).forEach(function (u) { if (us.indexOf(u) < 0) us.push(u); });
    if (us.length !== 2) return "";
    var f = RULE[us[0] + "|" + us[1]], big = us[0], small = us[1];
    if (!f) { f = RULE[us[1] + "|" + us[0]]; big = us[1]; small = us[0]; }
    return f ? "1 " + C.unit(big, ctx) + " = " + f + " " + C.unit(small, ctx) : "";
  }

  // widths in em of the measure line's parts (Baloo: digits and Latin unit letters; a gap is 1.6 em or its digits)
  function resEm(q, ctx) {
    return (q.ask || []).reduce(function (m, u, j) {
      return m + (j ? 0.3 : 0) + Math.max(1.6, String(q.answer[j]).length * 0.62) + 0.3 + String(C.unit(u, ctx)).length * 0.6;
    }, 0);
  }
  function givEm(q, ctx) { return String(C.given(q, ctx)).length * 0.58 + 1.1; }

  function one(q, P, i, ctx) {
    var F = SLK.film, K = SLK.kit, tx = C.text(ctx), conv = q.task !== "read";
    var hint = conv ? rule(q, ctx) : "", k = (q.ask || []).length, from = conv && hint ? 0.4 : 0.15;
    var pr = F.ease(F.phase(P, 0.05, 0.35));
    var blanks = (q.ask || []).map(function (u, j) {
      var p = F.ease(F.phase(P, from + (1 - from) * j / k, from + (1 - from) * (j + 0.85) / k));
      return "<span class=\"sms-gap" + (p >= 1 ? " done" : "") + "\"><span" + SLK.act.land(p, 24) + ">" + K.show(String(q.answer[j]), ctx) + "</span></span> " +
        K.esc(C.unit(u, ctx));
    }).join(" ");
    // a conversion's two sides stay whole: on a narrow card the answer side goes under the given one
    var line = conv ? "<div class=\"sms-line\" dir=\"ltr\"><span class=\"sms-part\">" + K.show(C.given(q, ctx), ctx) + " =</span> <span class=\"sms-part\">" + blanks + "</span></div>" :
      "<div class=\"sms-line\" dir=\"ltr\"><span class=\"sms-part\">" + blanks + "</span></div>";
    var pic = !conv && q.pic && typeof C.pic === "function" ? "<div class=\"sms-pic" + (q.pic.kind === "ruler" ? " sms-ruler" : "") + "\">" + C.svgHtml(C.pic(q.pic, ctx)) + "</div>" : "";
    var ask = !conv && tx.read && tx.read[q.qty] ? "<div class=\"sms-ask\">" + K.esc(tx.read[q.qty]) + "</div>" : "";
    return "<b class=\"sms-no\">" + K.show(String(i + 1), ctx) + "</b><div class=\"sms-body\">" + (ask || pic ? "<div class=\"sms-fig\">" + ask + pic + "</div>" : "") + line +
      (hint ? "<div class=\"sms-rule\" dir=\"ltr\"" + F.enter(pr, 8) + ">" + K.show(hint, ctx) + "</div>" : "") + "</div>";
  }

  C.slide = {
    css: [
      /* each question is a card; the cards share the board: rulers lie in rows (the ruler, its reading beside it),
         a scale or a jug stands in a column as tall as the board, conversions are written very large */
      ".sl-measure{gap:12px}",
      ".sms-list{flex:1;min-height:0;display:grid;gap:12px 18px;align-content:center}",
      ".sms-one{position:relative;display:flex;align-items:center;justify-content:center;padding:10px 22px 12px;border-radius:26px;min-width:0;min-height:0}",
      ".sms-no{position:absolute;top:10px;inset-inline-start:12px;min-width:36px;height:36px;padding:0 8px;border-radius:999px;background:#0b6e60;color:#fff;font-size:22px;line-height:36px;text-align:center}",
      ".sms-body{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-width:0;flex:1}",
      ".sms-rows .sms-body{flex-direction:row;gap:44px}",
      ".sms-fig{display:flex;flex-direction:column;align-items:center;gap:4px;min-width:0;flex:none;max-width:100%}",
      ".sms-ask{font-size:24px;line-height:1.25;color:#6b6257;font-weight:600}",
      ".sms-pic svg{display:block;max-width:100%;height:var(--sms-h,150px);width:auto}",
      ".sms-pic.sms-ruler svg{height:var(--sms-r,120px)}",
      ".sms-line{font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;line-height:1.25;text-align:center}",
      ".sms-rows .sms-fig+.sms-line{min-width:var(--sms-lw,0px)}",
      ".sms-part{display:inline-block;white-space:nowrap}",
      ".sms-gap{display:inline-block;min-width:1.6em;text-align:center;border-bottom:.08em dashed #cbbfa9;color:#0b6e60}",
      ".sms-gap.done{border-bottom-style:solid;border-bottom-color:#0b6e60}",
      ".sms-gap span{display:inline-block}",
      ".sms-rule{flex:none;font-size:max(22px,.5em);font-weight:700;color:#b45309;background:#fff7ea;border:3px solid currentColor;border-radius:999px;padding:.05em .8em .1em;white-space:nowrap}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    // the zoom at which the slide, planned for the board's area (1152 x 482 px), fits a smaller w x h slot of a layout
    fit: function (v, ctx, w, h) { return Math.max(0.3, Math.min(1, w / 1152, h / 482)); },

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit;
      if (v.problem || !Array.isArray(v.qs) || !v.qs.length) return F.paperSlide(v, ctx, t);
      var qs = v.qs, n = qs.length, head = F.ease(F.phase(t, 0, 0.1)), posed = F.ease(F.phase(t, 0.04, 0.16));
      // the board's plan (1152 x 413 px under the prompt)
      var isPic = function (q) { return q.task === "read" && !!q.pic; };
      var tallPic = qs.some(function (q) { return isPic(q) && q.pic.kind !== "ruler"; }), anyPic = qs.some(isPic);
      var mode = tallPic || (n === 1 && anyPic) ? "cols" : n <= 3 ? "rows" : "grid";
      var cols = mode === "rows" ? 1 : mode === "cols" ? (n <= 4 ? n : 3) : n === 4 || !anyPic ? 2 : 3, rws = Math.ceil(n / cols);
      var cardW = (1152 - (cols - 1) * 18) / cols, cardH = (413 - (rws - 1) * 12) / rws;
      var res = 1, whole = 1, part = 1;
      qs.forEach(function (q) {
        var r = resEm(q, ctx), g = q.task === "read" ? 0 : givEm(q, ctx);
        if (q.task === "read") res = Math.max(res, r);
        whole = Math.max(whole, g + r); part = Math.max(part, g, r);
      });
      var fs, h, rh, lw = 0;
      if (mode === "rows") {
        rh = n === 1 ? 150 : n === 2 ? 120 : 84;
        fs = n === 1 ? 104 : n === 2 ? 84 : 62;
        if (n === 1) cardH = 300;
        // a ruler's row: the ruler, then its reading; a conversion's row: the line, then its rule
        fs = Math.floor(Math.min(fs, anyPic ? (1152 - 44 - 44 - rh * 5.34) / res : fs, (1152 - 44 - 44 - 290) / whole));
        lw = Math.round(res * fs);
        h = rh;
      } else {
        var cap = rws === 1 ? 80 : 54, wfs = (cardW - 48) / whole;
        fs = Math.floor(Math.min(cap, wfs >= 40 ? wfs : (cardW - 48) / part));
        var room = cardH - 24 - 34 - fs * 1.25 - 8; // a picture's card: its instruction, the picture, its reading on one line
        h = Math.floor(Math.max(60, Math.min(300, room)));
        rh = Math.floor(Math.max(48, Math.min(room, (cardW - 48) / 5.34, 180)));
      }
      fs = Math.max(26, fs);
      var a = 0.18, b = 0.96, slot = (b - a) / n;
      var list = qs.map(function (q, k) {
        var P = clamp01((t - a - slot * k) / (slot * 0.94));
        return "<div class=\"sl-card sms-one\"" + F.enter(posed, 12) + ">" + one(q, P, k, ctx) + "</div>";
      }).join("");
      return "<div class=\"sl sl-measure\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(C.prompt(v, ctx), ctx) + "</div>" +
        "<div class=\"sms-list sms-" + mode + "\" style=\"grid-template-columns:repeat(" + cols + ",minmax(0,1fr));grid-template-rows:repeat(" + rws + ",minmax(0," + Math.floor(cardH) +
        "px));font-size:" + fs + "px;--sms-h:" + h + "px;--sms-r:" + rh + "px;--sms-lw:" + lw + "px\">" + list + "</div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
