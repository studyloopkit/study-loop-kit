/* match — paper.render / paper.key (contract §4). Pure strings, no DOM. Every lesson text goes through
 * SLK.kit.show (escape + digits). The sheet: two columns (the first at the start of the reading direction: on the
 * right in Arabic), numbered 1, 2, 3… and lettered a, b, c… (أ ب ج … in Arabic), a dot beside each text and an
 * empty band between them where the child draws the lines. The key lists "1 → c" with both texts.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.match = SLK.components.match || {};

  C.paper = {
    render: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx), b = C.board(v), heads = C.heads(v);
      var head = heads ? "<thead><tr><th class=\"mt-a\">" + K.show(heads[0], ctx) + "</th><th class=\"mt-dot\"></th>" +
        "<th class=\"mt-gap\"></th><th class=\"mt-dot\"></th><th class=\"mt-b\">" + K.show(heads[1], ctx) + "</th></tr></thead>" : "";
      var rows = b.first.map(function (a, i) {
        return "<tr><td class=\"mt-a\"><b class=\"mt-n\">" + K.esc(K.digits(String(i + 1), ctx)) + "</b>" + K.show(a, ctx) + "</td>" +
          "<td class=\"mt-dot\"><i></i></td><td class=\"mt-gap\"></td><td class=\"mt-dot\"><i></i></td>" +
          "<td class=\"mt-b\"><b class=\"mt-l\">" + K.esc(C.letter(i, ctx)) + "</b>" + K.show(b.second[i], ctx) + "</td></tr>";
      }).join("");
      return "<div class=\"c-match mt-paper\">" +
        "<p class=\"mt-q\">" + K.show(v.prompt || tx.prompt, ctx) + "</p>" +
        "<p class=\"mt-how\">" + K.esc(tx.how) + "</p>" +
        "<table class=\"mt-grid\">" + head + "<tbody>" + rows + "</tbody></table></div>";
    },

    key: function (v, ctx) {
      var K = SLK.kit, b = C.board(v), arrow = ctx.dir === "rtl" ? " ← " : " → ";
      return "<div class=\"c-match mt-key\"><ul>" + b.first.map(function (a, i) {
        var j = b.partner[i];
        return "<li><b>" + K.esc(K.digits(String(i + 1), ctx)) + arrow + K.esc(C.letter(j, ctx)) + "</b> " +
          K.show(a, ctx) + " — " + K.show(b.second[j], ctx) + "</li>";
      }).join("") + "</ul></div>";
    },

    // one point per pair
    points: function (v) { return C.board(v).first.length; }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
