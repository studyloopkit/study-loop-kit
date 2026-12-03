/* measure — sample(item, rng) -> variant (contract §4). A generator: the lesson gives the quantity, the task and the
 * level; the values and the answers are made here. Deterministic for a given rng.
 *
 * variant.qs = n different questions {task, qty, given: [[number, unit]…], ask: [unit…], answer: [number…], pic?}
 *   read     length: a pencil on a 10 cm ruler (pic {kind: "ruler", mm}); level 1 whole cm, level 2 cm and mm
 *            mass:   a dial scale 0-1000 g (pic {kind: "scale", g}); level 1 hundreds of g, level 2 fifties
 *            capacity: a jug 0-100 cL (pic {kind: "jug", cl}); level 1 tens of cL, level 2 fives
 *   convert  level 1: one unit to another (3 m = … cm, 400 cm = … m, 5 cm = … mm, 2 kg = … g, 3 L = … cL)
 *            level 2: two units to one, or one to two (3 m 25 cm = … cm, 245 cm = … m … cm, 2 kg 350 g = … g)
 * Units are codes ("m", "cm", "mm", "kg", "g", "L", "cL"); C.unit(code, ctx) gives the written symbol (م، سم…).
 * Helpers for paper.js / play.js: C.text, C.unit, C.pic(pic, ctx) -> SVG tree, C.svgHtml, C.svgDom.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.measure = SLK.components.measure || {};

  var QTY = ["length", "mass", "capacity"];

  function read(qty, level, rng) {
    var x;
    if (qty === "length") {
      if (level === 1) { x = 2 + rng.int(9); return { pic: { kind: "ruler", mm: x * 10 }, ask: ["cm"], answer: [x] }; }
      do { x = 11 + rng.int(89); } while (x % 10 === 0);
      return { pic: { kind: "ruler", mm: x }, ask: ["cm", "mm"], answer: [Math.floor(x / 10), x % 10] };
    }
    if (qty === "mass") {
      x = level === 1 ? 100 * (1 + rng.int(9)) : 50 + 100 * rng.int(10);
      return { pic: { kind: "scale", g: x }, ask: ["g"], answer: [x] };
    }
    x = level === 1 ? 10 * (1 + rng.int(9)) : 5 + 10 * rng.int(10);
    return { pic: { kind: "jug", cl: x }, ask: ["cL"], answer: [x] };
  }

  // [big unit, small unit, how many small in one big, the largest number of big units drawn]
  var PAIRS = { length: [["m", "cm", 100, 9], ["cm", "mm", 10, 20]], mass: [["kg", "g", 1000, 9]], capacity: [["L", "cL", 100, 9]] };

  function convert(qty, level, rng) {
    var pr = rng.pick(PAIRS[qty]), big = pr[0], small = pr[1], f = pr[2], top = pr[3];
    var a = 1 + rng.int(top), down = rng.int(2) === 0;
    if (level === 1) {
      if (down) return { given: [[a, big]], ask: [small], answer: [a * f] };
      return { given: [[a * f, small]], ask: [big], answer: [a] };
    }
    var step = f === 1000 ? 50 : f === 100 ? 5 : 1;
    var b = step * (1 + rng.int(Math.floor((f - 1) / step)));
    if (a > 9) a = 1 + rng.int(9);
    if (down) return { given: [[a, big], [b, small]], ask: [small], answer: [a * f + b] };
    return { given: [[a * f + b, small]], ask: [big, small], answer: [a, b] };
  }

  C.sample = function (item, rng) {
    var v = {};
    Object.keys(item).forEach(function (k) { v[k] = item[k]; });
    var level = item.level === 2 ? 2 : 1, n = Math.max(1, Math.min(6, Math.floor(item.n) || 3));
    v.qs = [];
    var seen = Object.create(null), tries = 0;
    while (v.qs.length < n && tries++ < 300) {
      var qty = QTY.indexOf(item.quantity) >= 0 ? item.quantity : QTY[rng.int(3)];
      var task = item.task === "read" || item.task === "convert" ? item.task : (rng.int(2) ? "convert" : "read");
      var q = task === "read" ? read(qty, level, rng) : convert(qty, level, rng);
      q.task = task; q.qty = qty;
      // a conversion and its reverse (16 cm = … mm, 160 mm = … cm) are the same question: one of them only
      var key = q.pic ? JSON.stringify(q.pic) : JSON.stringify(q.given.concat(q.ask.map(function (u, j) { return [q.answer[j], u]; }))
        .map(function (x) { return x.join(" "); }).sort());
      if (seen[key]) continue;
      seen[key] = true;
      v.qs.push(q);
    }
    return v;
  };

  var UNITS = {
    // the Algerian book writes the units in Latin letters on Arabic pages too (km, m, cm; kg, g; l, cl), as the
    // exam does; the spoken words (voice) keep the Arabic names
    ar: { m: "m", cm: "cm", mm: "mm", kg: "kg", g: "g", L: "l", cL: "cl" },
    fr: { m: "m", cm: "cm", mm: "mm", kg: "kg", g: "g", L: "L", cL: "cL" },
    en: { m: "m", cm: "cm", mm: "mm", kg: "kg", g: "g", L: "L", cL: "cL" }
  };
  C.unit = function (u, ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return (UNITS[l] || UNITS.en)[u] || u;
  };
  C.given = function (q, ctx) { return q.given.map(function (g) { return g[0] + " " + C.unit(g[1], ctx); }).join(" "); };

  var TEXT = {
    ar: { prompt: "أَقيسُ وَأُحَوِّلُ الوَحَدات.", promptRead: "أَقْرَأُ القِياسات.", promptConvert: "أُحَوِّلُ الوَحَدات.", read: { length: "أَقيسُ طولَ القَلَم.", mass: "أَقْرَأُ الكُتْلَة.", capacity: "أَقْرَأُ السَّعَة." },
      convert: "أُحَوِّل.", value: "الجَواب" },
    fr: { prompt: "Je mesure et je convertis.", promptRead: "Je lis les mesures.", promptConvert: "Je convertis les unités.", read: { length: "Je mesure le crayon.", mass: "Je lis la masse.", capacity: "Je lis la contenance." },
      convert: "Je convertis.", value: "réponse" },
    en: { prompt: "I measure and convert.", promptRead: "I read the measures.", promptConvert: "I convert the units.", read: { length: "I measure the pencil.", mass: "I read the mass.", capacity: "I read how much it holds." },
      convert: "I convert.", value: "answer" }
  };
  // the instruction: the item's own, else one that says what the questions ask (read only, convert only, or both)
  C.prompt = function (v, ctx) {
    if (v.prompt) return v.prompt;
    var tx = C.text(ctx), ks = {};
    (v.qs || []).forEach(function (q) { ks[q.task] = true; });
    return ks.read && !ks.convert ? tx.promptRead : ks.convert && !ks.read ? tx.promptConvert : tx.prompt;
  };

  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };

  // ---- pictures as SVG trees (numbers only), always left to right
  function el(tag, attrs, kids) { return { tag: tag, attrs: attrs || {}, kids: kids || [] }; }
  function r1(x) { return Math.round(x * 10) / 10; }

  // the fixed part of each picture (scale marks, numbers, unit) is built once per language and digit style
  var FIXED = {};
  function fixed(kind, ctx) {
    var K = SLK.kit, key = kind + "|" + String((ctx && ctx.lang) || "ar").slice(0, 2) + "|" + (ctx && ctx.digits === "eastern" ? "e" : "w");
    if (FIXED[key]) return FIXED[key];
    var kids = [], i;
    if (kind === "ruler") {
      kids.push(el("rect", { x: 6, y: 44, width: 628, height: 70, rx: 6, fill: "#fdf6df", stroke: "#5b5348", "stroke-width": 2 }));
      for (i = 0; i <= 100; i++) {
        var x = 20 + i * 6, len = i % 10 === 0 ? 24 : i % 5 === 0 ? 16 : 9;
        kids.push(el("line", { x1: x, y1: 44, x2: x, y2: 44 + len, stroke: "#2b2620", "stroke-width": i % 10 === 0 ? 2 : 1 }));
        if (i % 10 === 0) kids.push(el("text", { x: x, y: 96, "text-anchor": "middle", "font-size": 30, "font-weight": 700, fill: "#2b2620" }, [K.digits(String(i / 10), ctx)]));
      }
      kids.push(el("text", { x: 52, y: 110, "text-anchor": "middle", "font-size": 20, "font-weight": 700, fill: "#5b5348" }, [C.unit("cm", ctx)]));
    } else if (kind === "scale") {
      var cx = 120, cy = 124, R = 96;
      kids.push(el("rect", { x: 14, y: 196, width: 212, height: 26, rx: 8, fill: "#9aa5ad", stroke: "#4b555c", "stroke-width": 2 }));
      kids.push(el("circle", { cx: cx, cy: cy, r: R + 8, fill: "#e9edf0", stroke: "#4b555c", "stroke-width": 3 }));
      kids.push(el("circle", { cx: cx, cy: cy, r: R, fill: "#fff", stroke: "#4b555c", "stroke-width": 1.5 }));
      for (i = 0; i <= 20; i++) {
        var a = (-135 + i * 13.5) * Math.PI / 180, big = i % 2 === 0, rin = big ? R - 14 : R - 8;
        kids.push(el("line", { x1: r1(cx + rin * Math.sin(a)), y1: r1(cy - rin * Math.cos(a)), x2: r1(cx + R * Math.sin(a)), y2: r1(cy - R * Math.cos(a)),
          stroke: "#2b2620", "stroke-width": big ? 2.5 : 1.2 }));
        if (big) kids.push(el("text", { x: r1(cx + (R - 30) * Math.sin(a)), y: r1(cy - (R - 30) * Math.cos(a) + 5), "text-anchor": "middle",
          "font-size": i === 20 ? 15 : 16, "font-weight": 700, fill: "#2b2620" }, [K.digits(String(i * 50), ctx)]));
      }
      kids.push(el("text", { x: cx, y: cy + 40, "text-anchor": "middle", "font-size": 18, "font-weight": 700, fill: "#5b5348" }, [C.unit("g", ctx)]));
    } else {
      var top = 24, bot = 224, H = bot - top, left = 50, right = 150;
      kids.push(el("path", { d: "M" + left + " " + (top - 8) + " V" + bot + " H" + right + " V" + (top - 8) + " M" + right + " " + (top + 16) +
        " C" + (right + 34) + " " + (top + 16) + " " + (right + 34) + " " + (top + 80) + " " + right + " " + (top + 80), fill: "none", stroke: "#2b2620", "stroke-width": 3 }));
      for (i = 1; i <= 20; i++) {
        var y = bot - i * H / 20, big2 = i % 2 === 0;
        kids.push(el("line", { x1: left, y1: r1(y), x2: left + (big2 ? 22 : 12), y2: r1(y), stroke: "#2b2620", "stroke-width": big2 ? 2 : 1 }));
        if (big2) kids.push(el("text", { x: left - 6, y: r1(y + 5), "text-anchor": "end", "font-size": 18, "font-weight": 700, fill: "#2b2620" }, [K.digits(String(i * 5), ctx)]));
      }
      kids.push(el("text", { x: 100, y: 14, "text-anchor": "middle", "font-size": 18, "font-weight": 700, fill: "#5b5348" }, [C.unit("cL", ctx)]));
    }
    FIXED[key] = el("g", {}, kids);
    FIXED[key].fixed = true;
    return FIXED[key];
  }

  C.pic = function (p, ctx) {
    if (p.kind === "ruler") {
      var X0 = 20, end = X0 + p.mm * 6; // 6 units per mm, 0-10 cm
      return el("svg", { "class": "ms-pic ms-ruler", viewBox: "0 0 640 120", width: 640, height: 120, role: "img" }, [
        el("path", { d: "M" + X0 + " 14 H" + (end - 18) + " L" + end + " 25 L" + (end - 18) + " 36 H" + X0 + " Z", fill: "#f2c14e", stroke: "#7a5b12", "stroke-width": 2 }),
        el("path", { d: "M" + (end - 18) + " 14 L" + end + " 25 L" + (end - 18) + " 36 Z", fill: "#f3dcb2", stroke: "#7a5b12", "stroke-width": 2 }),
        el("path", { d: "M" + (end - 6) + " 21.5 L" + end + " 25 L" + (end - 6) + " 28.5 Z", fill: "#2b2620" }),
        fixed("ruler", ctx)]);
    }
    if (p.kind === "scale") {
      var na = (-135 + p.g * 0.27) * Math.PI / 180;
      return el("svg", { "class": "ms-pic ms-scale", viewBox: "0 0 240 226", width: 240, height: 226, role: "img" }, [fixed("scale", ctx),
        el("line", { x1: 120, y1: 124, x2: r1(120 + 90 * Math.sin(na)), y2: r1(124 - 90 * Math.cos(na)), stroke: "#c2410c", "stroke-width": 4, "stroke-linecap": "round" }),
        el("circle", { cx: 120, cy: 124, r: 7, fill: "#c2410c" })]);
    }
    var lvl = 224 - p.cl / 100 * 200;
    return el("svg", { "class": "ms-pic ms-jug", viewBox: "0 0 200 232", width: 200, height: 232, role: "img" }, [
      el("rect", { x: 50, y: r1(lvl), width: 100, height: r1(224 - lvl), fill: "#9fd3ec" }), fixed("jug", ctx)]);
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
