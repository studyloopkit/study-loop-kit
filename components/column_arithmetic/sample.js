/* column_arithmetic — sample(item, rng) -> variant (contract §4). A generator: the lesson gives only settings
 * ({op, digits, carry|borrow, remainder, n}); the numbers are drawn here and every answer is computed here, so a
 * model's arithmetic never reaches the child. Deterministic for a given rng (only rng.int is used).
 *
 * variant.qs = [{a, b, op, r, q?, rem?, carries: [per column, units first], width}], n of them, no two alike.
 *   add: a has `digits` digits, b as many or one fewer; r = a + b.
 *   sub: same sizes, b < a; r = a − b; "borrow" (or "carry") says whether a column must borrow.
 *   sub with method "compensation" (the Algerian Year-3 book's «الطَّرْحُ بِالإِضافَة», lesson 35): the same sums;
 *        comp = [per column, units first] 1 where 10 is added to the top digit, and the 1 added to the next digit of
 *        the bottom number goes in the boxes under it (q.method = "compensation").
 *   mul: a has `digits` digits, b is one digit 2-9 (by: 1), or two digits 12-99 (by: 2: a has 2-3 digits, the
 *        partial products p1 = a × units and p2 = a × tens are work rows, p2 written with its 0 in the units place);
 *        r = a × b; a carry counts only from a column that is not the leftmost (the leftmost product is written
 *        whole, as in the book); with by: 2, a carry in either partial product.
 *   div: a has `digits` digits, b is one digit 2-9, a = b × q + rem with q ≥ 2; rem > 0 only with remainder: true.
 * width = the answer cells drawn for r (add, mul: one more than the widest number, so the cells never tell whether
 * the last column carries; sub: the digits of a); div: q cells = digits of a, one rem cell when remainder.
 * Settings that cannot be met (borrow with one digit, a carry in 1-digit × 1-digit) give variant.problem.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.column_arithmetic = SLK.components.column_arithmetic || {};

  var TRIES = 4000;

  function num(rng, d, lead) { // a number of exactly d digits (d = 1 may give lead..9)
    var lo = d === 1 ? (lead || 0) : Math.pow(10, d - 1), hi = Math.pow(10, d) - 1;
    return lo + rng.int(hi - lo + 1);
  }
  function digitsOf(x) { var out = []; do { out.push(x % 10); x = Math.floor(x / 10); } while (x > 0); return out; } // units first

  // the carries of each column, units first: add/mul: what goes to the next column; sub: 1 where the column borrows
  C.carries = function (op, a, b) {
    var da = digitsOf(a), out = [], c = 0, i;
    if (op === "add") {
      var db = digitsOf(b), w = Math.max(da.length, db.length);
      for (i = 0; i < w; i++) { var s = (da[i] || 0) + (db[i] || 0) + c; c = s >= 10 ? 1 : 0; out.push(c); }
    } else if (op === "sub") {
      var dbs = digitsOf(b);
      for (i = 0; i < da.length; i++) { var t = da[i] - c - (dbs[i] || 0); c = t < 0 ? 1 : 0; out.push(c); }
    } else if (op === "mul") {
      for (i = 0; i < da.length; i++) { var p = da[i] * b + c; c = Math.floor(p / 10); out.push(i === da.length - 1 ? 0 : c); }
    }
    return out;
  };

  function hasCarry(op, a, b) {
    if (op === "mul" && b >= 10) return hasCarry("mul", a, b % 10) || hasCarry("mul", a, Math.floor(b / 10));
    return C.carries(op, a, b).some(function (x) { return x > 0; });
  }

  function want(item) {
    var w = item.op === "sub" && item.borrow !== undefined ? item.borrow : item.carry;
    return w === true || w === false ? w : "any";
  }

  function one(item, rng, need) {
    var op = item.op, d = item.digits, a, b, r;
    if (op === "div") {
      b = 2 + rng.int(8);
      var lo = Math.pow(10, d - 1), hi = Math.pow(10, d) - 1;
      var qlo = Math.max(2, Math.ceil(lo / b)), qhi = Math.floor((hi - (item.remainder ? b - 1 : 0)) / b);
      if (qhi < qlo) return null;
      var q = qlo + rng.int(qhi - qlo + 1), rem = item.remainder ? 1 + rng.int(b - 1) : 0;
      a = b * q + rem;
      if (a < lo || a > hi) return null;
      return { op: op, a: a, b: b, q: q, rem: rem, withRem: !!item.remainder, carries: [], width: d };
    }
    a = num(rng, d, 1);
    if (op === "mul") b = item.by === 2 ? 12 + rng.int(88) : 2 + rng.int(8);
    else b = num(rng, d > 1 && rng.int(2) ? d - 1 : d, 1);
    if (op === "mul" && b % 10 < 2 && b >= 10) return null; // × 10, × 11, × 20…: no real second row
    if (op === "sub" && b >= a) return null;
    if (need !== "any" && hasCarry(op, a, b) !== need) return null;
    r = op === "add" ? a + b : op === "sub" ? a - b : a * b;
    var out = { op: op, a: a, b: b, r: r, carries: C.carries(op, a, op === "mul" && b > 9 ? b % 10 : b), width: op === "sub" ? d : d + 1 };
    if (op === "sub" && item.method === "compensation") { out.method = "compensation"; out.comp = out.carries.slice(); }
    if (op === "mul" && b > 9) {
      out.width = d + 2;
      out.p1 = a * (b % 10);
      out.p2 = a * Math.floor(b / 10) * 10;
    }
    return out;
  }

  C.sample = function (item, rng) {
    var v = {};
    Object.keys(item).forEach(function (k) { v[k] = item[k]; });
    var op = ["add", "sub", "mul", "div"].indexOf(item.op) >= 0 ? item.op : "add";
    var d = Math.max(1, Math.min(4, Math.floor(item.digits) || 2));
    var n = Math.max(1, Math.min(12, Math.floor(item.n) || 4));
    var need = want(item);
    var it = { op: op, digits: d, remainder: item.remainder === true, by: item.by === 2 ? 2 : 1,
      method: item.method === "compensation" ? "compensation" : "borrow" };
    v.op = op; v.digits = d; v.n = n;
    v.qs = [];
    if (op === "sub" && need === true && d < 2) v.problem = "a subtraction with a borrow needs \"digits\": 2 or more";
    else if (op === "mul" && need === true && d < 2) v.problem = "a multiplication with a carry needs \"digits\": 2 or more";
    else if (op === "div" && d < 2 && it.remainder) v.problem = "a division with a remainder needs \"digits\": 2 or more";
    else if (it.by === 2 && op !== "mul") v.problem = "\"by\": 2 is for mul only (a two-digit multiplier)";
    else if (it.by === 2 && (d < 2 || d > 3)) v.problem = "a two-digit multiplier needs \"digits\": 2 or 3";
    else if (it.method === "compensation" && op !== "sub") v.problem = "\"method\": \"compensation\" is for sub only";
    if (v.problem) return v;
    var seen = Object.create(null);
    for (var k = 0, tries = 0; k < n && tries < TRIES; tries++) {
      // "any": every sum draws its own wish, so a sheet mixes sums with and without a carry
      var q = one(it, rng, need === "any" ? "any" : need);
      if (!q || seen[q.a + "," + q.b]) continue;
      seen[q.a + "," + q.b] = true;
      v.qs.push(q);
      k++;
    }
    if (v.qs.length < n) {
      if (!v.qs.length) v.problem = "no " + op + " of " + d + "-digit numbers fits these settings: change carry/borrow or digits";
      else v.n = v.qs.length; // a 1-digit sheet has fewer different sums than asked: keep the ones there are
    }
    return v;
  };

  // The work rows of one sum (written, never marked): a two-digit multiplier's partial products {p1, p2}
  C.work = function (q) {
    return q.op === "mul" && q.p1 !== undefined ? { p1: String(q.p1), p2: String(q.p2) } : {};
  };

  // The answer of one sum, as the digit strings to type: {r} or {q, rem}.
  C.answers = function (q) {
    if (q.op === "div") {
      var out = { q: String(q.q) };
      if (q.withRem) out.rem = String(q.rem);
      return out;
    }
    return { r: String(q.r) };
  };

  // Shared words (paper.js and play.js of this folder)
  var TEXT = {
    ar: { add: "أَحْسُبُ المَجْموعَ عَمودِيًّا.", sub: "أَحْسُبُ الفَرْقَ عَمودِيًّا.", mul: "أَحْسُبُ الجُداءَ عَمودِيًّا.",
      div: "أُنْجِزُ القِسْمَة.", how: "أَكْتُبُ مِنَ اليَمينِ إِلى اليَسار: الوَحَداتُ أَوَّلًا. أَلْمِسُ مُرَبَّعًا صَغيرًا لِأَكْتُبَ الاِحْتِفاظ.",
      howDiv: "أَكْتُبُ حاصِلَ القِسْمَةِ تَحْتَ القاسِم.", rem: "الباقي", quo: "حاصِلُ القِسْمَة", erase: "أَمْحو",
      sum: "العَمَلِيَّة {n}", cell: "الخانَة {n}", carryCell: "اِحْتِفاظ", prev: "السّابِقَة", next: "التّالِيَة",
      all: "أَمْلَأُ كُلَّ العَمَلِيّات.", howComp: "أَكْتُبُ مِنَ اليَمين: إِذا كانَ الرَّقْمُ الأَعْلى أَصْغَرَ، أُضيفُ إِلَيْهِ 10 (المُرَبَّعُ فَوْقَه) وَأُضيفُ 1 إِلى رَقْمِ العَدَدِ الثّاني المُجاوِرِ (المُرَبَّعُ تَحْتَه).",
      compCell: "إِضافَة", workCell: "جُداءٌ جُزْئِيّ",
      howMul2: "أَضْرِبُ في رَقْمِ الوَحَداتِ في السَّطْرِ الأَوَّل، ثُمَّ في رَقْمِ العَشَراتِ في السَّطْرِ الثّاني (أَبْدَأُ بِـ 0)، ثُمَّ أَجْمَعُ السَّطْرَيْن." },
    fr: { add: "Je pose et je calcule les additions.", sub: "Je pose et je calcule les soustractions.",
      mul: "Je pose et je calcule les multiplications.", div: "Je calcule les divisions.",
      how: "J’écris de droite à gauche, les unités d’abord. Je touche une petite case pour écrire la retenue.",
      howDiv: "J’écris le quotient sous le diviseur.", rem: "reste", quo: "quotient", erase: "J’efface",
      sum: "Calcul {n}", cell: "case {n}", carryCell: "retenue", prev: "Précédent", next: "Suivant",
      all: "Je remplis tous les calculs.", howComp: "J’écris de droite à gauche : si le chiffre du haut est plus petit, j’ajoute 10 (petite case au-dessus) et j’ajoute 1 au chiffre suivant du nombre du bas (petite case en dessous).",
      compCell: "ajout", workCell: "produit partiel",
      howMul2: "Je multiplie par le chiffre des unités sur la 1re ligne, puis par celui des dizaines sur la 2e (je commence par 0), puis j’additionne les deux lignes." },
    en: { add: "I add in columns.", sub: "I subtract in columns.", mul: "I multiply in columns.", div: "I divide.",
      how: "I write from right to left, ones first. I tap a small box to write a carry.",
      howDiv: "I write the answer under the number I divide by.", rem: "remainder", quo: "answer", erase: "I erase",
      sum: "Sum {n}", cell: "box {n}", carryCell: "carry", prev: "Back", next: "Next", all: "I fill in every sum.",
      howComp: "I write from right to left: if the top digit is smaller, I add 10 to it (small box above) and 1 to the next digit of the bottom number (small box below).",
      compCell: "added", workCell: "partial product",
      howMul2: "I multiply by the ones digit on the first line, then by the tens digit on the second (I start with 0), then I add the two lines." }
  };
  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };
  C.SIGN = { add: "+", sub: "−", mul: "×", div: "÷" };
})(typeof globalThis !== "undefined" ? globalThis : this);
