/* sequence — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the same
 * t, every lesson text escaped. The steps arrive in the right order, numbered: on a time line (timeline: true, oldest
 * at the start side, so on the right in Arabic) with a line that grows, else as a numbered list. At t = 1 the whole
 * order is shown (the answer).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.sequence = SLK.components.sequence || {};

  var PROMPT = { ar: "أُرَتِّبُ.", fr: "Je range dans l’ordre.", en: "I put them in order." };

  C.slide = {
    css: [
      ".ssq-tl{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:18px;position:relative}",
      ".ssq-track{position:relative;height:12px;border-radius:6px;background:#e4dccd;margin:0 30px}",
      ".ssq-bar{position:absolute;inset:0;border-radius:6px;background:#0b6e60}",
      ".ssq-row{display:grid;gap:14px;align-items:start}",
      ".ssq-step{display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center}",
      ".ssq-step .sl-badge{font-size:30px}",
      ".ssq-step .sl-card{width:100%;line-height:1.3}",
      ".ssq-ends{display:flex;justify-content:space-between;font-size:26px;font-weight:700;color:#6b6257;margin:0 18px}",
      ".ssq-list{flex:1;min-height:0;display:grid;gap:12px 28px;align-content:center}",
      ".ssq-item{display:flex;align-items:center;gap:16px}",
      ".ssq-item .sl-card{flex:1;line-height:1.3}"
    ].join("\n"),

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit;
      var steps = typeof C.steps === "function" ? C.steps(v) : (v.steps || []), n = steps.length;
      var ps = F.steps(t, n, 0.16, 0.92), head = F.ease(F.phase(t, 0, 0.1));
      var ends = typeof C.ends === "function" ? C.ends(v, ctx) : null;
      var num = function (i) { return K.show(String(i + 1), ctx); };
      var body;
      if (v.timeline) {
        var tdir = SLK.conventions ? SLK.conventions.timelineDir(ctx) : ctx.dir; // the country's way (SLK.conventions)
        var grow = F.ease(F.phase(t, 0.1, 0.92)), origin = tdir === "rtl" ? "100% 50%" : "0 50%";
        var fs = F.size(n, [[4, 30], [6, 26], [8, 22]], 19);
        body = "<div class=\"ssq-tl\"" + (tdir !== ctx.dir ? " dir=\"" + K.esc(tdir) + "\"" : "") + ">" +
          (ends ? "<div class=\"ssq-ends\"" + F.enter(head, 8) + "><span>" + K.show(ends.first, ctx) + "</span><span>" + K.show(ends.last, ctx) + "</span></div>" : "") +
          "<div class=\"ssq-track\"><div class=\"ssq-bar\" style=\"transform:scaleX(" + F.n3(grow) + ");transform-origin:" + origin + "\"></div></div>" +
          "<div class=\"ssq-row\" style=\"grid-template-columns:repeat(" + Math.max(1, n) + ",minmax(0,1fr));font-size:" + fs + "px\">" +
          steps.map(function (s, i) {
            return "<div class=\"ssq-step\"" + F.enter(ps[i], 20) + "><span class=\"sl-badge\">" + num(i) + "</span>" +
              "<div class=\"sl-card\">" + K.show(s, ctx) + "</div></div>";
          }).join("") + "</div></div>";
      } else {
        var rows = n > 5 ? Math.ceil(n / 2) : n, fs2 = F.size(n, [[4, 36], [5, 32], [8, 28], [10, 24]], 21);
        body = "<div class=\"ssq-list\" style=\"grid-template-rows:repeat(" + Math.max(1, rows) + ",auto);grid-auto-flow:column;" +
          "grid-template-columns:repeat(" + (n > 5 ? 2 : 1) + ",minmax(0,1fr));font-size:" + fs2 + "px\">" +
          steps.map(function (s, i) {
            return "<div class=\"ssq-item\"" + F.enter(ps[i], 16) + "><span class=\"sl-badge\">" + num(i) + "</span>" +
              "<div class=\"sl-card\">" + K.show(s, ctx) + "</div></div>";
          }).join("") + "</div>";
      }
      return "<div class=\"sl sl-sequence\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(v.prompt || F.pick(ctx, PROMPT), ctx) + "</div>" + body + "</div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
