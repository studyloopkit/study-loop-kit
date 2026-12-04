/* desk — the part on a sheet of paper lying on the desk: each part slides in on a fresh sheet when the voice names it
 * (tilted back in 3D, it settles almost flat), the camera leans in while it is said; the sheet before it stays under,
 * a little turned. Tilt side alternates beat after beat. Light mode: the flat sheet, nothing moves. Pure of lc.t.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmLayouts = SLK.filmLayouts || {};
  var BOX = [92, 46, 1096, 616];

  SLK.filmLayouts.desk = function (parts, lc) {
    var X = lc.fx, n = X.n, k = lc.k, side = lc.index % 2 ? 1 : -1;
    var sheet = function (html, p, under) {
      var on = p ? p.on : 1, e = lc.light ? 1 : X.settle(on, 0.55, 0.62, 0.7), u = p && !lc.light ? X.easeInOut(p.local) : 1;
      var tf = lc.light ? "" : "perspective(1600px) rotateX(" + n(4 + 16 * (1 - e), 2) + "deg) rotateZ(" + n(side * (under ? 2.4 : 0.8) * (0.4 + 0.6 * e), 2) + "deg)" +
        " translateY(" + n(90 * (1 - e), 1) + "px) scale(" + n((under ? 0.96 : 0.965 + 0.03 * u) , 4) + ")";
      var st = (tf ? "transform:" + tf : "") + (on < 1 && !under ? ";opacity:" + n(Math.min(1, on * 2.2), 3) : "");
      return "<div class=\"fl-desk-sheet" + (under ? " fl-desk-under" : "") + "\" style=\"" + st + "\">" + lc.slot(html, [0, 0, BOX[2], BOX[3]], 0.94) + "</div>";
    };
    var html = "<div class=\"fl-desk-table\"></div><div class=\"fl-desk-shadow\"></div>";
    if (!parts.length) return { html: html + sheet(lc.frame(), null, false) };
    if (k > 0 && parts[k].on < 1) html += sheet(lc.slide(k - 1, 1), null, true);
    html += sheet(lc.slide(k), parts[k], false);
    return { html: html };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
