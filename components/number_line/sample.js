/* number_line — sample(item, rng) -> variant (contract §4). A generator: the lesson gives min, max and step; the
 * numbers and the answers are made here. Deterministic for a given rng.
 *
 * variant: {task, min, max, step, m (intervals), labels: [tick indexes printed under the line], qs}
 *   read:    qs = [{k, x}]   arrows on n unlabelled ticks; the child writes x = min + k × step
 *   place:   qs = [{k, x}]   the child puts each x on its tick
 *   compare: qs = [{a, b, sign}]  two numbers of [min, max] (often close: same tens or hundreds), sign "<" "=" ">"
 *   add/sub: qs = [{from, op: "+" | "−", d, k, x}]  a jump of d from `from` (both on ticks) lands on x = from ± d, the
 *            book's way of adding on the line; the child puts x on its tick (on paper: writes it, may use the line)
 * "mix" picks read, place or compare for the whole variant (so one answer kind: written, placed or chosen).
 * The line always runs left to right, smallest on the left, as in the book (also on an Arabic page).
 * Settings that cannot make a line give variant.problem.
 * Helpers for paper.js / play.js: C.text, C.line(v, marks, ctx) -> SVG tree, C.svgHtml, C.svgDom, C.X(v, k).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.number_line = SLK.components.number_line || {};

  C.TASKS = ["read", "place", "compare"]; // what "mix" draws from; "add" and "sub" are asked by name
  C.RESPONSE = { read: "produced", place: "action", compare: "selected", add: "action", sub: "action" };

  function labelsOf(m) {
    var lab = m <= 5 ? m : m % 5 === 0 ? 5 : m % 4 === 0 ? 4 : m % 3 === 0 ? 3 : m % 2 === 0 ? m / 2 : m;
    var out = [];
    for (var k = 0; k <= m; k += lab) out.push(k);
    if (out[out.length - 1] !== m) out.push(m);
    return out;
  }

  C.sample = function (item, rng) {
    var v = {};
    Object.keys(item).forEach(function (k) { v[k] = item[k]; });
    var min = Math.floor(item.min || 0), max = Math.floor(item.max), step = Math.max(1, Math.floor(item.step || 1));
    var n = Math.max(1, Math.min(6, Math.floor(item.n) || 3));
    var task = C.TASKS.indexOf(item.task) >= 0 || item.task === "add" || item.task === "sub" ? item.task : C.TASKS[rng.int(3)];
    v.task = task; v.min = min; v.max = max; v.step = step; v.qs = [];
    v.response = C.RESPONSE[task]; // as play reports it: the sheet record keeps it (choosing < = > is "selected")
    if (!(max > min)) { v.problem = "\"max\" must be larger than \"min\""; return v; }
    if ((max - min) % step) { v.problem = "(max − min) ÷ step must be a whole number: " + (max - min) + " ÷ " + step + " is not"; return v; }
    var m = (max - min) / step;
    if (m < 4 || m > 20) { v.problem = "the line has " + m + " steps; it needs 4 to 20: change step, min or max"; return v; }
    v.m = m;
    v.labels = labelsOf(m);
    var k, i;
    if (task === "compare") {
      var seen = Object.create(null), tries = 0;
      while (v.qs.length < n && tries++ < 500) {
        var a = min + rng.int(max - min + 1), b, r = rng.int(8);
        if (r === 0) b = a;                                                       // sometimes equal
        else if (r < 4) b = Math.max(min, Math.min(max, a + (rng.int(2) ? 1 : -1) * (1 + rng.int(Math.max(1, step)))));  // close
        else b = min + rng.int(max - min + 1);
        if (seen[a + "," + b]) continue;
        seen[a + "," + b] = true;
        v.qs.push({ a: a, b: b, sign: a < b ? "<" : a > b ? ">" : "=" });
      }
      return v;
    }
    var free = [];
    for (k = 0; k <= m; k++) if (v.labels.indexOf(k) < 0) free.push(k);
    if (task === "add" || task === "sub") {
      // a jump of j ticks from a start tick; it lands on an unlabelled tick when it can
      var used = Object.create(null), t2 = 0, sign = task === "add" ? 1 : -1;
      while (v.qs.length < n && t2++ < 500) {
        var land = t2 < 300 && free.length ? rng.pick(free) : rng.int(m + 1);
        var room = sign > 0 ? land : m - land;
        if (room < 1) continue;
        var j = 1 + rng.int(room), from = land - sign * j;
        if (used[from + "," + j]) continue;
        used[from + "," + j] = true;
        v.qs.push({ k: land, x: min + land * step, from: min + from * step, d: j * step, op: sign > 0 ? "+" : "−" });
      }
      return v;
    }
    var pick = rng.sample(free, Math.min(n, free.length));
    if (task === "read") pick.sort(function (x, y) { return x - y; }); // arrows numbered left to right
    for (i = 0; i < pick.length; i++) v.qs.push({ k: pick[i], x: min + pick[i] * step });
    return v;
  };

  C.X = function (v, k) { return 30 + k * (540 / v.m); }; // tick k on the 600-wide drawing

  var TEXT = {
    ar: { prompt: "أَسْتَعْمِلُ الشَّريطَ العَدَدِيّ.", read: "أَكْتُبُ العَدَدَ الَّذي يُشيرُ إِلَيْهِ كُلُّ سَهْم.",
      place: "أَضَعُ كُلَّ عَدَدٍ في مَكانِهِ عَلى الشَّريط.", placePaper: "أَرْسُمُ سَهْمًا نَحْوَ مَكانِ كُلِّ عَدَد:",
      compare: "أُقارِنُ: أَضَعُ < أَوْ = أَوْ >.", add: "أَقْفِزُ عَلى الشَّريط: أَيْنَ أَصِل؟", sub: "أَقْفِزُ إِلى الوَراء: أَيْنَ أَصِل؟",
      jumpPaper: "أَحْسُبُ، وَأَسْتَعينُ بِالشَّريطِ العَدَدِيّ.", how: "أَلْمِسُ عَدَدًا، ثُمَّ أَلْمِسُ مَكانَهُ عَلى الشَّريط.",
      left: "أُحَرِّكُهُ إِلى اليَسار", right: "أُحَرِّكُهُ إِلى اليَمين", arrow: "السَّهْم {n}", less: "أَصْغَرُ مِنْ", more: "أَكْبَرُ مِنْ", same: "يُساوي" },
    fr: { prompt: "J’utilise la droite graduée.", read: "J’écris le nombre montré par chaque flèche.",
      place: "Je place chaque nombre sur la droite.", placePaper: "Je trace une flèche vers la place de chaque nombre :",
      compare: "Je compare : j’écris <, = ou >.", add: "Je saute sur la droite : où j’arrive ?", sub: "Je saute en arrière : où j’arrive ?",
      jumpPaper: "Je calcule ; je peux m’aider de la droite graduée.", how: "Je touche un nombre, puis sa place sur la droite.",
      left: "Je le déplace à gauche", right: "Je le déplace à droite", arrow: "flèche {n}", less: "plus petit que", more: "plus grand que", same: "égal à" },
    en: { prompt: "I use the number line.", read: "I write the number each arrow shows.",
      place: "I put each number in its place on the line.", placePaper: "I draw an arrow to the place of each number:",
      compare: "I compare: I write <, = or >.", add: "I jump along the line: where do I land?", sub: "I jump back: where do I land?",
      jumpPaper: "I work it out; I can use the number line.", how: "I tap a number, then its place on the line.",
      left: "I move it left", right: "I move it right", arrow: "arrow {n}", less: "less than", more: "more than", same: "equal to" }
  };
  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };

  function el(tag, attrs, kids) { return { tag: tag, attrs: attrs || {}, kids: kids || [] }; }
  C.el = el;

  // The line as an SVG tree. marks = [{k, text, cls}]: an arrow above tick k with a short text (a number) on top.
  C.line = function (v, marks, ctx) {
    var K = SLK.kit, kids = [], k;
    kids.push(el("line", { x1: 14, y1: 74, x2: 590, y2: 74, stroke: "#2b2620", "stroke-width": 3 }));
    kids.push(el("path", { d: "M588 65 L603 74 L588 83 Z", fill: "#2b2620" }));
    for (k = 0; k <= v.m; k++) {
      var x = C.X(v, k), big = v.labels.indexOf(k) >= 0;
      kids.push(el("line", { x1: x, y1: big ? 60 : 65, x2: x, y2: big ? 88 : 83, stroke: "#2b2620", "stroke-width": big ? 3.5 : 2.5 }));
      if (big) kids.push(el("text", { x: x, y: 120, "text-anchor": "middle", "font-size": 29, "font-weight": 700, fill: "#2b2620" },
        [K.digits(String(v.min + k * v.step), ctx)]));
    }
    // a label too close to the one on its left goes up a row, so two numbers never print over each other
    var lastX = [-1e9, -1e9];
    (marks || []).slice().sort(function (a, b) { return a.k - b.k; }).forEach(function (mk) {
      var x = C.X(v, mk.k), t = mk.text === "" ? "" : K.digits(String(mk.text), ctx), half = t.length * 8 + 4;
      var row = x - half < lastX[0] ? (x - half < lastX[1] ? 0 : 1) : 0;
      if (t) lastX[row] = x + half;
      var g = [el("path", { d: "M" + x + " 60 L" + (x - 9) + " 46 L" + (x - 3) + " 46 L" + (x - 3) + " " + (row ? 8 : 36) + " L" + (x + 3) + " " + (row ? 8 : 36) + " L" + (x + 3) + " 46 L" + (x + 9) + " 46 Z" })];
      if (t) g.push(el("text", { x: x, y: row ? 2 : 30, "text-anchor": "middle", "font-size": 27, "font-weight": 700 }, [t]));
      kids.push(el("g", { "class": "nl-mark " + (mk.cls || "") }, g));
    });
    return el("svg", { "class": "nl-svg", viewBox: "0 -26 606 156", width: 606, height: 156, role: "img" }, kids);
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
