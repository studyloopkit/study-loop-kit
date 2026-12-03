/* spotlight — dim everything but the focus (film/README.md). An iris closes from the whole stage onto the focus
 * (params.focus: center, head, start, end, top, bottom; start/end follow the lesson's direction), holds, then opens
 * again so the answer is shown in full light. A warm rim marks the edge of the light. At p = 1: nothing (the light
 * is back), so the beat ends plain.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};
  var SIZE = { small: 190, medium: 270, large: 370 };

  SLK.filmfx.spotlight = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, rtl = ctx.dir === "rtl";
    var inn = X.ease(X.clamp(p / 0.26)), out = X.easeIn(X.clamp((p - 0.78) / 0.22)), k = inn * (1 - out);
    if (p <= 0 || p >= 1 || k <= 0.001) return {};
    var f = P.focus, x = 640, y = 380;
    if (f === "head") { x = rtl ? 900 : 380; y = 95; }
    else if (f === "start") { x = rtl ? 960 : 320; }
    else if (f === "end") { x = rtl ? 320 : 960; }
    else if (f === "top") { y = 230; }
    else if (f === "bottom") { y = 540; }
    var R = SIZE[P.size] || SIZE.medium, r = X.mix(900, R, inn) + 220 * out;
    var dim = "background:radial-gradient(circle at " + x + "px " + y + "px,rgba(8,6,4,0) " + n(r, 1) + "px,rgba(8,6,4,.42) " + n(r + 70, 1) + "px,rgba(8,6,4,.7) " + n(r + 260, 1) + "px);opacity:" + n(k);
    var rim = "left:" + x + "px;top:" + y + "px;width:" + n(r * 2 + 30, 1) + "px;height:" + n(r * 2 + 30, 1) + "px;opacity:" + n(0.55 * k);
    return { html: "<div class=\"fx-spotlight-dim\" style=\"" + dim + "\"></div><div class=\"fx-spotlight-rim\" style=\"" + rim + "\"></div>" };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
