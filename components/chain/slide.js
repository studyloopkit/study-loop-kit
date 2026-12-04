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

  // the letters a reader sees (Arabic vowel marks take no room on the line)
  function vis(s) { return String(s || "").replace(/[\u064b-\u065f\u0670]/g, "").length; }

  C.slide = {
    css: [
      /* the board is the chain: big tiles that share the row (they grow to the board), the word box small above */
      ".sl-chain{gap:16px}",
      ".schn-wrap{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:26px}",
      ".schn-bank{display:flex;flex-wrap:wrap;justify-content:center;gap:10px 14px;font-size:max(24px,.6em)}",
      ".schn-bank .sl-card{padding:4px 18px 6px;border-radius:16px}",
      ".schn-x{text-decoration:line-through;text-decoration-thickness:3px;text-decoration-color:#c2410c}",
      ".schn-row{display:flex;flex-wrap:wrap;justify-content:center;align-items:stretch;row-gap:20px}",
      ".schn-step{flex:1 1 auto;display:flex;align-items:center;justify-content:center;text-align:center;line-height:1.3;font-weight:700;min-height:3.4em;max-width:100%;padding:10px 22px 14px;border-radius:26px;overflow-wrap:break-word}",
      ".schn-one{flex-wrap:nowrap}.schn-one .schn-step{flex-shrink:0}",
      ".schn-two .schn-step{flex-grow:0;min-width:5em}",
      ".schn-step.first{border-color:#0b6e60;border-width:4px}",
      ".schn-link{flex:none;display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:1.9em;padding:0 10px 6px;gap:6px}",
      ".schn-link small{font-size:max(22px,.5em);line-height:1.2;color:var(--fs-muted,#6b6257);text-align:center;font-weight:700;min-height:1.2em;white-space:nowrap}",
      ".schn-arrow{height:8px;width:100%;min-width:1.5em;border-radius:4px;background:var(--fs-accent,#0b6e60);position:relative}",
      ".schn-arrow i{position:absolute;top:-10px;width:0;height:0;border-top:14px solid transparent;border-bottom:14px solid transparent}",
      "[dir=ltr] .schn-arrow i{right:-6px;border-left:20px solid var(--fs-accent,#0b6e60)}",
      "[dir=rtl] .schn-arrow i{left:-6px;border-right:20px solid var(--fs-accent,#0b6e60)}"
    ].join("\n"),

    // the zoom at which the slide, planned for the board's area (1152 x 482 px), fits a smaller w x h slot of a layout
    fit: function (v, ctx, w, h) { return Math.max(0.3, Math.min(1, w / 1152, h / 482)); },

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
      // the largest type at which the whole chain stands in one row of the board (an estimate from its letters);
      // a chain too long for one row at 34 px takes two rows
      var em = function (x) { return vis(x) * (/[\u0600-\u06ff]/.test(String(x)) ? 0.56 : 0.62); }; // a text's width in em
      var letters = steps.reduce(function (m, s) { return m + em(s); }, 0), aw = w.arrow ? em(w.arrow) : 0;
      var need = function (f) { return letters * f + n * 50 + (n - 1) * (Math.max(1.9 * f, aw * Math.max(22, f / 2)) + 20); };
      var fs = 30, sizes = [64, 58, 52, 48, 44, 40, 36, 34], z;
      for (z = 0; z < sizes.length; z++) if (need(sizes[z]) <= 1150) { fs = sizes[z]; break; }
      var two = fs === 30;
      if (two) for (z = 3; z < sizes.length; z++) if (need(sizes[z]) <= 1150 * 1.7) { fs = sizes[z]; break; }
      var origin = ctx.dir === "rtl" ? "100% 50%" : "0 50%";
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
        "<div class=\"schn-wrap\" style=\"font-size:" + fs + "px\">" + bank + "<div class=\"schn-row " + (two ? "schn-two" : "schn-one") + "\">" + row + "</div></div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
