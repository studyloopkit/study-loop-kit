/* card — one part at a time on the board, as the kit always drew it, but on the voice: each part comes when the
 * narration names it (its steps on the voice's words, the rule's key words lit as they are said), and the camera is
 * never still: a slow drift and push across the beat (the side alternates beat after beat), a slow Ken Burns on a
 * book picture. The default for question beats and boards an effect owns. Pure of lc.t (film/README.md "Layouts").
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmLayouts = SLK.filmLayouts || {};

  SLK.filmLayouts.card = function (parts, lc) {
    var X = lc.fx, n = X.n, k = lc.k, inner;
    if (!parts.length) inner = lc.frame();
    else {
      inner = lc.slide(k);
      var p = parts[k];
      // a card in a low area (under two illustrations, beside a moment) is drawn at the zoom at which it fits
      var z = p.kind === "item" ? lc.fit(k, lc.w, lc.h, 1) : 1;
      if (z < 1) inner = lc.slot(inner, [0, 0, lc.w, lc.h], z, "", "fl-card-fit");
      // a book picture: the photo moves inside its print (in, toward the reading start), eased over its part
      if (p.kind === "pic" && lc.cam) {
        var u = X.easeInOut(p.local), dx = (lc.rtl ? 1 : -1) * 18 * u;
        inner = inner.replace(/class="sl-pic-zoom" style="transform:scale\([0-9.]+\)"/,
          "class=\"sl-pic-zoom\" style=\"transform:translate(" + n(dx, 1) + "px," + n(-8 * u, 1) + "px) scale(" + n(1 + 0.1 * u, 4) + ")\"");
      }
    }
    if (!lc.cam) return { html: "<div class=\"fl-card-in\">" + inner + "</div>" };
    var side = lc.index % 2 ? 1 : -1, v = X.easeInOut(lc.t);
    return { html: "<div class=\"fl-card-in\" style=\"transform:translate(" + n(side * 12 * v, 1) + "px," + n(-6 * v, 1) + "px) scale(" + n(1 + 0.03 * v, 4) + ")\">" + inner + "</div>" };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
