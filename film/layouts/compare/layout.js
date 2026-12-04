/* compare — two items side by side, the first on the reading-start side: each column comes when the voice names it
 * (nothing is drawn where the other will come), a hinge between them; the column being said is marked by a short bar
 * over it (no frame round a column: it would be far larger than a short card). For a beat that shows
 * two items of different kinds (a rule and its watch-out, a statement and a diagram). Pure of lc.t.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmLayouts = SLK.filmLayouts || {};
  var W = 560, H = 600, TOP = 50, GAP = 64;

  SLK.filmLayouts.compare = function (parts, lc) {
    var X = lc.fx, n = X.n, items = [];
    parts.forEach(function (p, j) { if (p.kind === "item") items.push(j); });
    if (items.length !== 2 || items.length !== parts.length) return SLK.filmLayouts.card(parts, lc);
    var x0 = (1280 - 2 * W - GAP) / 2, xs = lc.rtl ? [x0 + W + GAP, x0] : [x0, x0 + W + GAP], html = "";
    var v = lc.cam ? X.easeInOut(lc.t) : 0;
    // alone, the first column stands in the middle; it steps to its side as the second comes
    var p2 = parts[items[1]], e2 = !p2.shown ? 0 : lc.light ? 1 : X.settle(p2.on, 0.5, 0.66, 0.7);
    items.forEach(function (j, q) {
      var p = parts[j], x = q === 0 ? X.mix((1280 - W) / 2, xs[0], Math.min(1, Math.max(0, e2))) : xs[q];
      if (!p.shown) return; // nothing waits where the column will come (an empty frame looks broken)
      var e = lc.light ? 1 : X.settle(p.on, 0.5, 0.66, 0.7), from = (q === 0) === lc.rtl ? 1 : -1;
      var st = e < 1 ? "opacity:" + n(Math.min(1, p.on * 2), 3) + ";transform:translateX(" + n(from * 90 * (1 - e), 1) + "px) rotate(" + n(from * 2.5 * (1 - e), 2) + "deg)" : "";
      // no frame around the column (it would be far larger than a short card): the column being said gets a short
      // accent bar over it
      if (p.cur && parts[items[1]].shown) html += "<div class=\"fl-compare-now\" style=\"left:" + n(x + W / 2 - 60, 1) + "px;top:" + n(TOP - 22, 1) + "px" + (st ? ";" + st : "") + "\"></div>";
      html += lc.slot(lc.slide(j), [x, TOP, W, H], 0.66, st, "fl-compare-card");
    });
    // the hinge: a short line and a round badge between the two columns, once both are there
    var both = parts[items[1]].on, hx = 640;
    if (both > 0) html += "<div class=\"fl-compare-hinge\" style=\"left:" + n(hx - 26, 1) + "px;opacity:" + n(lc.light ? 1 : X.clamp(both * 1.5), 3) + "\"><b>⇄</b></div>";
    return { html: "<div class=\"fl-compare-cam\"" + (v ? " style=\"transform:scale(" + n(1 + 0.025 * v, 4) + ")\"" : "") + ">" + html + "</div>" };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
