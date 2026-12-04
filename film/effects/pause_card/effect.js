/* pause_card — "pause the video and answer" (film/README.md; the owner's ch_pause: hist1build.py). A big card in its
 * own room (effect.json "room": the board's subject; alone on the board it stands in the middle, beside the beat's
 * content it takes the larger part and the content keeps its full size, readable while the film waits). It pops in
 * (scale 0.6 -> 1 with a springy overshoot, a slight turn that straightens): a berry pause disc, the order in large
 * letters (as large as the card allows), params.text under it. The order follows the child's gender when the player
 * knows it (ctx.g "f" / "m"), else the kit's first person (shared films never address a boy or a girl). The player
 * stops at the end of a beat that has this effect (app/ui/film.js). At p = 1 the card rests.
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

  // the room without the columns of the beat's illustrations (ctx.actors) that stand in it: a card never covers one
  function free(R, ctx) {
    var x0 = R.x, x1 = R.x + R.w;
    (Array.isArray(ctx.actors) ? ctx.actors : []).forEach(function (a) {
      if (!a || !(a.w > 0) || a.y >= R.y + R.h || a.y + a.h <= R.y || a.x >= x1 || a.x + a.w <= x0) return;
      if (a.x + a.w / 2 > R.x + R.w / 2) x1 = Math.min(x1, a.x - 12); else x0 = Math.max(x0, a.x + a.w + 12);
    });
    return x1 - x0 >= 420 ? { x: x0, y: R.y, w: x1 - x0, h: R.h } : R;
  }

  SLK.filmfx.pause_card = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, R = free(X.room(ctx), ctx);
    if (p <= 0) return {};
    var w = X.pick(ctx, WORDS), g = ctx.g === "f" || ctx.g === "m" ? ctx.g : "n", title = w[g];
    var sub = String(P.text || "").replace(/\s+/g, " ").trim();
    // the card in its room; its letters as large as fit (the order on one to three lines, 40 to 64 px)
    var cw = Math.round(Math.min(R.w - 36, 880)), inner = cw - 96, tl = X.clusters(title).length, sl = X.clusters(sub).length, fs = 64;
    for (; fs > 40; fs -= 2) {
      var lines = Math.ceil(tl * 0.5 * fs / inner), subl = sub ? Math.ceil(sl * 0.3 * fs / inner) : 0;
      if (lines <= 3 && 66 + 2.3 * fs + lines * 1.3 * fs + subl * 0.86 * fs + 30 <= R.h - 16) break;
    }
    var a = X.clamp((p - 0.1) / 0.7), s = X.settle(a, 0.5, 0.5, 0.8);
    var card = a >= 1 ? "" : ";transform:rotate(" + n(-6 * (1 - X.ease(a)), 2) + "deg) scale(" + n(0.6 + 0.4 * s, 4) + ")" + (a < 0.3 ? ";opacity:" + n(a / 0.3) : "");
    var html = "<div class=\"fx-pause_card-room\" style=\"left:" + n(R.x, 1) + "px;top:" + n(R.y, 1) + "px;width:" + n(R.w, 1) + "px;height:" + n(R.h, 1) + "px\">" +
      "<div class=\"fx-pause_card\" style=\"width:" + cw + "px;font-size:" + fs + "px" + card + "\" dir=\"" + X.esc(ctx.dir) + "\" lang=\"" + X.esc(ctx.lang) + "\">" +
      "<i class=\"fx-pause_card-sign\" aria-hidden=\"true\"><b></b><b></b></i>" +
      "<div class=\"fx-pause_card-t\">" + X.esc(title) + "</div>" +
      (sub ? "<div class=\"fx-pause_card-s\">" + X.esc(sub) + "</div>" : "") + "</div></div>";
    return { html: html };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
