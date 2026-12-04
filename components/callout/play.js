/* callout — play.mount(el, variant, ctx) (contract §4, display-only). The app's card: the box with its heading above
 * the text. Nothing to answer: the play shell shows "Next" at once and records nothing, so report is never called.
 * The box is SLK.components.callout.box (every lesson text escaped there); the shell draws the item's media above it.
 * The card's styles are summary.css (one stylesheet for the box everywhere): prepended to this component's css here,
 * once, so SLK.paper.css() carries them into the app.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.callout = SLK.components.callout || {};

  if (typeof C.summaryCss === "string" && C.summaryCss && String(C.css || "").indexOf(C.summaryCss) < 0) C.css = C.summaryCss + "\n" + (C.css || "");

  C.play = {
    mount: function (el, v, ctx) {
      var doc = el.ownerDocument, box = doc.createElement("div");
      box.className = "co-play";
      box.setAttribute("dir", ctx.dir || "rtl");
      box.innerHTML = C.box(v, ctx, { block: true }); // escaped strings only (draw.js)
      el.appendChild(box);
      return { destroy: function () { if (box.parentNode) box.parentNode.removeChild(box); } };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
