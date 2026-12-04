/* wipe — a step wipe between parts (film/README.md; the owner's wipes(): nq.py). At p = 0 three slanted bands cover
 * the framed board (effect.css clips them to the panel: the top row and the caption stay above; teal on top); they leave one after the other (teal, saffron, cream, 0.12 apart), accelerating, in the
 * reading direction (to the left in Arabic, to the right in French), so the board shows teal, saffron, cream, then the new part.
 * At p = 1 nothing is left. Heavy: in light mode the cover only fades.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};
  var BANDS = ["#14a08c", "#ffb627", "#fff6e6"];

  SLK.filmfx.wipe = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, rtl = ctx.dir === "rtl";
    if (p >= 1) return {};
    var html = "";
    for (var i = 0; i < 3; i++) {
      var k = X.easeIn(X.clamp((p - i * 0.12) / 0.66)), dx = (rtl ? -1 : 1) * 2100 * k;
      if (k >= 1) continue;
      html += "<i class=\"fx-wipe-band\" style=\"background:" + BANDS[i] + ";z-index:" + (3 - i) + ";transform:translateX(" + n(dx, 1) + "px) skewX(-12deg)\"></i>";
    }
    return { html: html ? "<div class=\"fx-wipe\">" + html + "</div>" : "" };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
