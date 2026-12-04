/* word — one key word, large. On a title beat the title's words come one by one as the voice says them (each pops
 * and settles), an underline sweeps under them, the camera pushes in slowly. On a rule beat (one rule card alone)
 * the rule's key word stands large above the card, lit when the voice says it. Pure of lc.t.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmLayouts = SLK.filmLayouts || {};

  function pop(e, X, n) {
    return e >= 1 ? "" : " style=\"opacity:" + n(Math.min(1, e * 2.4), 3) + ";transform:translateY(" + n(34 * (1 - e), 1) + "px) scale(" + n(0.72 + 0.28 * e, 4) + ")\"";
  }

  SLK.filmLayouts.word = function (parts, lc) {
    var X = lc.fx, n = X.n, v = lc.cam ? X.easeInOut(lc.t) : 0, html = "";
    var cam = v ? " style=\"transform:scale(" + n(1 + 0.045 * v, 4) + ")\"" : "";
    if (!parts.length && !lc.recap) {
      var ws = X.words(lc.title).filter(function (w) { return !w.s; }), N = ws.length, all = 0;
      var size = N <= 2 ? 132 : N <= 4 ? 104 : N <= 7 ? 80 : 62;
      // the title is there from the start: its words pop in one after the other within the first second; a word the
      // voice says then gets its emphasis on top (a lift and a glow as it is said)
      var line = ws.map(function (w, i) {
        var pin = lc.light ? 1 : X.clamp((lc.t * lc.base - 0.05 - 0.12 * i) / 0.45), e = lc.light ? 1 : X.settle(pin, 0.45, 0.55, 0.6);
        var at = lc.said(w.w), hi = at === null || at <= 0 || at >= 1 || lc.light ? 0 : Math.sin(Math.PI * at);
        all += e >= 1 ? 1 : 0;
        var st = e < 1 ? pop(e, X, n) : hi > 0.01 ? " style=\"transform:translateY(" + n(-8 * hi, 1) + "px) scale(" + n(1 + 0.08 * hi, 4) + ");text-shadow:0 0 " + n(24 * hi, 1) + "px var(--fs-glow,rgba(127,214,200,.9))\"" : "";
        return "<span class=\"fl-word-w\"" + st + ">" + lc.esc(w.w) + "</span>";
      }).join(" ");
      var sweep = lc.light ? 1 : X.clamp(all / Math.max(1, N)) * X.clamp((lc.t - 0.05) * lc.base / 1.2);
      html += "<div class=\"fl-word-glow\"" + (v ? " style=\"transform:scale(" + n(1 + 0.12 * v, 4) + ")\"" : "") + "></div>";
      html += "<div class=\"fl-word-title\" style=\"font-size:" + size + "px\">" + line + "</div>";
      html += "<div class=\"fl-word-rule\" style=\"width:" + n(420 * X.ease(sweep), 1) + "px\"></div>";
      if (lc.sub) {
        var se = lc.light ? 1 : X.clamp((lc.t - 0.3) * 3);
        html += "<div class=\"fl-word-sub\"" + (se < 1 ? " style=\"opacity:" + n(se, 3) + "\"" : "") + ">" + lc.esc(lc.sub) + "</div>";
      }
      return { html: "<div class=\"fl-word-cam\"" + cam + ">" + html + "</div>" };
    }
    // a rule beat: the rule's key word above its card
    var j = parts.length === 1 && parts[0].kind === "item" ? 0 : -1;
    if (j < 0) return SLK.filmLayouts.card(parts, lc);
    var keys = lc.keys(j), it = (lc.items || {})[parts[j].id] || {}, big = keys.length ? keys[0].word : typeof it.title === "string" ? it.title : "";
    if (!big) {
      var best = "";
      X.words(String(it.text || "")).forEach(function (w) { var b = w.w.replace(/[.,:;!?؟،؛«»"()]/g, ""); if (!w.s && X.clusters(b).length > X.clusters(best).length) best = b; });
      big = best;
    }
    var at = keys.length ? keys[0].at : 0, e2 = lc.light ? 1 : X.settle(X.clamp((lc.t - at) * lc.base / 0.6), 0.45, 0.55, 0.6);
    html += "<div class=\"fl-word-glow fl-word-glow-r\"></div>";
    html += "<div class=\"fl-word-key\"><span" + (lc.t < at && !lc.light ? " style=\"opacity:0\"" : pop(e2, X, n)) + ">" + lc.esc(big) + "</span></div>";
    var ce = lc.light ? 1 : X.settle(parts[j].on, 0.5, 0.7, 0.7);
    html += lc.slot(lc.slide(j), [110, 250, 1060, 430], 0.86, ce < 1 ? "opacity:" + n(Math.min(1, parts[j].on * 2), 3) + ";transform:translateY(" + n(40 * (1 - ce), 1) + "px)" : "", "fl-word-card");
    return { html: "<div class=\"fl-word-cam\"" + cam + ">" + html + "</div>" };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
