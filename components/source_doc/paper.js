/* source_doc — paper.render / paper.key / paper.points (contract §4). Pure strings, no DOM.
 * The sheet: the instruction, the document box, then each question numbered 1, 2, 3 with its OWN component's paper
 * part (ctx.number = its number). The number is drawn by CSS from data-n (no child element), so the paper shell can
 * cut a tall item between questions; the first question stays with the document (break-before: avoid). A question
 * its component fails to draw is a short note, never a crash. Key: the numbered keys. Points: the sum of the parts'.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.source_doc = SLK.components.source_doc || {};

  function part(p, ctx, which) {
    var comp = SLK.components[p.type], sctx = C.sub(ctx, p.n);
    try {
      return comp.paper[which](p, sctx);
    } catch (e) {
      return "<p class=\"sd-fail\">" + SLK.kit.esc(C.text(ctx).fail) + "</p>";
    }
  }

  function list(v, ctx, which) {
    return v.parts.map(function (p) {
      return "<div class=\"sd-q\" data-n=\"" + SLK.kit.esc(C.num(p.n, ctx)) + "\">" + part(p, ctx, which) + "</div>";
    }).join("");
  }

  C.paper = {
    render: function (v, ctx) {
      v = C.view(v);
      return "<div class=\"c-source_doc sd-paper\">" +
        "<p class=\"sd-prompt\" dir=\"auto\">" + SLK.kit.show(v.prompt || C.text(ctx).prompt, ctx) + "</p>" +
        C.doc(v, ctx) + list(v, ctx, "render") + "</div>";
    },
    key: function (v, ctx) {
      v = C.view(v);
      var warn = v.problem ? "<p class=\"sd-warn\">" + SLK.kit.esc(C.text(ctx).broken) + "</p>" : "";
      return "<div class=\"c-source_doc sd-key\">" + warn + list(v, ctx, "key") + "</div>";
    },
    points: function (v) {
      v = C.view(v);
      var s = 0;
      v.parts.forEach(function (p) { s += C.partPoints(p); });
      return s > 0 ? s : 1;
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
