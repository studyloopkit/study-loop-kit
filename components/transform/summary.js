/* transform — summary.render(item, ctx) for the lesson summary (contract §4 "summary view", §8.9). Pure: an HTML
 * string, no DOM; every lesson text through SLK.kit.show. The revision view: the rule as a small two-column table,
 * as the paper key draws it ("from | ← | to" heads, one base → result per row, the first right result of "{a|b}"),
 * the first 4 pairs (ctx.limits.pairs); on screen the rest (up to 9) behind «المَزيد». Small (`size: "s"`): two
 * small views of a skill share a row. A pair whose base is already its result is left out. A text with a gap
 * (…, __): no view; fewer than 2 pairs: no view.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.transform = SLK.components.transform || {};

  function str(v) { return typeof v === "string" ? v.replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "") : ""; }
  function first(s) { var a = typeof C.alts === "function" ? C.alts(s) : [s]; return str(a[0]); }

  C.summary = {
    render: function (item, ctx) {
      var K = SLK.kit, from = str(item.from), to = str(item.to), pairs = [], bad = false;
      if (!from || !to || ctx.gap(from) || ctx.gap(to)) return null;
      (Array.isArray(item.pairs) ? item.pairs : []).forEach(function (p) {
        if (!Array.isArray(p) || p.length !== 2) return;
        var a = str(p[0]), b = first(p[1]);
        if (ctx.gap(a) || ctx.gap(b)) bad = true;
        // a base that is already its result is broken (the loader refuses it): never printed as a fact
        if (a && b && !(typeof C.norm === "function" && C.norm(a, item) === C.norm(b, item))) pairs.push([a, b]);
      });
      if (bad || pairs.length < 2) return null;
      var n = ctx.limits.pairs, shown = pairs.slice(0, n);
      function tr(p) {
        return "<tr><td dir=\"auto\">" + K.show(p[0], ctx) + "</td><td class=\"smtf-ar\" aria-hidden=\"true\">" + ctx.arrow +
          "</td><td dir=\"auto\"><b>" + K.show(p[1], ctx) + "</b></td></tr>";
      }
      var html = "<table class=\"smtf-grid\"><thead><tr><th dir=\"auto\">" + K.show(from, ctx) + "</th><th class=\"smtf-ar\"></th><th dir=\"auto\">" +
        K.show(to, ctx) + "</th></tr></thead><tbody>" + shown.map(tr).join("") + "</tbody></table>" +
        ctx.more(pairs.slice(n, n + ctx.limits.more), function (p) {
          return "<p class=\"smtf-more\"><span dir=\"auto\">" + K.show(p[0], ctx) + "</span> <span class=\"sm-arrow\" aria-hidden=\"true\">" + ctx.arrow +
            "</span> <b dir=\"auto\">" + K.show(p[1], ctx) + "</b></p>";
        });
      return { html: html, cls: "smtf-box", size: "s", caption: str(item.prompt),
        speech: [from + (/^ar/.test(ctx.lang) ? "، " : ", ") + to].concat(shown.map(function (p) { return p[0] + ": " + p[1]; })) };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
