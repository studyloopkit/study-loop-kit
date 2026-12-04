/* diagram — play.mount(el, variant, ctx) (contract §4, display-only). The app's card: the title, then the drawing
 * (draw.js: every lesson text escaped there). Nothing to answer: the shell shows "Next" and records nothing. A picture
 * diagram draws its own media with its callouts (C.ownMedia: the shell does not draw it above). The drawing's styles
 * are summary.css (one stylesheet everywhere): prepended to this component's css here, once, for SLK.paper.css().
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.diagram = SLK.components.diagram || {};

  if (typeof C.summaryCss === "string" && C.summaryCss && String(C.css || "").indexOf(C.summaryCss) < 0) C.css = C.summaryCss + "\n" + (C.css || "");

  C.play = {
    mount: function (el, v, ctx) {
      if (v.problem) throw new Error(v.problem);
      var doc = el.ownerDocument, K = SLK.kit, w = C.view(v), box = doc.createElement("div");
      box.className = "dg-play";
      box.setAttribute("dir", ctx.dir || "rtl");
      if (w.title) {
        var h = doc.createElement("p");
        h.className = "dg-title";
        h.setAttribute("dir", "auto");
        h.textContent = K.digits(w.title, ctx);
        box.appendChild(h);
      }
      var fig = doc.createElement("div");
      var o = { maxH: "46vh", width: "52%" };
      // escaped strings only (draw.js, SLK.kit.callouts); a picture: numbers and a list on a phone
      fig.innerHTML = (w.kind === "picture" && !w.problem && C.pictureScreen(w, ctx, o)) || C.draw(v, ctx, o);
      box.appendChild(fig);
      el.appendChild(box);
      return { destroy: function () { if (box.parentNode) box.parentNode.removeChild(box); } };
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
