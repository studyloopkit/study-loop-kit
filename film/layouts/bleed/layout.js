/* bleed — the book page fills the screen around its picture, the focus already on the picture: the page around it is
 * blurred, greyed and dimmed from the first frame (its text and a site's mark a soft backdrop, never readable), the picture sharp, lifting a little, a
 * hand-drawn ring draws itself around it, the camera pushes slowly toward it, and the rule comes as a caption band
 * at the foot when the voice says it (its key words lit as they are said). Only the page's inner part is shown (its
 * margins hold page numbers and a site's mark). Light mode: no blur, the page dimmed, the ring drawn. Pure of lc.t.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmLayouts = SLK.filmLayouts || {};
  var W = 1280, H = 720, AIM = [640, 250];

  function band(p, j, lc) {
    var K = SLK.kit, C = SLK.components && SLK.components.callout, it = (lc.items || {})[p.id] || null, body = "";
    if (p.type === "callout" && C && typeof C.box === "function" && it) body = C.box(it, lc.ctx, { block: true });
    else if (it && p.type === "fact") body = "<p class=\"fl-bleed-fact\"><b>" + K.show(it.front || "", lc.ctx) + "</b> " + K.show(it.back || "", lc.ctx) + "</p>";
    return body ? lc.mark(body, j) : "";
  }

  SLK.filmLayouts.bleed = function (parts, lc) {
    var X = lc.fx, n = X.n;
    var pics = [], rules = [];
    parts.forEach(function (p, j) { if (p.kind === "pic") pics.push(j); else rules.push(j); });
    var pj = -1;
    pics.forEach(function (j) { if (parts[j].shown) pj = j; });
    if (pj < 0) pj = pics.length ? pics[0] : -1;
    var p = pj >= 0 ? parts[pj] : null, r = p ? lc.region(p.media, [W, H], { grow: 1.45, aim: [0.5, 0.4], maxh: 0.58 }) : null;
    if (!r || !r.html || !r.ring) return SLK.filmLayouts.card(parts, lc);
    var s0 = (lc.t - p.at) * lc.base, ring = r.ring, html = "";
    // the page around the picture is past reading from the first frame (blurred, greyed, shaded: its other texts and a
    // site's mark never show); the picture lifts off it over 0.3 - 1.5 s
    var f = lc.light ? 1 : X.easeInOut(X.clamp((s0 - 0.3) / 1.2));
    var u = lc.cam ? X.easeInOut(X.clamp((lc.t - p.at) / Math.max(0.05, 1 - p.at))) : 0;
    var rx = ring.x + ring.w / 2, ry = ring.y + ring.h / 2;
    var A = Math.min(0.3, Math.max(0.05, Math.min(900 / Math.max(1, ring.w), 400 / Math.max(1, ring.h)) - 1));
    var sc = 1 + A * u, tx = rx + u * (AIM[0] - rx) - sc * rx, ty = ry + u * (AIM[1] - ry) - sc * ry;
    // the page never leaves an edge of the screen bare
    tx = Math.min(0, Math.max(W - sc * W, tx)); ty = Math.min(0, Math.max(H - sc * H, ty));
    var show = lc.light ? 1 : X.clamp(p.on * 1.6);
    html += "<div class=\"fl-bleed-cam\" style=\"transform:translate(" + n(tx, 1) + "px," + n(ty, 1) + "px) scale(" + n(sc, 4) + ")" + (show < 1 ? ";opacity:" + n(show, 3) : "") + "\">";
    html += "<div class=\"fl-bleed-ctx\"" + (lc.light ? " style=\"opacity:0.18\"" : " style=\"filter:blur(14px) saturate(.25)\"") + ">" + r.html + "</div>";
    html += "<div class=\"fl-bleed-shade\" style=\"opacity:0.6\"></div>";
    var lift = lc.light ? 0 : f;
    html += "<div class=\"fl-bleed-sharp\" style=\"left:" + n(ring.x, 1) + "px;top:" + n(ring.y, 1) + "px;width:" + n(ring.w, 1) + "px;height:" + n(ring.h, 1) + "px" +
      (lift ? ";box-shadow:0 " + n(16 * lift, 1) + "px " + n(40 * lift, 1) + "px rgba(0,0,0," + n(0.45 * lift, 3) + ")" : "") + "\">" + lc.pic(p.media, [ring.w, ring.h], "fl-bleed-pic") + "</div>";
    // the ring: drawn on over 0.6 - 1.6 s after the picture comes
    var d = lc.light ? 1 : X.clamp((s0 - 0.6) / 1.0), pad = 18;
    if (d > 0) {
      var ew = ring.w + 2 * pad, eh = ring.h + 2 * pad, len = Math.PI * (ew + eh) / 2 * 1.08, cxr = ew / 2 + 12, cyr = eh / 2 + 12;
      html += "<svg class=\"fl-bleed-ring\" viewBox=\"0 0 " + n(ew + 24, 1) + " " + n(eh + 24, 1) + "\" style=\"left:" + n(ring.x - pad - 12, 1) + "px;top:" + n(ring.y - pad - 12, 1) +
        "px;width:" + n(ew + 24, 1) + "px;height:" + n(eh + 24, 1) + "px\" aria-hidden=\"true\"><ellipse cx=\"" + n(cxr, 1) + "\" cy=\"" + n(cyr, 1) + "\" rx=\"" + n(ew / 2, 1) + "\" ry=\"" + n(eh / 2, 1) +
        "\" transform=\"rotate(-3 " + n(cxr, 1) + " " + n(cyr, 1) + ")\" stroke-dasharray=\"" + n(len, 1) + "\" stroke-dashoffset=\"" + n(len * (1 - X.easeInOut(d)), 1) + "\"/></svg>";
    }
    html += "</div>";
    // the caption band: the rule being said (the last rule part shown), else the picture's own description
    var rj = -1;
    rules.forEach(function (j) { if (parts[j].shown) rj = j; });
    var bandHtml = "", bp = 1;
    if (rj >= 0) { bandHtml = band(parts[rj], rj, lc); bp = parts[rj].on; }
    else if (p.media && typeof p.media.alt === "string" && p.media.alt) {
      bandHtml = "<p class=\"fl-bleed-alt\">" + SLK.kit.show(p.media.alt, lc.ctx) + "</p>";
      bp = lc.light ? 1 : X.clamp((s0 - 1.2) / 0.7);
    }
    if (bandHtml && bp > 0) {
      var e = lc.light ? 1 : X.settle(bp, 0.5, 0.7, 0.7);
      html += "<div class=\"fl-bleed-band" + (rj >= 0 ? " fl-bleed-rule" : "") + "\"" + (e < 1 ? " style=\"opacity:" + n(Math.min(1, bp * 2), 3) + ";transform:translateY(" + n(40 * (1 - e), 1) + "px)\"" : "") + ">" + bandHtml + "</div>";
    }
    return { html: html };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
