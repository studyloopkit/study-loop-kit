/* stack — a rule and its trick (or two or three cards) one under another, sized to their words (no frame around them:
 * each card is its own component's box). Each card slides in from the reading start when the voice names it and
 * stays; the card being said is lit (a bar on its reading-start side), the others a little quieter; the camera leans
 * in slowly. The cards share the board's area (lc.w × lc.h). Pure of lc.t.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmLayouts = SLK.filmLayouts || {};
  var GAP = 16, ZOOM = { 1: 1, 2: 1, 3: 0.8 };

  SLK.filmLayouts.stack = function (parts, lc) {
    var X = lc.fx, n = X.n, items = [];
    parts.forEach(function (p, j) { if (p.kind === "item") items.push(j); });
    if (!items.length || items.length !== parts.length || items.length > 3) return SLK.filmLayouts.card(parts, lc);
    var B = [lc.w * 0.03, 0, lc.w * 0.94, lc.h];
    var m = items.length, h = (B[3] - GAP * (m - 1)) / m, z = ZOOM[m], html = "";
    items.forEach(function (j, q) {
      var p = parts[j];
      if (!p.shown) return; // nothing waits where a card will come
      var e = lc.light ? 1 : X.settle(p.on, 0.5, 0.68, 0.7), dx = (lc.rtl ? -1 : 1) * 80 * (1 - e);
      var quiet = m > 1 && !p.cur && !lc.light && lc.t < 1 ? ";opacity:.82" : "";
      var st = e < 1 ? "opacity:" + n(Math.min(1, p.on * 2), 3) + ";transform:translateX(" + n(dx, 1) + "px) rotate(" + n((lc.rtl ? -1 : 1) * 1.5 * (1 - e), 2) + "deg)" : quiet.slice(1);
      html += lc.slot(lc.slide(j), [B[0], B[1] + q * (h + GAP), B[2], h], lc.fit(j, B[2], h, z), st, "fl-stack-card" + (p.cur && m > 1 ? " fl-stack-now" : ""));
    });
    var v = lc.cam ? X.easeInOut(lc.t) : 0;
    return { html: "<div class=\"fl-stack-cam\"" + (v ? " style=\"transform:scale(" + n(1 + 0.02 * v, 4) + ")\"" : "") + ">" + html + "</div>" };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
