/* boxed — a box drawn by hand around a word (film/README.md). The word (params.word, else the longest) is wrapped in
 * one span, so its letters stay joined; an SVG path with two slightly different passes (seeded by ctx.rng: the same
 * box every time) draws itself around it, and the word lifts while the pen passes. "yellow" is a highlighter: the
 * box fills softly behind the word. At p = 1 the box is drawn, the word at rest.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};

  SLK.filmfx.boxed = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, text = String(ctx.text || ""), list = X.words(text);
    var i = X.findWord(list, P.word);
    // the word the outline names is not in this text (a beat's other item): nothing is drawn here, no stray stroke
    if (i < 0 && P.word && String(P.word).trim()) return { html: X.esc(text) };
    if (i < 0) i = X.longest(list, false);
    if (i < 0) return { html: X.esc(text) };
    var color = ["accent", "red", "blue", "yellow"].indexOf(P.color) >= 0 ? P.color : "red";
    var path = X.hand(ctx.rng, 100, 40, 2.2);
    var draw = X.easeInOut(p), lift = p > 0 && p < 1 ? Math.sin(Math.PI * X.clamp(p / 0.8)) : 0;
    var pstyle = draw >= 1 ? "" : " style=\"stroke-dashoffset:" + n(1 - draw) + "\"";
    var fill = color === "yellow" && p > 0 ? "<i class=\"fx-boxed-fill\" aria-hidden=\"true\"" + (p < 1 ? " style=\"transform-origin:" + (ctx.dir === "rtl" ? "100%" : "0") + " 50%;transform:scaleX(" + n(X.ease(p)) + ")\"" : "") + "></i>" : "";
    var svg = p > 0 ? "<svg class=\"fx-boxed-svg\" viewBox=\"0 0 100 40\" preserveAspectRatio=\"none\" aria-hidden=\"true\"><path d=\"" + path + "\" pathLength=\"1\"" + pstyle + "/></svg>" : "";
    var wstyle = lift > 0.002 ? " style=\"transform:translateY(" + n(-4 * lift, 2) + "px) scale(" + n(1 + 0.05 * lift) + ")\"" : "";
    var out = "";
    list.forEach(function (x, k) {
      if (k !== i) { out += X.esc(x.w); return; }
      out += "<span class=\"fx-boxed-w fx-boxed-" + color + "\"" + wstyle + ">" + fill + "<span class=\"fx-boxed-t\">" + X.esc(x.w) + "</span>" + svg + "</span>";
    });
    return { html: out, cls: "fx-boxed" };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
