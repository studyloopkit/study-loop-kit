/* counter — a number that counts up step by step (film/README.md; the owner's counter(): sci1build.py). The board shrinks
 * to 0.8 toward its reading-start side; on the free end side a round card shows params.from, then each next value
 * (from + step, … up to params.to; at most 40 values, the step grows when there are more) popping in (1.25 -> 1)
 * at even times across the window, with params.unit small beside it and params.label above. The lesson's digits.
 * At p = 1 it rests on the last value.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};
  var EAST = "٠١٢٣٤٥٦٧٨٩";

  SLK.filmfx.counter = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, rtl = ctx.dir === "rtl";
    if (p <= 0) return {};
    var a = Math.round(+P.from || 0), b = Math.round(P.to === undefined ? 10 : +P.to || 0), st = Math.max(1, Math.round(+P.step || 1));
    var dir = b >= a ? 1 : -1, count = Math.floor(Math.abs(b - a) / st) + 1;
    if (count > 40) { st = Math.ceil(Math.abs(b - a) / 39); count = Math.floor(Math.abs(b - a) / st) + 1; }
    var vals = [];
    for (var i = 0; i < count; i++) vals.push(a + dir * st * i);
    if (vals[vals.length - 1] !== b) vals.push(b);
    var room = X.ease(X.clamp(p / 0.1));
    var board = "transform-origin:" + (rtl ? "100%" : "0") + " 50%;transform:scale(" + (room >= 1 ? ".8" : n(1 - 0.2 * room, 4)) + ")";
    var u = X.clamp((p - 0.06) / 0.9), L = vals.length, k = Math.min(L - 1, Math.floor(u * L));
    var since = u * L - k, pop = p >= 1 || L === 1 ? 1 : X.settle(X.clamp(since / 0.35), 0.3, 0.45, 0.4);
    var v = String(vals[k]), unit = String(P.unit || "").replace(/\s+/g, " ").trim(), label = String(P.label || "").replace(/\s+/g, " ").trim();
    if (ctx.digits === "eastern") v = v.replace(/[0-9]/g, function (d) { return EAST.charAt(+d); });
    var inn = X.settle(X.clamp(p / 0.12), 0.45, 0.5, 0.5);
    var cx = rtl ? 140 : 1140, cardSt = inn >= 1 ? "" : ";transform:scale(" + n(inn, 3) + ")";
    var numSt = pop >= 1 ? "" : " style=\"transform:scale(" + n(1.25 - 0.25 * pop, 3) + ")\"";
    var html = "<div class=\"fx-counter\" style=\"left:" + (cx - 120) + "px" + cardSt + "\" dir=\"" + X.esc(ctx.dir) + "\" lang=\"" + X.esc(ctx.lang) + "\">" +
      (label ? "<span class=\"fx-counter-l\">" + X.esc(label) + "</span>" : "") +
      "<b class=\"fx-counter-n\" dir=\"ltr\"" + numSt + ">" + X.esc(v) + "</b>" +
      (unit ? "<span class=\"fx-counter-u\">" + X.esc(unit) + "</span>" : "") + "</div>";
    return { html: html, style: board };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
