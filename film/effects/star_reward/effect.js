/* star_reward — a star earned (film/README.md; the owner's star() and star HUD: nq.py). The star pops at the upper
 * middle of the stage (scale 0 -> 1.25, a turn from -120°, a springy overshoot) inside a burst of ten coloured dots
 * that fly out and fade; then it spins and falls into the star counter in the top row (the corner at the end of the reading line) (scale
 * 0.45), which bumps (1.35, an elastic settle) and shows one more. The counter is the film's HUD: ctx.stars = the stars
 * earned before this beat (0 by default); with params.star false only the counter is drawn (the other beats of a
 * film that has questions). At p = 1 the counter rests with its new count and no star is left in the air.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};
  var EAST = "٠١٢٣٤٥٦٧٨٩";
  var COLORS = ["#ffc92e", "#ff7a3d", "#14a08c", "#e2456c", "#3ba3e8", "#ffc92e", "#7be07a", "#ff7a3d", "#ffc92e", "#e2456c"];
  var STAR = "<path d=\"M50 4 L62 36 L96 37 L69 58 L79 92 L50 72 L21 92 L31 58 L4 37 L38 36 Z\" fill=\"url(#fx-star_reward-g)\" stroke=\"#c86e00\" stroke-width=\"3\" stroke-linejoin=\"round\"/>" +
    "<path d=\"M50 14 L58 37 L40 40 Z\" fill=\"rgba(255,255,255,.55)\"/>";
  var DEFS = "<defs><radialGradient id=\"fx-star_reward-g\" cx=\"38%\" cy=\"30%\" r=\"75%\"><stop offset=\"0\" stop-color=\"#fff6b0\"/><stop offset=\".45\" stop-color=\"#ffc92e\"/><stop offset=\"1\" stop-color=\"#e88a00\"/></radialGradient></defs>";
  var POP = 0.16, FLY = 0.46, BUMP = 0.72;

  function digits(s, ctx) { return ctx.digits === "eastern" ? String(s).replace(/[0-9]/g, function (d) { return EAST.charAt(+d); }) : String(s); }

  SLK.filmfx.star_reward = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, rtl = ctx.dir === "rtl";
    var before = Math.max(0, Math.min(999, Math.floor(+ctx.stars || 0))), withStar = P.star !== false;
    // the counter (HUD): in the top row, at the end of the reading line (the film's ribbon stands at its start)
    var hx = rtl ? 46 + 30 : 1280 - 46 - 66, hy = 34;
    var landed = withStar && p >= FLY, count = before + (landed ? 1 : 0);
    var bump = landed && p < 1 ? 1 + 0.35 * Math.exp(-(p - FLY) * 9) * Math.cos((p - FLY) * 26) : 1;
    var hud = "<div class=\"fx-star_reward-hud fx-star_reward-" + (rtl ? "l" : "r") + "\" dir=\"ltr\">" +
      "<svg class=\"fx-star_reward-hs\" viewBox=\"0 0 100 100\" aria-hidden=\"true\"" + (Math.abs(bump - 1) > 0.002 ? " style=\"transform:scale(" + n(bump, 3) + ")\"" : "") + ">" + DEFS + STAR + "</svg>" +
      "<b>" + X.esc(digits(count, ctx)) + "</b></div>";
    if (!withStar || p <= 0 || p >= FLY) return { html: hud };
    var sx = 640, sy = 250, html = "";
    if (p < POP + 0.02) {
      var a = X.clamp(p / POP), s = X.settle(a, 0.4, 0.42, 0.5) * 1.25;
      html += "<div class=\"fx-star_reward-star\" style=\"left:" + (sx - 60) + "px;top:" + (sy - 60) + "px;transform:rotate(" + n(-120 * (1 - X.ease(a)), 2) + "deg) scale(" + n(s, 3) + ")\">" +
        "<svg viewBox=\"0 0 100 100\" aria-hidden=\"true\">" + DEFS + STAR + "</svg></div>";
    } else {
      var f = X.easeIn(X.clamp((p - POP - 0.02) / (FLY - POP - 0.02))), x = X.mix(sx, hx, f), y = X.mix(sy, hy, f) - 90 * Math.sin(Math.PI * f) * (1 - f);
      html += "<div class=\"fx-star_reward-star\" style=\"left:" + n(x - 60, 1) + "px;top:" + n(y - 60, 1) + "px;transform:rotate(" + n(200 * f, 1) + "deg) scale(" + n(1.25 - 0.8 * f, 3) + ")\">" +
        "<svg viewBox=\"0 0 100 100\" aria-hidden=\"true\">" + DEFS + STAR + "</svg></div>";
    }
    var b = X.clamp(p / 0.34);
    if (b < 1) {
      for (var i = 0; i < 10; i++) {
        var ang = i / 10 * Math.PI * 2, r = (120 + 40 * (i % 3)) * X.ease(b), sz = 1.4 - 1.1 * X.ease(b);
        html += "<i class=\"fx-star_reward-dot\" style=\"left:" + n(sx + Math.cos(ang) * r - 7, 1) + "px;top:" + n(sy + Math.sin(ang) * r - 7, 1) + "px;background:" + COLORS[i] +
          ";transform:scale(" + n(sz, 3) + ");opacity:" + n(b < 0.6 ? 1 : 1 - (b - 0.6) / 0.4) + "\"></i>";
      }
    }
    return { html: html + hud };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
