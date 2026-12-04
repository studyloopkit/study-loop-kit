/* push_in — the two-plane camera (film/README.md; the owner's direction: a framed board in front, the background
 * blurs). Across the beat the board comes closer toward its focus with a slow in-out move: it starts a little
 * smaller and ends at its own size, exactly in its frame (a board scaled past 1 would push a full-width plate over
 * the frame, the top row and the caption), while the background plane falls behind: it grows only a third as much,
 * drifts the other way, softly blurs and dims; the board itself is never dimmed or covered. At p = 1 the camera
 * rests pushed in: the board at its full size, fully shown.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};
  var AMOUNT = { soft: 0.025, medium: 0.045, strong: 0.07 };

  SLK.filmfx.push_in = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, rtl = ctx.dir === "rtl";
    var a = AMOUNT[P.amount] || AMOUNT.medium, k = X.easeInOut(p);
    var ox = P.focus === "head" || P.focus === "start" ? (rtl ? 78 : 22) : P.focus === "end" ? (rtl ? 22 : 78) : 50;
    var oy = P.focus === "head" ? 16 : 45; // the area's middle (the caption sits under it)
    var board = k >= 1 ? "" : "transform-origin:" + ox + "% " + oy + "%;transform:scale(" + n(1 - a * (1 - k), 4) + ")";
    // the far plane moves less than the board (it scales up by a third as much): it falls behind, out of focus
    // only the background plane softens (a light blur, a touch darker); the board's own paper is never dimmed or
    // covered: no vignette over the content (Stage 8 review: it read as a dirty photocopy)
    var bg = "transform:scale(" + n(1 + a * 0.35 * k + 0.012 * k, 4) + ") translate(" + n((ox - 50) * -0.1 * k, 2) + "px," + n(-4 * k, 2) + "px)" +
      ";filter:blur(" + n(1.6 * k, 2) + "px) brightness(" + n(1 - 0.05 * k) + ")";
    return k <= 0 ? { style: board } : { style: board, bg: bg };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
