/* copy_text — paper.render / paper.key (contract §4). Pure strings, no DOM. The text is escaped (SLK.kit.esc) and
 * never changed: Quran text (quran: true) keeps every character as written, other texts get the lesson's digits.
 * The sheet follows the help stage (variant.stage, from the child's answers: see sample.js; 0 without it):
 *   0 trace   the text in light grey, large, to write over, then ruled lines to copy it on
 *   1 copy    the text in black, then the lines
 *   2 hints   the first letter of each word with a dotted gap, then the lines
 *   3 alone   only the title (when there is one) and the lines
 * The key: the title and the whole text, exactly; the adult marks the writing (marking by_hand).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.copy_text = SLK.components.copy_text || {};

  // the text, line by line; at the hints stage each word becomes its first letter and a dotted gap
  C.model = function (v, ctx, stage) {
    return C.lines(v).map(function (line) {
      if (stage !== 2) return "<span class=\"cpy-l\">" + C.show(line, v, ctx) + "</span>";
      return "<span class=\"cpy-l\">" + C.words(line).map(function (w) {
        if (w.space !== undefined) return C.show(w.space, v, ctx);
        return "<span class=\"cpy-w\">" + C.show(C.hintHead(w), v, ctx) +
          (w.rest ? "<span class=\"cpy-gap\" style=\"width:" + Math.min(8, 0.45 * w.rest + 0.3).toFixed(2) + "em\"></span>" : "") + "</span>";
      }).join("") + "</span>";
    }).join("<br>");
  };

  C.paper = {
    render: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx);
      v = C.view(v);
      var st = C.stageOf(v), lines = "";
      for (var i = 0; i < C.paperLines(v); i++) lines += "<span class=\"cpy-wl\"></span>";
      var model = st === 3 ? "" : "<div class=\"cpy-model cpy-s" + st + "\" dir=\"auto\">" + C.model(v, ctx, st) + "</div>";
      return "<div class=\"c-copy_text cpy-paper\">" +
        "<p class=\"cpy-q\" dir=\"auto\">" + K.show(v.prompt || tx.paper[st], ctx) + "</p>" +
        (v.title ? "<p class=\"cpy-title\" dir=\"auto\">" + K.show(v.title, ctx) + "</p>" : "") +
        model + "<div class=\"cpy-lines\">" + lines + "</div></div>";
    },

    key: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx);
      v = C.view(v);
      var warn = v.problem ? "<p class=\"cpy-warn\">" + K.esc(tx.broken) + "</p>" : "";
      return "<div class=\"c-copy_text cpy-key\">" + warn +
        (v.title ? "<p class=\"cpy-title\" dir=\"auto\">" + K.show(v.title, ctx) + "</p>" : "") +
        "<div class=\"cpy-model cpy-s1\" dir=\"auto\">" + C.model(v, ctx, 1) + "</div></div>";
    },

    points: function () { return 1; }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
