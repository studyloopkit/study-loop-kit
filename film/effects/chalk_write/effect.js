/* chalk_write — a stroke reveal (film/README.md). Word after word, in reading order: the word's outline is drawn by a
 * moving edge (the chalk tip, with a little dust), then its fill follows a moment later. Each word is drawn whole
 * (two copies of the same text: the outline and the fill, so letters stay joined) and uncovered by a clip from its
 * start side (the right for Arabic). Words not reached yet keep their place. At p = 1: the plain text.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};
  var LAG = 0.35; // how far (in words) the fill follows the outline

  SLK.filmfx.chalk_write = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, text = String(ctx.text || ""), list = X.words(text);
    if (p >= 1) return { html: X.esc(text) };
    var idx = [];
    list.forEach(function (x, k) { if (!x.s) idx.push(k); });
    if (!idx.length) return { html: X.esc(text) };
    var W = idx.length, head = X.clamp(p / 0.82) * (W + LAG), rng = ctx.rng, out = "";
    list.forEach(function (x, k) {
      if (x.s) { out += X.esc(x.w); return; }
      var j = idx.indexOf(k), o = X.clamp(head - j), f = X.clamp(head - LAG - j);
      var rtl = X.isArabic(x.w), side = function (v) { var c = n((1 - v) * 100, 2); return rtl ? "inset(-25% 0 -25% " + c + "%)" : "inset(-25% " + c + "% -25% 0)"; };
      if (f >= 1) { out += X.esc(x.w); return; }
      if (o <= 0) { out += "<span class=\"fx-chalk_write-h\">" + X.esc(x.w) + "</span>"; return; }
      var tip = "";
      if (o < 1) {
        var edge = n(rtl ? (1 - o) * 100 : o * 100, 2), dust = "";
        for (var d = 0; d < 4; d++) {
          var a = rng(), age = X.clamp((o * 6 + a) % 1);
          dust += "<i class=\"fx-chalk_write-dust\" style=\"transform:translate(" + n((a - 0.5) * 14, 1) + "px," + n(8 + age * 26, 1) + "px);opacity:" + n(0.7 * (1 - age)) + "\"></i>";
        }
        tip = "<i class=\"fx-chalk_write-tip\" aria-hidden=\"true\" style=\"left:" + edge + "%\">" + dust + "</i>";
      }
      out += "<span class=\"fx-chalk_write-w\"><span class=\"fx-chalk_write-o\" style=\"clip-path:" + side(o) + "\">" + X.esc(x.w) + "</span>" +
        "<span class=\"fx-chalk_write-f\" aria-hidden=\"true\" style=\"clip-path:" + side(f) + "\">" + X.esc(x.w) + "</span>" + tip + "</span>";
    });
    return { html: out, cls: "fx-chalk_write" };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
