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
      ".ssq-item .sl-card{flex:1;line-height:1.3}",
      ".ssq-rip{position:absolute;top:50%;width:46px;height:46px;border-radius:50%;border:5px solid #0b6e60;box-sizing:border-box}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    // a time line: no answer up to the slide's own t = 0.35 (the arrow and its two ends: the chips are the answer);
    // a list shows its steps in order as a worked answer (no question part to hold)
    ask: function (v) { return v && v.timeline ? 0.35 : null; },

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, A = SLK.act;
      var steps = typeof C.steps === "function" ? C.steps(v) : (v.steps || []), n = steps.length;
      var head = F.ease(F.phase(t, 0, 0.1));
      var ends = typeof C.ends === "function" ? C.ends(v, ctx) : null;
      var num = function (i) { return K.show(String(i + 1), ctx); };
      var body;
      if (v.timeline) {
        // the arrow draws itself in the country's direction, then the dated chips drop onto it in order (SLK.act)
        var tdir = SLK.conventions ? SLK.conventions.timelineDir(ctx) : ctx.dir; // the country's way (SLK.conventions)
        var grow = A.win(t, 0.08, 0.34), origin = tdir === "rtl" ? "100% 50%" : "0 50%";
        var ps = A.stagger(t, n, 0.36, 0.94), fs = F.size(n, [[4, 30], [6, 26], [8, 22]], 19);
        var bar = grow >= 1 ? "transform:scaleX(1);transform-origin:" + origin : "transform:scaleX(" + A.n(A.inOut(grow)) + ");transform-origin:" + origin + ";--a:1";
        var rips = steps.map(function (s, i) {
          var r = A.win(ps[i], 0.55, 1);
          if (r <= 0 || r >= 1) return "";
          var f = (i + 0.5) / n, x = ((tdir === "rtl" ? 1 - f : f) * 1160 - 30) / 1100 * 100;
          return "<span class=\"ssq-rip\" aria-hidden=\"true\" style=\"left:" + A.n(x) + "%;transform:translate(-50%,-50%) scale(" + A.n(0.4 + 1.4 * A.ease(r)) +
            ");opacity:" + A.n(1 - r) + "\"></span>";
        }).join("");
        body = "<div class=\"ssq-tl\"" + (tdir !== ctx.dir ? " dir=\"" + K.esc(tdir) + "\"" : "") + ">" +
          (ends ? "<div class=\"ssq-ends\"" + F.enter(F.ease(F.phase(t, 0.04, 0.2)), 8) + "><span>" + K.show(ends.first, ctx) + "</span><span>" + K.show(ends.last, ctx) + "</span></div>" : "") +
          "<div class=\"ssq-track\"><div class=\"ssq-bar\" style=\"" + bar + "\"></div>" + rips + "</div>" +
          "<div class=\"ssq-row\" style=\"grid-template-columns:repeat(" + Math.max(1, n) + ",minmax(0,1fr));font-size:" + fs + "px\">" +
          steps.map(function (s, i) {
            return "<div class=\"ssq-step\"" + (ps[i] > 0 ? " data-ans=\"1\"" : "") + A.move(ps[i], { y: -64, s: 0.7, fade: 0.25 }) + "><span class=\"sl-badge\"" + (ps[i] > 0 ? A.pop(A.win(ps[i], 0.35, 1), 0.3) : "") + ">" + num(i) + "</span>" +
              "<div class=\"sl-card\">" + K.show(s, ctx) + "</div></div>";
          }).join("") + "</div></div>";
      } else {
        // the steps come one after the other: the number pops, the card slides in from the reading start
        var pl = A.stagger(t, n, 0.16, 0.92);
        var rows = n > 5 ? Math.ceil(n / 2) : n, fs2 = F.size(n, [[4, 36], [5, 32], [8, 28], [10, 24]], 21);
        body = "<div class=\"ssq-list\" style=\"grid-template-rows:repeat(" + Math.max(1, rows) + ",auto);grid-auto-flow:column;" +
          "grid-template-columns:repeat(" + (n > 5 ? 2 : 1) + ",minmax(0,1fr));font-size:" + fs2 + "px\">" +
          steps.map(function (s, i) {
            var p = pl[i];
            return "<div class=\"ssq-item\"" + A.fade(Math.min(1, p * 4)) + "><span class=\"sl-badge\"" + (p > 0 ? A.pop(A.win(p, 0, 0.6), 0.2) : "") + ">" + num(i) + "</span>" +
              "<div class=\"sl-card\"" + (p > 0 ? A.slide(A.win(p, 0.15, 1), ctx, 60) : "") + ">" + K.show(s, ctx) + "</div></div>";
          }).join("") + "</div>";
      }
      return "<div class=\"sl sl-sequence\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(v.prompt || F.pick(ctx, PROMPT), ctx) + "</div>" + body + "</div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
