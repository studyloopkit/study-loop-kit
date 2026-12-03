/* choice — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the same
 * t, every lesson text escaped. The question, the options one by one, a short pause, then the right option(s) light
 * up with ✓ and the others fade. At t = 1 the answer is shown. A picture option shows its picture only through
 * ctx.assetUrl (else its text).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.choice = SLK.components.choice || {};

  C.slide = {
    css: [
      ".sch-q{font-size:44px}",
      ".sch-opts{flex:1;min-height:0;display:grid;gap:16px 22px;align-content:center}",
      ".sch-opt{display:flex;align-items:center;gap:14px;line-height:1.3}",
      ".sch-opt img{max-height:150px;max-width:220px;border-radius:12px}",
      ".sch-mark{margin-inline-start:auto;font-weight:700;color:#17703c}"
    ].join("\n"),

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit;
      var w = typeof C.view === "function" ? C.view(v) : v;
      var opts = Array.isArray(w.options) ? w.options : [], n = opts.length;
      var ps = F.steps(t, n, 0.16, 0.62), head = F.ease(F.phase(t, 0, 0.12)), reveal = F.ease(F.phase(t, 0.7, 0.84));
      var short = typeof C.short === "function" ? C.short(w) : false;
      var cols = short && n > 2 ? 2 : 1, fs = F.size(n, [[2, 38], [4, 34], [6, 28]], 24);
      var items = opts.map(function (o, i) {
        var url = typeof C.imageUrl === "function" ? C.imageUrl(o, ctx) : null;
        var cls = "sl-card sch-opt" + (reveal >= 0.5 ? o.right ? " sl-ok" : " sl-dim" : "");
        return "<div class=\"" + cls + "\"" + F.enter(ps[i], 16) + ">" +
          (url ? "<img src=\"" + K.esc(url) + "\" alt=\"" + K.esc(o.alt || o.text) + "\">" : "") +
          "<span>" + K.show(o.text, ctx) + "</span>" +
          (o.right ? "<span class=\"sch-mark\"" + F.enter(reveal, 0) + ">✓</span>" : "") + "</div>";
      }).join("");
      return "<div class=\"sl sl-choice\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head sch-q\"" + F.enter(head, 12) + ">" + K.show(w.question, ctx) + "</div>" +
        "<div class=\"sch-opts\" style=\"grid-template-columns:repeat(" + cols + ",minmax(0,1fr));font-size:" + fs + "px\">" + items + "</div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
