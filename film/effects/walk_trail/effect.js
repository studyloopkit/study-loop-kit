/* walk_trail — a small drawing on its way (film/README.md; the owner's travel(), hops(), trail(), flap() and wiggle():
 * sci1build.py). The board rises and shrinks to 0.8 to free the foot of the stage; a drawing (params.icon, an emoji)
 * goes from the reading-start side to the end side (right to left in Arabic) along a gentle wave, and the path it
 * took stays behind it as a dotted orange trail. walk: small bobbing steps and a wiggle; hop: five arcs; fly: one big
 * arc with flapping (the drawing squashes and stretches in steps); crawl: slow, stretching and shrinking. Emoji face
 * left, so in a left-to-right lesson the drawing is mirrored. At p = 1 it rests at the end, upright, the whole trail
 * drawn.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};
  var X0 = 210, X1 = 1070, Y0 = 640;

  // where the drawing is at u (0..1 of the way) and how it moves there: {x, y, rot, sx, sy}
  function at(u, mode, rtl, X) {
    var x = rtl ? X.mix(X1, X0, u) : X.mix(X0, X1, u), y = Y0 - 16 * Math.sin(Math.PI * 2 * 1.5 * u), rot = 0, sx = 1, sy = 1;
    if (mode === "hop") {
      var h = u * 5, f = h - Math.floor(h);
      y = Y0 - (u >= 1 ? 0 : 74 * Math.sin(Math.PI * f));
    } else if (mode === "fly") {
      y = Y0 - 150 * Math.sin(Math.PI * u) - 14 * Math.sin(Math.PI * 2 * 3 * u);
    } else if (mode === "crawl") {
      y = Y0 + 4;
    } else {
      y -= u >= 1 ? 0 : 7 * Math.abs(Math.sin(Math.PI * 10 * u));
    }
    if (u > 0 && u < 1) {
      if (mode === "walk") rot = 8 * Math.sin(Math.PI * 2 * 5 * u);
      else if (mode === "fly") sy = Math.floor(u * 40) % 2 ? 0.62 : 1;
      else if (mode === "crawl") sx = 1 + 0.18 * Math.pow(Math.sin(Math.PI * 6 * u), 2);
      else if (mode === "hop") rot = -10 * Math.cos(Math.PI * (u * 5 - Math.floor(u * 5)));
    }
    return { x: x, y: y, rot: rot, sx: sx, sy: sy };
  }

  SLK.filmfx.walk_trail = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, rtl = ctx.dir === "rtl", mode = P.mode || "walk";
    if (p <= 0) return {};
    var room = X.ease(X.clamp(p / 0.12));
    var board = "transform-origin:50% 0;transform:scale(" + (room >= 1 ? ".8" : n(1 - 0.2 * room, 4)) + ")";
    var u = mode === "crawl" ? X.clamp((p - 0.06) / 0.94) : X.smooth(X.clamp((p - 0.06) / 0.94));
    var pts = [], steps = Math.max(1, Math.round(60 * u));
    for (var i = 0; i <= steps; i++) { var q = at(u * i / steps, mode, rtl, X); pts.push(n(q.x, 1) + "," + n(q.y + 30, 1)); }
    var w = at(u, mode, rtl, X), flip = rtl ? 1 : -1;
    var icon = String(P.icon || "").replace(/\s+/g, "").slice(0, 8) || "🐞";
    var tr = "transform:translate(-50%,-50%) rotate(" + n(w.rot, 2) + "deg) scale(" + n(flip * w.sx, 3) + "," + n(w.sy, 3) + ")";
    var html = "<svg class=\"fx-walk_trail-svg\" viewBox=\"0 0 1280 720\" aria-hidden=\"true\">" +
      (u > 0 ? "<polyline class=\"fx-walk_trail-path\" points=\"" + pts.join(" ") + "\"/>" : "") + "</svg>" +
      "<i class=\"fx-walk_trail-shadow\" style=\"left:" + n(w.x - 34, 1) + "px;top:" + n(Y0 + 52, 1) + "px;transform:scale(" + n(1 - (Y0 - w.y) / 300, 3) + ")\"></i>" +
      "<span class=\"fx-walk_trail-who\" style=\"left:" + n(w.x, 1) + "px;top:" + n(w.y, 1) + "px;" + tr + "\">" + X.esc(icon) + "</span>";
    return { html: html, style: board };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
