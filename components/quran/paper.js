/* quran — paper.render / paper.key (contract §4). Pure strings, no DOM. The verses come from the bundled text
 * (sample.js) and are only escaped: never a digit change inside a verse (the verse NUMBERS follow the lesson's digits).
 *   recite    the instruction and the surah's name with the verses' numbers (the child recites; the adult ticks)
 *   complete  the verses with the hidden words as dotted gaps to write in
 *   write     the teacher's «مكتوبة»: each verse in light grey, outlined, to write over, a writing line under it
 * The key: the verses in full (complete: the hidden words in bold), and the text's source in small print.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.quran = SLK.components.quran || {};

  C.paper = {
    render: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx);
      v = C.view(v);
      var q = "<p class=\"qr-q\" dir=\"auto\">" + K.show(v.prompt || tx[v.task] || tx.recite, ctx) + "</p>";
      if (v.problem || !v.verses.length) return "<div class=\"c-quran qr-paper\">" + q + "</div>";
      var body = v.task === "complete" ? C.verses(v, ctx, { blank: "line" })
        : v.task === "write" ? C.verses(v, ctx, { trace: true }) + "<div class=\"qr-check\"><b>" + K.esc(tx.check) + "</b> " +
          tx.checks.map(function (c) { return "<span><i class=\"qr-box\"></i>" + K.esc(c) + "</span>"; }).join("") + "</div>" : "";
      return "<div class=\"c-quran qr-paper qr-" + v.task + "\">" + q + C.head(v, ctx) + body + "</div>";
    },

    key: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx);
      v = C.view(v);
      if (v.problem || !v.verses.length) return "<div class=\"c-quran qr-key\"><p class=\"qr-warn\">" + K.esc(tx.broken) + "</p></div>";
      return "<div class=\"c-quran qr-key\">" + (v.task === "recite" ? "<p class=\"qr-q\" dir=\"auto\">" + K.esc(tx.reciteKey) + "</p>" : "") +
        C.head(v, ctx) + C.verses(v, ctx, { blank: "mark" }) + C.credit(ctx) + "</div>";
    },

    points: function (v) {
      v = C.view(v);
      return v.task === "complete" ? Math.max(1, Math.min(4, C.blanks(v).length)) : 2;
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
