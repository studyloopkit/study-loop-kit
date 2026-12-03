/* chalkboard — the background drawn as a pure function of the film's time (film/README.md). Old chalk wiped in arcs
 * (fixed), a stick of chalk and an eraser on the ledge (on the end side of the reading direction), a soft light from
 * a window, and specks of chalk dust that drift down slowly and loop (positions from a fixed hash: no randomness).
 * Updated about 10 times a second at most; nothing moves in light mode.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmStyles = SLK.filmStyles || {};
  var S = SLK.filmStyles.chalkboard = SLK.filmStyles.chalkboard || {};
  function h(i, k) { var x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); }

  S.bg = function (time, ctx) {
    var n = ctx.fx.n, rtl = ctx.dir === "rtl", t = ctx.light ? 0 : Math.floor(time * 10) / 10, out = "";
    var wipes = [[180, 120, 520, 180, -8], [760, 420, 600, 220, 6], [420, 520, 380, 140, -3]];
    wipes.forEach(function (w) {
      out += "<i class=\"fs-cb-wipe\" style=\"left:" + w[0] + "px;top:" + w[1] + "px;width:" + w[2] + "px;height:" + w[3] + "px;transform:rotate(" + w[4] + "deg)\"></i>";
    });
    out += "<i class=\"fs-cb-light\"></i>";
    if (!ctx.light) {
      for (var i = 0; i < 14; i++) {
        var sp = 8 + h(i, 1) * 14, y = ((h(i, 2) * 720 + t * sp) % 760) - 20, x = h(i, 3) * 1240 + 20 + Math.sin(t * 0.4 + i) * 10;
        out += "<i class=\"fs-cb-dust\" style=\"left:" + n(x, 1) + "px;top:" + n(y, 1) + "px;opacity:" + n(0.25 + 0.5 * h(i, 4)) + "\"></i>";
      }
    }
    var end = rtl ? 60 : 1280 - 60 - 160;
    out += "<i class=\"fs-cb-chalk\" style=\"left:" + end + "px;width:62px\"></i><i class=\"fs-cb-chalk\" style=\"left:" + (end + 74) + "px;width:38px;transform:rotate(-4deg)\"></i>";
    out += "<i class=\"fs-cb-eraser\" style=\"left:" + (rtl ? 1280 - 160 : 80) + "px\"></i>";
    return out;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
