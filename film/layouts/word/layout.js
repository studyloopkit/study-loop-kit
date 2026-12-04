/* word — one key word, large. On a title beat the title's words are there from the start (they pop in within the first
 * second), each lifted and lit when the voice says it; an underline sweeps under them; the camera pushes in slowly. On
 * a rule beat (one rule card alone) the rule's key word stands large above the card, lit when the voice says it.
 * Drawn in the board's area (lc.w × lc.h). Pure of lc.t.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmLayouts = SLK.filmLayouts || {};

  function pop(e, X, n) {
    return e >= 1 ? "" : " style=\"opacity:" + n(Math.min(1, e * 2.4), 3) + ";transform:translateY(" + n(34 * (1 - e), 1) + "px) scale(" + n(0.72 + 0.28 * e, 4) + ")\"";
  }

  SLK.filmLayouts.word = function (parts, lc) {
    var X = lc.fx, n = X.n, v = lc.cam ? X.easeInOut(lc.t) : 0, html = "", W = lc.w, H = lc.h;
    var cam = v ? " style=\"transform:scale(" + n(1 + 0.04 * v, 4) + ")\"" : "";
    if (!parts.length && !lc.recap) {
      var ws = X.words(lc.title).filter(function (w) { return !w.s; }), N = ws.length, all = 0;
      // the title fills the board: the fewer its words, the larger (never wider than the area)
      var size = Math.round((N <= 2 ? 150 : N <= 4 ? 122 : N <= 7 ? 92 : 70) * Math.min(1, W / 1000));
      var line = ws.map(function (w, i) {
        var pin = lc.light ? 1 : X.clamp((lc.t * lc.base - 0.05 - 0.12 * i) / 0.45), e = lc.light ? 1 : X.settle(pin, 0.45, 0.55, 0.6);
        var at = lc.said(w.w), hi = at === null || at <= 0 || at >= 1 || lc.light ? 0 : Math.sin(Math.PI * at);
        all += e >= 1 ? 1 : 0;
        var st = e < 1 ? pop(e, X, n) : hi > 0.01 ? " style=\"transform:translateY(" + n(-8 * hi, 1) + "px) scale(" + n(1 + 0.08 * hi, 4) + ");text-shadow:0 0 " + n(24 * hi, 1) + "px var(--fs-glow,rgba(127,214,200,.9))\"" : "";
        return "<span class=\"fl-word-w\"" + st + ">" + lc.esc(w.w) + "</span>";
      }).join(" ");
      var sweep = lc.light ? 1 : X.clamp(all / Math.max(1, N)) * X.clamp((lc.t - 0.05) * lc.base / 1.2);
      html += "<div class=\"fl-word-glow\"" + (v ? " style=\"transform:scale(" + n(1 + 0.12 * v, 4) + ")\"" : "") + "></div>";
      html += "<div class=\"fl-word-stack\"><div class=\"fl-word-title\" style=\"font-size:" + size + "px\">" + line + "</div>";
      html += "<div class=\"fl-word-rule\"><i style=\"width:" + n(100 * X.ease(sweep), 1) + "%\"></i></div>";
      if (lc.sub) {
        var se = lc.light ? 1 : X.clamp((lc.t - 0.3) * 3);
        html += "<div class=\"fl-word-sub\"" + (se < 1 ? " style=\"opacity:" + n(se, 3) + "\"" : "") + ">" + lc.esc(lc.sub) + "</div>";
      }
      return { html: "<div class=\"fl-word-cam\"" + cam + ">" + html + "</div></div>" };
    }
    // a rule beat: the rule's key word above its card
    var j = parts.length === 1 && parts[0].kind === "item" ? 0 : -1;
    if (j < 0) return SLK.filmLayouts.card(parts, lc);
    var keys = lc.keys(j), it = (lc.items || {})[parts[j].id] || {}, big = typeof it.title === "string" ? it.title : "", at = 0;
    // the word the rule is about: its title, else what stands before its "=", ":" or "is" (up to 3 words), else the
    // first key word the voice says, else its longest word
    if (!big) {
      var hm = /^\s*((?:\S+\s+){0,2}\S+?)\s*(?:=|:|\s(?:هو|هي|هُوَ|هِيَ|est|sont|is|are)\s)/.exec(String(it.text || it.back || ""));
      if (hm && X.clusters(hm[1]).length <= 26) big = hm[1].replace(/[.,:;!?؟،؛«»"()]/g, "");
    }
    if (!big && keys.length) { big = keys[0].word; at = keys[0].at; }
    if (!big) {
      var best = "";
      X.words(String(it.text || "")).forEach(function (w) { var b = w.w.replace(/[.,:;!?؟،؛«»"()]/g, ""); if (!w.s && X.clusters(b).length > X.clusters(best).length) best = b; });
      big = best;
    }
    var e2 = lc.light ? 1 : X.settle(X.clamp((lc.t - at) * lc.base / 0.6), 0.45, 0.55, 0.6);
    var kh = Math.round(H * 0.34);
    html += "<div class=\"fl-word-glow fl-word-glow-r\"></div>";
    html += "<div class=\"fl-word-key\" style=\"height:" + kh + "px;font-size:" + Math.round(Math.min(120, kh * 0.6)) + "px\"><span" + (lc.t < at && !lc.light ? " style=\"opacity:0\"" : pop(e2, X, n)) + ">" + lc.esc(big) + "</span></div>";
    var ce = lc.light ? 1 : X.settle(parts[j].on, 0.5, 0.7, 0.7);
    html += lc.slot(lc.slide(j), [W * 0.03, kh, W * 0.94, H - kh], lc.fit(j, W * 0.94, H - kh, 1), ce < 1 ? "opacity:" + n(Math.min(1, parts[j].on * 2), 3) + ";transform:translateY(" + n(40 * (1 - ce), 1) + "px)" : "", "fl-word-card");
    return { html: "<div class=\"fl-word-cam\"" + cam + ">" + html + "</div>" };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
