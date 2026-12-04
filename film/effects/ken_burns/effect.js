/* ken_burns — a slow zoom and pan on the book picture (film/README.md; the owner's plate() kb moves: nq.py). It gives
 * the board a class and three values (--kbs scale, --kbx / --kby shift) that effect.css puts on the photo inside its clipping
 * frame (the book print's .fs-print-move, the full-board page's .fl-bleed-cam, or .sl-pic-zoom img: the frame stays, the photo moves inside it), eased in and
 * out across the beat; the print and its caption stay still. On a print the pan is a share of the photo's own size
 * (--kbpx / --kbpy, never past what the zoom hides: no empty edge shows, however small the print). "out" starts close and ends at the whole picture; "start" / "end" pan toward the reading start
 * or end (right / left in Arabic). A beat without a picture is not moved. At p = 1 the camera rests at its end.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};
  var ZOOM = { soft: 0.06, medium: 0.12, strong: 0.2 };

  SLK.filmfx.ken_burns = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, rtl = ctx.dir === "rtl";
    var z = ZOOM[P.zoom] || ZOOM.medium, k = X.easeInOut(p), m = P.move || "in";
    var s = m === "out" ? 1 + z * (1 - k) : 1 + z * k, pan = 420 * z * k, x = 0, y = 0;
    if (m === "start") x = (rtl ? -1 : 1) * pan;       // the picture slides so the camera looks toward the start side
    else if (m === "end") x = (rtl ? 1 : -1) * pan;
    else if (m === "up") y = pan * 0.6;
    else if (m === "down") y = -pan * 0.6;
    // the same pan as a share of the photo (a print at its honest size may be small): 90 % of what the zoom hides
    var lim = (s - 1) * 45, sg = function (v) { return v > 0 ? 1 : v < 0 ? -1 : 0; };
    return { cls: "fx-ken_burns", style: "--kbs:" + n(s, 4) + ";--kbx:" + n(x, 1) + "px;--kby:" + n(y, 1) + "px;--kbpx:" + n(sg(x) * lim, 2) + "%;--kbpy:" + n(sg(y) * lim, 2) + "%" };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
