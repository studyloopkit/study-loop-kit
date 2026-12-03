/* clock — sample(item, rng) -> variant (contract §4). A generator: the lesson gives a level; the times and the answers
 * are made here. Deterministic for a given rng.
 *
 * variant: {task: "read" | "set" ("mix" picks one per variant), step (minutes between allowed times), qs}
 *   qs = [{h: 1-12, m}] n different times; m is 0 (hours), 0/30 (half), a quarter (quarter) or a multiple of 5 (five).
 *   set: each q also has start {h, m}, where the hands begin (12:00, or 6:00 when the time asked is 12:00).
 * Helpers for paper.js / play.js: C.text, C.timeText(h, m, ctx), C.face(h, m, ctx) -> SVG tree (no hands when h is
 * null), C.svgHtml, C.svgDom, C.same(h1, m1, h2, m2).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.clock = SLK.components.clock || {};

  C.STEP = { hours: 60, half: 30, quarter: 15, five: 5 };

  C.sample = function (item, rng) {
    var v = {};
    Object.keys(item).forEach(function (k) { v[k] = item[k]; });
    var step = C.STEP[item.level] || 60;
    var n = Math.max(1, Math.min(6, Math.floor(item.n) || 3));
    var task = item.task === "read" || item.task === "set" ? item.task : (rng.int(2) ? "set" : "read");
    v.task = task; v.step = step; v.qs = [];
    v.response = task === "set" ? "action" : "produced"; // as play reports it; the sheet record keeps it
    var seen = Object.create(null), per = 60 / step;
    while (v.qs.length < n) {
      var h = 1 + rng.int(12), m = step === 60 ? 0 : step * rng.int(per);
      // at the half/quarter/five levels most times use the level's new minutes, not only o'clock
      if (step < 60 && m === 0 && rng.int(3)) continue;
      if (seen[h + ":" + m]) continue;
      seen[h + ":" + m] = true;
      var q = { h: h, m: m };
      if (task === "set") q.start = h === 12 && m === 0 ? { h: 6, m: 0 } : { h: 12, m: 0 };
      v.qs.push(q);
    }
    return v;
  };

  C.same = function (h1, m1, h2, m2) { return ((h1 % 12) === (h2 % 12)) && m1 === m2; };

  var TEXT = {
    ar: { prompt: "أَقْرَأُ السّاعَة.", read: "أَكْتُبُ السّاعَةَ الَّتي تُشيرُ إِلَيْها العَقارِب.",
      set: "أُحَرِّكُ العَقْرَبَيْنِ لِأُشيرَ إِلى السّاعَة:", setPaper: "أَرْسُمُ العَقْرَبَيْن:",
      h: "سا", m: "د", hours: "السّاعات", minutes: "الدَّقائِق", hourHand: "العَقْرَبُ الصَّغير", minHand: "العَقْرَبُ الكَبير",
      back: "أُرْجِعُهُ", fwd: "أُقَدِّمُهُ", clock: "السّاعَة {n}" },
    fr: { prompt: "Je lis l’heure.", read: "J’écris l’heure que montrent les aiguilles.",
      set: "Je place les aiguilles pour montrer :", setPaper: "Je dessine les aiguilles :",
      h: "h", m: "min", hours: "heures", minutes: "minutes", hourHand: "petite aiguille", minHand: "grande aiguille",
      back: "je recule", fwd: "j’avance", clock: "horloge {n}" },
    en: { prompt: "I tell the time.", read: "I write the time the hands show.",
      set: "I move the hands to show:", setPaper: "I draw the hands:",
      h: "h", m: "min", hours: "hours", minutes: "minutes", hourHand: "short hand", minHand: "long hand",
      back: "back", fwd: "forward", clock: "clock {n}" }
  };
  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };

  // "3 سا 30 د" · "3 h 30" · "3:30" (and "3 سا" · "3 h" · "3 o’clock" on the hour)
  C.timeText = function (h, m, ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase(), mm = (m < 10 ? "0" : "") + m;
    if (l === "ar") return h + " سا" + (m ? " " + m + " د" : "");
    if (l === "fr") return h + " h" + (m ? " " + mm : "");
    return m ? h + ":" + mm : h + " o’clock";
  };

  function el(tag, attrs, kids) { return { tag: tag, attrs: attrs || {}, kids: kids || [] }; }
  function hand(angle, len, width, color, cls) {
    var r = angle * Math.PI / 180, x = 100 + len * Math.sin(r), y = 100 - len * Math.cos(r);
    return el("line", { "class": cls, x1: 100, y1: 100, x2: Math.round(x * 10) / 10, y2: Math.round(y * 10) / 10,
      stroke: color, "stroke-width": width, "stroke-linecap": "round" });
  }
  var DIALS = {};
  function dial(ctx) { // the ring, ticks and numbers: the same for every clock of a lesson, built once
    var K = SLK.kit, d = ctx && ctx.digits === "eastern" ? "eastern" : "western";
    if (DIALS[d]) return DIALS[d];
    var kids = [el("circle", { cx: 100, cy: 100, r: 94, fill: "#fffdf8", stroke: "#2b2620", "stroke-width": 4 })];
    for (var i = 0; i < 60; i++) {
      var a = i * 6 * Math.PI / 180, big = i % 5 === 0, r1 = big ? 80 : 85;
      kids.push(el("line", { x1: Math.round((100 + r1 * Math.sin(a)) * 10) / 10, y1: Math.round((100 - r1 * Math.cos(a)) * 10) / 10,
        x2: Math.round((100 + 90 * Math.sin(a)) * 10) / 10, y2: Math.round((100 - 90 * Math.cos(a)) * 10) / 10,
        stroke: "#2b2620", "stroke-width": big ? 3 : 1.2 }));
    }
    // the numbers are drawn over the hands, with a light outline, so a hand never hides one
    var nums = [];
    for (var k = 1; k <= 12; k++) {
      var b = k * 30 * Math.PI / 180;
      nums.push(el("text", { x: Math.round((100 + 66 * Math.sin(b)) * 10) / 10, y: Math.round((100 - 66 * Math.cos(b) + 8) * 10) / 10,
        "text-anchor": "middle", "font-size": 22, "font-weight": 700, fill: "#2b2620", stroke: "#fffdf8", "stroke-width": 4,
        "paint-order": "stroke" }, [K.digits(String(k), ctx)]));
    }
    DIALS[d] = [el("g", { "class": "ck-dialface" }, kids), el("g", { "class": "ck-nums" }, nums)];
    DIALS[d][0].fixed = true;
    DIALS[d][1].fixed = true;
    return DIALS[d];
  }

  C.face = function (h, m, ctx) {
    var parts = dial(ctx), kids = [parts[0]];
    if (h !== null && h !== undefined) {
      kids.push(hand((h % 12) * 30 + m * 0.5, 46, 8, "#c2410c", "ck-hour"));
      kids.push(hand(m * 6, 72, 5, "#0b6e60", "ck-min"));
    }
    kids.push(parts[1]);
    kids.push(el("circle", { cx: 100, cy: 100, r: 6, fill: "#2b2620" }));
    return el("svg", { "class": "ck-face", viewBox: "0 0 200 200", width: 200, height: 200, role: "img" }, kids);
  };

  C.svgHtml = function html(n) {
    var K = SLK.kit;
    if (typeof n === "string") return K.esc(n);
    if (n.fixed && typeof n.html === "string") return n.html; // a part built once (the dial, the ruler) is printed once
    var a = Object.keys(n.attrs).map(function (k) { return " " + k + "=\"" + K.esc(String(n.attrs[k])) + "\""; }).join("");
    var out = "<" + n.tag + a + ">" + n.kids.map(html).join("") + "</" + n.tag + ">";
    if (n.fixed) n.html = out;
    return out;
  };
  C.svgDom = function dom(n, doc) {
    if (typeof n === "string") return doc.createTextNode(n);
    var e = doc.createElementNS("http://www.w3.org/2000/svg", n.tag);
    Object.keys(n.attrs).forEach(function (k) { e.setAttribute(k, String(n.attrs[k])); });
    n.kids.forEach(function (c) { e.appendChild(dom(c, doc)); });
    return e;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
