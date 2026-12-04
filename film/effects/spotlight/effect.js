/* spotlight — dim everything but the focus (film/README.md). Inside the framed board (never over the top row or the
 * caption, which stay lit above it) an iris closes from the whole panel onto the focus (params.focus: center, head,
 * start, end, top, bottom of the content's area; start/end follow the lesson's direction), holds, then opens again
 * so the answer is shown in full light. A warm rim marks the edge of the light. At p = 1: nothing (the light is
 * back), so the beat ends plain.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};
  var SIZE = { small: 135, medium: 190, large: 255 };
  var PX = 22, PY = 34; // the panel's corner (effect.css: the dim is clipped to the panel)

  SLK.filmfx.spotlight = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, rtl = ctx.dir === "rtl", A = X.area(ctx);
    var inn = X.ease(X.clamp(p / 0.26)), out = X.easeIn(X.clamp((p - 0.78) / 0.22)), k = inn * (1 - out);
    if (p <= 0 || p >= 1 || k <= 0.001) return {};
    var f = P.focus, x = A.x + A.w / 2, y = A.y + A.h / 2;
    if (f === "head") { x = A.x + A.w * (rtl ? 0.7 : 0.3); y = A.y + 56; }
    else if (f === "start") { x = A.x + A.w * (rtl ? 0.76 : 0.24); }
    else if (f === "end") { x = A.x + A.w * (rtl ? 0.24 : 0.76); }
    else if (f === "top") { y = A.y + A.h * 0.27; }
    else if (f === "bottom") { y = A.y + A.h * 0.73; }
    x = Math.round(x - PX); y = Math.round(y - PY);
    var R = SIZE[P.size] || SIZE.medium, r = X.mix(900, R, inn) + 220 * out;
    var dim = "background:radial-gradient(circle at " + x + "px " + y + "px,rgba(8,6,4,0) " + n(r, 1) + "px,rgba(8,6,4,.42) " + n(r + 70, 1) + "px,rgba(8,6,4,.7) " + n(r + 260, 1) + "px);opacity:" + n(k);
    var rim = "left:" + x + "px;top:" + y + "px;width:" + n(r * 2 + 30, 1) + "px;height:" + n(r * 2 + 30, 1) + "px;opacity:" + n(0.55 * k);
    return { html: "<div class=\"fx-spotlight\"><div class=\"fx-spotlight-dim\" style=\"" + dim + "\"></div><div class=\"fx-spotlight-rim\" style=\"" + rim + "\"></div></div>" };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
