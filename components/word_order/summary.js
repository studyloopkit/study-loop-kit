/* word_order — summary.render(item, ctx) for the lesson summary (contract §4 "summary view", §8.9). Pure: an HTML
 * string, no DOM; every lesson text through SLK.kit.show. The revision view: the model sentences, written right
 * (the first order of each entry, the " / " that keep words together removed, by the component's own C.parse), up
 * to 3 on paper; on screen the rest behind «المَزيد». The child reads how a good sentence is built. Each sentence
 * keeps its own direction (an English sentence in an Arabic lesson stays left to right). A sentence with a gap
 * (…, __, {…}) or one that cannot be read: no view.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.word_order = SLK.components.word_order || {};

  var SHOW = 3;

  C.summary = {
    spare: true,
    render: function (item, ctx) {
      var K = SLK.kit, list = [], bad = false;
      (Array.isArray(item.sentences) ? item.sentences : []).forEach(function (s, i) {
        if (typeof s !== "string") return;
        var p = typeof C.parse === "function" ? C.parse(s, i + 1, false) : null;
        var text = p && p.line ? p.line.sentence : "";
        if (!text) return;
        if (ctx.gap(text)) bad = true;
        list.push(text);
      });
      if (bad || !list.length) return null;
      function li(t) { return "<li dir=\"auto\">" + K.show(t, ctx) + "</li>"; }
      var shown = list.slice(0, SHOW);
      var html = "<ul class=\"smwo-list\">" + shown.map(li).join("") + "</ul>" +
        ctx.more(list.slice(SHOW, SHOW + ctx.limits.more), function (t) { return "<p class=\"smwo-more\" dir=\"auto\">" + K.show(t, ctx) + "</p>"; });
      return { html: html, cls: "smwo-box", speech: shown };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
