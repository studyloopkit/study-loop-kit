/* trace_write — paper.render / paper.key (contract §4). Pure strings. The sheet: the instruction, the title, each
 * line in hollow grey letters to write over with `copies` writing lines under it, then the checklist with boxes the
 * child ticks. The key: the text in black (the model) and what the adult looks at. Points: 2. */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.trace_write = SLK.components.trace_write || {};

  C.paper = {
    render: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx);
      v = C.view(v);
      return "<div class=\"c-trace_write tw-paper\"><p class=\"tw-q\" dir=\"auto\">" + K.show(v.prompt || tx.prompt, ctx) + "</p>" +
        (v.title ? "<p class=\"tw-title\" dir=\"auto\">" + K.show(v.title, ctx) + "</p>" : "") +
        (v.lines.length ? C.draw(v, ctx, { trace: true, lines: true }) : "") +
        "<div class=\"tw-check\"><p class=\"tw-ch\">" + K.esc(tx.check) + "</p>" + C.checklist(v, ctx) + "</div></div>";
    },
    key: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx);
      v = C.view(v);
      return "<div class=\"c-trace_write tw-key\">" + (v.problem ? "<p class=\"tw-warn\">" + K.esc(tx.broken) + "</p>" : "") +
        (v.title ? "<p class=\"tw-title\" dir=\"auto\">" + K.show(v.title, ctx) + "</p>" : "") +
        (v.lines.length ? C.draw(v, ctx, {}) : "") + "<p class=\"tw-hint\">" + K.esc(tx.key) + "</p></div>";
    },
    points: function () { return 2; }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
