/* read_aloud — paper.render / paper.key (contract §4). Pure strings, no DOM. Every lesson text goes through
 * SLK.kit.show (escape + digits). The sheet: the instruction, the title, the text in large type with room between
 * lines (to underline the words read wrong), one line for the adult, then four boxes to fill: time in seconds, words
 * read (out of the text's count), mistakes, right words per minute; the goal under them when the item has one.
 * The key: the word count, the formula and the goal. One point; the adult marks it (marking by_hand).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.read_aloud = SLK.components.read_aloud || {};

  function n(x, ctx) { return SLK.kit.esc(SLK.kit.digits(String(x), ctx)); }

  C.paper = {
    render: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx);
      v = C.view(v);
      var text = String(v.text || "").split("\n").map(function (p) { return "<p>" + K.show(p, ctx) + "</p>"; }).join("");
      var cell = function (label, after) {
        return "<div class=\"rda-cell\"><span class=\"rda-lab\">" + K.esc(label) + "</span><span class=\"rda-fill\"></span>" +
          (after ? "<span class=\"rda-after\">" + after + "</span>" : "") + "</div>";
      };
      return "<div class=\"c-read_aloud rda-paper\">" +
        "<p class=\"rda-q\" dir=\"auto\">" + K.show(v.prompt || tx.prompt, ctx) + "</p>" +
        (v.title ? "<p class=\"rda-title\" dir=\"auto\">" + K.show(v.title, ctx) + "</p>" : "") +
        "<div class=\"rda-text\" dir=\"auto\">" + text + "</div>" +
        "<p class=\"rda-how\">" + K.esc(C.paperHow(ctx)) + "</p>" +
        "<div class=\"rda-boxes\">" +
          cell(tx.time, K.esc(tx.seconds)) + cell(tx.read, "/ " + n(v.words, ctx)) + cell(tx.wrong) + cell(tx.wcpm) +
        "</div>" +
        (v.wpm ? "<p class=\"rda-goal\">" + K.esc(K.digits(tx.goal.replace("{n}", v.wpm), ctx)) + "</p>" : "") +
        "</div>";
    },

    key: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx);
      v = C.view(v);
      var warn = v.problem ? "<p class=\"rda-warn\">" + K.esc(tx.broken) + "</p>" : "";
      return "<div class=\"c-read_aloud rda-key\">" + warn +
        "<p>" + K.esc(K.digits(tx.words.replace("{n}", v.words), ctx)) + "</p>" +
        "<p>" + K.esc(tx.wcpm) + " = " + K.esc(K.digits(tx.formula, ctx)) + "</p>" +
        (v.wpm ? "<p>" + K.esc(K.digits(tx.goal.replace("{n}", v.wpm), ctx)) + "</p>" : "") + "</div>";
    },

    points: function () { return 1; }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
