/* times_table — sample(item, rng) -> variant (contract §4). A generator: the lesson names the tables; the facts and
 * the answers are made here. Deterministic for a given rng.
 *
 * variant.task = "sprint" | "grid" ("mix" picks one per variant; grid only for ≤ 6 tables)
 *   sprint: qs = [{a, b, p, hide: "p" | "b"}]  n different facts a × b = p, a one of the tables, b in 1..upto;
 *           hide "b" (a missing factor) only with missing "factor" or "any".
 *   grid:   cols = the tables (sorted), rows 1..upto; qs = [{a, b, p}] the n boxes left empty.
 * Fewer different facts than n: all of them (n shrinks). More than 6 tables in a grid: variant.problem.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.times_table = SLK.components.times_table || {};

  C.sample = function (item, rng) {
    var v = {};
    Object.keys(item).forEach(function (k) { v[k] = item[k]; });
    var tables = [];
    (Array.isArray(item.tables) ? item.tables : []).forEach(function (x) {
      x = Math.floor(x);
      if (x >= 1 && x <= 10 && tables.indexOf(x) < 0) tables.push(x);
    });
    tables.sort(function (a, b) { return a - b; });
    var upto = Math.max(2, Math.min(10, Math.floor(item.upto) || 10));
    var n = Math.max(1, Math.min(20, Math.floor(item.n) || 8));
    var task = item.task === "grid" || item.task === "sprint" ? item.task : (tables.length <= 6 && rng.int(2) ? "grid" : "sprint");
    v.task = task; v.tables = tables; v.upto = upto; v.qs = [];
    if (!tables.length) { v.problem = "\"tables\" needs at least one table from 1 to 10"; return v; }
    if (task === "grid" && tables.length > 6) { v.problem = "a grid shows at most 6 tables: use task \"sprint\" or fewer tables"; return v; }
    var pool = [];
    tables.forEach(function (a) { for (var b = 1; b <= upto; b++) pool.push({ a: a, b: b, p: a * b }); });
    var pick = rng.sample(pool, Math.min(n, pool.length));
    if (task === "grid") {
      v.cols = tables;
      v.qs = pick.sort(function (x, y) { return x.b - y.b || x.a - y.a; });
      return v;
    }
    var miss = item.missing === "factor" || item.missing === "any" ? item.missing : "product";
    v.qs = pick.map(function (f) {
      var hide = miss === "factor" ? "b" : miss === "any" ? (rng.int(2) ? "b" : "p") : "p";
      return { a: f.a, b: f.b, p: f.p, hide: hide };
    });
    return v;
  };

  // the hidden number of a fact (the answer)
  C.answer = function (q) { return q.hide === "b" ? q.b : q.p; };

  var TEXT = {
    ar: { sprint: "أَحْسُبُ.", grid: "أُكْمِلُ جَدْوَلَ الضَّرْب.", how: "أَكْتُبُ الجَوابَ في كُلِّ خانَة.", time: "الوَقْت",
      fact: "{a} ضَرْب {b}" },
    fr: { sprint: "Je calcule.", grid: "Je complète la table de multiplication.", how: "J’écris la réponse dans chaque case.",
      time: "Temps", fact: "{a} fois {b}" },
    en: { sprint: "I work them out.", grid: "I fill in the times table.", how: "I write the answer in each box.", time: "Time",
      fact: "{a} times {b}" }
  };
  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
