/* choice — paper.render / paper.key (contract §4). Pure strings, no DOM. Every lesson text goes through
 * SLK.kit.show (escape + digits). The sheet: the question, one line of instruction, the options each with a box to
 * tick. Short options sit side by side, long ones one per line. A picture option shows its picture only when the
 * shell gives ctx.assetUrl; its text is always printed.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.choice = SLK.components.choice || {};

  function picture(o, ctx) {
    var url = C.imageUrl(o, ctx), K = SLK.kit;
    if (!url) return "";
    return "<img class=\"ch-img\" src=\"" + K.esc(url) + "\" alt=\"" + K.show(o.alt || o.text, ctx) + "\">";
  }

  C.paper = {
    render: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx);
      v = C.view(v);
      var pics = v.options.some(function (o) { return !!C.imageUrl(o, ctx); });
      var cls = "ch-opts" + (pics ? " ch-pics" : C.short(v) ? " ch-short" : " ch-long");
      var opts = v.options.map(function (o) {
        return "<li><i class=\"ch-bx\"></i>" + picture(o, ctx) + "<span class=\"ch-t\" dir=\"auto\">" + K.show(o.text, ctx) + "</span></li>";
      }).join("");
      return "<div class=\"c-choice\">" +
        "<p class=\"ch-q\" dir=\"auto\">" + K.show(v.question, ctx) + "</p>" +
        "<p class=\"ch-how\">" + K.esc(v.multi ? tx.paperN : tx.paper1) + "</p>" +
        "<ul class=\"" + cls + "\">" + opts + "</ul>" +
        "</div>";
    },

    key: function (v, ctx) {
      var K = SLK.kit;
      v = C.view(v);
      if (v.problem) return "<div class=\"c-choice ch-key\"><p class=\"ch-warn\">" + K.esc(C.text(ctx).broken) + "</p></div>";
      return "<div class=\"c-choice ch-key\"><p>✓ " +
        v.answer.map(function (a) { return "<b dir=\"auto\">" + K.show(a, ctx) + "</b>"; }).join(" · ") + "</p></div>";
    },

    // one point; with several right options, one point per right option
    points: function (v) {
      v = C.view(v);
      return v.multi ? v.answer.length : 1;
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
