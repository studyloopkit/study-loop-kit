/* compare — paper.render / paper.key (contract §4). Pure strings, no DOM. Every lesson text goes through
 * SLK.kit.show (escape + digits). The sheet: the instruction, the word box when the cells are tiles, then the empty
 * table (corner | thing 1 | thing 2; one row per attribute, empty cells to write in). The key: the table filled.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.compare = SLK.components.compare || {};

  function table(v, ctx, key) {
    var K = SLK.kit, th = C.things(v);
    var head = "<tr><th class=\"cmp-attr\"></th><th>" + K.show(th[0], ctx) + "</th><th>" + K.show(th[1], ctx) + "</th></tr>";
    var rows = v.table.map(function (r) {
      return "<tr><th class=\"cmp-attr\" scope=\"row\">" + K.show(r.attr, ctx) + "</th>" + r.cells.map(function (c) {
        return key ? "<td><b>" + C.distinct(c).map(function (a) { return K.show(a, ctx); }).join(" / ") + "</b></td>" :
          "<td class=\"cmp-empty\"></td>";
      }).join("") + "</tr>";
    }).join("");
    return "<table class=\"cmp-grid\"><thead>" + head + "</thead><tbody>" + rows + "</tbody></table>";
  }

  C.paper = {
    render: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx);
      v = C.view(v);
      var bank = Array.isArray(v.tiles) && v.tiles.length ?
        "<div class=\"cmp-bank\"><span class=\"cmp-bank-h\">" + K.esc(tx.bank) + "</span> " +
          v.tiles.map(function (w) { return "<span class=\"cmp-bw\" dir=\"auto\">" + K.show(w, ctx) + "</span>"; }).join("") + "</div>" : "";
      return "<div class=\"c-compare\">" +
        "<p class=\"cmp-q\" dir=\"auto\">" + K.show(C.prompt(v, ctx), ctx) + "</p>" +
        bank + table(v, ctx, false) + "</div>";
    },

    key: function (v, ctx) {
      var K = SLK.kit;
      v = C.view(v);
      var warn = v.problem ? "<p class=\"cmp-warn\">" + K.esc(C.text(ctx).broken) + "</p>" : "";
      return "<div class=\"c-compare cmp-key\">" + warn + table(v, ctx, true) + "</div>";
    },

    // one point per cell
    points: function (v) { return Math.max(1, C.view(v).table.length * 2); }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
