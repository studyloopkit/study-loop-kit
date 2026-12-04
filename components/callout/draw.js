/* callout — the box, drawn once for every place that shows it (contract §4, display-only): the sheet's view
 * (paper.js), the app's card (play.js), the film's slide (slide.js) and the summary's box (summary.js).
 *
 * SLK.components.callout.kinds                 the seven kinds, in the card's order (trick: yellow, careful: pink)
 * SLK.components.callout.word(kind, ctx)       the kind's own word in the lesson's language («أَتَذَكَّرُ», «À retenir»…);
 *                                              careful follows the child's gender in Arabic (ctx.g)
 * SLK.components.callout.head(item, ctx)       the box's heading: the item's title, else the kind's word
 * SLK.components.callout.icon(kind)            a small SVG drawn by code (currentColor), aria-hidden
 * SLK.components.callout.box(item, ctx, opts)  the box as an HTML string: icon, then the heading in bold (with a colon
 *                                              unless it ends with ? ! :) and the text on one line (compact: paper, summary); opts.block = heading above the
 *                                              text (the app's card); opts.pic = a picture's HTML to put in the box.
 *                                              A text of several lines ("\n") is a short list under the heading.
 * SLK.components.callout.lines(item)           the text's lines
 * Pure strings, no DOM, no style attribute: the kind's colours are classes (.co-k-<kind>) in summary.css, which is
 * also the app's stylesheet for the card (play.js adds it to style.css's rules) and the slide's base.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.callout = SLK.components.callout || {};

  var KINDS = ["remember", "trick", "careful", "tip", "definition", "did_you_know", "example"];
  var WORDS = {
    ar: { remember: "أَتَذَكَّرُ", trick: "حيلَةٌ سَهْلَة", careful: { m: "اِنْتَبِهْ", f: "اِنْتَبِهي", n: "اِنْتِباه" }, tip: "نَصيحَة", definition: "تَعْريف",
      did_you_know: { m: "هَلْ تَعْلَمُ؟", f: "هَلْ تَعْلَمينَ؟", n: "هَلْ تَعْلَمُ؟" }, example: "مِثال" },
    fr: { remember: "À retenir", trick: "Le truc facile", careful: "Attention", tip: "Astuce", definition: "Définition", did_you_know: "Le sais-tu ?", example: "Exemple" },
    en: { remember: "Remember", trick: "Easy trick", careful: "Watch out", tip: "Tip", definition: "Definition", did_you_know: "Did you know?", example: "Example" }
  };
  // 24 × 24, filled with currentColor (the kind's colour); white details
  var ICONS = {
    remember: "<path d=\"M12 2.4l2.95 6.1 6.65.95-4.8 4.65 1.15 6.6L12 17.6l-5.95 3.1 1.15-6.6-4.8-4.65 6.65-.95z\"/>",
    trick: "<circle cx=\"7.6\" cy=\"12\" r=\"5.4\"/><circle cx=\"7.6\" cy=\"12\" r=\"2\" fill=\"#fff\"/><path d=\"M12 10.6h10v2.8h-2v3h-2.6v-3h-1.6v2.2h-2.6v-2.2H12z\"/>",
    careful: "<path d=\"M12 2.6 23 21.4H1z\"/><path d=\"M10.9 8.6h2.2l-.35 7h-1.5zM10.85 17.2h2.3v2.2h-2.3z\" fill=\"#fff\"/>",
    tip: "<path d=\"M12 1.8a7.2 7.2 0 0 0-4.3 13V17.4h8.6v-2.6A7.2 7.2 0 0 0 12 1.8z\"/><path d=\"M8.6 18.8h6.8v1.5H8.6zM9.8 21.2h4.4v1.6H9.8z\"/>",
    definition: "<path d=\"M2.5 4.6c3.2-1.2 6.4-.9 8.7.9V20.4c-2.3-1.7-5.5-2-8.7-.9zM21.5 4.6c-3.2-1.2-6.4-.9-8.7.9V20.4c2.3-1.7 5.5-2 8.7-.9z\"/>",
    did_you_know: "<circle cx=\"12\" cy=\"12\" r=\"10.5\"/><path d=\"M9 9.2a3 3 0 1 1 4.4 2.7c-.9.5-1.3 1-1.3 2v.6h-2.2v-.8c0-1.6.7-2.5 1.9-3.2a1 1 0 1 0-1.4-1.3zM9.9 16h2.2v2.2H9.9z\" fill=\"#fff\"/>",
    example: "<circle cx=\"10\" cy=\"10\" r=\"6.4\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.8\"/><path d=\"M14.6 14.6 21 21\" stroke=\"currentColor\" stroke-width=\"3.2\" stroke-linecap=\"round\"/>"
  };

  function lang2(ctx) { var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase(); return WORDS[l] ? l : "en"; }
  function str(v) { return typeof v === "string" ? v.replace(/^\s+|\s+$/g, "") : ""; }
  function kindOf(item) { return item && KINDS.indexOf(item.kind) >= 0 ? item.kind : "remember"; }

  C.kinds = KINDS.slice();
  C.word = function (kind, ctx) {
    var w = WORDS[lang2(ctx)][KINDS.indexOf(kind) >= 0 ? kind : "remember"];
    if (w && typeof w === "object") w = w[ctx && (ctx.g === "m" || ctx.g === "f") ? ctx.g : "n"];
    return w;
  };
  C.head = function (item, ctx) { return str(item && item.title) || C.word(kindOf(item), ctx); };
  C.icon = function (kind) {
    return "<svg class=\"co-ic\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\">" + (ICONS[kind] || ICONS.remember) + "</svg>";
  };

  // a text of several lines (the summary puts a skill's traps in one careful box, a line each) is a short list
  C.lines = function (item) { return str(item && item.text).split(/\s*\n\s*/).filter(Boolean); };

  C.box = function (item, ctx, opts) {
    opts = opts || {};
    var K = SLK.kit, kind = kindOf(item), head = C.head(item, ctx), lines = C.lines(item), text = lines.join(" ");
    var colon = /[?؟!:：]$/.test(head) ? "" : ":";
    var list = lines.length > 1 ? "<ul class=\"co-list\">" + lines.map(function (l) { return "<li dir=\"auto\">" + K.show(l, ctx) + "</li>"; }).join("") + "</ul>" : "";
    var body = opts.block
      ? "<p class=\"co-head\" dir=\"auto\">" + K.show(head, ctx) + "</p>" + (list || "<p class=\"co-text\" dir=\"auto\">" + K.show(text, ctx) + "</p>")
      : list ? "<div class=\"co-multi\"><b class=\"co-head\" dir=\"auto\">" + K.show(head, ctx) + colon + "</b>" + list + "</div>"
      : "<p class=\"co-line\"><b class=\"co-head\" dir=\"auto\">" + K.show(head, ctx) + colon + "</b> <span dir=\"auto\">" +
        K.show(text, ctx) + "</span></p>";
    return "<div class=\"c-callout co-k-" + kind + (opts.block ? " co-block" : "") + (opts.pic ? " co-has-pic" : "") + "\">" +
      C.icon(kind) + "<div class=\"co-body\">" + body + "</div>" + (opts.pic ? "<div class=\"co-pic\">" + opts.pic + "</div>" : "") + "</div>";
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
