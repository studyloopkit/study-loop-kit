/* truefalse — paper.render / paper.key (contract §4). Pure strings, no DOM. Every lesson text goes through
 * SLK.kit.show (escape + digits). The sheet: one row per sentence and two tick columns (true / false). With
 * "rewrite", every sentence gets a writing line under it (every one, so the lines do not give the answer away);
 * each false sentence then earns one more point for its correction, marked by the parent with the key.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.truefalse = SLK.components.truefalse || {};

  C.paper = {
    render: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx), list = C.list(v);
      var head = "<tr><th class=\"tf-s\">" + K.esc(tx.sentence) + "</th><th>" + K.esc(tx.yes) + "</th><th>" + K.esc(tx.no) + "</th></tr>";
      var rows = list.map(function (s) {
        var row = "<tr><td class=\"tf-s\">" + K.show(s.text, ctx) + "</td><td class=\"tf-b\"><i></i></td><td class=\"tf-b\"><i></i></td></tr>";
        if (v.rewrite) row += "<tr class=\"tf-wr\"><td colspan=\"3\"><span class=\"tf-line\"></span></td></tr>";
        return row;
      }).join("");
      return "<div class=\"c-truefalse tf-paper\">" +
        "<p class=\"tf-q\">" + K.show(v.prompt || tx.prompt, ctx) + "</p>" +
        "<p class=\"tf-how\">" + K.esc(tx.how) + (v.rewrite ? " " + K.esc(tx.rewrite) : "") + "</p>" +
        "<table class=\"tf-grid" + (v.rewrite ? " tf-rw" : "") + "\"><thead>" + head + "</thead><tbody>" + rows + "</tbody></table></div>";
    },

    key: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx), arrow = ctx.dir === "rtl" ? " ← " : " → ";
      return "<div class=\"c-truefalse tf-key\"><ul>" + C.list(v).map(function (s) {
        return "<li><b>" + K.esc(s.answer ? tx.yes : tx.no) + "</b> " + K.show(s.text, ctx) +
          (!s.answer && s.fix ? "<span class=\"tf-kfix\">" + K.esc(arrow) + K.show(s.fix, ctx) + "</span>" : "") + "</li>";
      }).join("") + "</ul></div>";
    },

    // one point per sentence, plus one per correction to write
    points: function (v) {
      var list = C.list(v);
      return list.length + (v.rewrite ? list.filter(function (s) { return !s.answer; }).length : 0);
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
