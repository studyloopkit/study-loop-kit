/* transform — paper.render / paper.key (contract §4). Pure strings, no DOM. Every lesson text goes through
 * SLK.kit.show (escape + digits). The sheet: the instruction, then a table "from | arrow | to" with one row per drawn
 * pair: the base, and a dotted line to write the result on. The key: the same table with the results in bold.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.transform = SLK.components.transform || {};

  function table(v, ctx, key) {
    var K = SLK.kit, arrow = C.arrow(ctx);
    var head = "<tr><th>" + K.show(v.from || "", ctx) + "</th><th class=\"trf-ar\"></th><th>" + K.show(v.to || "", ctx) + "</th></tr>";
    var rows = v.rows.map(function (r) {
      var res = key ?
        "<b>" + C.distinct(r.alts, v).map(function (a) { return K.show(a, ctx); }).join(" / ") + "</b>" :
        "<span class=\"trf-line\"></span>";
      return "<tr><td dir=\"auto\">" + K.show(r.base, ctx) + "</td><td class=\"trf-ar\">" + arrow + "</td><td dir=\"auto\">" + res + "</td></tr>";
    }).join("");
    return "<table class=\"trf-grid\"><thead>" + head + "</thead><tbody>" + rows + "</tbody></table>";
  }

  C.paper = {
    render: function (v, ctx) {
      var K = SLK.kit;
      v = C.view(v);
      return "<div class=\"c-transform\">" +
        "<p class=\"trf-q\" dir=\"auto\">" + K.show(C.prompt(v, ctx), ctx) + "</p>" +
        table(v, ctx, false) +
        "</div>";
    },

    key: function (v, ctx) {
      var K = SLK.kit;
      v = C.view(v);
      var warn = v.problem ? "<p class=\"trf-warn\">" + K.esc(C.text(ctx).broken) + "</p>" : "";
      return "<div class=\"c-transform trf-key\">" + warn + table(v, ctx, true) + "</div>";
    },

    // one point per pair
    points: function (v) { return Math.max(1, C.view(v).rows.length); }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
