/* chain — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the same t,
 * every lesson text escaped. The cards stand in a box at the top; the chain is built under it in the reading
 * direction (right to left in Arabic): the first step (given when `first` is true), then one link at a time, its
 * arrow drawing itself (with the arrow word on it) and the next step arriving; a card used in the chain fades in the
 * box, and at the end the cards that are not in the chain are crossed out. At t = 1 the whole chain is shown.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.chain = SLK.components.chain || {};

  C.slide = {
    css: [
      ".schn-wrap{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:26px}",
      ".schn-bank{display:flex;flex-wrap:wrap;justify-content:center;gap:8px 12px;font-size:.72em}",
      ".schn-bank .sl-card{padding:4px 16px}",
      ".schn-x{text-decoration:line-through;text-decoration-thickness:3px;text-decoration-color:#c2410c}",
      ".schn-row{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;row-gap:22px}",
      ".schn-step{text-align:center;line-height:1.3;font-weight:600;max-width:9em}",
      ".schn-step.first{border-color:#0b6e60}",
      ".schn-link{display:flex;flex-direction:column;align-items:center;justify-content:center;width:4em;gap:2px}",
      ".schn-link small{font-size:.6em;line-height:1.2;color:var(--fs-muted,#6b6257);text-align:center;font-weight:600;min-height:1.2em}",
      ".schn-arrow{height:6px;width:2.6em;border-radius:3px;background:var(--fs-accent,#0b6e60);position:relative}",
      ".schn-arrow i{position:absolute;top:-9px;width:0;height:0;border-top:12px solid transparent;border-bottom:12px solid transparent}",
      "[dir=ltr] .schn-arrow i{right:-5px;border-left:17px solid var(--fs-accent,#0b6e60)}",
      "[dir=rtl] .schn-arrow i{left:-5px;border-right:17px solid var(--fs-accent,#0b6e60)}"
    ].join("\n"),

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, tx = C.text(ctx);
      var w = typeof C.view === "function" ? C.view(v) : v, steps = Array.isArray(w.steps) ? w.steps : [];
      if (w.problem || steps.length < 2) return F.paperSlide(v, ctx, t);
      var n = steps.length, given = w.first !== false;
      var head = F.ease(F.phase(t, 0, 0.1)), posed = F.ease(F.phase(t, 0.04, 0.16));
      var ps = F.steps(t, given ? (n - 1) * 2 : n * 2 - 1, 0.18, 0.88), xout = F.ease(F.phase(t, 0.9, 0.98));
      var stepP = [], arrowP = [];
      steps.forEach(function (s, k) {
        if (k === 0) stepP.push(given ? posed : ps[0]);
        else {
          var base = given ? (k - 1) * 2 : k * 2 - 1;
          arrowP.push(ps[base]); stepP.push(ps[base + 1]);
        }
      });
      var fs = F.size(n, [[4, 40], [5, 36], [6, 32]], 28), origin = ctx.dir === "rtl" ? "100% 50%" : "0 50%";
      var row = steps.map(function (s, k) {
        var link = "";
        if (k) {
          var a = arrowP[k - 1];
          link = "<span class=\"schn-link\"" + (a > 0 ? "" : " style=\"opacity:0\"") + ">" +
            (w.arrow ? "<small dir=\"auto\">" + K.show(w.arrow, ctx) + "</small>" : "") +
            "<span class=\"schn-arrow\" style=\"transform:scaleX(" + F.n3(a) + ");transform-origin:" + origin + "\"><i></i></span></span>";
        }
        return link + "<span class=\"sl-card schn-step" + (k === 0 && given ? " first" : "") + "\" dir=\"auto\"" + F.enter(stepP[k], -18) + ">" + K.show(s, ctx) + "</span>";
      }).join("");
      var cards = Array.isArray(w.cards) ? w.cards : [];
      var bank = cards.length ? "<div class=\"schn-bank\"" + F.enter(posed, 8) + ">" + cards.map(function (c) {
        var k = steps.indexOf(c), cls = "sl-card";
        if (k >= 0 && stepP[k] >= 0.5) cls += " sl-dim";
        if (k < 0 && xout >= 0.5) cls += " sl-dim schn-x";
        return "<span class=\"" + cls + "\" dir=\"auto\">" + K.show(c, ctx) + "</span>";
      }).join("") + "</div>" : "";
      return "<div class=\"sl sl-chain\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(w.prompt || tx.prompt, ctx) + "</div>" +
        "<div class=\"schn-wrap\" style=\"font-size:" + fs + "px\">" + bank + "<div class=\"schn-row\">" + row + "</div></div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
