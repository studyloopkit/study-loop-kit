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

  C.slide = {
    css: [
      ".sl-fact{justify-content:center;align-items:center;text-align:center;gap:30px}",
      ".sft-front{font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;color:#0b6e60;line-height:1.3;max-width:1100px;overflow-wrap:anywhere}",
      ".sft-back{max-width:1060px;border-width:3px;border-color:#0b6e60;padding:22px 34px;line-height:1.45}",
      ".sft-ex{max-width:1000px;color:#6b6257;line-height:1.45}",
      ".sft-ex b{display:inline-block;background:#fbf0dc;color:#8a5a12;border-radius:999px;padding:0 14px;margin-inline-end:10px;font-size:.8em}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, w = F.pick(ctx, W);
      var front = String(v.front || ""), back = String(v.back || ""), ex = typeof v.example === "string" ? v.example : "";
      // SLK.act: the cue pops in, a pause to think, the fact flips down onto the board, the example slides in
      var A = SLK.act, p1 = A.win(t, 0, 0.14), p2 = A.win(t, ex ? 0.32 : 0.4, ex ? 0.48 : 0.58), p3 = A.win(t, 0.66, 0.8);
      var ff = F.size(front.length, [[30, 60], [60, 50], [100, 42]], 36);
      var bf = F.size(back.length, [[60, 44], [120, 38], [180, 33]], 29);
      return "<div class=\"sl sl-fact\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sft-front\" style=\"font-size:" + ff + "px\"><span" + A.move(p1, { s: 0.6, curve: "back", fade: 0.3, extra: "display:inline-block;" }) + ">" + K.show(front, ctx) + "</span></div>" +
        "<div style=\"font-size:" + bf + "px\"><div class=\"sl-card sft-back\"" + A.flip(p2) + ">" + K.show(back, ctx) + "</div></div>" +
        (ex ? "<div class=\"sft-ex\" style=\"font-size:30px\"><span" + A.slide(p3, ctx, 40) + "><b>" + K.esc(w.ex) + "</b>" + K.show(ex, ctx) + "</span></div>" : "") +
        "</div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
