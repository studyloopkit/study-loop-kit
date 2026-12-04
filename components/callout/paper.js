/* callout — paper.render / paper.key (contract §4). A display-only item is never printed on a sheet
 * (SLK.paper.build leaves it out); render is the box as it would print (the goldens, the film's fallback), key "".
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.callout = SLK.components.callout || {};

  C.paper = {
    render: function (v, ctx) { return C.box(v, ctx); },
    key: function () { return ""; }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
