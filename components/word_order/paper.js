/* word_order — paper.render / paper.key (contract §4). Pure strings, no DOM. Every lesson text goes through
 * SLK.kit.show (escape + digits). The sheet: the instruction (plus "capital and full stop" when a French/English
 * tile lost its capital), then for each sentence its mixed words in boxes, in the sentence's own direction, and a
 * dotted line (two for a long sentence) to write it on. The key: each right sentence, other right orders after " / ".
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.word_order = SLK.components.word_order || {};

  // two lines to write on for a long sentence (vowel marks do not count: they take no room)
  function long(line) {
    return Array.from(line.tiles.join(" ").replace(/[\u064b-\u065f\u0670\u0640]/g, "")).length > 48 || line.tiles.length > 9;
  }

  C.paper = {
    render: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx);
      v = C.view(v);
      var cap = v.lines.some(function (l) { return l.cap; });
      var body = v.lines.map(function (l) {
        var dir = l.dir === "ltr" ? "ltr" : "rtl";
        return "<div class=\"wor-sent\" dir=\"" + dir + "\">" +
          "<div class=\"wor-tiles\">" + l.tiles.map(function (w) { return "<span class=\"wor-tile\">" + K.show(w, ctx) + "</span>"; }).join("") + "</div>" +
          "<div class=\"wor-write\"><span class=\"wor-wl\"></span>" + (long(l) ? "<span class=\"wor-wl\"></span>" : "") + "</div>" +
          "</div>";
      }).join("");
      return "<div class=\"c-word_order\">" +
        "<p class=\"wor-q\" dir=\"auto\">" + K.show(v.prompt || tx.paper, ctx) + "</p>" +
        (cap ? "<p class=\"wor-how\">" + K.esc(tx.cap) + "</p>" : "") +
        body + "</div>";
    },

    key: function (v, ctx) {
      var K = SLK.kit;
      v = C.view(v);
      var warn = v.problem ? "<p class=\"wor-warn\">" + K.esc(C.text(ctx).broken) + "</p>" : "";
      return "<div class=\"c-word_order wor-key\">" + warn + v.lines.map(function (l) {
        var dir = l.dir === "ltr" ? "ltr" : "rtl";
        return "<p dir=\"" + dir + "\"><b>" + K.show(l.sentence, ctx) + "</b>" +
          (l.also && l.also.length ? " / " + l.also.map(function (a) { return K.show(a, ctx); }).join(" / ") : "") + "</p>";
      }).join("") + "</div>";
    },

    // one point per sentence
    points: function (v) { return Math.max(1, C.view(v).lines.length); }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
