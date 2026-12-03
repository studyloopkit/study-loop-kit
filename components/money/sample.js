/* money — sample(item, rng) -> variant (contract §4). A generator: the lesson names the currency and the range; the
 * coins, notes, amounts and answers are made here. Deterministic for a given rng.
 *
 * The coins and notes come from the curriculum profile (curricula/<profile>.json "currency"), which `slk.py bundle`
 * puts in SLK.currencies by code: a country adds its money there, never here. They are drawn as plain shapes with
 * the value (a circle for a coin, a rectangle for a note), never as copies of real money.
 *
 * variant: {task: "count" | "make" ("mix" picks one per variant), code, symbol: {ar, fr, en}, bank, qs}
 *   bank = the pieces the currency has up to max [{v, kind: "coin" | "note"}], smallest first
 *   count: qs = [{pieces: [{v, kind}] (largest first), total}]   2-6 pieces, different totals ≤ max
 *   make:  qs = [{total, fewest: [{v, kind}]}]  an amount ≤ max that the bank can make; fewest = one way with the
 *          fewest pieces (the key); any set of pieces that adds up to total is right.
 * An unknown currency or a max below the smallest piece gives variant.problem.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.money = SLK.components.money || {};

  function known() { return SLK.currencies && typeof SLK.currencies === "object" ? SLK.currencies : {}; }

  C.currency = function (code) {
    var all = known(), c = String(code || "").trim().toUpperCase();
    return Object.prototype.hasOwnProperty.call(all, c) ? all[c] : null;
  };

  // the fewest pieces that make `total` from the bank (values may repeat), or null
  C.fewest = function (bank, total) {
    var cnt = [0], from = [-1], i, j;
    for (i = 1; i <= total; i++) {
      cnt.push(Infinity); from.push(-1);
      for (j = 0; j < bank.length; j++) {
        var prev = i - bank[j].v;
        if (prev >= 0 && cnt[prev] + 1 < cnt[i]) { cnt[i] = cnt[prev] + 1; from[i] = j; }
      }
    }
    if (!isFinite(cnt[total])) return null;
    var out = [];
    for (i = total; i > 0; i -= bank[from[i]].v) out.push(bank[from[i]]);
    return out.sort(function (a, b) { return b.v - a.v || (a.kind === "note" ? -1 : 1); });
  };

  C.sample = function (item, rng) {
    var v = {};
    Object.keys(item).forEach(function (k) { v[k] = item[k]; });
    var cur = C.currency(item.currency);
    var max = Math.max(1, Math.floor(item.max) || 500), n = Math.max(1, Math.min(6, Math.floor(item.n) || 3));
    var task = item.task === "count" || item.task === "make" ? item.task : (rng.int(2) ? "make" : "count");
    v.task = task; v.qs = []; v.bank = [];
    v.response = task === "make" ? "action" : "produced"; // as play reports it; the sheet record keeps it
    if (!cur) {
      var codes = Object.keys(known());
      v.problem = "the currency " + JSON.stringify(String(item.currency || "")) + " is not in a curriculum profile; use its code" +
        (codes.length ? " (" + codes.join(", ") + ")" : "");
      return v;
    }
    v.code = cur.code;
    v.symbol = cur.symbol || {};
    (cur.coins || []).forEach(function (x) { if (x > 0 && x <= max) v.bank.push({ v: x, kind: "coin" }); });
    if (item.notes !== false) (cur.notes || []).forEach(function (x) { if (x > 0 && x <= max) v.bank.push({ v: x, kind: "note" }); });
    v.bank.sort(function (a, b) { return a.v - b.v || (a.kind === "coin" ? -1 : 1); });
    if (!v.bank.length) { v.problem = "\"max\" " + max + " is below the smallest coin: raise it"; return v; }
    var seen = Object.create(null), tries = 0;
    while (v.qs.length < n && tries++ < 400) {
      var k = 2 + rng.int(task === "count" ? 5 : 3), pieces = [], total = 0;
      for (var i = 0; i < k; i++) {
        var fit = v.bank.filter(function (p) { return total + p.v <= max; });
        if (!fit.length) break;
        var p = rng.pick(fit);
        pieces.push(p);
        total += p.v;
      }
      if (pieces.length < 2 || seen[total]) continue;
      seen[total] = true;
      pieces.sort(function (a, b) { return b.v - a.v || (a.kind === "note" ? -1 : 1); });
      if (task === "count") v.qs.push({ pieces: pieces, total: total });
      else v.qs.push({ total: total, fewest: C.fewest(v.bank, total) });
    }
    if (!v.qs.length) v.problem = "no amount of two pieces or more fits under \"max\" " + max + ": raise it";
    return v;
  };

  C.sym = function (v, ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase(), s = v.symbol || {};
    return s[l] || s.en || v.code || "";
  };
  C.amount = function (x, v, ctx) { return x + " " + C.sym(v, ctx); };

  var TEXT = {
    ar: { prompt: "أَحْسُبُ النُّقود.", count: "أَحْسُبُ المَبْلَغ.", make: "أُكَوِّنُ المَبْلَغَ بِالقِطَعِ وَالأَوْراق.",
      makePaper: "أُحيطُ القِطَعَ وَالأَوْراقَ الَّتي تُكَوِّنُ كُلَّ مَبْلَغ، أَوْ أَكْتُبُها.", bank: "أَلْمِسُ قِطْعَةً لِأُضيفَها، وَأَلْمِسُها في الصُّنْدوقِ لِأُرْجِعَها.",
      tray: "ما وَضَعْتُ", empty: "لا شَيْءَ بَعْد", take: "أُرْجِعُ {x}", add: "أُضيفُ {x}", q: "المَبْلَغ {n}", wallet: "القِطَعُ وَالأَوْراق" },
    fr: { prompt: "Je compte la monnaie.", count: "Je calcule la somme.", make: "Je forme la somme avec les pièces et les billets.",
      makePaper: "J’entoure ou j’écris les pièces et billets qui forment chaque somme.", bank: "Je touche une pièce pour l’ajouter, et dans la boîte pour la reprendre.",
      tray: "Ce que j’ai mis", empty: "Rien encore", take: "Je reprends {x}", add: "J’ajoute {x}", q: "Somme {n}", wallet: "Pièces et billets" },
    en: { prompt: "I count money.", count: "I find the total.", make: "I make the amount with coins and notes.",
      makePaper: "I circle or write the coins and notes that make each amount.", bank: "I tap a coin to add it, and tap it in the box to take it back.",
      tray: "What I put in", empty: "Nothing yet", take: "I take back {x}", add: "I add {x}", q: "Amount {n}", wallet: "Coins and notes" }
  };
  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };

  // ---- pieces as SVG trees: plain shapes, a colour per value, the value (the symbol is in the aria-label and the line)
  var COIN = ["#d9a066", "#c9a227", "#cfd6dc", "#e3c565", "#b9c2c9", "#e9c46a"], NOTE = ["#e6d2b5", "#d9cdea", "#cfe1ee", "#d3e8cf", "#f0d6d6"];
  function el(tag, attrs, kids) { return { tag: tag, attrs: attrs || {}, kids: kids || [] }; }
  C.piece = function (p, v, ctx) {
    var K = SLK.kit, val = K.digits(String(p.v), ctx), sym = C.sym(v, ctx);
    var list = v.bank.filter(function (b) { return b.kind === p.kind; }).map(function (b) { return b.v; });
    var tier = Math.max(0, list.indexOf(p.v));
    if (p.kind === "note") {
      var fill = NOTE[tier % NOTE.length];
      return el("svg", { "class": "mo-piece mo-note", viewBox: "0 0 132 68", width: 132, height: 68, role: "img", "aria-label": val + " " + sym }, [
        el("rect", { x: 2, y: 2, width: 128, height: 64, rx: 8, fill: fill, stroke: "#5b5348", "stroke-width": 2 }),
        el("rect", { x: 9, y: 9, width: 114, height: 50, rx: 5, fill: "none", stroke: "#5b5348", "stroke-width": 1, "stroke-dasharray": "3 3" }),
        el("text", { x: 66, y: 45, "text-anchor": "middle", "font-size": 32, "font-weight": 700, fill: "#2b2620" }, [val])
      ]);
    }
    var r = 24 + Math.min(tier, 5) * 1.6, two = tier >= 4, c = COIN[tier % COIN.length];
    var kids = [el("circle", { cx: 34, cy: 34, r: r, fill: two ? "#cfd6dc" : c, stroke: "#5b5348", "stroke-width": 2 })];
    if (two) kids.push(el("circle", { cx: 34, cy: 34, r: r - 8, fill: c, stroke: "#5b5348", "stroke-width": 1 }));
    // the value only, as large as the coin allows; the symbol (too small to read inside a coin) is in the answer line
    kids.push(el("text", { x: 34, y: String(p.v).length > 2 ? 41 : 42, "text-anchor": "middle", "font-size": String(p.v).length > 2 ? 21 : 25, "font-weight": 700, fill: "#2b2620" }, [val]));
    return el("svg", { "class": "mo-piece mo-coin", viewBox: "0 0 68 68", width: 68, height: 68, role: "img", "aria-label": val + " " + sym }, kids);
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
