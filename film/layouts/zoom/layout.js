/* zoom — into the book page: the whole page is there from the first frame, but never readable (blurred, greyed and
 * veiled: its other texts and a site's mark are only a soft backdrop); only the picture's crop is sharp on it, a ring
 * finds it, then the two-plane camera dives in: the page falls behind (it grows toward the picture) while the picture
 * lifts off it and lands as a print on the reading-start side; the rule builds on the other side as the voice names
 * it. Light mode (or a beat whose own effect moves the camera): the page faint behind, the print in place. Pure of lc.t.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmLayouts = SLK.filmLayouts || {};
  var FIND = [0.1, 0.8], DIVE = [0.6, 1.9];
  // the page behind the picture: past reading on every frame (as the bleed layout's page)
  var SOFT = "filter:blur(14px) saturate(.25) brightness(.96)";

  SLK.filmLayouts.zoom = function (parts, lc) {
    var X = lc.fx, n = X.n, side = SLK.filmLayouts.side, pics = [], items = [];
    parts.forEach(function (p, j) { (p.kind === "pic" ? pics : items).push(j); });
    var p = pics.length ? parts[pics[0]] : null, m = p && p.media;
    var z = m && Array.isArray(m.size) && m.size[0] > 0 && m.size[1] > 0 ? m.size : null, c = m && Array.isArray(m.crop) ? m.crop : null;
    if (!p || !z || !c || !side || !lc.url(m)) return SLK.filmLayouts.card(parts, lc);
    var g = side.geom(m, lc.rtl), ph = 720, pw = 720 * z[0] / z[1];
    if (pw > 1280) { pw = 1280; ph = 1280 * z[1] / z[0]; }
    var left = (1280 - pw) / 2, top0 = (720 - ph) / 2;
    var d = { x: left + c[0] / 100 * pw, y: top0 + c[1] / 100 * ph, w: c[2] / 100 * pw, h: c[3] / 100 * ph };
    // the print where it lands (the crop's proportions in the side layout's picture box)
    var k0 = Math.min(g.pic[2] / d.w, g.pic[3] / d.h), fw = d.w * k0, fh = d.h * k0;
    var fxc = g.pic[0] + 12 + (g.pic[2] - fw) / 2, fyc = g.pic[1] + 12;
    var s = (lc.t - p.at) * lc.base, still = lc.light || !lc.cam;
    var dive = still ? 1 : X.easeInOut(X.clamp((s - DIVE[0]) / (DIVE[1] - DIVE[0])));
    var Z = Math.min(2.4, Math.max(1.3, 0.55 * 720 / Math.max(20, d.h)));
    var sc = 1 + (Z - 1) * dive, cx = d.x + d.w / 2, cy = d.y + d.h / 2;
    var page = lc.pic({ image: m.image, size: z, alt: "" }, [pw, ph], "fl-zoom-img");
    var html = "<div class=\"fl-zoom-page\" style=\"left:" + n(left, 1) + "px;top:" + n(top0, 1) + "px;width:" + n(pw, 1) + "px;height:" + n(ph, 1) + "px;transform-origin:" +
      n(cx - left, 1) + "px " + n(cy - top0, 1) + "px;transform:scale(" + n(sc, 4) + ")" + (lc.light ? ";opacity:.18" : ";" + SOFT) + "\">" + page + "</div>";
    html += "<div class=\"fl-zoom-veil\" style=\"opacity:" + (still ? ".6" : n(0.6 + 0.25 * dive, 3)) + "\"></div>";
    // before the dive: the picture's crop, sharp, in its place on the soft page (the ring finds it there)
    if (!still && s < DIVE[0] - 0.05) html += "<div class=\"fl-zoom-sharp\" style=\"left:" + n(d.x, 1) + "px;top:" + n(d.y, 1) + "px;width:" + n(d.w, 1) + "px;height:" + n(d.h, 1) + "px\">" +
      lc.pic(m, [d.w, d.h], "fl-zoom-pic") + "</div>";
    // the ring that finds the picture on the page, before the dive
    if (!still && s < DIVE[1]) {
      var r = X.clamp((s - FIND[0]) / (FIND[1] - FIND[0])), fade = 1 - X.clamp((s - DIVE[0]) / 0.5), len = Math.PI * (d.w + d.h) / 2 * 1.1;
      if (r > 0 && fade > 0) html += "<svg class=\"fl-zoom-ring\" viewBox=\"0 0 1280 720\" style=\"opacity:" + n(fade, 3) + "\" aria-hidden=\"true\"><ellipse cx=\"" + n(cx, 1) + "\" cy=\"" + n(cy, 1) + "\" rx=\"" + n(d.w / 2 + 14, 1) + "\" ry=\"" + n(d.h / 2 + 14, 1) +
        "\" stroke-dasharray=\"" + n(len, 1) + "\" stroke-dashoffset=\"" + n(len * (1 - X.easeInOut(r)), 1) + "\"/></svg>";
    }
    // the picture lifts off the page and lands as a print; then it is the side layout's print (its slow push)
    if (dive >= 1) html += side.print(Object.assign({}, p, { on: 1 }), g, lc);
    else if (s >= DIVE[0] - 0.05) {
      var u = X.easeInOut(X.clamp((s - DIVE[0]) / (DIVE[1] - DIVE[0]))), x0 = cx - d.w / 2, y0 = cy - d.h / 2;
      var kx = X.mix(d.w / fw, 1, u), lx = X.mix(x0, fxc, u), ly = X.mix(y0, fyc, u);
      html += "<div class=\"fl-zoom-fly\" style=\"left:" + n(lx, 1) + "px;top:" + n(ly, 1) + "px;transform:scale(" + n(kx, 4) + ") rotate(" + n((lc.rtl ? 1 : -1) * 1.2 * u, 2) + "deg);padding:" + n(12 * u / Math.max(0.2, kx), 1) + "px\">" +
        lc.pic(m, [fw, fh], "fl-zoom-pic") + "</div>";
    }
    // the rule builds on the other side, on a frosted panel over the blurred page
    if (items.some(function (j) { return parts[j].shown; })) {
      var A = g.items;
      html += "<div class=\"fl-zoom-panel\" style=\"left:" + n(A[0] - 18, 1) + "px;top:" + n(A[1] - 18, 1) + "px;width:" + n(A[2] + 36, 1) + "px;height:" + n(A[3] + 36, 1) +
        "px;opacity:" + n(still ? 1 : X.clamp(parts[items[0]].on * 2), 3) + "\"></div>";
      html += side.stack(parts, items, g, lc).html;
    }
    return { html: html };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
