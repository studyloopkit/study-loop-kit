/* compare — sample(item, rng) -> variant (contract §4). Pure, deterministic for a given rng.
 * The table: the two `things` as column heads, one row per attribute. `show` rows are drawn (default 4) and kept in
 * the item's order; every cell of a drawn row is left for the child.
 * The variant has the item's fields plus:
 *   table  [{attr, cells: [[accepted answers], [accepted answers]]}]  ("{a|b}" expanded by SLK.compare.alternatives)
 *   tiles  unless `typed`: the first answer of every cell, mixed. With tiles the child places them; without, types.
 *   drawn  true. problem: a row whose two cells are the same, or a cell with nothing in it.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.compare = SLK.components.compare || {};

  C.norm = function (s) {
    if (SLK.compare && typeof SLK.compare.normalize === "function") return SLK.compare.normalize(s, "");
    return String(s).replace(/\s+/g, " ").trim().toLowerCase();
  };

  function alts(s) {
    if (SLK.compare && typeof SLK.compare.alternatives === "function") return SLK.compare.alternatives(s);
    return typeof s === "string" && s.trim() ? [s.trim()] : [];
  }
  function squash(s) { return String(s).replace(/\s+/g, " ").trim(); }

  C.sample = function (item, rng) {
    var rows = Array.isArray(item.rows) ? item.rows : [], ok = [], problems = [];
    rows.forEach(function (r, i) {
      if (!Array.isArray(r) || r.length < 3) return;
      var a = alts(r[1]), b = alts(r[2]);
      if (!a.length || !b.length) { problems.push("row " + (i + 1) + " has an empty cell"); return; }
      var na = a.map(C.norm), same = b.some(function (x) { return na.indexOf(C.norm(x)) >= 0; });
      if (same) { problems.push("row " + (i + 1) + " («" + squash(r[0]) + "») has the same answer in both columns: compare what differs"); return; }
      ok.push({ i: i, attr: squash(r[0]), cells: [a, b] });
    });
    var n = typeof item.show === "number" && item.show >= 1 ? Math.min(Math.floor(item.show), ok.length) : Math.min(4, ok.length);
    var drawn = rng.sample(ok, n).sort(function (x, y) { return x.i - y.i; });
    var v = {};
    Object.keys(item).forEach(function (k) { v[k] = item[k]; });
    v.table = drawn.map(function (r) { return { attr: r.attr, cells: r.cells }; });
    if (item.typed !== true) {
      var tiles = [];
      v.table.forEach(function (r) { tiles.push(r.cells[0][0], r.cells[1][0]); });
      v.tiles = rng.shuffle(tiles);
    }
    v.drawn = true;
    v.response = item.typed === true ? "produced" : "selected"; // as play reports it; the sheet record keeps it
    if (!Array.isArray(item.things) || item.things.length !== 2) problems.push("things must name exactly two things");
    if (problems.length) v.problem = problems.join("; ");
    else if (v.table.length < 2) v.problem = "the table needs at least 2 rows";
    if (rng.seed !== undefined && rng.seed !== null) v.id = item.id + "#" + rng.seed;
    return v;
  };

  C.view = function (v) {
    return v && v.drawn ? v : C.sample(v || {}, SLK.rng(String((v && v.id) || "compare")));
  };

  C.things = function (v) {
    var t = Array.isArray(v.things) ? v.things : [];
    return [t[0] || "", t[1] || ""];
  };

  // "exact" | "near" | "wrong" — a typed cell (forgiving: vowel marks, hamza forms, ة/ه, case)
  C.match = function (given, alts, ctx) {
    if (SLK.compare && typeof SLK.compare.match === "function") return SLK.compare.match(given, alts, ctx && ctx.lang);
    var g = C.norm(given);
    return g && alts.some(function (a) { return C.norm(a) === g; }) ? "exact" : "wrong";
  };

  // answers that differ only by vowel marks are listed once in the key
  C.distinct = function (list) {
    var seen = Object.create(null);
    return list.filter(function (a) {
      var k = C.norm(a);
      if (seen[k]) return false;
      seen[k] = true;
      return true;
    });
  };

  var TEXT = {
    ar: {
      prompt: "أُقارِنُ بَيْنَ «{a}» وَ«{b}»: أُكْمِلُ الجَدْوَل.",
      bank: "الكَلِمات:",
      tap: "أَلْمِسُ كَلِمَةً فَتَذْهَبُ إِلى الخانَةِ المُلَوَّنَة. أَلْمِسُ خانَةً لِأَخْتارَها أَوْ لِأُعيدَ كَلِمَتَها.",
      type: "أَكْتُبُ في كُلِّ خانَة.",
      cell: "{row} — {thing}",
      near: "قَريبٌ جِدًّا! أَنْتَبِهُ إِلى الإِمْلاءِ ثُمَّ أَتَحَقَّقُ مَرَّةً أُخْرى.",
      broken: "⚠ يَحْتاجُ هذا السُّؤالُ إِلى تَصْحيح: سَطْرٌ فيهِ الجَوابُ نَفْسُهُ في العَمودَيْنِ أَوْ خانَةٌ فارِغَة."
    },
    fr: {
      prompt: "Je compare {a} et {b} : je complète le tableau.",
      bank: "Les mots :",
      tap: "Je touche un mot : il va dans la case en couleur. Je touche une case pour la choisir ou reprendre son mot.",
      type: "J’écris dans chaque case.",
      cell: "{row} — {thing}",
      near: "Presque ! Je vérifie l’orthographe, puis je vérifie encore.",
      broken: "⚠ Question à corriger : une ligne a la même réponse dans les deux colonnes, ou une case vide."
    },
    en: {
      prompt: "I compare {a} and {b}: I fill in the table.",
      bank: "Words:",
      tap: "I tap a word: it goes into the coloured box. I tap a box to choose it or take its word back.",
      type: "I write in each box.",
      cell: "{row} — {thing}",
      near: "Almost! I check the spelling, then check again.",
      broken: "⚠ This question needs fixing: a row has the same answer in both columns, or an empty box."
    }
  };
  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };

  // fill {a} {b} / {row} {thing} without $-patterns
  C.fill = function (s, w) {
    return s.replace(/\{(a|b|row|thing)\}/g, function (_, k) { return w[k] === undefined ? "" : w[k]; });
  };

  C.prompt = function (v, ctx) {
    if (v.prompt) return v.prompt;
    var th = C.things(v);
    return C.fill(C.text(ctx).prompt, { a: th[0], b: th[1] });
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
