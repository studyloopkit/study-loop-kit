/* page_turn — a transition (film/README.md). At p = 0 a blank page of the look's paper (--fs-sheet) covers the
 * framed board (effect.css: the sheet is the panel, clipped to its rounded frame; the top row and the caption stay above); it turns over on its spine — the right edge in an Arabic book (it lifts from the left and goes right), the
 * left edge in a French one — with perspective, a shade that darkens as it lifts, and its shadow sweeping across the
 * new page. At p = 1 nothing is left.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};
  var SPEED = { slow: 1, normal: 0.8, quick: 0.6 };

  SLK.filmfx.page_turn = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, rtl = ctx.dir === "rtl";
    var q = X.clamp(p / (SPEED[P.speed] || SPEED.normal));
    if (q >= 1) return {};
    var e = X.easeInOut(q), ang = 96 * e, sign = rtl ? 1 : -1;
    var sheet = "transform-origin:" + (rtl ? "100%" : "0") + " 50%;transform:rotateY(" + n(sign * ang, 2) + "deg)";
    var shade = n(0.05 + 0.5 * Math.sin(Math.PI / 2 * Math.min(1, ang / 90)));
    // the page's shadow on the new page: a band beside the spine that widens, then fades as the page stands up
    var cast = "width:" + n(1236 * Math.cos(Math.min(ang, 90) * Math.PI / 180), 1) + "px;opacity:" + n(Math.sin(Math.PI * Math.min(1, q * 1.1)) * 0.6);
    return { html: "<div class=\"fx-page_turn\"><i class=\"fx-page_turn-cast fx-page_turn-" + (rtl ? "r" : "l") + "\" style=\"" + cast + "\"></i>" +
      "<div class=\"fx-page_turn-sheet\" style=\"" + sheet + "\"><i class=\"fx-page_turn-shade fx-page_turn-" + (rtl ? "r" : "l") + "\" style=\"opacity:" + shade + "\"></i>" +
      "<i class=\"fx-page_turn-curl fx-page_turn-" + (rtl ? "r" : "l") + "\"></i></div></div>" };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
