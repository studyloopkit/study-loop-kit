/* callout — summary.render(item, ctx) for the lesson summary (contract §4 "summary view", §8.9). The box in the
 * kind's colours, its heading in bold and the text on one line; a picture of the item (media) small inside it.
 * Always shown (display items are written for the summary), up to 4 per skill: remember and definition right under
 * the skill's name with its trick, careful at the end (the skill's "traps" are drawn the same way by the core), tip / did you know /
 * example small (two share a row). A text with a gap is a question, not a box: no view.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.callout = SLK.components.callout || {};

  var PLACE = { remember: "start", trick: "start", definition: "start", careful: "end" };
  var SMALL = { tip: true, did_you_know: true, example: true };

  C.summary = {
    always: true,
    max: 4,
    render: function (item, ctx) {
      var text = C.lines(item).join(" ");
      if (!text || ctx.gap(text)) return null;
      var kind = C.kinds.indexOf(item.kind) >= 0 ? item.kind : "remember";
      var pic = item.media && typeof item.media === "object" ? ctx.picture(item.media, { maxH: ctx.screen ? "120px" : "22mm" }) : "";
      var r = { html: C.box(item, ctx, { pic: pic }), cls: "co-sm co-sm-" + kind, speech: [C.head(item, ctx) + ": " + C.lines(item).join(". ")] };
      if (SMALL[kind] && !pic) r.size = "s";
      if (PLACE[kind]) r.place = PLACE[kind];
      if (pic) r.media = true;
      return r;
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
