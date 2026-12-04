/* counter — the big count and what it gives (film/README.md "Moments"; the owner's counter() and its «80 = 2 × 40» card:
 * sci1build.py). In the effect's room (the whole board without content, its larger part beside a card) a very big
 * number shows params.from, then each next value (from + step … params.to; at most 40 values, the step grows when
 * there are more), each popping in (1.3 -> 1) when the voice says it (ctx.cue: the number in digits or in words;
 * else at even times), params.label small above it. With params.equals («80 = 2 × 40») a white card lands under the
 * number when the voice says its result (else at 3/4 of the beat) and the operation builds piece by piece, from what
 * was counted to its result; params.unit stands under it (beside the number without an equation). The lesson's
 * digits. At p = 1 it rests on the last value, the card whole.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};
  var EAST = "٠١٢٣٤٥٦٧٨٩";

  SLK.filmfx.counter = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, R = X.room(ctx);
    if (p <= 0) return {};
    var dg = function (s) { return ctx.digits === "eastern" ? String(s).replace(/[0-9]/g, function (d) { return EAST.charAt(+d); }) : String(s); };
    var a = Math.round(+P.from || 0), b = Math.round(P.to === undefined ? 10 : +P.to || 0), st = Math.max(1, Math.round(+P.step || 1));
    var dir = b >= a ? 1 : -1, count = Math.floor(Math.abs(b - a) / st) + 1;
    if (count > 40) { st = Math.ceil(Math.abs(b - a) / 39); count = Math.floor(Math.abs(b - a) / st) + 1; }
    var vals = [], i;
    for (i = 0; i < count; i++) vals.push(a + dir * st * i);
    if (vals[vals.length - 1] !== b) vals.push(b);
    var L = vals.length, base = +ctx.base > 0 ? +ctx.base : 8;
    var eq = String(P.equals || "").replace(/\s+/g, " ").trim(), unit = String(P.unit || "").replace(/\s+/g, " ").trim(), label = String(P.label || "").replace(/\s+/g, " ").trim();
    // when each value comes: when the voice says it (the first value is there from the start), else evenly; the
    // values the voice does not say share the time between those it does
    var end = eq ? 0.7 : 0.9, at = vals.map(function (v, k) { var c = k === 0 ? null : X.cue(ctx, String(Math.abs(v)), 1); return k === 0 ? 0.02 : c; }), heard = 0;
    at.forEach(function (c) { if (c !== null) heard++; });
    for (i = 1; i < L; i++) {
      if (at[i] !== null && at[i] > at[i - 1]) continue;
      var j = i + 1;
      while (j < L && (at[j] === null || at[j] <= at[i - 1])) j++;
      var hi = j < L ? at[j] : Math.max(at[i - 1] + 0.02, heard > 1 ? Math.min(0.98, at[i - 1] + 0.08 * (L - i)) : end);
      for (var q = i; q < j; q++) at[q] = at[i - 1] + (hi - at[i - 1]) * (q - i + 1) / (j - i + (j < L ? 1 : 0));
      i = j - 1;
    }
    var k = 0;
    for (i = 1; i < L; i++) if (p >= at[i]) k = i;
    var since = (p - at[k]) * base, pop = p >= 1 || L === 1 || ctx.light ? 1 : X.settle(X.clamp(since / 0.4), 0.3, 0.45, 0.4);
    var inn = p >= 1 || ctx.light ? 1 : X.settle(X.clamp(p * base / 0.6), 0.45, 0.5, 0.6);
    // the equation: its pieces from the last to the first (what was counted, the operation, the result)
    var eqAt = null, parts = eq ? eq.split(" ") : [], eqHtml = "", lift = 0;
    if (eq) {
      var res = /[0-9]+/.exec(eq);
      eqAt = res ? X.cue(ctx, res[0], 1) : null;
      if (eqAt === null || eqAt <= at[L - 1]) eqAt = Math.max(0.74, at[L - 1] + 0.06);
      var es = (p - eqAt) * base, card = p >= 1 || ctx.light ? (p >= eqAt ? 1 : 0) : X.settle(X.clamp(es / 0.5), 0.4, 0.55, 0.5);
      // until the operation lands the number stands alone, larger, in the middle of the room; it steps up as the card comes
      lift = 1 - X.clamp(card);
      var pieces = parts.map(function (w, m) {
        var order = parts.length - 1 - m, u = p >= 1 || ctx.light ? 1 : X.settle(X.clamp((es - 0.25 - 0.22 * order) / 0.35), 0.3, 0.5, 0.35);
        return "<span" + (u >= 1 ? "" : " style=\"opacity:" + n(X.clamp(u * 2), 3) + ";transform:scale(" + n(1.4 - 0.4 * u, 3) + ")\"") + ">" + X.esc(dg(w)) + "</span>";
      }).join(" ");
      eqHtml = "<div class=\"fx-counter-eq\"" + (card >= 1 ? "" : " style=\"opacity:" + n(X.clamp(card * 2), 3) + ";transform:translateY(" + n(50 * (1 - card), 1) + "px) scale(" + n(0.8 + 0.2 * card, 4) + ")\"") + ">" +
        "<b dir=\"ltr\">" + pieces + "</b>" + (unit ? "<span class=\"fx-counter-u\">" + X.esc(unit) + "</span>" : "") + "</div>";
    }
    // sizes from the room: the number as tall as it can be (150 px letters and more on the 1080p frame)
    var digits = String(Math.max(Math.abs(a), Math.abs(b))).length + (a < 0 || b < 0 ? 1 : 0);
    var fs = Math.round(Math.max(96, Math.min(R.h * (eq ? 0.36 : 0.5), (R.w - 60) / (digits * 0.62), 230)));
    var efs = Math.round(Math.max(40, Math.min(fs * 0.5, (R.w - 110) / Math.max(4, eq.length * 0.5), 84)));
    var numSt = pop >= 1 ? "" : " style=\"transform:scale(" + n(1.3 - 0.3 * pop, 3) + ")\"";
    var html = "<div class=\"fx-counter" + (eq ? " fx-counter-sum" : "") + "\" style=\"left:" + n(R.x, 1) + "px;top:" + n(R.y, 1) + "px;width:" + n(R.w, 1) + "px;height:" + n(R.h, 1) + "px" +
      (inn >= 1 ? "" : ";opacity:" + n(X.clamp(inn * 2), 3)) + "\" dir=\"" + X.esc(ctx.dir) + "\" lang=\"" + X.esc(ctx.lang) + "\">" +
      (label ? "<span class=\"fx-counter-l\">" + X.esc(dg(label)) + "</span>" : "") +
      "<div class=\"fx-counter-row\"" + (lift > 0.001 ? " style=\"transform:translateY(" + n(lift * R.h * 0.2, 1) + "px) scale(" + n(1 + 0.22 * lift, 4) + ")\"" : "") + "><b class=\"fx-counter-n\" dir=\"ltr\" style=\"font-size:" + fs + "px\"><i" + numSt + ">" + X.esc(dg(vals[k])) + "</i></b>" +
      (unit && !eq ? "<span class=\"fx-counter-u\">" + X.esc(unit) + "</span>" : "") + "</div>" +
      (eq ? "<div class=\"fx-counter-eqw\" style=\"font-size:" + efs + "px\">" + eqHtml + "</div>" : "") + "</div>";
    return { html: html };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
