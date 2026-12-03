/* clock — paper.render / paper.key (contract §4). Pure strings, no DOM.
 * read: each clock with its hands, then "…… h …… min" to write; set: the time written under an empty dial (the
 * child draws the hands). The key gives the times, and for set the dials with their hands. One point per clock.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.clock = SLK.components.clock || {};

  function sheet(v, ctx, fill) {
    var K = SLK.kit, tx = C.text(ctx), qs = v.qs || [];
    var list = qs.map(function (q, i) {
      var face, under;
      if (v.task === "set") {
        face = C.svgHtml(C.face(fill ? q.h : null, q.m, ctx));
        under = "<span class=\"ck-time\">" + K.show(C.timeText(q.h, q.m, ctx), ctx) + "</span>";
      } else {
        face = C.svgHtml(C.face(q.h, q.m, ctx));
        under = fill ? "<span class=\"ck-time\">" + K.show(C.timeText(q.h, q.m, ctx), ctx) + "</span>" :
          "<span class=\"ck-write\"><span class=\"ck-dots\"></span> " + K.esc(tx.h) + (v.step < 60 ? " <span class=\"ck-dots\"></span> " + K.esc(tx.m) : "") + "</span>";
      }
      return "<div class=\"ck-one\"><b class=\"ck-no\">" + K.show(String(i + 1), ctx) + "</b>" + face + under + "</div>";
    }).join("");
    return "<div class=\"c-clock" + (fill ? " ck-key" : "") + "\">" +
      (fill ? "" : "<p class=\"ck-q\">" + K.show(v.prompt || tx.prompt, ctx) + "</p><p class=\"ck-how\">" +
        K.esc(v.task === "set" ? tx.setPaper : tx.read) + "</p>") +
      "<div class=\"ck-grid\">" + list + "</div></div>";
  }

  C.paper = {
    render: function (v, ctx) { return sheet(v, ctx, false); },
    key: function (v, ctx) { return sheet(v, ctx, true); },
    points: function (v) { return Math.max(1, (v.qs || []).length); }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
