/* match — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the same t,
 * every lesson text escaped. Pair by pair: the first text, an arrow that draws itself towards its partner, then the
 * partner. At t = 1 every pair is joined (the answer).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.match = SLK.components.match || {};

  var PROMPT = { ar: "أَرْبِطُ كُلَّ عُنْصُرٍ بِما يُناسِبُهُ.", fr: "Je relie.", en: "I match." };

  C.slide = {
    css: [
      ".smt-grid{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) 120px minmax(0,1fr);gap:12px 10px;align-content:center;align-items:center}",
      ".smt-head{font-weight:700;color:#6b6257;font-size:26px;text-align:center}",
      ".smt-grid .sl-card{text-align:center;line-height:1.3}",
      ".smt-b{border-color:#0b6e60}",
      ".smt-arrow{height:6px;border-radius:3px;background:#0b6e60;position:relative}",
      ".smt-arrow i{position:absolute;top:-9px;width:0;height:0;border-top:12px solid transparent;border-bottom:12px solid transparent}",
      "[dir=ltr] .smt-arrow i{right:-4px;border-left:18px solid #0b6e60}",
      "[dir=rtl] .smt-arrow i{left:-4px;border-right:18px solid #0b6e60}"
    ].join("\n"),

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit;
      var pairs = typeof C.pairs === "function" ? C.pairs(v) : (v.pairs || []), n = pairs.length;
      var ps = F.steps(t, n * 2, 0.14, 0.94), head = F.ease(F.phase(t, 0, 0.1));
      var heads = typeof C.heads === "function" ? C.heads(v) : null;
      var fs = F.size(n, [[4, 32], [6, 28], [8, 24]], 20), origin = ctx.dir === "rtl" ? "100% 50%" : "0 50%";
      var rows = pairs.map(function (p, i) {
        var a = ps[2 * i], b = ps[2 * i + 1];
        return "<div class=\"sl-card\"" + F.enter(a, 14) + ">" + K.show(p[0], ctx) + "</div>" +
          "<div class=\"smt-arrow\" style=\"transform:scaleX(" + F.n3(b) + ");transform-origin:" + origin + (a > 0 ? "" : ";opacity:0") + "\"><i></i></div>" +
          "<div class=\"sl-card smt-b\"" + F.enter(b, 14) + ">" + K.show(p[1], ctx) + "</div>";
      }).join("");
      var top = heads ? "<div class=\"smt-head\">" + K.show(heads[0], ctx) + "</div><div></div><div class=\"smt-head\">" + K.show(heads[1], ctx) + "</div>" : "";
      return "<div class=\"sl sl-match\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(v.prompt || F.pick(ctx, PROMPT), ctx) + "</div>" +
        "<div class=\"smt-grid\" style=\"font-size:" + fs + "px\">" + top + rows + "</div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
