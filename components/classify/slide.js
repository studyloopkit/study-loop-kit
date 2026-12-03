/* classify — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure: an HTML string for the 16:9
 * stage (1280 × 720), the same for the same t, every lesson text through SLK.kit.show. Step by step: the instruction,
 * the group columns, then each card drops into its group, in the order the child would meet them. At t = 1 every card
 * is in its column (the answer).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.classify = SLK.components.classify || {};

  var PROMPT = { ar: "أُصَنِّفُ.", fr: "Je classe.", en: "I sort." };

  C.slide = {
    css: [
      ".scl-cols{flex:1;min-height:0;display:grid;gap:22px}",
      ".scl-col{border:3px solid;border-radius:24px;padding:14px 14px 16px;display:flex;flex-direction:column;gap:10px;min-height:0}",
      ".scl-name{font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;font-size:34px;text-align:center;line-height:1.25;overflow-wrap:anywhere}",
      ".scl-list{display:flex;flex-direction:column;gap:10px;min-height:0}",
      ".scl-card{text-align:center;line-height:1.3}",
      ".scl-g0{border-color:#0b6e60;background:#e5f3ef}.scl-g0 .scl-name{color:#0b6e60}",
      ".scl-g1{border-color:#b7791f;background:#fbf0dc}.scl-g1 .scl-name{color:#8a5a12}",
      ".scl-g2{border-color:#7a3e8c;background:#f3e8f6}.scl-g2 .scl-name{color:#6a2f7c}",
      ".scl-g3{border-color:#2563a6;background:#e5eef8}.scl-g3 .scl-name{color:#1f528a}"
    ].join("\n"),

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit;
      var groups = C.groupNames(v), cards = C.cards(v);
      var ps = F.steps(t, cards.length, 0.2, 0.92), colIn = F.ease(F.phase(t, 0.05, 0.18));
      var perCol = groups.map(function (g) { return cards.filter(function (m) { return C.groupsOf(v, m).indexOf(g) >= 0; }).length; });
      var most = perCol.reduce(function (a, b) { return Math.max(a, b); }, 0);
      var fs = F.size(most, [[3, 36], [5, 32], [7, 27], [9, 23]], 20);
      var cols = groups.map(function (g, gi) {
        var list = cards.map(function (m, k) {
          if (C.groupsOf(v, m).indexOf(g) < 0) return "";
          return "<div class=\"sl-card scl-card\"" + F.enter(ps[k], -26) + ">" + K.show(m, ctx) + "</div>";
        }).join("");
        return "<div class=\"scl-col scl-g" + (gi % 4) + "\"" + F.enter(colIn, 14) + ">" +
          "<div class=\"scl-name\">" + K.show(g, ctx) + "</div>" +
          "<div class=\"scl-list\" style=\"font-size:" + fs + "px\">" + list + "</div></div>";
      }).join("");
      return "<div class=\"sl sl-classify\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + F.enter(F.ease(F.phase(t, 0, 0.1)), 12) + ">" + K.show(v.prompt || F.pick(ctx, PROMPT), ctx) + "</div>" +
        "<div class=\"scl-cols\" style=\"grid-template-columns:repeat(" + Math.max(1, groups.length) + ",minmax(0,1fr))\">" + cols + "</div>" +
        "</div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
