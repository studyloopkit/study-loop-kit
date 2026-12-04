/* match — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the same t,
 * every lesson text escaped. The first column comes in from the reading start, the second from the other side, then
 * pair by pair the joining line draws itself to its partner, which answers with a small nudge (SLK.act). At t = 1
 * every pair is joined (the answer), nothing moving.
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
      "[dir=rtl] .smt-arrow i{left:-4px;border-right:18px solid #0b6e60}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, A = SLK.act;
      var pairs = typeof C.pairs === "function" ? C.pairs(v) : (v.pairs || []), n = pairs.length;
      var head = F.ease(F.phase(t, 0, 0.1));
      // the left column comes in, then the right one, then the lines draw themselves one by one (SLK.act)
      var pa = A.stagger(t, n, 0.08, 0.3, 0.12), pb = A.stagger(t, n, 0.24, 0.44, 0.12), pl = A.stagger(t, n, 0.46, 0.95);
      var heads = typeof C.heads === "function" ? C.heads(v) : null;
      var fs = F.size(n, [[4, 32], [6, 28], [8, 24]], 20), origin = ctx.dir === "rtl" ? "100% 50%" : "0 50%", sd = A.side(ctx);
      var rows = pairs.map(function (p, i) {
        var a = pa[i], b = pb[i], l = pl[i];
        // the line grows from the first item; its head lands on the partner, which answers with a small nudge
        var line = l >= 1 ? ";transform:scaleX(1);transform-origin:" + origin : l <= 0 ? ";transform:scaleX(0);transform-origin:" + origin + ";opacity:0" :
          ";transform:scaleX(" + A.n(A.inOut(Math.min(1, l / 0.7))) + ");transform-origin:" + origin + ";--a:1";
        var tip = A.win(l, 0.62, 1), nudge = l > 0.6 && l < 1 ? " style=\"transform:translateX(" + A.n(sd * 10 * A.bump(tip)) + "px) scale(" + A.n(1 + 0.05 * A.bump(tip)) + ");--a:1\"" : "";
        return "<div class=\"sl-card\"" + A.slide(a, ctx, 40) + ">" + K.show(p[0], ctx) + "</div>" +
          "<div class=\"smt-arrow\"" + (line ? " style=\"" + line.slice(1) + "\"" : "") + "><i></i></div>" +
          "<div class=\"sl-card smt-b\"" + (b < 1 ? A.move(b, { x: sd * 40, curve: "soft" }) : nudge) + ">" + K.show(p[1], ctx) + "</div>";
      }).join("");
      var top = heads ? "<div class=\"smt-head\">" + K.show(heads[0], ctx) + "</div><div></div><div class=\"smt-head\">" + K.show(heads[1], ctx) + "</div>" : "";
      return "<div class=\"sl sl-match\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(v.prompt || F.pick(ctx, PROMPT), ctx) + "</div>" +
        "<div class=\"smt-grid\" style=\"font-size:" + fs + "px\">" + top + rows + "</div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
