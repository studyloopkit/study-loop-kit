/* museum — the background as a pure function of the film's time (film/README.md): a plaster wall, a picture rail, the
 * frame with its cream mat, a cone of light from one ceiling spot that breathes very slowly, and specks of dust that
 * float in the beam (fixed hash positions, looping). Static in light mode.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmStyles = SLK.filmStyles || {};
  var S = SLK.filmStyles.museum = SLK.filmStyles.museum || {};
  function h(i, k) { var x = Math.sin(i * 91.7 + k * 47.3) * 24634.6345; return x - Math.floor(x); }

  S.bg = function (time, ctx) {
    var n = ctx.fx.n, t = ctx.light ? 0 : Math.floor(time * 10) / 10;
    var out = "<i class=\"fs-mu-rail\"></i><i class=\"fs-mu-frame\"></i><i class=\"fs-mu-mat\"></i>";
    out += "<i class=\"fs-mu-cone\"" + (ctx.light ? "" : " style=\"opacity:" + n(0.86 + 0.14 * Math.sin(t * 0.5)) + "\"") + "></i>";
    if (!ctx.light) {
      for (var i = 0; i < 12; i++) {
        var a = h(i, 1), y = ((h(i, 2) * 520 + t * (4 + 6 * a)) % 560) + 40, spread = 120 + y * 0.6;
        var x = 640 + (h(i, 3) - 0.5) * spread * 1.6 + Math.sin(t * 0.3 + i * 1.7) * 14;
        var lit = Math.max(0, 1 - Math.abs(x - 640) / (spread * 0.9));
        out += "<i class=\"fs-mu-dust\" style=\"left:" + n(x, 1) + "px;top:" + n(y, 1) + "px;opacity:" + n(lit * (0.35 + 0.5 * h(i, 4))) + "\"></i>";
      }
    }
    return out;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
