/* desk — the part on a sheet of paper lying on the desk: each part slides in on a fresh sheet when the voice names it
 * (tilted back in 3D, it settles almost flat), the camera leans in while it is said; the sheet before it stays under,
 * a little turned. Tilt side alternates beat after beat. The sheet fills the board's area (lc.w × lc.h). Light mode:
 * the flat sheet, nothing moves. Pure of lc.t.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmLayouts = SLK.filmLayouts || {};

  SLK.filmLayouts.desk = function (parts, lc) {
    var X = lc.fx, n = X.n, k = lc.k, side = lc.index % 2 ? 1 : -1;
    // a low area (under two illustrations, over a moment's room): no sheet around the card, the card itself
    if (lc.h < 300 && parts.length) return SLK.filmLayouts.card(parts, lc);
    var B = [lc.w * 0.012, lc.h * 0.03, lc.w * 0.976, lc.h * 0.95];
    var sheet = function (html, p, under, zz) {
      var on = p ? p.on : 1, e = lc.light ? 1 : X.settle(on, 0.55, 0.62, 0.7), u = p && !lc.light ? X.easeInOut(p.local) : 1;
      var tf = lc.light ? "" : "perspective(1600px) rotateX(" + n(3 + 16 * (1 - e), 2) + "deg) rotateZ(" + n(side * (under ? 2.2 : 0.6) * (0.4 + 0.6 * e), 2) + "deg)" +
        " translateY(" + n(90 * (1 - e), 1) + "px) scale(" + n((under ? 0.965 : 0.975 + 0.02 * u) , 4) + ")";
      var st = "left:" + n(B[0], 1) + "px;top:" + n(B[1], 1) + "px;width:" + n(B[2], 1) + "px;height:" + n(B[3], 1) + "px" + (tf ? ";transform:" + tf : "") + (on < 1 && !under ? ";opacity:" + n(Math.min(1, on * 2.2), 3) : "");
      return "<div class=\"fl-desk-sheet" + (under ? " fl-desk-under" : "") + "\" style=\"" + st + "\">" + lc.slot(html, [0, 0, B[2], B[3]], zz > 0 ? zz : 1) + "</div>";
    };
    var html = "<div class=\"fl-desk-shadow\"></div>";
    if (!parts.length) return { html: html + sheet(lc.frame(), null, false) };
    // a card on a low sheet (under two illustrations) is drawn at the zoom at which it fits
    var fitz = function (j) { return parts[j].kind === "item" ? lc.fit(j, B[2] - 60, B[3] - 40, 1) : 1; };
    if (k > 0 && parts[k].on < 1) html += sheet(lc.slide(k - 1, 1), null, true, fitz(k - 1));
    html += sheet(lc.slide(k), parts[k], false, fitz(k));
    return { html: html };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
