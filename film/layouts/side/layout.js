/* side — the book picture on the side where reading starts (right in Arabic, left in French), as a print from the
 * child's own book (a white border, a little tilt, a page tag) at its honest size (never past its own pixels × 1.25 on
 * the 1080p frame), a slow push inside its frame; the rule builds on the other side, large: each card comes when the
 * voice names it and stays, a bar marks the card being said (under a wide picture, a line runs to it), its key words
 * lit as they are said. Drawn in the board's area (lc.w × lc.h). Pure of lc.t.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmLayouts = SLK.filmLayouts || {};
  var ZOOM = { 1: 1, 2: 0.92, 3: 0.74, 4: 0.6 }, ROWZ = { 1: 0.92, 2: 0.8, 3: 0.62, 4: 0.52 };
  var PAD = 24, CAPH = 46;

  // where the picture and the cards go: a wide picture (twice as wide as tall) across the top with the cards in a row
  // under it; else the picture on the reading-start side and the cards in a column on the other. pic: the photo's box
  // inside its print (x, y, w, h in the area), items: the cards' box
  function geom(m, rtl, lc) {
    var W = lc.w, H = lc.h, F = SLK.film;
    var z = m && Array.isArray(m.size) ? m.size : null, c = m && Array.isArray(m.crop) ? m.crop : [0, 0, 100, 100];
    var a = z ? (c[2] * z[0]) / Math.max(1, c[3] * z[1]) : 1, alt = m && typeof m.alt === "string" && m.alt ? CAPH : 0, ps;
    var size = function (box) { return typeof F.printSize === "function" ? F.printSize(m, box) : box; };
    // (a wide picture too small at its honest size to span the board goes to the side like any other: its cards keep
    // their width and their large words)
    if (a >= 2 && size([W * 0.9, H * 0.34])[0] >= W * 0.55) {
      ps = size([W * 0.9, H * 0.34]);
      var y1 = 18 + ps[1] + PAD + alt + 16;
      return { wide: true, pic: [(W - ps[0] - PAD) / 2, 18, ps[0], ps[1]], items: [0, y1, W, H - y1], row: true };
    }
    ps = size([W * 0.42, H * 0.76 - alt]);
    var cw = ps[0] + PAD + 22, y = Math.max(20, (H - (ps[1] + PAD + alt)) / 2 - 6);
    return { wide: false, pic: [rtl ? W - cw + 10 : 12, y, ps[0], ps[1]], items: [rtl ? 0 : cw + 14, 0, W - cw - 14, H], row: false };
  }

  // the print of picture part p at g.pic (the photo moving inside its frame, its description under it)
  function print(p, g, lc) {
    var X = lc.fx, n = X.n, b = g.pic;
    var u = lc.cam ? X.easeInOut(X.clamp((lc.t - p.at) / Math.max(0.05, 1 - p.at))) : 0;
    var e = lc.light ? 1 : X.settle(p.on, 0.5, 0.65, 0.7), tilt = (lc.rtl ? 1 : -1) * (g.wide ? 0.5 : 1.6);
    var move = u ? "transform:translate(" + n((lc.rtl ? 1 : -1) * (g.wide ? 12 : 6) * u, 1) + "px," + n(-4 * u, 1) + "px) scale(" + n(1 + 0.05 * u, 4) + ")" : "";
    var fig = lc.print(p.media, [b[2], b[3]], { tilt: e < 1 ? tilt + (lc.rtl ? 1 : -1) * 3 * (1 - e) : tilt, move: move });
    if (!fig) return "";
    var st = "left:" + n(b[0], 1) + "px;top:" + n(b[1], 1) + "px" + (e < 1 ? ";opacity:" + n(Math.min(1, p.on * 2), 3) + ";transform:translateY(" + n(50 * (1 - e), 1) + "px)" : "");
    return "<div class=\"fl-side-print\" style=\"" + st + "\">" + fig + "</div>";
  }

  // the cards of parts `list` in area g.items (a column, or a row in reading order): each comes in when said, the
  // one being said marked; nothing is drawn where a card will come
  function stack(parts, list, g, lc) {
    var X = lc.fx, n = X.n, m = Math.max(1, list.length), gap = 14, A = g.items, out = "", anchors = [];
    var cw = g.row ? (A[2] - gap * (m - 1)) / m : A[2], ch = g.row ? A[3] : (A[3] - gap * (m - 1)) / m;
    var z = (g.row ? ROWZ : ZOOM)[Math.min(4, m)];
    list.forEach(function (j, q) {
      var p = parts[j], x = g.row ? (lc.rtl ? A[0] + A[2] - cw - q * (cw + gap) : A[0] + q * (cw + gap)) : A[0], y = g.row ? A[1] : A[1] + q * (ch + gap);
      anchors.push([g.row ? x + cw / 2 : x, g.row ? y : y + ch / 2, p, x, y, cw, ch]);
      if (!p.shown) return; // nothing waits where a card will come (an empty frame looks broken)
      var e = lc.light ? 1 : X.settle(p.on, 0.5, 0.68, 0.7), dx = (lc.rtl ? -1 : 1) * 70 * (1 - e);
      var st = e < 1 ? "opacity:" + n(Math.min(1, p.on * 2), 3) + ";transform:" + (g.row ? "translateY(" + n(60 * (1 - e), 1) + "px)" : "translateX(" + n(dx, 1) + "px)") : "";
      out += lc.slot(lc.slide(j), [x, y, cw, ch], lc.fit(j, cw, ch, z), st, "fl-side-card" + (p.cur && lc.n > 1 ? " fl-side-now" : ""));
    });
    return { html: out, anchors: anchors };
  }

  // the line from the picture to the card being said, drawn on as the card comes (a row of cards under a wide picture)
  function line(st, g, lc) {
    var X = lc.fx, n = X.n, out = "", b = g.pic;
    st.anchors.forEach(function (a) {
      var p = a[2];
      if (!p.shown || !p.cur || lc.n < 2) return;
      var d = lc.light ? 1 : X.clamp((p.on - 0.3) / 0.7);
      if (d <= 0) return;
      var x0 = lc.w / 2, y0 = b[1] + b[3] + PAD + 8, x1 = a[0], y1 = a[1] - 6;
      var path = "M" + n(x0, 1) + " " + n(y0, 1) + " C" + n(x0, 1) + " " + n((y0 + y1) / 2, 1) + " " + n(x1, 1) + " " + n((y0 + y1) / 2, 1) + " " + n(x1, 1) + " " + n(y1, 1);
      var len = Math.abs(x1 - x0) * 1.3 + Math.abs(y1 - y0) * 1.3 + 20;
      out += "<svg class=\"fl-side-line\" viewBox=\"0 0 " + n(lc.w, 1) + " " + n(lc.h, 1) + "\" aria-hidden=\"true\"><path d=\"" + path + "\" stroke-dasharray=\"" + n(len, 1) + "\" stroke-dashoffset=\"" +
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
    var g = geom(parts[pj].media, lc.rtl, lc);
    // a picture alone: its print in the middle of the board
    if (!items.length) g.pic[0] = (lc.w - g.pic[2] - PAD) / 2;
    var html = print(parts[pj], g, lc), st = stack(parts, items, g, lc);
    return { html: html + st.html + (g.row ? line(st, g, lc) : "") };
  };
  // shared with the zoom layout (film/layouts/zoom): the print and the column of cards
  side.geom = geom;
  side.print = print;
  side.stack = stack;
  side.line = line;
})(typeof globalThis !== "undefined" ? globalThis : this);
