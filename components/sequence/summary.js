/* sequence — summary.render(item, ctx) for the lesson summary (contract §4 "summary view", §8.9). Pure: an HTML
 * string, no DOM; every lesson text through SLK.kit.show. The revision view: the steps in their right order, one
 * compact line of numbered chips (a time line keeps the lesson's direction: oldest first, on the right in Arabic),
 * with the optional end names above. An order to learn (the months, the parts of the day) is always shown
 * (`always`, up to 5 per skill). A step with a gap (…, __, {…}) is a question, not a fact: no view.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.sequence = SLK.components.sequence || {};

  function str(v) { return typeof v === "string" ? v.replace(/^\s+|\s+$/g, "") : ""; }
  function text(v) { return typeof v === "string" ? str(v) : v && typeof v === "object" && typeof v.text === "string" ? str(v.text) : ""; }

  C.summary = {
    always: true,
    max: 5,
    render: function (item, ctx) {
      var K = SLK.kit;
      var steps = (Array.isArray(item.steps) ? item.steps : []).map(text).filter(Boolean).slice(0, ctx.limits.steps);
      if (steps.length < 2 || steps.some(ctx.gap)) return null;
      var ends = Array.isArray(item.ends) && item.ends.length === 2 && text(item.ends[0]) && text(item.ends[1]) ? [text(item.ends[0]), text(item.ends[1])] : null;
      var html = (ends ? "<p class=\"sm-ends\"><span>" + K.show(ends[0], ctx) + "</span><span class=\"sm-arrow\" aria-hidden=\"true\">" +
        ctx.arrow + "</span><span>" + K.show(ends[1], ctx) + "</span></p>" : "") +
        "<ol class=\"sm-steps\">" + steps.map(function (s) { return "<li><span dir=\"auto\">" + K.show(s, ctx) + "</span></li>"; }).join("") + "</ol>";
      return { html: html, cls: "sm-seq" + (item.timeline === true ? " sm-timeline" : ""), caption: str(item.prompt),
        speech: [steps.join("، ")] };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
