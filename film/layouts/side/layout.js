/* side — the book picture on the side where reading starts (right in Arabic, left in French), printed on the board
 * with a slow push inside its frame; the rule builds on the other side: each card comes when the voice names it and
 * stays, a bar marks the card being said (under a wide picture, a line runs to it), its key words lit as they are said.
 * Pure of lc.t.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmLayouts = SLK.filmLayouts || {};
  var PIC = [480, 440], COL = 660, M = 40, TOP = 40, HGT = 640;
  var ZOOM = { 1: 0.9, 2: 0.84, 3: 0.68, 4: 0.56 }, ROWZ = { 1: 0.92, 2: 0.86, 3: 0.66, 4: 0.54 };

  // where the picture and the cards go: a wide picture (twice as wide as tall) across the top with the cards in a row
  // under it; else the picture on the reading-start side and the cards in a column on the other
  function geom(m, rtl) {
    var z = m && Array.isArray(m.size) ? m.size : null, c = m && Array.isArray(m.crop) ? m.crop : [0, 0, 100, 100];
    var a = z ? (c[2] * z[0]) / Math.max(1, c[3] * z[1]) : 1;
    if (a >= 2) return { wide: true, pic: [(1280 - 1124) / 2, 26, 1100, 200], items: [M, 300, 1280 - 2 * M, 380], row: true };
    return { wide: false, pic: [rtl ? 1280 - M - PIC[0] - 24 : M, 34, PIC[0], PIC[1]], items: [rtl ? M : 1280 - M - COL, TOP, COL, HGT], row: false };
  }

  // the print of picture part p in box g.pic (its frame: the photo moving inside, its description under it)
  function print(p, g, lc) {
    var X = lc.fx, n = X.n, b = g.pic, pic = lc.pic(p.media, [b[2], b[3]], "fl-side-img");
    if (!pic) return "";
    var u = lc.cam ? X.easeInOut(X.clamp((lc.t - p.at) / Math.max(0.05, 1 - p.at))) : 0;
    var e = lc.light ? 1 : X.settle(p.on, 0.5, 0.65, 0.7), tilt = g.wide ? 0.5 : 1.2;
    var move = u ? " style=\"transform:translate(" + n((lc.rtl ? 1 : -1) * (g.wide ? 30 : 14) * u, 1) + "px," + n(-6 * u, 1) + "px) scale(" + n(1 + 0.09 * u, 4) + ")\"" : "";
    var st = "left:" + n(b[0], 1) + "px;top:" + n(b[1], 1) + "px;width:" + n(b[2] + 24, 1) + "px" + (e < 1 ? ";opacity:" + n(Math.min(1, p.on * 2), 3) + ";transform:translateY(" + n(50 * (1 - e), 1) + "px) rotate(" + n((lc.rtl ? 1 : -1) * (tilt + 3 * (1 - e)), 2) + "deg)" : ";transform:rotate(" + n((lc.rtl ? 1 : -1) * tilt, 2) + "deg)");
    var alt = p.media && typeof p.media.alt === "string" && p.media.alt ? "<figcaption>" + SLK.kit.show(p.media.alt, lc.ctx) + "</figcaption>" : "";
    return "<figure class=\"fl-side-print\" style=\"" + st + "\"><div class=\"fl-side-clip\"><div class=\"fl-side-move\"" + move + ">" + pic + "</div></div>" + alt + "</figure>";
  }

  // the cards of parts `list` in area g.items (a column, or a row in reading order): each comes in when said, the
  // one being said marked; a dashed outline waits where a card will come
  function stack(parts, list, g, lc) {
    var X = lc.fx, n = X.n, m = Math.max(1, list.length), gap = 18, A = g.items, out = "", anchors = [];
    var cw = g.row ? (A[2] - gap * (m - 1)) / m : A[2], ch = g.row ? A[3] : (A[3] - gap * (m - 1)) / m;
    var z = (g.row ? ROWZ : ZOOM)[Math.min(4, m)];
    list.forEach(function (j, q) {
      var p = parts[j], x = g.row ? (lc.rtl ? A[0] + A[2] - cw - q * (cw + gap) : A[0] + q * (cw + gap)) : A[0], y = g.row ? A[1] : A[1] + q * (ch + gap);
      anchors.push([g.row ? x + cw / 2 : x, g.row ? y : y + ch / 2, p, x, y, cw, ch]);
      if (!p.shown) { out += "<div class=\"fl-side-wait\" style=\"left:" + n(x, 1) + "px;top:" + n(y, 1) + "px;width:" + n(cw, 1) + "px;height:" + n(ch, 1) + "px\"></div>"; return; }
      var e = lc.light ? 1 : X.settle(p.on, 0.5, 0.68, 0.7), dx = (lc.rtl ? -1 : 1) * 70 * (1 - e);
      var st = e < 1 ? "opacity:" + n(Math.min(1, p.on * 2), 3) + ";transform:" + (g.row ? "translateY(" + n(60 * (1 - e), 1) + "px)" : "translateX(" + n(dx, 1) + "px)") : "";
      out += lc.slot(lc.slide(j), [x, y, cw, ch], z, st, "fl-side-card" + (p.cur && lc.n > 1 ? " fl-side-now" : ""));
    });
    return { html: out, anchors: anchors };
  }

  // the line from the picture to the card being said, drawn on as the card comes
  function line(st, g, lc) {
    var X = lc.fx, n = X.n, out = "", b = g.pic;
    st.anchors.forEach(function (a) {
      var p = a[2];
      if (!p.shown || !p.cur || lc.n < 2) return;
      var d = lc.light ? 1 : X.clamp((p.on - 0.3) / 0.7);
      if (d <= 0) return;
      var x0, y0, x1 = a[0], y1 = a[1], path;
      if (g.row) {
        x0 = 640; y0 = b[1] + b[3] + 30; y1 -= 6;
        path = "M" + n(x0, 1) + " " + n(y0, 1) + " C" + n(x0, 1) + " " + n((y0 + y1) / 2, 1) + " " + n(x1, 1) + " " + n((y0 + y1) / 2, 1) + " " + n(x1, 1) + " " + n(y1, 1);
      } else {
        x0 = lc.rtl ? b[0] - 4 : b[0] + b[2] + 28; y0 = b[1] + b[3] * 0.45; x1 = lc.rtl ? a[3] + a[5] + 6 : a[3] - 6;
        var mx = (x0 + x1) / 2;
        path = "M" + n(x0, 1) + " " + n(y0, 1) + " C" + n(mx, 1) + " " + n(y0, 1) + " " + n(mx, 1) + " " + n(y1, 1) + " " + n(x1, 1) + " " + n(y1, 1);
      }
      var len = Math.abs(x1 - x0) * 1.3 + Math.abs(y1 - y0) * 1.3 + 20;
      out += "<svg class=\"fl-side-line\" viewBox=\"0 0 1280 720\" aria-hidden=\"true\"><path d=\"" + path + "\" stroke-dasharray=\"" + n(len, 1) + "\" stroke-dashoffset=\"" +
        n(len * (1 - X.ease(d)), 1) + "\"/>" + (d >= 1 ? "<circle cx=\"" + n(x1, 1) + "\" cy=\"" + n(y1, 1) + "\" r=\"7\"/>" : "") + "</svg>";
    });
    return out;
  }

  var side = SLK.filmLayouts.side = function (parts, lc) {
    var pics = [], items = [];
    parts.forEach(function (p, j) { (p.kind === "pic" ? pics : items).push(j); });
    if (!pics.length || !lc.url(parts[pics[0]].media)) return SLK.filmLayouts.card(parts, lc);
    // the picture shown: the last one named so far (a second picture replaces the first)
    var pj = pics[0];
    pics.forEach(function (j) { if (parts[j].shown) pj = j; });
    var g = geom(parts[pj].media, lc.rtl), html = print(parts[pj], g, lc), st = stack(parts, items, g, lc);
    // the line from the picture only for a row of cards under a wide picture (beside a column, the bar marks the card)
    return { html: html + st.html + (g.row ? line(st, g, lc) : "") };
  };
  // shared with the zoom layout (film/layouts/zoom): the print and the column of cards
  side.geom = geom;
  side.print = print;
  side.stack = stack;
  side.line = line;
})(typeof globalThis !== "undefined" ? globalThis : this);
