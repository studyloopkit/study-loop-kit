/* match — summary.render(item, ctx) for the lesson summary (contract §4 "summary view", §8.9). Pure: an HTML string,
 * no DOM; every lesson text through SLK.kit.show. The revision view: the first 4 pairs (ctx.limits.pairs) as
 * "left ← right" chips, the optional column names above; on screen the rest (up to 9) behind «المَزيد» (ctx.more:
 * never on paper). A pair with a gap (…, __, {…}) is a question, not a fact: no view; fewer than 2 pairs: no view.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.match = SLK.components.match || {};

  function str(v) { return typeof v === "string" ? v.replace(/^\s+|\s+$/g, "") : ""; }
  function text(v) { return typeof v === "string" ? str(v) : v && typeof v === "object" && typeof v.text === "string" ? str(v.text) : ""; }

  C.summary = {
    render: function (item, ctx) {
      var K = SLK.kit, n = ctx.limits.pairs, more = ctx.limits.more;
      var pairs = [], gap = false;
      (Array.isArray(item.pairs) ? item.pairs : []).forEach(function (p) {
        if (!Array.isArray(p) || p.length !== 2) return;
        var a = text(p[0]), b = text(p[1]);
        if (ctx.gap(a) || ctx.gap(b)) gap = true;
        if (a && b) pairs.push([a, b]);
      });
      if (gap || pairs.length < 2) return null;
      var cols = Array.isArray(item.columns) && item.columns.length === 2 && text(item.columns[0]) && text(item.columns[1]) ? [text(item.columns[0]), text(item.columns[1])] : null;
      function pair(p) {
        return "<span class=\"sm-pair\"><b dir=\"auto\">" + K.show(p[0], ctx) + "</b><span class=\"sm-arrow\" aria-hidden=\"true\">" +
          ctx.arrow + "</span><span dir=\"auto\">" + K.show(p[1], ctx) + "</span></span>";
      }
      var shown = pairs.slice(0, n);
      var html = (cols ? "<p class=\"sm-cols\"><span>" + K.show(cols[0], ctx) + "</span><span class=\"sm-arrow\" aria-hidden=\"true\">" +
        ctx.arrow + "</span><span>" + K.show(cols[1], ctx) + "</span></p>" : "") +
        "<p class=\"sm-plist\">" + shown.map(pair).join("") + "</p>" + ctx.more(pairs.slice(n, n + more), pair);
      return { html: html, cls: "sm-pairs", caption: str(item.prompt),
        speech: shown.map(function (p) { return p[0] + ": " + p[1]; }) };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
