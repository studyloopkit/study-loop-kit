/* quran — summary.render(item, ctx) (contract §4, §8.9): the verses to learn, in full, with their numbers (always
 * shown: the text the child memorises). The device voice never reads them: no speech lines. */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.quran = SLK.components.quran || {};

  C.summary = {
    always: true,
    max: 2,
    render: function (item, ctx) {
      var v = C.sample(item, null);
      if (v.problem || !v.verses.length) return null;
      v.words = v.verses.map(function (x) { return String(x.text).split(" ").map(function (w) { return { w: w }; }); });
      var r = { html: "<div class=\"c-quran qr-sum\">" + C.head(v, ctx) + C.verses(v, ctx, {}) + "</div>", size: "l", place: "start", speech: [] };
      if (typeof item.prompt === "string" && item.prompt) r.caption = item.prompt;
      return r;
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
