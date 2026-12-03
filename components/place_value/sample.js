/* place_value — sample(item, rng) -> variant (contract §4). A generator: the lesson gives a range, the numbers and
 * the answers are made here. Deterministic for a given rng.
 *
 * variant.places = how many columns the table has (the digits of max: 1-5, at least 2); variant.qs = n questions
 * {x, task, digits: [units, tens, hundreds, thousands…]} with different numbers in [min, max].
 *   table:  x is shown, the child writes each digit in its column;
 *   blocks: hundred flats, ten rods and unit cubes are drawn (x ≤ 999), the child counts them into the table;
 *   number: "4 units, 2 tens and 3 hundreds" (units first, as the book teaches), the child writes x.
 * "mix" gives each question its own task (blocks only for x ≤ 999). Impossible settings give variant.problem.
 * Helpers for paper.js / play.js of this folder: C.text, C.place(i, ctx), C.words(q, ctx), C.blocks(x) (an SVG tree),
 * C.svgHtml(tree) and C.svgDom(tree, doc).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.place_value = SLK.components.place_value || {};

  C.TASKS = ["table", "blocks", "number"];

  C.sample = function (item, rng) {
    var v = {};
    Object.keys(item).forEach(function (k) { v[k] = item[k]; });
    var min = Math.max(0, Math.floor(item.min || 0)), max = Math.min(99999, Math.floor(item.max || 999));
    var n = Math.max(1, Math.min(8, Math.floor(item.n) || 3));
    var task = C.TASKS.indexOf(item.task) >= 0 ? item.task : "mix";
    v.places = Math.max(2, String(max).length);
    v.qs = [];
    if (max < min) { v.problem = "\"max\" must be at least \"min\""; return v; }
    if (task === "blocks" && min > 999) { v.problem = "blocks are drawn for numbers up to 999: lower \"min\" or use task \"table\""; return v; }
    var hi = task === "blocks" ? Math.min(max, 999) : max;
    var pool = hi - min + 1;
    if (pool < n) { v.problem = "the range " + min + "-" + hi + " has fewer than " + n + " numbers: widen it or lower \"n\""; return v; }
    var seen = Object.create(null);
    while (v.qs.length < n) {
      var x = min + rng.int(pool);
      if (seen[x]) continue;
      seen[x] = true;
      var tk = task;
      if (task === "mix") tk = x <= 999 ? C.TASKS[rng.int(3)] : (rng.int(2) ? "table" : "number");
      var d = [], y = x;
      for (var i = 0; i < v.places; i++) { d.push(y % 10); y = Math.floor(y / 10); }
      v.qs.push({ x: x, task: tk, digits: d });
    }
    return v;
  };

  // ---- words (shared by paper.js and play.js)
  var TEXT = {
    ar: { table: "أَكْتُبُ كُلَّ رَقْمٍ في خانَتِهِ.", blocks: "أَعُدُّ وَأَكْتُبُ في الجَدْوَل.", number: "أَكْتُبُ العَدَد.",
      prompt: "أُفَكِّكُ الأَعْداد.", how: "أَبْدَأُ بِالوَحَدات، ثُمَّ العَشَرات، ثُمَّ المِئات.", erase: "أَمْحو",
      places: ["الوَحَدات", "العَشَرات", "المِئات", "الآلاف", "عَشَراتُ الآلاف"], one: ["وَحْدَة", "عَشَرَة", "مِئَة", "أَلْف", "عَشَرَةُ آلاف"],
      many: ["وَحَدات", "عَشَرات", "مِئات", "آلاف", "عَشَراتُ آلاف"], and: " وَ", comma: " وَ", q: "العَدَد {n}" },
    fr: { table: "J’écris chaque chiffre dans sa colonne.", blocks: "Je compte et j’écris dans le tableau.", number: "J’écris le nombre.",
      prompt: "Je décompose les nombres.", how: "Je commence par les unités, puis les dizaines, puis les centaines.", erase: "J’efface",
      places: ["unités", "dizaines", "centaines", "milliers", "dizaines de mille"], one: ["unité", "dizaine", "centaine", "millier", "dizaine de mille"],
      many: ["unités", "dizaines", "centaines", "milliers", "dizaines de mille"], and: " et", comma: ",", q: "Nombre {n}" },
    en: { table: "I write each digit in its column.", blocks: "I count and write in the table.", number: "I write the number.",
      prompt: "I break up the numbers.", how: "I start with the ones, then the tens, then the hundreds.", erase: "I erase",
      places: ["ones", "tens", "hundreds", "thousands", "ten thousands"], one: ["one", "ten", "hundred", "thousand", "ten thousand"],
      many: ["ones", "tens", "hundreds", "thousands", "ten thousands"], and: " and", comma: ",", q: "Number {n}" }
  };
  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };
  // units red, tens green, hundreds orange, thousands violet, ten thousands blue; each at least 4.5:1 on the cream page
  C.COLORS = ["#c0392b", "#176638", "#a04000", "#5b3fd6", "#1d4f91"];

  // "4 units, 2 tens and 3 hundreds": units first, every place of the number (a 0 is said too, as in the book)
  C.words = function (q, ctx) {
    var tx = C.text(ctx), len = String(q.x).length, parts = [];
    for (var i = 0; i < len; i++) parts.push(q.digits[i] + " " + (q.digits[i] === 1 ? tx.one[i] : tx.many[i]));
    if (parts.length === 1) return parts[0];
    return parts.slice(0, -1).join(tx.comma + " ") + tx.and + " " + parts[parts.length - 1];
  };

  // ---- blocks as an SVG tree {tag, attrs, kids}; drawn left to right as the digits are written (hundreds first)
  function el(tag, attrs, kids) { return { tag: tag, attrs: attrs || {}, kids: kids || [] }; }
  C.blocks = function (x) {
    var h = Math.floor(x / 100) % 10, t = Math.floor(x / 10) % 10, u = x % 10, U = 7, kids = [], X = 0;
    // as tall as the drawing: rows of three flats stacked up, or one rod, or rows of three cubes
    var H = Math.max(Math.ceil(h / 3) * (10 * U + 6) - 6, t ? 10 * U : 0, Math.ceil(u / 3) * (U + 5) - 5, U);
    var col = C.COLORS;
    function flat(x0, y0) {
      var g = [el("rect", { x: x0, y: y0, width: 10 * U, height: 10 * U, fill: "#fbe3cf", stroke: col[2], "stroke-width": 1.5 })];
      for (var i = 1; i < 10; i++) {
        g.push(el("line", { x1: x0 + i * U, y1: y0, x2: x0 + i * U, y2: y0 + 10 * U, stroke: col[2], "stroke-width": 0.5 }));
        g.push(el("line", { x1: x0, y1: y0 + i * U, x2: x0 + 10 * U, y2: y0 + i * U, stroke: col[2], "stroke-width": 0.5 }));
      }
      return el("g", { "class": "pv-h" }, g);
    }
    function rod(x0, y0) {
      var g = [el("rect", { x: x0, y: y0, width: U, height: 10 * U, fill: "#d5efdc", stroke: col[1], "stroke-width": 1.5 })];
      for (var i = 1; i < 10; i++) g.push(el("line", { x1: x0, y1: y0 + i * U, x2: x0 + U, y2: y0 + i * U, stroke: col[1], "stroke-width": 0.5 }));
      return el("g", { "class": "pv-t" }, g);
    }
    function cube(x0, y0) { return el("rect", { "class": "pv-u", x: x0, y: y0, width: U, height: U, fill: "#f6d5d1", stroke: col[0], "stroke-width": 1.5 }); }
    var i;
    for (i = 0; i < h; i++) kids.push(flat(X + (i % 3) * (10 * U + 6), H - (Math.floor(i / 3) + 1) * (10 * U + 6) + 6));
    if (h) X += Math.min(h, 3) * (10 * U + 6) + 10;
    for (i = 0; i < t; i++) kids.push(rod(X + i * (U + 5), H - 10 * U));
    if (t) X += t * (U + 5) + 10;
    for (i = 0; i < u; i++) kids.push(cube(X + (i % 3) * (U + 5), H - (Math.floor(i / 3) + 1) * (U + 5) + 5));
    if (u) X += Math.min(u, 3) * (U + 5);
    var w = Math.max(X, 10);
    return el("svg", { "class": "pv-blocks", viewBox: "-2 -2 " + (w + 4) + " " + (H + 4), width: w + 4, height: H + 4,
      role: "img", "aria-label": h + " · " + t + " · " + u }, kids);
  };

  C.svgHtml = function html(n) {
    var K = SLK.kit;
    if (typeof n === "string") return K.esc(n);
    var a = Object.keys(n.attrs).map(function (k) { return " " + k + "=\"" + K.esc(String(n.attrs[k])) + "\""; }).join("");
    return "<" + n.tag + a + ">" + n.kids.map(html).join("") + "</" + n.tag + ">";
  };
  C.svgDom = function dom(n, doc) {
    if (typeof n === "string") return doc.createTextNode(n);
    var e = doc.createElementNS("http://www.w3.org/2000/svg", n.tag);
    Object.keys(n.attrs).forEach(function (k) { e.setAttribute(k, String(n.attrs[k])); });
    n.kids.forEach(function (c) { e.appendChild(dom(c, doc)); });
    return e;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
