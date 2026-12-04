/* fact — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the same t,
 * every lesson text escaped. The cue (front) large, a pause to think, then the fact (back) on a card, then the
 * example from the lesson when there is one. At t = 1 all three are shown.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.fact = SLK.components.fact || {};

  var W = { ar: { ex: "مِثال" }, fr: { ex: "Exemple" }, en: { ex: "Example" } };

  // the letters a reader sees (Arabic vowel marks take no room on the line)
  function vis(s) { return String(s || "").replace(/[\u064b-\u065f\u0670]/g, "").length; }

  // The board's plan (1152 x 482 px): the largest cue, fact and example that fit together (lines estimated from the
  // letters); the fact is the subject: 38 px and more while the board allows it. tall(q, W): the height of the three
  // at sizes q = [cue, fact, example] on a board W px wide.
  var PLANS = [[80, 70, 38], [72, 64, 36], [64, 58, 34], [58, 52, 32], [52, 46, 30], [48, 42, 28], [44, 38, 26], [40, 34, 24], [36, 30, 22], [32, 27, 22], [30, 24, 22]];
  function tall(q, W, front, back, ex, word) {
    var wide = /[\u0600-\u06ff]/.test(front + back) ? 0.5 : 0.56;
    var rows = function (s, f, width) { return Math.max(1, Math.ceil(vis(s) * wide * f / Math.max(80, width))); };
    return rows(front, q[0], W - 32) * q[0] * 1.3 + 18 + rows(back, q[1], W - 112) * q[1] * 1.45 + 54 +
      (ex ? 18 + rows(word + "  " + ex, q[2], W - 32) * q[2] * 1.4 : 0);
  }
  function plan(front, back, ex, word) {
    for (var z = 0; z < PLANS.length; z++) if (tall(PLANS[z], 1152, front, back, ex, word) <= 478) return PLANS[z];
    return PLANS[PLANS.length - 1];
  }

  C.slide = {
    css: [
      /* the cue large, then the fact on a card that takes the board's width, then the example */
      ".sl-fact{justify-content:center;align-items:center;text-align:center;gap:18px}",
      ".sft-front{font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;color:#0b6e60;line-height:1.3;max-width:100%;overflow-wrap:break-word}",
      ".sft-wrap{align-self:stretch;display:flex;justify-content:center}",
      ".sft-back{flex:0 1 auto;min-width:62%;max-width:100%;border-width:4px;border-color:#0b6e60;border-radius:30px;padding:20px 40px 26px;line-height:1.45;font-weight:600;overflow-wrap:break-word}",
      ".sft-ex{max-width:100%;color:#6b6257;line-height:1.4;overflow-wrap:break-word}",
      ".sft-ex b{display:inline-block;background:#fbf0dc;color:#8a5a12;border-radius:999px;padding:0 16px;margin-inline-end:12px;font-size:.8em}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    // the zoom at which the slide (its sizes are the board's plan) fits a smaller w x h slot of a layout: its text
    // flows, so a narrower slot only costs more lines
    fit: function (v, ctx, w, h) {
      var front = String(v.front || ""), back = String(v.back || ""), ex = typeof v.example === "string" ? v.example : "";
      var word = SLK.film.pick(ctx, W).ex, q = plan(front, back, ex, word), zs = [1, 0.94, 0.88, 0.82, 0.76, 0.7, 0.64, 0.58, 0.52, 0.46, 0.4];
      for (var i = 0; i < zs.length; i++) if (tall(q, w / zs[i], front, back, ex, word) <= h / zs[i] - 4) return zs[i];
      return 0.4;
    },

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, w = F.pick(ctx, W);
      var front = String(v.front || ""), back = String(v.back || ""), ex = typeof v.example === "string" ? v.example : "";
      // SLK.act: the cue pops in, a pause to think, the fact flips down onto the board, the example slides in
      var A = SLK.act, p1 = A.win(t, 0, 0.14), p2 = A.win(t, ex ? 0.32 : 0.4, ex ? 0.48 : 0.58), p3 = A.win(t, 0.66, 0.8);
      var q = plan(front, back, ex, w.ex), ff = q[0], bf = q[1], xf = q[2];
      return "<div class=\"sl sl-fact\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sft-front\" style=\"font-size:" + ff + "px\"><span" + A.move(p1, { s: 0.6, curve: "back", fade: 0.3, extra: "display:inline-block;" }) + ">" + K.show(front, ctx) + "</span></div>" +
        "<div class=\"sft-wrap\" style=\"font-size:" + bf + "px\"><div class=\"sl-card sft-back\"" + A.flip(p2) + ">" + K.show(back, ctx) + "</div></div>" +
        (ex ? "<div class=\"sft-ex\" style=\"font-size:" + xf + "px\"><span" + A.slide(p3, ctx, 40) + "><b>" + K.esc(w.ex) + "</b>" + K.show(ex, ctx) + "</span></div>" : "") +
        "</div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
