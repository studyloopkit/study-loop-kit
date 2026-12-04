/* key_pill — the words to keep, large (film/README.md "Moments"; the owner's key-word pill «السَّبّابَةُ وَالوُسْطى ✌»:
 * sci1build.py). params.words (one to three, else the target text) stand in big glossy pills side by side in the
 * effect's room (the foot of the board's area), an optional icon (params.icon) with the first. Each pill pops with a
 * springy overshoot when the voice says its first word (ctx.cue; never said: one after the other from the middle of
 * the beat), a sheen crosses it once. At p = 1 all rest.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};

  SLK.filmfx.key_pill = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, R = X.room(ctx);
    var words = (Array.isArray(P.words) ? P.words : []).map(function (w) { return String(w || "").replace(/\s+/g, " ").trim(); }).filter(function (w) { return w; }).slice(0, 3);
    if (!words.length && ctx.text) words = [String(ctx.text).replace(/\s+/g, " ").trim()];
    if (!words.length) return {};
    var base = +ctx.base > 0 ? +ctx.base : 8, N = words.length, at = [], len = 0, k;
    words.forEach(function (w, i) {
      var first = X.words(w).filter(function (x) { return !x.s; })[0], c = first ? X.cue(ctx, first.w, 1) : null;
      at.push(c === null ? 0.5 + 0.12 * i : c);
      len += X.clusters(w).length;
    });
    for (k = 1; k < N; k++) if (at[k] <= at[k - 1]) at[k] = Math.min(0.98, at[k - 1] + 0.05);
    var icon = String(P.icon || "").trim();
    // as large as the room allows (80 px letters at most: 120 px on the 1080p frame)
    var fs = Math.max(36, Math.min(80, R.h * 0.56, (R.w - 40) / (len * 0.5 + N * 1.9 + (icon ? 1.4 : 0))));
    var html = "";
    words.forEach(function (w, i) {
      var u = (p - at[i]) * base, e = p >= 1 || ctx.light ? (p >= at[i] ? 1 : 0) : X.settle(X.clamp(u / 0.55), 0.36, 0.45, 0.55);
      var cls = "fx-key_pill-p fx-key_pill-" + X.esc(String(P.color || "blue"));
      var inner = (icon && i === 0 ? "<i class=\"fx-key_pill-i\" aria-hidden=\"true\">" + X.esc(icon) + "</i>" : "") + "<span>" + X.esc(w) + "</span>";
      if (e <= 0) { html += "<b class=\"" + cls + "\" style=\"opacity:0\">" + inner + "</b>"; return; }
      var sheen = p < 1 && !ctx.light && u > 0.25 && u < 1.15 ? "<i class=\"fx-key_pill-s\" style=\"left:" + n(-30 + 160 * (u - 0.25) / 0.9, 1) + "%\"></i>" : "";
      var st = e >= 1 ? "" : " style=\"transform:translateY(" + n(40 * (1 - e), 1) + "px) scale(" + n(0.4 + 0.6 * e, 4) + ")" + (u < 0.12 ? ";opacity:" + n(X.clamp(u / 0.12), 3) : "") + "\"";
      html += "<b class=\"" + cls + "\"" + st + ">" + inner + sheen + "</b>";
    });
    return { html: "<div class=\"fx-key_pill\" dir=\"" + X.esc(ctx.dir) + "\" lang=\"" + X.esc(ctx.lang) + "\" style=\"left:" + n(R.x, 1) + "px;top:" + n(R.y, 1) + "px;width:" + n(R.w, 1) + "px;height:" + n(R.h, 1) +
      "px;font-size:" + n(fs, 1) + "px\">" + html + "</div>" };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
