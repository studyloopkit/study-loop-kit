/* sound_pills — a sound word on the beat (film/README.md "Moments"; the owner's «دُق! دُق! دُق!» pills: sci1build.py). The
 * word (params.word, else the narration's own repeated word, else the target text) stands params.count times in a
 * row of big glossy pills in the effect's room (the foot of the board's area), the first at the reading start. Each
 * pill pops (a springy overshoot, a small twist) when the voice says the word that time (ctx.cue; without the
 * voice's moments: evenly through the beat) and gives a soft thump on every later word. At p = 1 all rest.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};

  SLK.filmfx.sound_pills = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, rtl = ctx.dir === "rtl", R = X.room(ctx);
    var word = String(P.word || ctx.text || "").replace(/\s+/g, " ").replace(/[.,،؛;:!?؟…]+$/, "").trim();
    if (!word) return {};
    var N = Math.max(1, Math.min(5, Math.round(+P.count || 3))), at = [], k;
    for (k = 0; k < N; k++) {
      var c = X.cue(ctx, word, k + 1);
      at.push(c === null ? 0.3 + 0.5 * (k + 0.5) / N : c);
    }
    for (k = 1; k < N; k++) if (at[k] <= at[k - 1]) at[k] = Math.min(0.98, at[k - 1] + 0.04);
    var base = +ctx.base > 0 ? +ctx.base : 8, show = word + (/[!؟?]$/.test(word) ? "" : "!");
    // the pills share the room's width (never larger than 78 px letters)
    var fs = Math.max(34, Math.min(78, R.h * 0.5, (R.w - 40) / N / (X.clusters(show).length * 0.62 + 1.6)));
    var html = "";
    for (k = 0; k < N; k++) {
      var u = (p - at[k]) * base, e = p >= 1 || ctx.light ? (p >= at[k] ? 1 : 0) : X.settle(X.clamp(u / 0.5), 0.34, 0.42, 0.5);
      if (e <= 0) { html += "<b class=\"fx-sound_pills-p fx-sound_pills-" + X.esc(String(P.color || "red")) + "\" style=\"opacity:0\">" + X.esc(show) + "</b>"; continue; }
      // a thump when a later pill lands
      var th = 0;
      if (p < 1 && !ctx.light) for (var j = k + 1; j < N; j++) { var d = (p - at[j]) * base; if (d > 0 && d < 0.3) th = Math.max(th, Math.sin(Math.PI * d / 0.3)); }
      var sc = (0.3 + 0.7 * e) * (1 + 0.06 * th), rot = (1 - e) * (k % 2 ? 9 : -9);
      var st = e >= 1 && !th ? "" : " style=\"transform:scale(" + n(sc, 4) + ") rotate(" + n(rot, 2) + "deg)" + (u < 0.12 && p < 1 ? ";opacity:" + n(X.clamp(u / 0.12), 3) : "") + "\"";
      html += "<b class=\"fx-sound_pills-p fx-sound_pills-" + X.esc(String(P.color || "red")) + "\"" + st + ">" + X.esc(show) + "</b>";
    }
    return { html: "<div class=\"fx-sound_pills\" dir=\"" + X.esc(ctx.dir) + "\" lang=\"" + X.esc(ctx.lang) + "\" style=\"left:" + n(R.x, 1) + "px;top:" + n(R.y, 1) + "px;width:" + n(R.w, 1) + "px;height:" + n(R.h, 1) +
      "px;font-size:" + n(fs, 1) + "px\">" + html + "</div>" };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
