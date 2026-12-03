/* notebook — the background as a pure function of the film's time (film/README.md): the desk, the page with its
 * stacked edges, the red margin and the binding holes on the start side (the right in Arabic), the page's corner
 * curling on the end side, and a band of sunlight that crosses the page very slowly. Static in light mode.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmStyles = SLK.filmStyles || {};
  var S = SLK.filmStyles.notebook = SLK.filmStyles.notebook || {};

  S.bg = function (time, ctx) {
    var n = ctx.fx.n, rtl = ctx.dir === "rtl", out = "<i class=\"fs-nb-page\"></i>";
    out += "<i class=\"fs-nb-margin\" style=\"" + (rtl ? "right" : "left") + ":92px\"></i>";
    for (var i = 0; i < 4; i++) out += "<i class=\"fs-nb-hole\" style=\"" + (rtl ? "right" : "left") + ":40px;top:" + (130 + i * 150) + "px\"></i>";
    out += "<i class=\"fs-nb-curl\" style=\"" + (rtl ? "left:22px;transform:scaleX(-1)" : "right:22px") + "\"></i>";
    if (!ctx.light) {
      var t = Math.floor(time * 8) / 8, x = ((t * 14) % 2200) - 900;
      out += "<i class=\"fs-nb-sun\" style=\"transform:translateX(" + n(rtl ? -x : x, 1) + "px)\"></i>";
    }
    return out;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
