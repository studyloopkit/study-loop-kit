/* order_write — summary.render(item, ctx) for the lesson summary (contract §4 "summary view", §8.9). Pure: the events
 * in their right order as one line of numbered chips (the reading direction: oldest first, on the right in Arabic).
 * null for fewer than 2 events or an event with a gap (a question, not a fact).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.order_write = SLK.components.order_write || {};

  C.summary = {
    render: function (item, ctx) {
      var K = SLK.kit, ev = C.events(item).map(function (s) { return s.trim(); }).slice(0, ctx.limits.steps);
      if (ev.length < 2 || ev.some(ctx.gap)) return null;
      var html = "<ol class=\"smow-steps\">" + ev.map(function (s) { return "<li><span dir=\"auto\">" + K.show(s, ctx) + "</span></li>"; }).join("") + "</ol>";
      return { html: html, cls: "smow" + (item.timeline === true ? " smow-tl" : ""), caption: typeof item.prompt === "string" ? item.prompt.trim() : "",
        speech: [ev.join(ctx.lang === "ar" ? "، " : ", ")] };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
