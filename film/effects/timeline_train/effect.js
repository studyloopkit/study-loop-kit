/* timeline_train — time as a train (film/README.md; contract: RTL timelines run right (oldest) to left (newest)).
 * The board rises and shrinks to make room; rails fade in; a locomotive pulls the cars in, travelling in the reading
 * direction (right to left in Arabic, left to right in French) and braking to a stop. The locomotive is "now": the
 * newest car is next to it, the oldest is the last car, on the start side. Then each car's card lights up in reading
 * order, oldest first; a year (1954) in a label is written large. Wheels turn with the distance. Labels:
 * params.labels, else the beat's sequence in order, else 1, 2, 3, 4 (a label that is only a year takes the event's
 * name from the beat's sequence). When the board holds that sequence it fades out while the train comes in. At p = 1
 * the train rests, every card lit.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};
  var YEAR = /(^|[^0-9])(1[0-9]{3}|20[0-9]{2})(?![0-9])/;

  SLK.filmfx.timeline_train = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, rtl = ctx.dir === "rtl";
    var fromParams = Array.isArray(P.labels) && P.labels.length > 0, fromBoard = !fromParams && !!(ctx.parts && ctx.parts.length);
    var labels = (fromParams ? P.labels : (fromBoard ? ctx.parts : ["1", "2", "3", "4"]))
      .map(function (s) { return String(s).replace(/\s+/g, " ").trim(); }).filter(Boolean).slice(0, 6);
    var N = labels.length;
    if (!N || p <= 0) return {};
    var LOCO = 168, GAP = 14, carW = Math.min(212, Math.floor((1280 - 100 - LOCO) / N) - GAP), L = LOCO + N * (carW + GAP);
    var x0 = rtl ? 50 : 1280 - 50 - L; // the train's left edge at rest
    var shrink = X.ease(X.clamp(p / 0.22)), roll = X.ease(X.clamp((p - 0.08) / 0.5));
    var dist = (1 - roll) * (1280 + 60 - (rtl ? x0 : 1280 - x0 - L) ) * (rtl ? 1 : -1); // where the train still has to come from
    // the board makes room; when it holds the same sequence the train now carries (a beat's sequence item), it fades
    // out, so the frame never shows two timelines (the small one unreadable on a phone)
    var fade = ctx.parts && ctx.parts.length ? X.ease(X.clamp((p - 0.1) / 0.35)) : 0;
    var board = "transform-origin:50% 0;transform:scale(" + (p >= 1 ? ".72" : n(1 - 0.28 * shrink, 4)) + ")" + (fade > 0 ? ";opacity:" + n(1 - 0.92 * fade) : "");
    var track = X.clamp(p / 0.15), wheel = n((-dist / 17) * (180 / Math.PI) * (rtl ? -1 : 1) % 360, 1);
    var cars = "", lit0 = 0.6, step = 0.34 / N;
    // slots from the locomotive outwards: in Arabic the locomotive is on the left and the oldest car on the far right
    for (var s = 0; s < N; s++) {
      var li = N - 1 - s; // the label index (0 = oldest) in this slot: the newest next to the locomotive
      var left = rtl ? LOCO + GAP + s * (carW + GAP) : L - LOCO - GAP - (s + 1) * (carW + GAP) + GAP;
      var lab = labels[li], m = YEAR.exec(lab), year = m ? m[2] : "";
      // the year is written large: the label keeps the rest ("Révolution française 1789" -> 1789 + "Révolution française")
      var rest = year ? lab.replace(year, " ").replace(/[\s:،,–-]+$/, "").replace(/^[\s:،,–-]+/, "").replace(/\s+/g, " ").trim() : lab;
      // a label that is only a year: the event's name comes from the beat's own sequence (never the year twice)
      if (!rest && fromParams && ctx.parts && ctx.parts.length === N) {
        var pm = YEAR.exec(ctx.parts[li]), pr = String(ctx.parts[li]).replace(/\s+/g, " ").trim();
        rest = pm ? pr.replace(pm[2], " ").replace(/[\s:،,–-]+$/, "").replace(/^[\s:،,–-]+/, "").replace(/\s+/g, " ").trim() : pr;
      }
      if (!rest && !year) rest = lab;
      // a day and its month never part (1 نوفَمْبَر), and the label reads in the lesson's direction
      var restHtml = X.esc(rest).replace(/(^|\s)([0-9]{1,2})\s+([^\s0-9]+)/g, "$1<span class=\"fx-timeline_train-nw\">$2 $3</span>");
      var lit = X.ease(X.clamp((p - lit0 - li * step) / 0.1));
      var card = "<div class=\"fx-timeline_train-card" + (lit >= 1 ? " fx-timeline_train-lit" : "") + "\"" + (lit < 1 ? " style=\"opacity:" + n(0.25 + 0.75 * lit) + ";transform:translateY(" + n(10 * (1 - lit), 2) + "px)\"" : "") + ">" +
        (year ? "<b>" + X.esc(year) + "</b>" : "") + (rest ? "<span" + (year ? "" : " class=\"fx-timeline_train-big\"") + " dir=\"" + X.esc(ctx.dir) + "\">" + restHtml + "</span>" : "") + "</div>";
      cars += "<div class=\"fx-timeline_train-car\" style=\"left:" + left + "px;width:" + carW + "px\">" + card +
        "<i class=\"fx-timeline_train-wh\" style=\"left:22px;transform:rotate(" + wheel + "deg)\"></i><i class=\"fx-timeline_train-wh\" style=\"right:22px;transform:rotate(" + wheel + "deg)\"></i>" +
        "<i class=\"fx-timeline_train-link fx-timeline_train-" + (rtl ? "r" : "l") + "\"></i></div>";
    }
    var locoLeft = rtl ? 0 : L - LOCO;
    var smoke = "";
    if (roll < 1) {
      for (var k = 0; k < 4; k++) {
        var age = ((roll * 5 + k / 4) % 1), sz = 16 + age * 34;
        smoke += "<i class=\"fx-timeline_train-puff\" style=\"width:" + n(sz, 1) + "px;height:" + n(sz, 1) + "px;transform:translate(" + n((rtl ? 1 : -1) * age * 60, 1) + "px," + n(-age * 70, 1) + "px);opacity:" + n(0.55 * (1 - age) * (1 - roll)) + "\"></i>";
      }
    }
    var loco = "<div class=\"fx-timeline_train-loco fx-timeline_train-" + (rtl ? "r" : "l") + "\" style=\"left:" + locoLeft + "px;width:" + LOCO + "px\">" +
      "<i class=\"fx-timeline_train-cab\"></i><i class=\"fx-timeline_train-boiler\"></i><i class=\"fx-timeline_train-dome\"></i><i class=\"fx-timeline_train-cow\"></i><i class=\"fx-timeline_train-stack\">" + smoke + "</i><i class=\"fx-timeline_train-lamp\"></i>" +
      "<i class=\"fx-timeline_train-wh fx-timeline_train-big-wh\" style=\"left:18px;transform:rotate(" + wheel + "deg)\"></i><i class=\"fx-timeline_train-wh\" style=\"right:20px;transform:rotate(" + wheel + "deg)\"></i></div>";
    var train = "<div class=\"fx-timeline_train-train\" style=\"left:" + x0 + "px;width:" + L + "px" + (Math.abs(dist) > 0.05 ? ";transform:translateX(" + n(dist, 1) + "px)" : "") + "\">" + loco + cars + "</div>";
    var html = "<div class=\"fx-timeline_train\" dir=\"ltr\">" +
      "<div class=\"fx-timeline_train-track\"" + (track < 1 ? " style=\"opacity:" + n(track) + "\"" : "") + "></div>" + train + "</div>";
    return { html: html, style: board };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
