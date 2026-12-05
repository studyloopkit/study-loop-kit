/* heartbeat — a heart that beats at a rate (film/README.md; the owner's beat() and ripples(): sci1build.py). The board's area
 * leaves it a column (effect.json "room": the end of the reading line); there a glossy heart beats params.bpm times a minute of
 * the beat (its length: ctx.secs, 8 s when unknown), each beat a quick double swell (lub-dub), and a ring leaves it
 * on each beat, growing and fading. Under it: the rate in words («80 نَبْضَةً في الدَّقيقَة», « 80 battements par
 * minute »; params.label replaces the words after the number; params.show_rate false: no rate, only the heart, for a
 * lesson that gives no number: a film never shows a rate the book does not). At p = 1 the heart
 * rests at its size, with no ring.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};
  // the rate in words a child reads at once («80 / د» was unclear)
  var UNIT = { ar: "نَبْضَةً في الدَّقيقَة", fr: "battements par minute", en: "beats per minute" };
  var EAST = "٠١٢٣٤٥٦٧٨٩";
  var HEART = "<path d=\"M50 88 C22 66 6 50 6 31 C6 17 17 7 30 7 C39 7 46 12 50 20 C54 12 61 7 70 7 C83 7 94 17 94 31 C94 50 78 66 50 88 Z\" fill=\"url(#fx-heartbeat-g)\" stroke=\"#a3123a\" stroke-width=\"2.5\"/>" +
    "<path d=\"M24 22 C30 15 38 16 41 22 C34 21 28 25 25 32 Z\" fill=\"rgba(255,255,255,.6)\"/>";
  var DEFS = "<defs><radialGradient id=\"fx-heartbeat-g\" cx=\"36%\" cy=\"30%\" r=\"80%\"><stop offset=\"0\" stop-color=\"#ff8fa8\"/><stop offset=\".5\" stop-color=\"#e2456c\"/><stop offset=\"1\" stop-color=\"#a3123a\"/></radialGradient></defs>";

  SLK.filmfx.heartbeat = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, rtl = ctx.dir === "rtl";
    if (p <= 0) return {};
    var bpm = Math.max(30, Math.min(200, Math.round(+P.bpm || 80))), secs = (+ctx.secs > 0 ? +ctx.secs : 8) * 0.92;
    var beats = Math.max(1, Math.floor(secs * bpm / 60));
    // its own room (effect.json "room": a column of the board's area at the end of the reading line)
    var R = X.room(ctx), cx = Math.round(R.x + R.w / 2), cy = Math.round(R.y + R.h * 0.4), s = 1, rings = "";
    var inn = X.settle(X.clamp(p / 0.1), 0.45, 0.5, 0.5);
    if (p < 1) {
      var b = p * beats, k = Math.floor(b), f = b - k, sec = f * 60 / bpm;
      s = 1 + 0.13 * Math.exp(-sec * 14) * Math.min(1, sec * 60) + (sec > 0.16 ? 0.08 * Math.exp(-(sec - 0.16) * 14) : 0);
      for (var j = 0; j < 2; j++) {
        var age = (f + j) * 60 / bpm;
        if (k - j < 0 || age > 0.8) continue;
        var a = age / 0.8;
        rings += "<i class=\"fx-heartbeat-ring\" style=\"left:" + (cx - 90) + "px;top:" + (cy - 90) + "px;transform:scale(" + n(0.45 + 1.15 * X.ease(a), 3) + ");opacity:" + n(0.85 * (1 - a)) + "\"></i>";
      }
    }
    var label = String(P.label || "").replace(/\s+/g, " ").trim() || X.pick(ctx, UNIT), rate = String(bpm);
    if (ctx.digits === "eastern") rate = rate.replace(/[0-9]/g, function (d) { return EAST.charAt(+d); });
    var hs = n(s * inn, 4);
    var html = rings + "<div class=\"fx-heartbeat\" style=\"left:" + (cx - 85) + "px;top:" + (cy - 85) + "px" + (hs !== "1" ? ";transform:scale(" + hs + ")" : "") + "\">" +
      "<svg viewBox=\"0 0 100 100\" aria-hidden=\"true\">" + DEFS + HEART + "</svg></div>";
    if (P.show_rate === false) return { html: html };
    html += "<div class=\"fx-heartbeat-rate\" style=\"left:" + (cx - 125) + "px;top:" + (cy + 96) + "px\" dir=\"" + X.esc(ctx.dir) + "\" lang=\"" + X.esc(ctx.lang) + "\">" +
      "<b>" + X.esc(rate) + "</b> <span>" + X.esc(label) + "</span></div>";
    return { html: html };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
