/* clock — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the same t,
 * every text escaped. Clock after clock, the hour hand first, then the minute hand, as the book reads a clock:
 *   read  the clocks stand with their hands; the short hand lights and the hours are written, then the long hand
 *         lights and the minutes are written;
 *   set   the time stands written; the short hand turns from where it starts to its hour, then the long hand turns
 *         to its minutes.
 * The dial is drawn here (its colours are classes, so a film style can restyle it). At t = 1 every time is shown.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.clock = SLK.components.clock || {};

  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function r1(x) { return String(Math.round(x * 10) / 10); }

  var DIAL = {};
  function dial(ctx) { // ring and ticks (numbers apart: they go over the hands)
    var d = ctx && ctx.digits === "eastern" ? "e" : "w";
    if (DIAL[d]) return DIAL[d];
    var K = SLK.kit, ring = "<circle class=\"sck-face\" cx=\"100\" cy=\"100\" r=\"94\" stroke-width=\"4\"/>", nums = "";
    for (var i = 0; i < 60; i++) {
      var a = i * 6 * Math.PI / 180, big = i % 5 === 0, r0 = big ? 80 : 85;
      ring += "<line class=\"sck-tick\" x1=\"" + r1(100 + r0 * Math.sin(a)) + "\" y1=\"" + r1(100 - r0 * Math.cos(a)) + "\" x2=\"" + r1(100 + 90 * Math.sin(a)) +
        "\" y2=\"" + r1(100 - 90 * Math.cos(a)) + "\" stroke-width=\"" + (big ? 3 : 1.2) + "\"/>";
    }
    for (var k = 1; k <= 12; k++) {
      var b = k * 30 * Math.PI / 180;
      nums += "<text class=\"sck-num\" x=\"" + r1(100 + 66 * Math.sin(b)) + "\" y=\"" + r1(100 - 66 * Math.cos(b) + 8) + "\" text-anchor=\"middle\" font-size=\"22\" font-weight=\"700\" stroke-width=\"4\" paint-order=\"stroke\">" +
        K.esc(K.digits(String(k), ctx)) + "</text>";
    }
    DIAL[d] = [ring, nums];
    return DIAL[d];
  }
  function hand(angle, len, width, cls) {
    return "<line class=\"" + cls + "\" x1=\"100\" y1=\"100\" x2=\"100\" y2=\"" + (100 - len) + "\" stroke-width=\"" + width + "\" stroke-linecap=\"round\" transform=\"rotate(" + r1(angle) + " 100 100)\"/>";
  }
  // the time in two parts (hours, minutes) that join into C.timeText
  function parts(h, m, ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase(), mm = (m < 10 ? "0" : "") + m;
    if (l === "ar") return [h + " سا", m ? " " + m + " د" : ""];
    if (l === "fr") return [h + " h", m ? " " + mm : ""];
    return m ? [h + ":", mm] : [h + " o’clock", ""];
  }

  function one(q, task, P, ctx) {
    var F = SLK.film, K = SLK.kit, d = dial(ctx);
    var pH = F.ease(F.phase(P, 0.05, 0.42)), pM = F.ease(F.phase(P, 0.5, 0.88));
    var hA = (q.h % 12) * 30 + q.m * 0.5, mA = q.m * 6, hh, mh, litH = P > 0 && P < 0.5, litM = P >= 0.5 && P < 1;
    if (task === "set") {
      var s = q.start || { h: 12, m: 0 }, sH = (s.h % 12) * 30 + s.m * 0.5, sM = s.m * 6;
      var dH = ((hA - sH) % 360 + 360) % 360, dM = ((mA - sM) % 360 + 360) % 360; // always clockwise
      // the hands turn and settle with a small spring, like a clock set by hand (SLK.act)
      hh = sH + dH * SLK.act.settle(F.phase(P, 0.05, 0.42)); mh = sM + dM * SLK.act.settle(F.phase(P, 0.5, 0.88));
    } else { hh = hA; mh = mA; }
    var svg = "<svg class=\"sck-svg\" viewBox=\"0 0 200 200\" role=\"img\" aria-hidden=\"true\">" + d[0] +
      hand(hh, 46, 9, "sck-hour" + (litH ? " lit" : "")) + hand(mh, 72, 5.5, "sck-min" + (litM ? " lit" : "")) + d[1] +
      "<circle class=\"sck-pin\" cx=\"100\" cy=\"100\" r=\"6\"/></svg>";
    var tp = parts(q.h, q.m, ctx), txt;
    if (task === "set") txt = "<span>" + K.show(tp[0] + tp[1], ctx) + "</span>";
    else {
      var a = F.ease(F.phase(P, 0.3, 0.48)), b = F.ease(F.phase(P, 0.78, 0.96));
      txt = "<span class=\"sck-h\"" + F.enter(a, -10) + ">" + K.show(tp[0], ctx) + "</span>" +
        (tp[1] ? "<span class=\"sck-m\"" + F.enter(b, -10) + ">" + K.show(tp[1], ctx) + "</span>" : "");
    }
    return svg + "<div class=\"sck-time\" dir=\"" + (String(ctx.lang).slice(0, 2) === "ar" ? "rtl" : "ltr") + "\">" + txt + "</div>";
  }

  // a time's width in em (Baloo digits, a short word for the unit)
  function wide(s) {
    var w = 0;
    Array.from(String(s)).forEach(function (ch) { w += /\d/.test(ch) ? 0.62 : ch === " " ? 0.26 : /[:’']/.test(ch) ? 0.3 : 0.56; });
    return w;
  }

  C.slide = {
    css: [
      /* each clock is a card that shares the board: one clock stands beside its time written very large; two or three
         stand side by side, the time under the dial; four to six in two rows, the time beside the dial */
      ".sl-clock{gap:12px}",
      ".sck-grid{flex:1;min-height:0;display:grid;gap:12px 22px;align-content:center;justify-content:center}",
      ".sck-one{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:12px 18px 14px;border-radius:28px;min-width:0}",
      ".sck-wide .sck-one{flex-direction:row;gap:16px;padding:6px 16px 8px}",
      ".sck-solo .sck-one{flex-direction:row;gap:60px;padding:14px 64px 18px}",
      ".sck-svg{display:block;flex:none;width:var(--sck-w,280px);height:var(--sck-w,280px);direction:ltr;font-family:\"Readex\",system-ui,sans-serif}",
      ".sck-face{fill:#fffdf8;stroke:#2b2620}",
      ".sck-tick{stroke:#2b2620}",
      ".sck-num{fill:#2b2620;stroke:#fffdf8}",
      ".sck-pin{fill:#2b2620}",
      ".sck-hour{stroke:#c2410c}.sck-min{stroke:#0b6e60}",
      ".sck-hour.lit,.sck-min.lit{filter:drop-shadow(0 0 4px rgba(183,121,31,.95))}",
      ".sck-time{font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;min-height:1.2em;line-height:1.2;white-space:nowrap;text-align:center}",
      ".sck-solo .sck-time{min-width:var(--sck-t,0px)}",
      ".sck-time span{display:inline-block;white-space:pre}",
      ".sck-two .sck-time{white-space:normal;flex:1;min-width:0}.sck-two .sck-time span{display:block;white-space:normal}",
      ".sck-h{color:#c2410c}.sck-m{color:#0b6e60}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    // the zoom at which the slide, planned for the board's area (1152 x 482 px), fits a smaller w x h slot of a layout
    fit: function (v, ctx, w, h) { return Math.max(0.3, Math.min(1, w / 1152, h / 482)); },

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, tx = C.text(ctx);
      if (v.problem || !Array.isArray(v.qs) || !v.qs.length) return F.paperSlide(v, ctx, t);
      var qs = v.qs, n = qs.length, head = F.ease(F.phase(t, 0, 0.1)), posed = F.ease(F.phase(t, 0.04, 0.16));
      // the longest time as it is written (em), then the board's plan (1152 x 413 px under the prompt): the dial's
      // side and the time's size (the time is the answer: 80 px and more while the row allows it)
      var tw = qs.reduce(function (m, q) { return Math.max(m, wide(parts(q.h, q.m, ctx).join(""))); }, 1);
      var cols = n <= 3 ? n : n === 4 ? 2 : 3, rws = Math.ceil(n / cols), mode = n === 1 ? "solo" : rws === 1 ? "row" : "wide";
      var cardW = (1152 - 22 * (cols - 1)) / cols, w, fs, two = false;
      if (mode === "solo") { w = 372; fs = Math.max(72, Math.min(132, Math.floor(540 / tw))); }
      else if (mode === "row") { fs = Math.max(48, Math.min(88, Math.floor((cardW - 44) / tw))); w = Math.floor(Math.min(cardW - 44, 413 - 30 - 6 - fs * 1.2)); }
      else {
        w = 184; fs = Math.floor((cardW - 36 - w - 16) / tw);
        if (fs < 44) { two = true; fs = 46; } // hours over minutes beside the dial
        fs = Math.min(72, fs);
      }
      var a = 0.18, b = 0.96, slot = (b - a) / n;
      var cards = qs.map(function (q, k) {
        var P = clamp01((t - a - slot * k) / (slot * 0.94));
        return "<div class=\"sl-card sck-one\"" + F.enter(posed, 12) + ">" + one(q, v.task, P, ctx) + "</div>";
      }).join("");
      var ask = v.task === "set" ? tx.set : tx.read;
      return "<div class=\"sl sl-clock\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(v.prompt || ask || tx.prompt, ctx) + "</div>" +
        "<div class=\"sck-grid sck-" + mode + (two ? " sck-two" : "") + "\" style=\"grid-template-columns:repeat(" + cols + "," + (mode === "solo" ? "auto" : "minmax(0,1fr)") +
        ");font-size:" + fs + "px;--sck-w:" + w + "px" + (mode === "solo" ? ";--sck-t:" + Math.round(tw * fs) + "px" : "") + "\">" + cards + "</div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
