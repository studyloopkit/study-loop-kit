/* sequence — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the same
 * t, every lesson text escaped. The steps arrive in the right order, numbered: on a time line (timeline: true, oldest
 * at the start side, so on the right in Arabic: the country's way) the line draws itself first, then each dated chip
 * drops onto it with a ripple where it lands; else as a numbered list, each number popping and its card sliding in
 * from the reading start (SLK.act). At t = 1 the whole order is shown (the answer), nothing moving.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.sequence = SLK.components.sequence || {};

  var PROMPT = { ar: "أُرَتِّبُ.", fr: "Je range dans l’ordre.", en: "I put them in order." };

  // ---- sizes (estimates from the texts: no DOM here) -----------------------------------------------------------
  function plain(x) { return Array.from(String(x === undefined || x === null ? "" : x).replace(/[\u064b-\u065f\u0670\u0640]/g, "")).length; }
  function em(x) { return /[\u0600-\u06ff]/.test(String(x)) ? 0.5 : 0.56; }
  function lines(x, fs, w) { return Math.max(1, Math.ceil(plain(x) * em(x) * fs * 1.05 / w)); }
  function word(x) { return String(x).split(/\s+/).reduce(function (m, w) { return Math.max(m, plain(w) * (em(x) - 0.03)); }, 0); } // em
  // the heading: 44 px, smaller (down to 36 px) when a long prompt would not fit one line of w px; h = its height
  function heading(text, w) {
    var len = plain(text) * (em(text) - 0.04), fs = len * 44 <= w ? 44 : len * 40 <= w ? 40 : 36;
    return { h: Math.ceil(len * fs / w) * fs * 1.3, style: fs === 44 ? "" : "font-size:" + fs + "px" };
  }
  function styled(css, enter) { return !css ? enter : enter ? enter.replace(" style=\"", " style=\"" + css + ";") : " style=\"" + css + "\""; }

  C.slide = {
    css: [
      /* a time line as wide as the board, its dated chips as tall cards under it; a list as large numbered rows */
      ".sl-sequence{gap:16px}",
      ".ssq-tl{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:14px;position:relative;container-type:inline-size}",
      ".ssq-track{position:relative;height:14px;border-radius:7px;background:#e4dccd;box-shadow:inset 0 2px 3px rgba(90,50,10,.22)}",
      ".ssq-bar{position:absolute;inset:0;border-radius:7px;background:#0b6e60}",
      ".ssq-row{display:grid;gap:14px;align-items:stretch}",
      ".ssq-step{display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center;min-width:0}",
      ".ssq-step .sl-badge{font-size:30px}",
      ".ssq-step .sl-card{width:100%;flex:1;display:flex;align-items:center;justify-content:center;line-height:1.3;padding:12px .45em 14px;font-weight:600}",
      ".ssq-ends{display:flex;justify-content:space-between;font-size:26px;line-height:1.3;font-weight:700;color:#6b6257;margin:0 6px}",
      ".ssq-list{flex:1;min-height:0;display:grid;gap:12px 24px;align-content:center}",
      ".ssq-item{display:flex;align-items:center;gap:16px;min-width:0}",
      ".ssq-item .sl-card{flex:1;min-width:0;line-height:1.3;padding:.3em .8em .36em}",
      ".ssq-rip{position:absolute;top:50%;width:46px;height:46px;border-radius:50%;border:5px solid #0b6e60;box-sizing:border-box}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    // a time line: no answer up to the slide's own t = 0.35 (the arrow and its two ends: the chips are the answer);
    // a list shows its steps in order as a worked answer (no question part to hold)
    ask: function (v) { return v && v.timeline ? 0.35 : null; },

    // the zoom at which the slide fits a w x h slot of a layout: it is drawn for the board's area (1152 x 482 px;
    // a time line also for the narrower board of a question beat, 992 px)
    fit: function (v, ctx, w, h) { return Math.max(0.3, Math.min(1, w / (v && v.timeline ? 992 : 1152), h / 482)); },

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, A = SLK.act;
      var steps = typeof C.steps === "function" ? C.steps(v) : (v.steps || []), n = steps.length;
      var head = F.ease(F.phase(t, 0, 0.1));
      var ends = typeof C.ends === "function" ? C.ends(v, ctx) : null;
      var num = function (i) { return K.show(String(i + 1), ctx); };
      // the board's area: about 1136 x 476 px (a question beat keeps a column free: about 976 px wide), the heading in it
      var prompt = v.prompt || F.pick(ctx, PROMPT), hd = heading(prompt, v.timeline ? 976 : 1136), H = 476 - 16 - hd.h;
      var body;
      if (v.timeline) {
        // the arrow draws itself in the country's direction, then the dated chips drop onto it in order (SLK.act)
        var tdir = SLK.conventions ? SLK.conventions.timelineDir(ctx) : ctx.dir; // the country's way (SLK.conventions)
        var grow = A.win(t, 0.08, 0.34), origin = tdir === "rtl" ? "100% 50%" : "0 50%";
        var ps = A.stagger(t, n, 0.36, 0.94);
        // the chips' size: the largest at which the longest chip fits its column and the height left under the
        // line, on the narrow board of a question beat (992 px) and on the full one (1136 px); between the two it
        // follows the board's width (cqw: the time line is a size container)
        var room = H - (ends ? 48 : 0) - 28 - 58 - 4;
        var sizeAt = function (w) {
          for (var f = 46; f > 20; f -= 2) {
            var cw = (w - (n - 1) * 14) / Math.max(1, n) - 0.9 * f - 6;
            if (steps.every(function (s) { return word(s) * f <= cw && lines(s, f, cw) * f * 1.3 + 30 <= room; })) return f;
          }
          return 20;
        };
        var fs = sizeAt(992), fsWide = Math.max(fs, sizeAt(1136));
        var bar = grow >= 1 ? "transform:scaleX(1);transform-origin:" + origin : "transform:scaleX(" + A.n(A.inOut(grow)) + ");transform-origin:" + origin + ";--a:1";
        var rips = steps.map(function (s, i) {
          var r = A.win(ps[i], 0.55, 1);
          if (r <= 0 || r >= 1) return "";
          var fr = (i + 0.5) / n, x = (tdir === "rtl" ? 1 - fr : fr) * 100;
          return "<span class=\"ssq-rip\" aria-hidden=\"true\" style=\"left:" + A.n(x) + "%;transform:translate(-50%,-50%) scale(" + A.n(0.4 + 1.4 * A.ease(r)) +
            ");opacity:" + A.n(1 - r) + "\"></span>";
        }).join("");
        body = "<div class=\"ssq-tl\"" + (tdir !== ctx.dir ? " dir=\"" + K.esc(tdir) + "\"" : "") + ">" +
          (ends ? "<div class=\"ssq-ends\"" + F.enter(F.ease(F.phase(t, 0.04, 0.2)), 8) + "><span>" + K.show(ends.first, ctx) + "</span><span>" + K.show(ends.last, ctx) + "</span></div>" : "") +
          "<div class=\"ssq-track\"><div class=\"ssq-bar\" style=\"" + bar + "\"></div>" + rips + "</div>" +
          "<div class=\"ssq-row\" style=\"grid-template-columns:repeat(" + Math.max(1, n) + ",minmax(0,1fr));font-size:clamp(" + fs + "px," + A.n(fs / 9.92) + "cqw," + fsWide + "px);min-height:" + Math.round(Math.min(room, fsWide * 7) + 58) + "px\">" +
          steps.map(function (s, i) {
            return "<div class=\"ssq-step\"" + (ps[i] > 0 ? " data-ans=\"1\"" : "") + A.move(ps[i], { y: -64, s: 0.7, fade: 0.25 }) + "><span class=\"sl-badge\"" + (ps[i] > 0 ? A.pop(A.win(ps[i], 0.35, 1), 0.3) : "") + ">" + num(i) + "</span>" +
              "<div class=\"sl-card\"><span>" + K.show(s, ctx) + "</span></div></div>";
          }).join("") + "</div></div>";
      } else {
        // the steps come one after the other: the number pops, the card slides in from the reading start; one column
        // up to five steps (two from six on), at the largest size at which they fill the board's area
        var pl = A.stagger(t, n, 0.16, 0.92);
        var two = n > 5, rows = two ? Math.ceil(n / 2) : n, lw = (two ? 556 : 1136) - 16, fs2 = 22;
        for (var g = 60; g >= 22; g -= 2) {
          var hs = steps.map(function (s) { return lines(s, g, lw - g * 2.9) * g * 1.3 + g * 0.66 + 4; }), tall = 0;
          for (var r2 = 0; r2 < rows; r2++) tall += Math.max(hs[r2] || 0, two ? hs[r2 + rows] || 0 : 0);
          if (tall + (rows - 1) * 12 <= H) { fs2 = g; break; }
        }
        body = "<div class=\"ssq-list\" style=\"grid-template-rows:repeat(" + Math.max(1, rows) + ",auto);grid-auto-flow:column;" +
          "grid-template-columns:repeat(" + (two ? 2 : 1) + ",minmax(0,1fr));font-size:" + fs2 + "px\">" +
          steps.map(function (s, i) {
            var p = pl[i];
            return "<div class=\"ssq-item\"" + A.fade(Math.min(1, p * 4)) + "><span class=\"sl-badge\"" + (p > 0 ? A.pop(A.win(p, 0, 0.6), 0.2) : "") + ">" + num(i) + "</span>" +
              "<div class=\"sl-card\"" + (p > 0 ? A.slide(A.win(p, 0.15, 1), ctx, 60) : "") + ">" + K.show(s, ctx) + "</div></div>";
          }).join("") + "</div>";
      }
      return "<div class=\"sl sl-sequence\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + styled(hd.style, F.enter(head, 12)) + ">" + K.show(prompt, ctx) + "</div>" + body + "</div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
