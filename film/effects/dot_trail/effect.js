/* dot_trail — something goes from here to there (film/README.md "Moments"; the owner's line from the heart with its
 * travelling dot: sci1build.py). A soft rounded line draws itself from the illustration params.from to the
 * illustration params.to (ctx.actors: the beat's "art", in the script's order; with one illustration: from it across
 * the board to the other side; with none: across the effect's room), then params.dots dots travel along it one after
 * the other, again and again (one crossing every 1.6 s). The line leaves the first drawing at the side facing the
 * second and reaches the second at its glow point (a chest) or its near side. At p = 1 the line is whole and the dots
 * rest evenly on it.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};
  var COLORS = { red: ["#f6a3b4", "#d2264c"], teal: ["#9bdccf", "#0b7a6a"], blue: ["#a9d2f8", "#1f6fc4"], orange: ["#ffd0a3", "#e2611c"] };

  SLK.filmfx.dot_trail = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, R = X.room(ctx), A = Array.isArray(ctx.actors) ? ctx.actors : [];
    if (p <= 0) return {};
    var a = A[Math.max(0, Math.min(2, Math.round(+P.from || 0)))] || A[0] || null, b = A[Math.max(0, Math.min(2, Math.round(P.to === undefined ? 1 : +P.to || 0)))] || null;
    if (b === a) b = null;
    var x0, y0, x1, y1;
    if (a && b) {
      var dir = b.x + b.w / 2 >= a.x + a.w / 2 ? 1 : -1;
      x0 = a.x + a.w * (dir > 0 ? 0.9 : 0.1); y0 = a.gy;
      x1 = b.gx; y1 = b.gy;
      if (Math.abs(x1 - (b.x + b.w / 2)) < 2) x1 = b.x + b.w * (dir > 0 ? 0.18 : 0.82);
    } else if (a) {
      var right = a.x + a.w / 2 < R.x + R.w / 2;
      x0 = a.x + a.w * (right ? 0.9 : 0.1); y0 = a.gy;
      x1 = right ? R.x + R.w - 30 : R.x + 30; y1 = y0;
    } else {
      var rtl = ctx.dir === "rtl";
      x0 = rtl ? R.x + R.w - 40 : R.x + 40; x1 = rtl ? R.x + 40 : R.x + R.w - 40; y0 = y1 = R.y + R.h / 2;
    }
    var len = Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0));
    if (len < 30) return {};
    var col = COLORS[P.color] || COLORS.red, secs = (+ctx.secs > 0 ? +ctx.secs : 8) * 0.92, s = p * secs;
    var draw = p >= 1 || ctx.light ? 1 : X.easeInOut(X.clamp(s / 0.9));
    var N = Math.max(1, Math.min(5, Math.round(+P.dots || 3))), dots = "";
    for (var i = 0; i < N; i++) {
      // at rest: evenly on the line; while it plays: each dot leaves a little after the one before, and comes again
      var f = p >= 1 || ctx.light ? (i + 0.5) / N : ((s - 0.6 - i * 1.6 / N) / 1.6);
      if (f < 0) continue;
      f = p >= 1 || ctx.light ? f : f - Math.floor(f);
      if (f > draw + 0.001) continue;
      var e = Math.min(1, Math.min(f, 1 - f) / 0.08), r = 11 + 2 * Math.sin(Math.PI * f);
      dots += "<circle cx=\"" + n(x0 + (x1 - x0) * f, 1) + "\" cy=\"" + n(y0 + (y1 - y0) * f, 1) + "\" r=\"" + n(r * (p >= 1 || ctx.light ? 1 : e), 1) + "\" fill=\"" + col[1] + "\"/>";
    }
    var html = "<svg class=\"fx-dot_trail\" viewBox=\"0 0 1280 720\" aria-hidden=\"true\">" +
      "<line x1=\"" + n(x0, 1) + "\" y1=\"" + n(y0, 1) + "\" x2=\"" + n(x0 + (x1 - x0) * draw, 1) + "\" y2=\"" + n(y0 + (y1 - y0) * draw, 1) + "\" stroke=\"" + col[0] + "\" stroke-width=\"12\" stroke-linecap=\"round\"/>" +
      (draw >= 1 ? "<circle cx=\"" + n(x1, 1) + "\" cy=\"" + n(y1, 1) + "\" r=\"14\" fill=\"" + col[0] + "\"/>" : "") + dots + "</svg>";
    return { html: html };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
