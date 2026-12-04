/* balance — a balance that tips (film/README.md; the owner's beam(): sci1build.py). It stands in its own room
 * (effect.json "room": the board's subject; beside a card it takes the larger part, the card keeps its full size): a
 * wooden post and foot, a beam on a brass pin, two brass pans hanging from strings. params.left and params.right land
 * in the pans as large word cards, each when the voice says it (ctx.cue; else one after the other at the start);
 * the beam stays level, then tips to params.tilt (the heavier pan goes down, 11°) with an elastic wobble once both
 * words are in (else at 0.3 of the beat); the pans keep hanging straight. "level" wobbles a little and settles flat.
 * Left and right are the screen's sides in every language. At p = 1 it rests tipped.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};
  var DEFS = "<defs><linearGradient id=\"fx-balance-wood\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#d9a35c\"/><stop offset=\".55\" stop-color=\"#a8733a\"/><stop offset=\"1\" stop-color=\"#7a5226\"/></linearGradient>" +
    "<linearGradient id=\"fx-balance-post\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\"><stop offset=\"0\" stop-color=\"#7a5226\"/><stop offset=\".45\" stop-color=\"#c68f4c\"/><stop offset=\"1\" stop-color=\"#7a5226\"/></linearGradient>" +
    "<linearGradient id=\"fx-balance-brass\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#ffe9a8\"/><stop offset=\".5\" stop-color=\"#e0b04a\"/><stop offset=\"1\" stop-color=\"#a87a22\"/></linearGradient></defs>";

  SLK.filmfx.balance = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, R = X.room(ctx);
    if (p <= 0) return {};
    var base = +ctx.base > 0 ? +ctx.base : 8, rest = p >= 1, still = rest || !!ctx.light;
    var L = String(P.left || "").replace(/\s+/g, " ").trim(), Rt = String(P.right || "").replace(/\s+/g, " ").trim();
    // the figure in the room's own coordinates: the pin at (cx, py), the beam's half length, the pans under its ends
    // (a word card is as wide as it may be without leaving the room or touching the other card)
    var half = X.clamp(R.w / 4, 110, 290), drop = half * Math.sin(11 * Math.PI / 180), maxW = Math.min(2 * half - 24, R.w - 2 * half - 12);
    var len = Math.max(X.clusters(L).length, X.clusters(Rt).length, 2.2), panW = X.clamp(maxW * 0.74, 130, 236);
    var fs = Math.round(X.clamp(maxW / (len * 0.56 + 1), 30, 78)), cardH = fs * 1.5, sl = Math.max(100, cardH + 34), pd = Math.round(panW * 0.22);
    var ph = drop + sl + pd + 56, figure = drop + 22 + ph + 24, k = Math.min(1.3, (R.h - 8) / figure, (R.w - 12) / (2 * half + Math.min(maxW, fs * (len * 0.56 + 1)) + 8));
    if (k > 0.96 && k < 1.06) k = 1; // (a larger room: the whole figure grows, its words with it)
    var cx = R.w / 2, py = (R.h - figure) / 2 + drop + 22, footY = py + ph;
    // when each word lands, then the tip
    var first = function (s) { var w = X.words(s).filter(function (x) { return !x.s; })[0]; return w ? X.cue(ctx, w.w, 1) : null; };
    var cL = first(L), cR = first(Rt), aL = cL === null ? 0.7 / base : cL, aR = cR === null ? (cL === null ? 1.2 / base : aL + 0.6 / base) : cR;
    var tipAt = cL === null && cR === null ? 0.3 : Math.max(aL, aR) + 0.7 / base;
    tipAt = Math.min(tipAt, Math.max(0.3, 1 - 2.4 / base));
    aL = Math.min(aL, tipAt - 1 / base); aR = Math.min(aR, tipAt - 0.45 / base); // both words are in before it tips
    var target = P.tilt === "right" ? 11 : P.tilt === "level" ? 0 : -11, s = (p - tipAt) * base, ang;
    if (rest || s >= 2.2) ang = target;
    else if (s <= 0 || ctx.light) ang = ctx.light && s > 0 ? target : 0;
    else {
      ang = target === 0 ? 4 * Math.exp(-s * 3) * Math.sin(s * 14) : target * (1 - Math.exp(-s * 4.2) * Math.cos(s * 9));
      if (s > 1.7) ang = ang + (target - ang) * X.smooth((s - 1.7) / 0.5);
    }
    var rad = ang * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
    var back = "", front = "", cards = "";
    [[-1, L, aL], [1, Rt, aR]].forEach(function (q) {
      var side = q[0], hx = cx + side * half * cos, hy = py + side * half * sin, by = hy + sl;
      back += "<path class=\"fx-balance-str\" d=\"M" + n(hx - panW / 2 + 8, 1) + " " + n(by, 1) + " L" + n(hx, 1) + " " + n(hy, 1) + " L" + n(hx + panW / 2 - 8, 1) + " " + n(by, 1) + "\"/>" +
        "<ellipse cx=\"" + n(hx, 1) + "\" cy=\"" + n(by, 1) + "\" rx=\"" + n(panW / 2, 1) + "\" ry=\"9\" fill=\"#8a6420\"/>";
      front += "<path d=\"M" + n(hx - panW / 2, 1) + " " + n(by, 1) + " Q" + n(hx, 1) + " " + n(by + 2 * pd, 1) + " " + n(hx + panW / 2, 1) + " " + n(by, 1) + " Q" + n(hx, 1) + " " + n(by + 14, 1) + " " + n(hx - panW / 2, 1) + " " + n(by, 1) + " Z\" fill=\"url(#fx-balance-brass)\" stroke=\"#8a6420\" stroke-width=\"2\"/>" +
        "<path d=\"M" + n(hx - panW * 0.3, 1) + " " + n(by + pd * 0.62, 1) + " Q" + n(hx - panW * 0.1, 1) + " " + n(by + pd * 0.98, 1) + " " + n(hx + panW * 0.1, 1) + " " + n(by + pd * 0.86, 1) + "\" fill=\"none\" stroke=\"rgba(255,255,255,.55)\" stroke-width=\"4\" stroke-linecap=\"round\"/>";
      if (!q[1]) return;
      var u = (p - q[2]) * base, e = still ? (u >= 0 || rest ? 1 : 0) : X.settle(X.clamp(u / 0.55), 0.36, 0.5, 0.55);
      if (e <= 0) return;
      cards += "<span class=\"fx-balance-w\" dir=\"auto\" style=\"left:" + n(hx, 1) + "px;top:" + n(by + 9, 1) + "px" +
        (e >= 1 ? "" : ";transform:translate(-50%,-100%) translateY(" + n(-46 * (1 - e), 1) + "px) scale(" + n(0.6 + 0.4 * e, 4) + ")" + (u < 0.15 ? ";opacity:" + n(X.clamp(u / 0.15), 3) : "")) + "\">" + X.esc(q[1]) + "</span>";
    });
    var svg = function (inner) { return "<svg class=\"fx-balance-svg\" viewBox=\"0 0 " + n(R.w, 1) + " " + n(R.h, 1) + "\" aria-hidden=\"true\">" + inner + "</svg>"; };
    var wood = "<ellipse cx=\"" + n(cx, 1) + "\" cy=\"" + n(footY + 20, 1) + "\" rx=\"118\" ry=\"8\" fill=\"rgba(90,50,10,.22)\"/>" +
      "<rect x=\"" + n(cx - 14, 1) + "\" y=\"" + n(py - 6, 1) + "\" width=\"28\" height=\"" + n(ph + 6, 1) + "\" rx=\"10\" fill=\"url(#fx-balance-post)\"/>" +
      "<rect x=\"" + n(cx - 96, 1) + "\" y=\"" + n(footY - 4, 1) + "\" width=\"192\" height=\"24\" rx=\"12\" fill=\"url(#fx-balance-wood)\" stroke=\"#6b4a22\" stroke-width=\"1.5\"/>";
    var beam = "<g transform=\"rotate(" + n(ang, 2) + " " + n(cx, 1) + " " + n(py, 1) + ")\"><rect x=\"" + n(cx - half - 16, 1) + "\" y=\"" + n(py - 10, 1) + "\" width=\"" + n(2 * half + 32, 1) + "\" height=\"20\" rx=\"10\" fill=\"url(#fx-balance-wood)\" stroke=\"#6b4a22\" stroke-width=\"1.5\"/>" +
      "<rect x=\"" + n(cx - half - 10, 1) + "\" y=\"" + n(py - 7, 1) + "\" width=\"" + n(2 * half + 20, 1) + "\" height=\"4\" rx=\"2\" fill=\"rgba(255,255,255,.35)\"/></g>" +
      "<circle cx=\"" + n(cx, 1) + "\" cy=\"" + n(py, 1) + "\" r=\"16\" fill=\"url(#fx-balance-brass)\" stroke=\"#8a6420\" stroke-width=\"2\"/><circle cx=\"" + n(cx - 4, 1) + "\" cy=\"" + n(py - 5, 1) + "\" r=\"4\" fill=\"rgba(255,255,255,.7)\"/>";
    var rise = still ? 1 : X.settle(X.clamp(p * base / 0.7), 0.5, 0.6, 0.7), tf = [];
    if (k !== 1) tf.push("scale(" + n(k, 4) + ")");
    if (rise < 1) tf.unshift("translateY(" + n(70 * (1 - rise), 1) + "px)");
    var html = "<div class=\"fx-balance\" lang=\"" + X.esc(ctx.lang) + "\" style=\"left:" + n(R.x, 1) + "px;top:" + n(R.y, 1) + "px;width:" + n(R.w, 1) + "px;height:" + n(R.h, 1) + "px;font-size:" + fs + "px" +
      (tf.length ? ";transform:" + tf.join(" ") : "") + (rise < 0.4 ? ";opacity:" + n(rise / 0.4) : "") + "\">" +
      svg(DEFS + wood + back + beam) + cards + svg(front) + "</div>";
    return { html: html };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
