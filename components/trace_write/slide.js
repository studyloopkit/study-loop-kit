/* trace_write — slide.render(variant, ctx, t) (contract §4, §8.7). Pure. The lines appear one after another in grey
 * outline, then fill in as if written (the same drawing as the sheet, C.draw); at t = 1 every line is written in full. */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.trace_write = SLK.components.trace_write || {};

  // ---- sizes (estimates from the texts: no DOM here) -----------------------------------------------------------
  function plain(x) { return Array.from(String(x === undefined || x === null ? "" : x).replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g, "")).length; }
  function em(x) { return /[\u0600-\u06ff]/.test(String(x)) ? 0.41 : 0.55; }
  // the heading: 44 px, smaller (down to 36 px) when a long prompt would not fit one line of w px; h = its height
  function heading(text, w) {
    var len = plain(text) * (em(text) + 0.05), fs = len * 44 <= w ? 44 : len * 40 <= w ? 40 : 36;
    return { h: Math.ceil(len * fs / w) * fs * 1.3, style: fs === 44 ? "" : "font-size:" + fs + "px" };
  }
  function styled(css, enter) { return !css ? enter : enter ? enter.replace(" style=\"", " style=\"" + css + ";") : " style=\"" + css + "\""; }

  var LH = 1.8; // the model's line height (room for the vowel marks over and under the line)

  C.slide = {
    css: [
      /* the page fills the board; the model lines as large as it allows, each on its ruled line, centred */
      ".sl-trace_write{gap:16px}",
      ".stw-card{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;padding:12px 34px 22px;border-radius:26px}",
      ".stw-card .tw-lines{text-align:center}",
      ".stw-card .tw-row{margin:0;border-bottom:3px solid rgba(143,169,201,.8)}",
      ".stw-card .tw-model{font-family:\"Scheherazade\",\"Readex\",serif;font-size:1em;line-height:" + LH + ";margin:0;color:#2b2620}",
      ".stw-title{font-family:\"Baloo\",\"Readex\",sans-serif;font-weight:700;font-size:max(.5em,30px);line-height:1.4;text-align:center;color:#0b6e60}"
    ].join("\n"),
    // the zoom at which the slide (drawn for the board's area, 1152 x 482 px) fits a w x h slot of a layout
    fit: function (v, ctx, w, h) { return Math.max(0.3, Math.min(1, w / 1152, h / 482)); },

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, tx = C.text(ctx);
      var w = C.view(v);
      if (w.problem) return F.paperSlide(v, ctx, t);
      var n = w.lines.length;
      // the board's area is about 1136 x 476 px, the heading in it; the page's text area about 1066 px wide: the
      // model at the largest size at which every line (and its wraps) fits
      var prompt = w.prompt || tx.prompt, hd = heading(prompt, 1136), room = 476 - 16 - hd.h - 38, fs = 26;
      for (var f = 120; f >= 26; f -= 2) {
        var tall = w.lines.reduce(function (a, l) { return a + Math.max(1, Math.ceil(plain(l) * em(l) * f * 1.06 / 1066)) * f * LH + 3; }, 0);
        if (tall + (w.title ? Math.max(f * 0.5, 30) * 1.4 : 0) <= room) { fs = f; break; }
      }
      var head = F.ease(F.phase(t, 0, 0.1)), ps = F.steps(t, n, 0.12, 0.95);
      return "<div class=\"sl sl-trace_write\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + styled(hd.style, F.enter(head, 12)) + ">" + K.show(prompt, ctx) + "</div>" +
        "<div class=\"sl-card stw-card\" style=\"font-size:" + fs + "px\">" +
        (w.title ? "<div class=\"stw-title\">" + K.show(w.title, ctx) + "</div>" : "") +
        C.draw(w, ctx, { reveal: function (i) { return 0.25 + 0.75 * F.ease(ps[i] === undefined ? 1 : ps[i]); } }) + "</div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
