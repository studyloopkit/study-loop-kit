/* walk_trail — a small drawing on its way (film/README.md; the owner's travel(), hops(), trail(), flap() and wiggle():
 * sci1build.py). It moves in its own room (effect.json "room": the foot of the board's area; the content keeps the
 * rest at full size): a drawing (params.icon, an emoji, large) goes from the reading-start side to the end side
 * (right to left in Arabic) along a gentle wave, and the path it took stays behind it as a dotted orange trail.
 * walk: small bobbing steps and a wiggle; hop: five arcs; fly: one big arc with flapping (the drawing squashes and
 * stretches in steps); crawl: slow, stretching and shrinking; the arcs are as high as the room allows. Emoji face
 * left, so in a left-to-right lesson the drawing is mirrored. At p = 1 it rests at the end, upright, the whole trail
 * drawn.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};

  // where the drawing is at u (0..1 of the way) and how it moves there: {x, y, rot, sx, sy}; G: the room's geometry
  function at(u, mode, rtl, X, G) {
    var x = rtl ? X.mix(G.x1, G.x0, u) : X.mix(G.x0, G.x1, u), y = G.y0 - G.wave * Math.sin(Math.PI * 2 * 1.5 * u), rot = 0, sx = 1, sy = 1;
    if (mode === "hop") {
      var h = u * 5, f = h - Math.floor(h);
      y = G.y0 - (u >= 1 ? 0 : G.up * Math.sin(Math.PI * f));
    } else if (mode === "fly") {
      y = G.y0 - (G.up - 8) * Math.sin(Math.PI * u) - 8 * Math.sin(Math.PI * 2 * 3 * u);
    } else if (mode === "crawl") {
      y = G.y0 + 2;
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
    var X = ctx.fx, n = X.n, rtl = ctx.dir === "rtl", mode = P.mode || "walk", R = X.room(ctx);
    if (p <= 0) return {};
    // the drawing as large as the room allows (96 px at most), its feet near the room's foot, the arcs above it
    var fs = Math.round(X.clamp(R.h * 0.56, 56, 96)), y0 = R.y + R.h - fs * 0.5 - 14, up = Math.max(10, R.h - fs - 22);
    var G = { x0: R.x + 30 + fs * 0.6, x1: R.x + R.w - 30 - fs * 0.6, y0: y0, up: Math.min(150, up), wave: Math.min(14, up * 0.4) };
    var u = mode === "crawl" ? X.clamp((p - 0.04) / 0.96) : X.smooth(X.clamp((p - 0.04) / 0.96));
    var pts = [], steps = Math.max(1, Math.round(60 * u)), foot = fs * 0.4;
    for (var i = 0; i <= steps; i++) { var q = at(u * i / steps, mode, rtl, X, G); pts.push(n(q.x, 1) + "," + n(q.y + foot, 1)); }
    var w = at(u, mode, rtl, X, G), flip = rtl ? 1 : -1;
    var icon = String(P.icon || "").replace(/\s+/g, "").slice(0, 8) || "🐞";
    var inn = p >= 1 || ctx.light ? 1 : X.settle(X.clamp(p / 0.05), 0.4, 0.55, 0.5);
    var tr = "transform:translate(-50%,-50%) rotate(" + n(w.rot, 2) + "deg) scale(" + n(flip * w.sx * inn, 3) + "," + n(w.sy * inn, 3) + ")";
    var html = "<svg class=\"fx-walk_trail-svg\" viewBox=\"0 0 1280 720\" aria-hidden=\"true\">" +
      (u > 0 ? "<polyline class=\"fx-walk_trail-path\" points=\"" + pts.join(" ") + "\"/>" : "") + "</svg>" +
      "<i class=\"fx-walk_trail-shadow\" style=\"left:" + n(w.x - fs * 0.42, 1) + "px;top:" + n(y0 + fs * 0.5 - 4, 1) + "px;width:" + n(fs * 0.84, 1) + "px;transform:scale(" + n(Math.max(0.4, 1 - (y0 - w.y) / 240) * inn, 3) + ")\"></i>" +
      "<span class=\"fx-walk_trail-who\" style=\"left:" + n(w.x, 1) + "px;top:" + n(w.y, 1) + "px;font-size:" + fs + "px;" + tr + "\">" + X.esc(icon) + "</span>";
    return { html: html };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
