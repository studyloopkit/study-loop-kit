/* balance — a balance that tips (film/README.md; the owner's beam(): sci1build.py). The board shrinks to 0.66 from its
 * top; under it a wooden balance rises (post, foot, beam, two pans hanging from strings, params.left and params.right
 * written on cards in the pans). It stays level, then at p = 0.3 tips to params.tilt (the heavier pan goes down,
 * 11°) with an elastic wobble; the pans keep hanging straight. "level" wobbles a little and settles flat. Left and
 * right are the screen's sides in every language. At p = 1 it rests tipped.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};
  var CX = 640, BY = 520, HALF = 280;

  SLK.filmfx.balance = function (p, P, ctx) {
    var X = ctx.fx, n = X.n;
    if (p <= 0) return {};
    var room = X.ease(X.clamp(p / 0.2));
    var board = "transform-origin:50% 0;transform:scale(" + (room >= 1 ? ".66" : n(1 - 0.34 * room, 4)) + ")";
    var rise = X.settle(X.clamp(p / 0.22), 0.5, 0.6, 0.6);
    var target = P.tilt === "right" ? 11 : P.tilt === "level" ? 0 : -11, d = X.clamp((p - 0.3) / 0.7);
    var ang;
    if (p >= 1 || d >= 1) ang = target;
    else if (d <= 0) ang = 0;
    else {
      var s = d * 2.4; // seconds of the tip
      ang = target === 0 ? 4 * Math.exp(-s * 3) * Math.sin(s * 14) : target * (1 - Math.exp(-s * 4.6) * Math.cos(s * 9));
      if (d > 0.86) ang = ang + (target - ang) * X.smooth((d - 0.86) / 0.14);
    }
    var rad = ang * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
    function pan(side, text) {
      var hx = CX + side * HALF * cos, hy = BY + side * HALF * sin;
      return "<div class=\"fx-balance-pan\" style=\"left:" + n(hx - 95, 1) + "px;top:" + n(hy, 1) + "px\"><i class=\"fx-balance-str\"></i><i class=\"fx-balance-bowl\"></i>" +
        (text ? "<span class=\"fx-balance-w\" dir=\"auto\">" + X.esc(text) + "</span>" : "") + "</div>";
    }
    var L = String(P.left || "").replace(/\s+/g, " ").trim(), R = String(P.right || "").replace(/\s+/g, " ").trim();
    var up = n(160 * (1 - rise), 1);
    var html = "<div class=\"fx-balance\"" + (rise >= 1 ? "" : " style=\"transform:translateY(" + up + "px)" + (rise < 0.4 ? ";opacity:" + n(rise / 0.4) : "") + "\"") + " lang=\"" + X.esc(ctx.lang) + "\">" +
      "<i class=\"fx-balance-post\"></i><i class=\"fx-balance-foot\"></i>" +
      "<i class=\"fx-balance-beam\" style=\"transform:rotate(" + n(ang, 2) + "deg)\"></i><i class=\"fx-balance-pin\"></i>" +
      pan(-1, L) + pan(1, R) + "</div>";
    return { html: html, style: board };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
