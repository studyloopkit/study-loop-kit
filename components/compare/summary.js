/* compare — summary.render(item, ctx) for the lesson summary (contract §4 "summary view", §8.9). Pure: an HTML
 * string, no DOM; every lesson text through SLK.kit.show. The revision view: the comparison table filled in (the
 * two things as column heads, one row per attribute, the first right word of each cell; a row with the same
 * answer twice is left out), as the paper key draws it, in the skill's colours. Up to 6 rows on paper; on screen
 * the other rows behind «المَزيد» (ctx.more). A text with a gap (…, __) is a question, not a fact: no view; fewer
 * than 2 full rows: no view.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.compare = SLK.components.compare || {};

  var ROWS = 6;
  function str(v) { return typeof v === "string" ? v.replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "") : ""; }
  function norm(s) { return typeof C.norm === "function" ? C.norm(s) : s; }
  // "{a|b}" -> "a" (the first right word, as the key prints it first)
  function first(s) {
    if (SLK.compare && typeof SLK.compare.alternatives === "function") { var a = SLK.compare.alternatives(s); return str(a[0]); }
    return str(s);
  }

  C.summary = {
    render: function (item, ctx) {
      var K = SLK.kit, th = Array.isArray(item.things) ? item.things.map(str) : [];
      if (th.length !== 2 || !th[0] || !th[1] || th.some(ctx.gap)) return null;
      var rows = [], bad = false;
      (Array.isArray(item.rows) ? item.rows : []).forEach(function (r) {
        if (!Array.isArray(r) || r.length < 3) return;
        var row = [str(r[0]), first(r[1]), first(r[2])];
        if (row.some(ctx.gap)) bad = true;
        // a row whose two cells are the same is broken (the loader refuses it): never printed as a fact
        if (row[0] && row[1] && row[2] && norm(row[1]) !== norm(row[2])) rows.push(row);
      });
      if (bad || rows.length < 2) return null;
      function tr(r) {
        return "<tr><th scope=\"row\" dir=\"auto\">" + K.show(r[0], ctx) + "</th><td dir=\"auto\">" + K.show(r[1], ctx) +
          "</td><td dir=\"auto\">" + K.show(r[2], ctx) + "</td></tr>";
      }
      var shown = rows.slice(0, ROWS), rest = rows.slice(ROWS, ROWS + ctx.limits.more);
      var html = "<table class=\"smc-grid\"><thead><tr><th class=\"smc-corner\"></th><th dir=\"auto\">" + K.show(th[0], ctx) +
        "</th><th dir=\"auto\">" + K.show(th[1], ctx) + "</th></tr></thead><tbody>" + shown.map(tr).join("") + "</tbody></table>" +
        ctx.more(rest, function (r) {
          return "<p class=\"smc-more\"><b dir=\"auto\">" + K.show(r[0], ctx) + "</b> <span dir=\"auto\">" + K.show(th[0], ctx) + ": " +
            K.show(r[1], ctx) + "</span> · <span dir=\"auto\">" + K.show(th[1], ctx) + ": " + K.show(r[2], ctx) + "</span></p>";
        });
      var sep = /^ar/.test(ctx.lang) ? "، " : ", ";
      return { html: html, cls: "smc-box", caption: str(item.prompt),
        speech: shown.map(function (r) { return r[0] + ": " + th[0] + " " + r[1] + sep + th[1] + " " + r[2]; }) };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
