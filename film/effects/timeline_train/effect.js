/* timeline_train — time as a train (film/README.md; contract: RTL timelines run right (oldest) to left (newest)).
 * It draws in its own room (effect.json "room": the foot of the board's area; the content keeps the rest at full
 * size). When the board holds the very sequence the train carries (ctx.parts), the board fades out while the train
 * comes in and the train takes the whole area, larger: the frame never shows the same timeline twice. Rails, then a
 * locomotive pulls the cars in, travelling in the reading direction (right to left in Arabic,
 * left to right in French) and braking to a stop within a second and a half. The locomotive is "now": the newest car
 * is next to it, the oldest is the last car, on the start side. Each car carries a card; a card lights up (a small
 * pop) when the voice says its year or its name (ctx.cue), else one after the other, oldest first; a year (1954) in
 * a label is written large over the event's name. Wheels turn with the distance. Labels: params.labels, else the
 * beat's sequence in order, else 1, 2, 3, 4 (a label that is only a year takes the event's name from the beat's
 * sequence). Nothing leaves the room: the train enters through the area's side. At p = 1 the train rests, every
 * card lit.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};
  var YEAR = /(^|[^0-9])(1[0-9]{3}|20[0-9]{2})(?![0-9])/;
  var EDGE = 40; // the stage's side margin: nothing is drawn outside x 40..1240

  function tidy(s) { return String(s).replace(/[\s:،,–-]+$/, "").replace(/^[\s:،,–-]+/, "").replace(/\s+/g, " ").trim(); }

  SLK.filmfx.timeline_train = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, rtl = ctx.dir === "rtl", R = X.room(ctx), A = X.area(ctx);
    var fromParams = Array.isArray(P.labels) && P.labels.length > 0, fromBoard = !fromParams && !!(ctx.parts && ctx.parts.length);
    var labels = (fromParams ? P.labels : (fromBoard ? ctx.parts : ["1", "2", "3", "4"]))
      .map(function (s) { return String(s).replace(/\s+/g, " ").trim(); }).filter(Boolean).slice(0, 6);
    var N = labels.length;
    if (!N || p <= 0) return {};
    var base = +ctx.base > 0 ? +ctx.base : 8, rest = p >= 1, i;
    // each car: its year (large) and the event's name
    var cars = labels.map(function (lab, li) {
      var m = YEAR.exec(lab), year = m ? m[2] : "", name = year ? tidy(lab.replace(year, " ")) : lab;
      // a label that is only a year: the event's name comes from the beat's own sequence (never the year twice)
      if (!name && fromParams && ctx.parts && ctx.parts.length === N) {
        var pm = YEAR.exec(ctx.parts[li]), pr = String(ctx.parts[li]).replace(/\s+/g, " ").trim();
        name = pm ? tidy(pr.replace(pm[2], " ")) : pr;
      }
      if (!name && !year) name = lab;
      return { year: year, name: name };
    });
    // the board holds the same sequence: the train takes the content's part too (the board is hidden, below)
    var dup = !!(ctx.parts && ctx.parts.length), own = dup && A.y < R.y;
    if (own) R = { x: R.x, y: A.y, w: R.w, h: R.y + R.h - A.y };
    // sizes from the room: the cards as tall as it allows, the cars sharing its width with the locomotive
    var big = R.h >= 380, GAP = N > 4 ? 10 : 14, W = R.w - 12;
    var cardH = Math.round(Math.max(104, Math.min(big ? 214 : 176, R.h - 46)));
    // its box: on the room's foot, or in the middle of a tall room; the locomotive never taller than the box
    var boxH = Math.min(R.h, cardH + 27 + 12 + 70), boxY = R.h > boxH + 60 ? R.y + (R.h - boxH) * 0.5 : R.y + R.h - boxH;
    var ls = +n(Math.min(N > 4 ? 0.9 : big ? 1.2 : 1.05, (boxH - 16) / 168), 3), LOCO = Math.round(168 * ls);
    var carW = Math.max(96, Math.min(big ? 280 : 252, Math.floor((W - LOCO) / N) - GAP)), L = LOCO + N * (carW + GAP);
    var x0 = Math.round(R.x + (R.w - L) / 2); // the train's left edge at rest
    // it rolls in from the side of the area and brakes (about 1.5 s)
    var rollEnd = X.clamp(1.5 / base, 0.12, 0.3), roll = rest || ctx.light ? 1 : X.ease(X.clamp((p - 0.01) / rollEnd));
    var dist = (1 - roll) * (rtl ? 1280 - EDGE - x0 + 12 : -(x0 + L - EDGE + 12));
    // when each card lights: when the voice says its year (else its name's first word), the others in between
    var at = cars.map(function (c) {
      var w = c.year || (X.words(c.name).filter(function (x) { return !x.s; })[0] || {}).w || "";
      return w ? X.cue(ctx, w, 1) : null;
    });
    var known = [{ i: -1, v: rollEnd * 0.75 }];
    for (i = 0; i < N; i++) {
      if (at[i] !== null && at[i] > known[known.length - 1].v) known.push({ i: i, v: at[i] });
      else at[i] = null;
    }
    var heard = known.length - 1, lastV = known[known.length - 1].v;
    known.push({ i: N, v: heard ? Math.min(0.98, lastV + 0.1 * (N - known[known.length - 1].i)) : 0.94 });
    for (i = 0; i < N; i++) {
      if (at[i] !== null) continue;
      var a = known[0], b = known[known.length - 1];
      known.forEach(function (k) { if (k.i < i) a = k; });
      for (var q = known.length - 1; q >= 0; q--) if (known[q].i > i) b = known[q];
      at[i] = a.v + (b.v - a.v) * (i - a.i) / (b.i - a.i);
    }
    var wheel = n((-dist / 17) * (180 / Math.PI) % 360, 1), wst = rest || roll >= 1 ? "" : ";transform:rotate(" + wheel + "deg)";
    var yfs = (cardH < 130 ? 38 : carW >= 200 ? 50 : carW >= 150 ? 44 : 38) + (big ? 8 : 0), nfs = (carW >= 200 && cardH >= 130 ? 28 : 26) + (big && carW >= 170 ? 4 : 0);
    // the name's lines: as many as the card holds under its year (never a line cut in half)
    var lines = function (hasYear, fs) { return Math.max(1, Math.min(4, Math.floor((cardH - 18 - (hasYear ? yfs + 2 : 0)) / (fs * 1.24)))); };
    var html = "";
    // slots from the locomotive outwards: in Arabic the locomotive is on the left and the oldest car on the far right
    for (var s = 0; s < N; s++) {
      var li = N - 1 - s, c = cars[li]; // the label index (0 = oldest) in this slot: the newest next to the locomotive
      var left = rtl ? LOCO + GAP + s * (carW + GAP) : L - LOCO - (s + 1) * (carW + GAP);
      // a day and its month never part (1 نوفَمْبَر), and the label reads in the lesson's direction
      var nameHtml = X.esc(c.name).replace(/(^|\s)([0-9]{1,2})\s+([^\s0-9]+)/g, "$1<span class=\"fx-timeline_train-nw\">$2 $3</span>");
      var u = (p - at[li]) * base, lit = rest ? 1 : ctx.light ? (u >= 0 ? 1 : 0) : X.clamp(u / 0.3);
      var pop = rest || ctx.light ? lit : X.settle(X.clamp(u / 0.5), 0.34, 0.5, 0.5);
      var st = lit >= 1 && pop >= 1 ? "" : " style=\"opacity:" + n(0.34 + 0.66 * lit, 3) + (pop > 0 && pop < 1 ? ";transform:translateY(" + n(-10 * Math.sin(Math.PI * X.clamp(u / 0.5)), 1) + "px) scale(" + n(1 + 0.06 * Math.sin(Math.PI * X.clamp(u / 0.5)), 4) + ")" : "") + "\"";
      html += "<div class=\"fx-timeline_train-car\" style=\"left:" + left + "px;width:" + carW + "px\">" +
        "<div class=\"fx-timeline_train-card" + (lit >= 1 ? " fx-timeline_train-lit" : "") + (c.name ? "" : " fx-timeline_train-solo") + "\"" + st + ">" +
        (c.year ? "<b>" + X.esc(c.year) + "</b>" : "") +
        (c.name ? "<span" + (c.year ? "" : " class=\"fx-timeline_train-big\"") + " dir=\"" + X.esc(ctx.dir) + "\" lang=\"" + X.esc(ctx.lang) + "\">" + nameHtml + "</span>" : "") + "</div>" +
        "<i class=\"fx-timeline_train-bed\"></i>" +
        "<i class=\"fx-timeline_train-wh\" style=\"left:16%" + wst + "\"></i><i class=\"fx-timeline_train-wh\" style=\"right:16%" + wst + "\"></i>" +
        "<i class=\"fx-timeline_train-link fx-timeline_train-" + (rtl ? "r" : "l") + "\"></i></div>";
    }
    var smoke = "";
    if (roll < 1) {
      for (var k = 0; k < 4; k++) {
        var age = ((roll * 5 + k / 4) % 1), sz = 16 + age * 34;
        smoke += "<i class=\"fx-timeline_train-puff\" style=\"width:" + n(sz, 1) + "px;height:" + n(sz, 1) + "px;transform:translate(" + n((rtl ? 1 : -1) * age * 50, 1) + "px," + n(-age * 54, 1) + "px);opacity:" + n(0.55 * (1 - age) * (1 - roll)) + "\"></i>";
      }
    }
    var loco = "<div class=\"fx-timeline_train-loco fx-timeline_train-" + (rtl ? "r" : "l") + "\" style=\"left:" + (rtl ? 0 : L - LOCO) + "px;transform:scale(" + ls + ")\">" +
      "<i class=\"fx-timeline_train-cab\"></i><i class=\"fx-timeline_train-boiler\"></i><i class=\"fx-timeline_train-dome\"></i><i class=\"fx-timeline_train-cow\"></i><i class=\"fx-timeline_train-stack\">" + smoke + "</i><i class=\"fx-timeline_train-lamp\"></i>" +
      "<i class=\"fx-timeline_train-wh fx-timeline_train-big-wh\" style=\"left:18px" + wst + "\"></i><i class=\"fx-timeline_train-wh\" style=\"right:20px" + wst + "\"></i></div>";
    var track = rest || ctx.light ? 1 : X.clamp(p * base / 0.5);
    var fade = !dup ? 0 : rest || ctx.light ? 1 : X.ease(X.clamp(p / (rollEnd * 0.6)));
    // (the board's copy fades to almost nothing, then leaves the frame: never two timelines, never a ghost of one)
    return { style: fade >= 1 ? "opacity:0.08;visibility:hidden" : fade > 0 ? "opacity:" + n(1 - 0.92 * fade) : "",
      html: "<div class=\"fx-timeline_train\" dir=\"ltr\" style=\"left:" + EDGE + "px;top:" + n(boxY, 1) + "px;width:" + (1280 - 2 * EDGE) + "px;height:" + n(boxH, 1) + "px\">" +
      "<div class=\"fx-timeline_train-track\" style=\"left:" + n(R.x - EDGE, 1) + "px;width:" + n(R.w, 1) + "px" + (track < 1 ? ";opacity:" + n(track) : "") + "\"></div>" +
      "<div class=\"fx-timeline_train-train\" style=\"left:" + (x0 - EDGE) + "px;width:" + L + "px;height:" + (cardH + 27) + "px;--ty:" + yfs + "px;--tn:" + nfs + "px;--tl:" + lines(true, nfs) + ";--tb:" + lines(false, nfs + 4) + (Math.abs(dist) > 0.05 ? ";transform:translateX(" + n(dist, 1) + "px)" : "") + "\">" + loco + html + "</div></div>" };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
