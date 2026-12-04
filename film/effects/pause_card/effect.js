/* pause_card — "pause the video and answer" (film/README.md; the owner's ch_pause: hist1build.py). A cream veil
 * settles over the board and a big card pops in (scale 0.6 -> 1 with a springy overshoot, a slight turn that
 * straightens): a berry pause disc, the order in large letters, params.text under it. The order follows the child's
 * gender when the player knows it (ctx.g "f" / "m"), else the kit's first person (shared films never address a boy
 * or a girl). The player stops at the end of a beat that has this effect (app/ui/film.js). At p = 1 the card rests.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};
  var WORDS = {
    ar: { f: "أَوْقِفي الفيديو وَأَجيبي", m: "أَوْقِفِ الفيديو وَأَجِبْ", n: "أُوقِفُ الفيديو وَأُجيب" },
    fr: { f: "Mets la vidéo en pause et réponds", m: "Mets la vidéo en pause et réponds", n: "Je mets la vidéo en pause et je réponds" },
    en: { f: "Pause the video and answer", m: "Pause the video and answer", n: "I pause the video and answer" }
  };

  SLK.filmfx.pause_card = function (p, P, ctx) {
    var X = ctx.fx, n = X.n;
    if (p <= 0) return {};
    var w = X.pick(ctx, WORDS), g = ctx.g === "f" || ctx.g === "m" ? ctx.g : "n";
    var sub = String(P.text || "").replace(/\s+/g, " ").trim();
    var veil = X.ease(X.clamp(p / 0.4)), a = X.clamp((p - 0.1) / 0.7), s = X.settle(a, 0.5, 0.5, 0.8);
    var card = a >= 1 ? "" : " style=\"transform:rotate(" + n(-6 * (1 - X.ease(a)), 2) + "deg) scale(" + n(0.6 + 0.4 * s, 4) + ")" + (a < 0.3 ? ";opacity:" + n(a / 0.3) : "") + "\"";
    var html = "<div class=\"fx-pause_card-veil\"" + (veil < 1 ? " style=\"opacity:" + n(veil) + "\"" : "") + "></div>" +
      "<div class=\"fx-pause_card\"" + card + " dir=\"" + X.esc(ctx.dir) + "\" lang=\"" + X.esc(ctx.lang) + "\">" +
      "<i class=\"fx-pause_card-sign\" aria-hidden=\"true\"><b></b><b></b></i>" +
      "<div class=\"fx-pause_card-t\">" + X.esc(w[g]) + "</div>" +
      (sub ? "<div class=\"fx-pause_card-s\">" + X.esc(sub) + "</div>" : "") + "</div>";
    return { html: html };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
