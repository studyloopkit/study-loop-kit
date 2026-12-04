/* truefalse — summary.render(item, ctx) for the lesson summary (contract §4 "summary view", §8.9). Pure: an HTML
 * string, no DOM; every lesson text through SLK.kit.show. The revision view: WHAT IS TRUE, never the mistakes: the
 * true sentences, then the corrections of the false ones that carry one (["false", "corrected"]); a false sentence
 * without its correction is never printed. Up to 4 on paper, each with a tick; on screen the rest behind
 * «المَزيد». A sentence with a gap (…, __, {…}) is a question: no view; nothing true to show: no view.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.truefalse = SLK.components.truefalse || {};

  var SHOW = 4;
  function str(v) { return typeof v === "string" ? v.replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "") : ""; }

  C.summary = {
    spare: true,
    render: function (item, ctx) {
      var K = SLK.kit, list = [], seen = Object.create(null), bad = false;
      function add(s) {
        var t = str(s), k = typeof C.norm === "function" ? C.norm(t) : t;
        if (!t || seen[k]) return;
        if (ctx.gap(t)) bad = true;
        seen[k] = true;
        list.push(t);
      }
      (Array.isArray(item["true"]) ? item["true"] : []).forEach(add);
      (Array.isArray(item["false"]) ? item["false"] : []).forEach(function (f) { if (Array.isArray(f) && f.length === 2) add(f[1]); });
      if (bad || !list.length) return null;
      function li(t) { return "<li><span class=\"smtfx-ok\" aria-hidden=\"true\">✓</span><span dir=\"auto\">" + K.show(t, ctx) + "</span></li>"; }
      var shown = list.slice(0, SHOW);
      var html = "<ul class=\"smtfx-list\">" + shown.map(li).join("") + "</ul>" +
        ctx.more(list.slice(SHOW, SHOW + ctx.limits.more), function (t) { return "<p class=\"smtfx-more\" dir=\"auto\">✓ " + K.show(t, ctx) + "</p>"; });
      return { html: html, cls: "smtfx-box", speech: shown };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
