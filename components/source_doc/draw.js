/* source_doc — draw.js: the shared drawing of the document (paper, play, slide, summary) and the helpers that run the
 * questions through their own components. Pure strings, no DOM; every lesson text through SLK.kit.show.
 *   C.text(ctx)                 this component's own words, ar / fr / en, first person for the child
 *   C.doc(v, ctx, opts)         the document box: title, paragraphs, credit (opts.cls: an extra class)
 *   C.num(n, ctx)               a question number in the lesson's digits
 *   C.sub(ctx, n)               a copy of ctx with number = n (what a question's own component gets)
 *   C.partPoints(p)             a part's points (its component's paper.points, default 1)
 *   C.label(p, ctx)             a part's own instruction (prompt, question, else its component's verb), plain text
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.source_doc = SLK.components.source_doc || {};

  var TEXT = {
    ar: { prompt: "أَقْرَأُ السَّنَدَ جَيِّدًا، ثُمَّ أُجيبُ عَنِ الأَسْئِلَة.", fail: "لا يُمْكِنُ رَسْمُ هذا السُّؤال.",
      broken: "⚠ يَحْتاجُ هذا السَّنَدُ إِلى تَصْحيحٍ قَبْلَ اسْتِعْمالِه.", doc: "السَّنَد", done: "أَجَبْتُ عَنْ {n} مِنْ {m}" },
    fr: { prompt: "Je lis bien le document, puis je réponds aux questions.", fail: "Cette question ne peut pas être dessinée.",
      broken: "⚠ Ce document est à corriger avant usage.", doc: "Document", done: "J’ai répondu à {n} sur {m}" },
    en: { prompt: "I read the document carefully, then I answer the questions.", fail: "This question cannot be drawn.",
      broken: "⚠ This document needs fixing before use.", doc: "Document", done: "I answered {n} of {m}" }
  };
  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };

  C.doc = function (v, ctx, opts) {
    var K = SLK.kit, o = opts || {};
    var paras = typeof v.text === "string" && v.text.trim() ? v.text.split(/\n+/).filter(function (p) { return p.trim(); }) : [];
    if (!paras.length && !v.title && !v.credit) return "";
    return "<div class=\"sd-doc" + (o.cls ? " " + o.cls : "") + "\">" +
      (v.title ? "<p class=\"sd-title\" dir=\"auto\">" + K.show(v.title, ctx) + "</p>" : "") +
      paras.map(function (p) { return "<p class=\"sd-p\" dir=\"auto\">" + K.show(p, ctx) + "</p>"; }).join("") +
      (v.credit ? "<p class=\"sd-credit\" dir=\"auto\">" + K.show(v.credit, ctx) + "</p>" : "") + "</div>";
  };

  C.num = function (n, ctx) { return SLK.kit.digits(String(n), ctx); };

  C.sub = function (ctx, n) {
    var c = {};
    Object.keys(ctx || {}).forEach(function (k) { c[k] = ctx[k]; });
    c.number = n;
    return c;
  };

  C.partPoints = function (p) {
    var comp = p && SLK.components[p.type];
    var x = comp && comp.paper && typeof comp.paper.points === "function" ? comp.paper.points(p) : 1;
    return typeof x === "number" && isFinite(x) && x > 0 ? x : 1;
  };

  C.label = function (p, ctx) {
    var s = p && (typeof p.prompt === "string" && p.prompt ? p.prompt : typeof p.question === "string" && p.question ? p.question : "");
    if (s) return s;
    var sp = p && SLK.specs && SLK.specs[p.type], l = String((ctx && ctx.lang) || "ar").slice(0, 2);
    return sp && sp.verb ? (sp.verb[l] || sp.verb.en || "") : "";
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
