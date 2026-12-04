/* classify — summary.render(item, ctx) for the lesson summary (contract §4 "summary view", §8.9). Pure: an HTML
 * string, no DOM; every lesson text through SLK.kit.show. The revision view: each group with its first 3 members
 * (ctx.limits.members); on screen the rest (up to 9) behind «المَزيد» (ctx.more: never on paper). A name or member
 * with a gap (…, __, {…}) is a question, not a fact: no view; fewer than 2 groups: no view.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.classify = SLK.components.classify || {};

  function str(v) { return typeof v === "string" ? v.replace(/^\s+|\s+$/g, "") : ""; }
  function text(v) { return typeof v === "string" ? str(v) : v && typeof v === "object" && typeof v.text === "string" ? str(v.text) : ""; }

  C.summary = {
    render: function (item, ctx) {
      var K = SLK.kit, n = ctx.limits.members, more = ctx.limits.more;
      if (!item.groups || typeof item.groups !== "object" || Array.isArray(item.groups)) return null;
      var groups = [], bad = false;
      Object.keys(item.groups).forEach(function (name) {
        var list = Array.isArray(item.groups[name]) ? item.groups[name].map(text).filter(Boolean) : [];
        if (ctx.gap(name) || list.some(ctx.gap)) bad = true;
        if (str(name) && list.length) groups.push({ name: str(name), members: list.slice(0, n), more: list.slice(n, n + more) });
      });
      if (bad || groups.length < 2) return null;
      var html = groups.map(function (g) {
        return "<p class=\"sm-group\"><b class=\"sm-gname\" dir=\"auto\">" + K.show(g.name, ctx) + "</b> <span class=\"sm-members\">" +
          g.members.map(function (m) { return "<span dir=\"auto\">" + K.show(m, ctx) + "</span>"; }).join("") + "</span>" +
          ctx.more(g.more, function (m) { return "<span class=\"sm-mi\" dir=\"auto\">" + K.show(m, ctx) + "</span>"; }) + "</p>";
      }).join("");
      return { html: html, cls: "sm-groups", caption: str(item.prompt),
        speech: groups.map(function (g) { return g.name + ": " + g.members.join("، "); }) };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
