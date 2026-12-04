/* trace_write — slide.render(variant, ctx, t) (contract §4, §8.7). Pure. The lines appear one after another in grey
 * outline, then fill in as if written (the same drawing as the sheet, C.draw); at t = 1 every line is written in full. */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.trace_write = SLK.components.trace_write || {};

  C.slide = {
    css: [
      ".stw-card{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;padding:14px 34px}",
      ".stw-card .tw-model{font-family:\"Scheherazade\",\"Readex\",serif;margin:0;color:#2b2620}",
      ".stw-card .tw-row{border-bottom:2px solid rgba(143,169,201,.8)}",
      ".stw-title{font-family:\"Baloo\",\"Readex\",sans-serif;font-weight:700;text-align:center;color:#0b6e60}"
    ].join("\n"),
    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, tx = C.text(ctx);
      var w = C.view(v);
      if (w.problem) return F.paperSlide(v, ctx, t);
      var n = w.lines.length, chars = w.lines.join("").length;
      var fs = Math.max(26, Math.min(F.size(chars, [[60, 60], [140, 50], [260, 42]], 34), Math.floor(480 / n / 2.1)));
      var head = F.ease(F.phase(t, 0, 0.1)), ps = F.steps(t, n, 0.12, 0.95);
      return "<div class=\"sl sl-trace_write\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(w.prompt || tx.prompt, ctx) + "</div>" +
        "<div class=\"sl-card stw-card\" style=\"font-size:" + fs + "px\">" +
        (w.title ? "<div class=\"stw-title\">" + K.show(w.title, ctx) + "</div>" : "") +
        C.draw(w, ctx, { reveal: function (i) { return 0.25 + 0.75 * F.ease(ps[i] === undefined ? 1 : ps[i]); } }) + "</div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
