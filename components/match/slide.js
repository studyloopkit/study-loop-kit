/* match — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the same t,
 * every lesson text escaped. The first column comes in from the reading start; the second column's words wait in a
 * box under it in a mixed order (the question: no partner beside its item before the answer); then pair by pair the
 * joining line draws itself and the partner comes into its row, its word in the box fading (SLK.act). At t = 1 every
 * pair is joined (the answer), nothing moving.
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
      ".smt-bank{display:flex;flex-wrap:wrap;justify-content:center;gap:10px 14px;margin-top:6px}",
      ".smt-bank .sl-card{padding:4px 16px;border-style:solid;background:#fffdf8}",
      ".smt-arrow{height:6px;border-radius:3px;background:#0b6e60;position:relative}",
      ".smt-arrow i{position:absolute;top:-9px;width:0;height:0;border-top:12px solid transparent;border-bottom:12px solid transparent}",
      "[dir=ltr] .smt-arrow i{right:-4px;border-left:18px solid #0b6e60}",
      "[dir=rtl] .smt-arrow i{left:-4px;border-right:18px solid #0b6e60}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    // no answer shows up to the slide's own t = 0.45 (the items, the box of words): the stage holds it there
    ask: 0.45,

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, A = SLK.act;
      var pairs = typeof C.pairs === "function" ? C.pairs(v) : (v.pairs || []), n = pairs.length;
      var head = F.ease(F.phase(t, 0, 0.1));
      // the first column comes in, then the box of words, then the lines draw themselves one by one (SLK.act)
      var pa = A.stagger(t, n, 0.08, 0.3, 0.12), pb = A.stagger(t, n, 0.24, 0.44, 0.12), pl = A.stagger(t, n, 0.46, 0.95);
      var heads = typeof C.heads === "function" ? C.heads(v) : null;
      var fs = F.size(n, [[4, 32], [6, 28], [8, 24]], 20), origin = ctx.dir === "rtl" ? "100% 50%" : "0 50%", sd = A.side(ctx);
      var rows = pairs.map(function (p, i) {
        var a = pa[i], l = pl[i];
        // the line grows from the first item; its head lands on the partner, which answers with a small nudge
        var line = l >= 1 ? ";transform:scaleX(1);transform-origin:" + origin : l <= 0 ? ";transform:scaleX(0);transform-origin:" + origin + ";opacity:0" :
          ";transform:scaleX(" + A.n(A.inOut(Math.min(1, l / 0.7))) + ");transform-origin:" + origin + ";--a:1";
        // the partner comes into its row as the line reaches it (never before: its place beside the item is the answer)
        var come = A.win(l, 0.45, 1);
        return "<div class=\"sl-card\"" + A.slide(a, ctx, 40) + ">" + K.show(p[0], ctx) + "</div>" +
          "<div class=\"smt-arrow\"" + (l > 0 ? " data-ans=\"1\"" : "") + (line ? " style=\"" + line.slice(1) + "\"" : "") + "><i></i></div>" +
          "<div class=\"sl-card smt-b\"" + (come > 0 ? " data-ans=\"1\"" : "") + A.move(come, { x: sd * 40, curve: "soft" }) + ">" + K.show(p[1], ctx) + "</div>";
      }).join("");
      // the box of the second column's words, in a mixed order (each turned by one place), fading as each is placed
      var bank = n > 1 ? "<div class=\"smt-bank\" style=\"font-size:" + fs + "px\">" + pairs.map(function (p, i) {
        var j = (i + 1) % n, q = pairs[j], used = A.win(pl[j], 0.45, 1), b = pb[i];
        var st = b <= 0 ? " style=\"opacity:0\"" : b < 1 ? A.move(b, { y: 24, curve: "soft" }) : used > 0 ? " style=\"opacity:" + A.n(1 - 0.75 * used) + "\"" : "";
        return "<span class=\"sl-card\"" + st + ">" + K.show(q[1], ctx) + "</span>";
      }).join("") + "</div>" : "";
      var top = heads ? "<div class=\"smt-head\">" + K.show(heads[0], ctx) + "</div><div></div><div class=\"smt-head\">" + K.show(heads[1], ctx) + "</div>" : "";
      return "<div class=\"sl sl-match\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(v.prompt || F.pick(ctx, PROMPT), ctx) + "</div>" +
        "<div class=\"smt-grid\" style=\"font-size:" + fs + "px\">" + top + rows + "</div>" + bank + "</div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
