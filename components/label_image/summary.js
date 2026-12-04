/* label_image — summary.render(item, ctx) for the lesson summary (contract §4 "summary view", §8.9). Pure: an HTML
 * string, no DOM; every lesson text through SLK.kit.show. The revision view is a CALLOUT DIAGRAM: the picture with
 * every name on its spot (a dot, a leader line, the name beside the picture), drawn by the shared
 * SLK.kit.callouts (the same drawing as the diagram's picture callouts). The picture IS the revision, so it is shown
 * outside the skill's budget (`always`, one per skill), wide; on a phone, numbers on the picture and a numbered list
 * of the names under it. Without the picture on this device: the names in
 * reading order (top to bottom), so what the child learns is still there. A name with a gap: no view.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.label_image = SLK.components.label_image || {};

  function str(v) { return typeof v === "string" ? v.replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "") : ""; }
  function pct(v) { var n = typeof v === "number" ? v : Number(v); return isFinite(n) ? Math.max(0, Math.min(100, n)) : 50; }

  C.summary = {
    always: true,
    max: 1,
    render: function (item, ctx) {
      var K = SLK.kit, labels = item.labels && typeof item.labels === "object" && !Array.isArray(item.labels) ? item.labels : {};
      var spots = [];
      Object.keys(labels).forEach(function (name) {
        var p = labels[name];
        if (!str(name) || !Array.isArray(p) || p.length !== 2) return;
        spots.push({ text: str(name), x: pct(p[0]), y: pct(p[1]) });
      });
      if (spots.length < 2 || spots.some(function (s) { return ctx.gap(s.text); })) return null;
      // reading order, as the sheet numbers them: top to bottom, then left to right
      spots.sort(function (a, b) { return Math.abs(a.y - b.y) > 3 ? a.y - b.y : a.x - b.x; });
      var alt = str(item.alt), url = typeof C.url === "function" ? C.url(item, ctx) : null;
      var pic = { image: item.image, alt: alt };
      var fig = url && K.callouts ? K.callouts(pic, url, spots,
        { ctx: ctx, width: ctx.screen ? "56%" : "38%", maxH: ctx.screen ? "320px" : "52mm", cls: "smli-fig" }) : "";
      // on a screen that may be a phone: under 560 px, numbers beside the picture and the names in a numbered list
      // under it (full names beside it would run off a 360 px screen); the same drawing as the diagram's picture
      if (fig && ctx.screen) {
        fig = "<div class=\"smli-wide\">" + fig + "</div><div class=\"smli-narrow\">" +
          K.callouts(pic, url, spots.map(function (s, k) { return { x: s.x, y: s.y, text: String(k + 1) }; }),
            { ctx: ctx, width: "62%", maxH: "320px", cls: "smli-fig" }) +
          "<ol class=\"smli-legend\">" + spots.map(function (s) { return "<li dir=\"auto\">" + K.show(s.text, ctx) + "</li>"; }).join("") + "</ol></div>";
      }
      var html = fig || "<p class=\"smli-names\">" + spots.map(function (s) {
        return "<span dir=\"auto\">" + K.show(s.text, ctx) + "</span>";
      }).join("") + "</p>";
      var sep = /^ar/.test(ctx.lang) ? "، " : ", ";
      return { html: html, cls: "smli-box", size: fig ? "l" : "m", caption: alt || str(item.prompt),
        speech: [spots.map(function (s) { return s.text; }).join(sep)] };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
