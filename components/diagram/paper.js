/* diagram — paper.render / paper.key (contract §4). A display-only item is never printed on a sheet
 * (SLK.paper.build leaves it out): render is the drawing as it would print (the goldens, the film's fallback), with
 * its title; key "". A picture diagram whose picture is not on the device prints its labels as a list.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.diagram = SLK.components.diagram || {};

  C.paper = {
    render: function (v, ctx) {
      var K = SLK.kit, w = C.view(v);
      return "<div class=\"c-diagram\">" + (w.title ? "<p class=\"dg-title\" dir=\"auto\">" + K.show(w.title, ctx) + "</p>" : "") + C.draw(v, ctx) + "</div>";
    },
    key: function () { return ""; }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
