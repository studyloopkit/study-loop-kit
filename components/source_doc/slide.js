/* source_doc — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure, same HTML for the same t.
 * The document card on the start side first (0 -> 0.18), then the questions one by one on the other side (their own
 * instruction, numbered), then each question's key (its own component's paper.key, in a light card) from t = 0.7;
 * at t = 1 every answer is shown, nothing moving. A document with only a picture shows the picture's description.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.source_doc = SLK.components.source_doc || {};

  C.slide = {
    css: [
      ".ssd-grid{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:24px}",
      ".ssd-doc{background:#fff;color:#2b2620;border:2px solid #e4dccd;border-radius:20px;padding:16px 24px;overflow:hidden;line-height:1.7}",
      ".ssd-doc .sd-title{margin:0 0 6px;font-weight:700;color:#0b6e60}",
      ".ssd-doc .sd-p{margin:0 0 .4em}",
      ".ssd-doc .sd-credit{margin:.3em 0 0;font-size:.75em;color:#6b6257}",
      ".ssd-qs{display:flex;flex-direction:column;justify-content:center;gap:12px;min-height:0;overflow:hidden}",
      ".ssd-q{line-height:1.35}",
      ".ssd-n{display:inline-block;min-width:1.5em;margin-inline-end:.35em;border-radius:50%;text-align:center;font-weight:700;background:var(--fs-accent,#0b6e60);color:#fff}",
      ".ssd-k{margin-top:6px;font-size:.7em;padding:8px 14px;max-height:220px;overflow:hidden}"
    ].join("\n"),

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit;
      v = C.view(v);
      var parts = v.parts, n = parts.length;
      var docIn = F.ease(F.phase(t, 0, 0.18));
      var qs = F.steps(t, Math.max(1, n), 0.2, 0.68), ks = F.steps(t, Math.max(1, n), 0.7, 0.97);
      var words = String(v.text || "").split(/\s+/).filter(Boolean).length;
      var fs = F.size(words, [[40, 30], [80, 25], [120, 21]], 18);
      var docHtml = C.doc(v, ctx) || (v.media && typeof v.media.alt === "string" ?
        "<div class=\"sd-doc\"><p class=\"sd-p\" dir=\"auto\">" + K.show(v.media.alt, ctx) + "</p></div>" : "");
      var qfs = F.size(n, [[2, 28], [4, 23], [6, 19]], 18);
      var list = parts.map(function (p, i) {
        var key = "";
        try { key = SLK.components[p.type].paper.key(p, C.sub(ctx, p.n)); } catch (e) { key = ""; }
        return "<div class=\"ssd-q\"" + F.enter(qs[i], 14) + "><span class=\"ssd-n\">" + K.esc(C.num(p.n, ctx)) + "</span>" +
          "<span dir=\"auto\">" + K.show(C.label(p, ctx), ctx) + "</span>" +
          (key ? "<div class=\"sl-card ssd-k\"" + F.enter(ks[i], 10) + ">" + key + "</div>" : "") + "</div>";
      }).join("");
      return "<div class=\"sl sl-source_doc\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"ssd-grid\"><div class=\"ssd-doc\" style=\"font-size:" + fs + "px\"" + F.enter(docIn, 16) + ">" + docHtml + "</div>" +
        "<div class=\"ssd-qs\" style=\"font-size:" + qfs + "px\">" + list + "</div></div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
