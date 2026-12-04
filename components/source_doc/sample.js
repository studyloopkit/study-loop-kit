/* source_doc — sample(item, rng) -> variant (contract §4). Pure and deterministic for a given rng.
 * Each question is a whole item of another kind (no id, no skill). It is checked as the app checks an item of its own
 * kind (SLK.lesson.load on a one-item lesson, with SLK.kit.check: the schema, the declared checks, its component's own
 * problems), then drawn with that component's sample (SLK.kit.variant, id "<item id>.q<n>", the same seed): the drawn
 * questions are variant.parts. A missing or unknown kind, a display-only kind, a document inside a document, a picture
 * inside a question, or a question its own component refuses gives variant.problem (a sentence naming the question).
 * An item with neither text nor media gives a problem too.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.source_doc = SLK.components.source_doc || {};

  function isObj(x) { return x !== null && typeof x === "object" && !Array.isArray(x); }

  // -> {item} (the question, its type resolved and repaired as the loader does) or {problem}
  C.question = function (q, n, parentId) {
    var at = "question " + n;
    if (!isObj(q)) return { problem: at + " is not an object: write {\"type\": \"truefalse\", …}" };
    if (typeof q.type !== "string" || !q.type) return { problem: at + " has no \"type\": name the kind of question (truefalse, cloze, choice, match…)" };
    var specs = SLK.specs || {};
    var t = SLK.lesson && SLK.lesson.resolveType ? SLK.lesson.resolveType(q.type, specs) : (specs[q.type] ? q.type : null);
    if (!t || !SLK.components[t]) return { problem: at + " has the type \"" + q.type + "\", which is not a question kind of the kit" };
    if (t === "source_doc") return { problem: at + " is a document inside the document: write its questions here instead" };
    if (SLK.kit && SLK.kit.display && SLK.kit.display(t)) return { problem: at + " is a " + t + ", which is read, never answered: put its text in the document" };
    if (q.media !== undefined) return { problem: at + " has a picture: put the picture on the document (the item's media)" };
    var it = { id: parentId + ".q" + n, skill: "S1" };
    Object.keys(q).forEach(function (k) { if (k !== "id" && k !== "skill") it[k] = q[k]; });
    it.type = t;
    if (!SLK.lesson || typeof SLK.lesson.load !== "function") return { item: it };
    var r = SLK.lesson.load({ slk: 1, kind: "lesson", id: "xx/x/x/x", version: "1.0.0", title: "x", skills: [{ id: "S1", name: "x" }], items: [it] },
      specs, { check: SLK.kit && SLK.kit.check });
    if (r.rejected && r.rejected.length) {
      var e = (r.rejected[0].errors || [])[0] || {};
      var where = String(e.path || "").replace(/^items\[0\]\.?/, "");
      return { problem: at + " (" + t + ")" + (where ? " at " + where : "") + ": " + (e.fix || ("expected " + e.expected + "; got " + e.got)) };
    }
    return { item: r.lesson && r.lesson.items && r.lesson.items[0] ? r.lesson.items[0] : it };
  };

  C.sample = function (item, rng) {
    var v = {};
    Object.keys(item).forEach(function (k) { v[k] = item[k]; });
    var seed = rng && rng.seed !== undefined && rng.seed !== null ? String(rng.seed) : "0";
    var hasText = typeof item.text === "string" && item.text.trim().length > 0;
    var hasMedia = isObj(item.media) && typeof item.media.image === "string";
    var qs = Array.isArray(item.questions) ? item.questions : [];
    v.parts = [];
    var problem = null;
    qs.forEach(function (q, i) {
      var got = C.question(q, i + 1, String(item.id || "doc"));
      if (got.problem) { if (!problem) problem = got.problem; return; }
      var p;
      try { p = SLK.kit.variant(got.item, seed); } catch (e) { if (!problem) problem = "question " + (i + 1) + " cannot be drawn: " + String(e && e.message || e); return; }
      if (p && typeof p.problem === "string" && p.problem) { if (!problem) problem = "question " + (i + 1) + " (" + got.item.type + "): " + p.problem; return; }
      p.n = i + 1;
      v.parts.push(p);
    });
    if (!problem && !hasText && !hasMedia) problem = "the document has no text and no picture: write \"text\" or give the item a media picture";
    if (!problem && !qs.length) problem = "the document has no question";
    if (problem) v.problem = problem;
    return v;
  };

  C.view = function (v) { return v && Array.isArray(v.parts) ? v : C.sample(v || {}, null); };
})(typeof globalThis !== "undefined" ? globalThis : this);
