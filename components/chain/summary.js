/* chain — summary.render(item, ctx) for the lesson summary (contract §4 "summary view", §8.9). Pure: an HTML string,
 * no DOM; every lesson text through SLK.kit.show. The revision view: the whole chain in arrow order (cause → effect,
 * the eaten → its eater), cards joined by arrows in the reading direction (right to left in Arabic), the arrow word
 * on every arrow, as the slide ends; the wrong cards (`extra`) are never shown. A step with a gap (…, __, {…}) is a
 * question, not a fact: no view; fewer than 3 steps or a step written twice: no view.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.chain = SLK.components.chain || {};

  function str(v) { return typeof v === "string" ? v.replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "") : ""; }

  C.summary = {
    render: function (item, ctx) {
      var K = SLK.kit, steps = (Array.isArray(item.steps) ? item.steps : []).map(str).filter(Boolean).slice(0, ctx.limits.steps);
      var word = str(item.arrow);
      if (steps.length < 3 || steps.some(ctx.gap) || ctx.gap(word)) return null;
      // a step written twice makes no chain (the loader refuses it): no view
      var seen = Object.create(null);
      if (steps.some(function (s) { var k = typeof C.norm === "function" ? C.norm(s) : s; if (seen[k]) return true; seen[k] = true; return false; })) return null;
      var link = "<span class=\"smch-link\" aria-hidden=\"true\">" + (word ? "<small dir=\"auto\">" + K.show(word, ctx) + "</small>" : "") +
        "<b>" + ctx.arrow + "</b></span>";
      var html = "<p class=\"smch-row\">" + steps.map(function (s, k) {
        // an arrow stays with the step it points to (a line never ends on an arrow)
        var step = "<span class=\"smch-step\" dir=\"auto\">" + K.show(s, ctx) + "</span>";
        return k ? "<span class=\"smch-pair\">" + link + step + "</span>" : step;
      }).join("") + "</p>";
      var sep = /^ar/.test(ctx.lang) ? "، " : ", ";
      var said = word ? steps.slice(1).map(function (s, k) { return steps[k] + " " + word + " " + s; }).join(sep) : steps.join(sep);
      return { html: html, cls: "smch-box", caption: str(item.prompt), speech: [said] };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
