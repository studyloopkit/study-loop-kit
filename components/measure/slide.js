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

  function one(q, P, i, ctx) {
    var F = SLK.film, K = SLK.kit, tx = C.text(ctx), conv = q.task !== "read";
    var hint = conv ? rule(q, ctx) : "", k = (q.ask || []).length, from = conv && hint ? 0.4 : 0.15;
    var pr = F.ease(F.phase(P, 0.05, 0.35));
    var blanks = (q.ask || []).map(function (u, j) {
      var p = F.ease(F.phase(P, from + (1 - from) * j / k, from + (1 - from) * (j + 0.85) / k));
      return "<span class=\"sms-gap" + (p >= 1 ? " done" : "") + "\"><span" + SLK.act.land(p, 24) + ">" + K.show(String(q.answer[j]), ctx) + "</span></span> " +
        K.esc(C.unit(u, ctx));
    }).join(" ");
    var line = conv ? "<div class=\"sms-line\" dir=\"ltr\">" + K.show(C.given(q, ctx), ctx) + " = " + blanks + "</div>" :
      "<div class=\"sms-line\" dir=\"ltr\">" + blanks + "</div>";
    var pic = !conv && q.pic && typeof C.pic === "function" ? "<div class=\"sms-pic\">" + C.svgHtml(C.pic(q.pic, ctx)) + "</div>" : "";
    var ask = !conv && tx.read && tx.read[q.qty] ? "<div class=\"sms-ask\">" + K.esc(tx.read[q.qty]) + "</div>" : "";
    return "<b class=\"sms-no\">" + K.show(String(i + 1), ctx) + "</b><div class=\"sms-body\">" + ask + pic + line +
      (hint ? "<div class=\"sms-rule\" dir=\"ltr\"" + F.enter(pr, 8) + ">" + K.show(hint, ctx) + "</div>" : "") + "</div>";
  }

  C.slide = {
    css: [
      ".sms-list{flex:1;min-height:0;display:grid;gap:12px 22px;align-content:center}",
      ".sms-one{display:flex;align-items:center;gap:16px;padding:10px 18px;min-width:0;min-height:0}",
      ".sms-no{color:#6b6257;font-size:.8em;align-self:flex-start}",
      ".sms-body{display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0;flex:1}",
      ".sms-ask{font-size:.66em;color:#6b6257;font-weight:600}",
      ".sms-pic svg{display:block;max-width:100%;height:var(--sms-h,150px);width:auto}",
      ".sms-line{font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;line-height:1.3;white-space:nowrap}",
      ".sms-gap{display:inline-block;min-width:1.6em;text-align:center;border-bottom:.08em dashed #cbbfa9;color:#0b6e60}",
      ".sms-gap.done{border-bottom-style:solid;border-bottom-color:#0b6e60}",
      ".sms-gap span{display:inline-block}",
      ".sms-rule{font-size:.66em;font-weight:700;color:#b45309;border:2px solid currentColor;border-radius:999px;padding:0 .7em}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit;
      if (v.problem || !Array.isArray(v.qs) || !v.qs.length) return F.paperSlide(v, ctx, t);
      var qs = v.qs, n = qs.length, head = F.ease(F.phase(t, 0, 0.1)), posed = F.ease(F.phase(t, 0.04, 0.16));
      var pics = qs.some(function (q) { return q.task === "read"; });
      var cols = n <= (pics ? 2 : 3) ? 1 : 2, rws = Math.ceil(n / cols);
      var fs = rws <= 2 ? 48 : rws === 3 ? 38 : 34, h = rws <= 1 ? 260 : rws === 2 ? 150 : 92;
      var a = 0.18, b = 0.96, slot = (b - a) / n;
      var list = qs.map(function (q, k) {
        var P = clamp01((t - a - slot * k) / (slot * 0.94));
        return "<div class=\"sl-card sms-one\"" + F.enter(posed, 12) + ">" + one(q, P, k, ctx) + "</div>";
      }).join("");
      return "<div class=\"sl sl-measure\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(C.prompt(v, ctx), ctx) + "</div>" +
        "<div class=\"sms-list\" style=\"grid-template-columns:repeat(" + cols + ",minmax(0,1fr));font-size:" + fs + "px;--sms-h:" + h + "px\">" + list + "</div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
