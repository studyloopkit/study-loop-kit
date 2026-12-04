/* callout — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the same
 * t, every lesson text escaped. The box (draw.js, block layout) on the board, large: the icon and the heading come
 * first, then the text. At t = 1 all is shown. The item's media is the film's own picture slide just before
 * (SLK.film.parts), so it is not drawn here. The slide's css starts from summary.css (the same box everywhere).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.callout = SLK.components.callout || {};

  C.slide = {
    css: (typeof C.summaryCss === "string" ? C.summaryCss + "\n" : "") + [
      ".sl-callout{justify-content:center;align-items:center}",
      ".sl-callout .c-callout{width:1080px;max-width:100%;padding:30px 40px;gap:28px;border-width:3px;border-inline-start-width:16px;border-radius:26px;box-shadow:0 10px 28px rgba(60,40,10,.12)}",
      ".sl-callout .co-ic{width:72px;height:72px;margin-top:4px}",
      ".sl-callout .co-head{font-size:40px;line-height:1.3;margin:0 0 10px}",
      ".sl-callout .co-text{line-height:1.45;color:#2b2620}"
    ].join("\n"),

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, text = typeof v.text === "string" ? v.text : "";
      var p1 = F.ease(F.phase(t, 0, 0.16)), p2 = F.ease(F.phase(t, 0.2, 0.42));
      var fs = F.size(text.length, [[60, 46], [120, 40], [200, 35]], 31);
      var box = C.box(v, ctx, { block: true });
      // the text rises in after the heading (one attribute on the existing <p>, no second drawing)
      box = box.replace("<p class=\"co-text\" dir=\"auto\">", "<p class=\"co-text\" dir=\"auto\"" + (F.enter(p2, 14) || "") + ">");
      return "<div class=\"sl sl-callout\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"slc-in\" style=\"font-size:" + fs + "px\"><div" + F.enter(p1, 18) + ">" + box + "</div></div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
