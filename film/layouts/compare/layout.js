/* compare — two notions side by side: the first on the reading-start side (alone it stands in the middle; it steps to
 * its side as the second comes), a hinge between them once both are there, a short bar over the one being said. No
 * frame round a column (each card is its own component's box). The two share the board's area (lc.w × lc.h). Pure of lc.t.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmLayouts = SLK.filmLayouts || {};
  var GAP = 60;

  SLK.filmLayouts.compare = function (parts, lc) {
    var X = lc.fx, n = X.n, items = [];
    parts.forEach(function (p, j) { if (p.kind === "item") items.push(j); });
    if (items.length !== 2 || items.length !== parts.length) return SLK.filmLayouts.card(parts, lc);
    var AW = lc.w, AH = lc.h, W = (AW - GAP) / 2, TOP = 26, H = AH - TOP;
    var xs = lc.rtl ? [W + GAP, 0] : [0, W + GAP], html = "";
    var v = lc.cam ? X.easeInOut(lc.t) : 0;
    // alone, the first column stands in the middle; it steps to its side as the second comes
    var p2 = parts[items[1]], e2 = !p2.shown ? 0 : lc.light ? 1 : X.settle(p2.on, 0.5, 0.66, 0.7);
    items.forEach(function (j, q) {
      var p = parts[j], x = q === 0 ? X.mix((AW - W) / 2, xs[0], Math.min(1, Math.max(0, e2))) : xs[q];
      if (!p.shown) return; // nothing waits where the column will come (an empty frame looks broken)
      var e = lc.light ? 1 : X.settle(p.on, 0.5, 0.66, 0.7), from = (q === 0) === lc.rtl ? 1 : -1;
      var st = e < 1 ? "opacity:" + n(Math.min(1, p.on * 2), 3) + ";transform:translateX(" + n(from * 90 * (1 - e), 1) + "px) rotate(" + n(from * 2.5 * (1 - e), 2) + "deg)" : "";
      if (p.cur && parts[items[1]].shown) html += "<div class=\"fl-compare-now\" style=\"left:" + n(x + W / 2 - 60, 1) + "px;top:6px" + (st ? ";" + st : "") + "\"></div>";
      html += lc.slot(lc.slide(j), [x, TOP, W, H], lc.fit(j, W, H, 0.88), st, "fl-compare-card");
    });
    // the hinge: a round badge between the two columns, once both are there
    var both = parts[items[1]].on;
    if (both > 0) html += "<div class=\"fl-compare-hinge\" style=\"left:" + n(AW / 2 - 26, 1) + "px;top:" + n(TOP + H / 2 - 26, 1) + "px;opacity:" + n(lc.light ? 1 : X.clamp(both * 1.5), 3) + "\"><b>⇄</b></div>";
    return { html: "<div class=\"fl-compare-cam\"" + (v ? " style=\"transform:scale(" + n(1 + 0.02 * v, 4) + ")\"" : "") + ">" + html + "</div>" };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
