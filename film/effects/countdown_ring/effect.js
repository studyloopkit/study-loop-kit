/* countdown_ring — the thinking time of a question (film/README.md; the owner's ring(): nq.py). The ring pops in,
 * its teal arc empties evenly across the window while the seconds pop in its middle (5, 4, 3, 2, 1: each grows
 * from 1.6 to 1 and fades before the next), then it shrinks away. The board is never moved: in a question's flow the
 * ring sits in the question's column (the corner at the end of the reading line, which the board's area leaves free
 * while the caption is away: app/core/filmstage.js QUIZ_COL); named on a beat (beat.effect) it has its own room
 * (effect.json "room": a column at the end of the reading line; "center": the middle of the board). At p = 1 nothing
 * is left. The lesson's digits (Eastern when it says so). Seconds: params.seconds.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};
  var EAST = "٠١٢٣٤٥٦٧٨٩";
  var R = 62, C = 2 * Math.PI * R;

  function digits(s, ctx) { return ctx.digits === "eastern" ? String(s).replace(/[0-9]/g, function (d) { return EAST.charAt(+d); }) : String(s); }
  function isObj(v) { return v !== null && typeof v === "object"; }

  SLK.filmfx.countdown_ring = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, rtl = ctx.dir === "rtl";
    if (p <= 0 || p >= 1) return {};
    var N = Math.max(3, Math.min(10, Math.round(+P.seconds || 5)));
    // the question's flow (no room in ctx): the free corner; a beat's own effect: its room
    var own = isObj(ctx.room), A = X.room(ctx), F = isObj(ctx.area) ? ctx.area : A;
    var cx = (P.at === "start") === rtl ? 1172 : 108, cy = 618;
    if (own) { cx = Math.round(A.x + A.w / 2); cy = Math.round(A.y + A.h / 2); }
    if (P.at === "center") { cx = Math.round(own ? F.x + F.w / 2 : 640); cy = Math.round(own ? F.y + F.h / 2 : 326); }
    var inn = X.settle(X.clamp(p / 0.07), 0.45, 0.55, 0.5), out = X.easeIn(X.clamp((p - 0.95) / 0.05));
    var sc = inn * (1 - 0.5 * out), op = 1 - out;
    var off = n(C * X.clamp(p / 0.95), 2);
    // the second showing now: N at p = 0 .. 1 at the last slot
    var slot = Math.min(N - 1, Math.floor(X.clamp(p / 0.95) * N)), local = X.clamp(p / 0.95) * N - slot;
    var num = N - slot, pop = X.settle(X.clamp(local / 0.22), 0.35, 0.5, 0.4), fade = X.clamp((local - 0.86) / 0.14);
    var ns = "transform:scale(" + n(1.6 - 0.6 * pop, 3) + ")" + (pop < 1 || fade > 0 ? ";opacity:" + n(Math.min(1, pop * 1.4) * (1 - fade)) : "");
    var html = "<div class=\"fx-countdown_ring\" style=\"left:" + (cx - 70) + "px;top:" + (cy - 70) + "px;transform:scale(" + n(sc, 3) + ")" + (op < 1 ? ";opacity:" + n(op) : "") + "\">" +
      "<svg viewBox=\"0 0 140 140\" aria-hidden=\"true\"><circle class=\"fx-countdown_ring-bed\" cx=\"70\" cy=\"70\" r=\"" + (R + 3) + "\"/>" +
      "<circle class=\"fx-countdown_ring-arc\" cx=\"70\" cy=\"70\" r=\"" + R + "\" transform=\"rotate(-90 70 70)\" stroke-dasharray=\"" + n(C, 2) + "\" stroke-dashoffset=\"" + off + "\"/></svg>" +
      "<b class=\"fx-countdown_ring-n\" style=\"" + ns + "\">" + X.esc(digits(num, ctx)) + "</b></div>";
    return { html: html };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
