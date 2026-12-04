/* diagram — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the same
 * t, every lesson text escaped. The same drawing as the summary and the app (draw.js), large on the board, revealed
 * in reading order with its lines drawing themselves (SLK.act): a map's centre pops, then each branch's curved line
 * draws from the centre and its box pops at the end; a flow's steps one by one, the arrow that leads to each drawing
 * itself first (a cycle's way back last); a picture's labels one by one: the dot, its leader line drawing out, the
 * label popping at its end (the labels keep their places; the film shows no plain picture before it: "own_media").
 * At t = 1 everything is shown, nothing moves. The slide's css starts from summary.css.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.diagram = SLK.components.diagram || {};

  C.slide = {
    css: (typeof C.summaryCss === "string" ? C.summaryCss + "\n" : "") + [
      ".sl-diagram .sld-fig{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center}",
      ".sl-diagram .dg{--dgc:var(--fs-accent,#0b6e60);--dgs:#e3f3ef;font-size:30px}",
      ".sl-diagram .dg-g{width:1160px;max-width:100%;margin:0 auto}",
      ".sl-diagram .dg-g>.dg-br,.sl-diagram .dg-g>.dg-centre{margin:8px 0}",
      ".sl-diagram .dg-centre{font-size:38px;padding:14px 28px;border-radius:22px;max-width:340px}",
      ".sl-diagram .dg-br{--c:#0b6e60;border-width:3px;border-radius:18px;padding:6px 20px 8px;max-width:360px}",
      ".sl-diagram .dg-lines{stroke-width:4px}",
      ".sl-diagram .dg-row{justify-content:center;row-gap:24px}",
      ".sl-diagram .dg-step{font-size:34px;padding:8px 22px;border-width:3px;border-radius:18px;gap:12px;background:#fff;color:#2b2620}",
      ".sl-diagram .dg-link{margin:0 10px}.sl-diagram .dg-link small{font-size:22px}",
      ".sl-diagram .dg-arw{width:64px;height:26px}",
      ".sl-diagram .dg-pic{font-size:36px}",
      ".sl-diagram .dg-labels{font-size:32px}",
      ".sl-diagram .dg-step{transform-origin:50% 50%}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, w = C.view(v);
      if (w.problem) return F.paperSlide(v, ctx, t);
      var head = F.ease(F.phase(t, 0, 0.12)), html;
      // SLK.act: a map's centre pops, then each branch's line draws itself and its box pops at its end; a flow's arrows
      // draw themselves, each step popping at the head; a picture's dots show, their leader lines draw and the labels pop
      var A = SLK.act;
      if (w.kind === "map") {
        var p = [A.win(t, 0.06, 0.2)].concat(A.stagger(t, w.branches.length, 0.22, 0.9));
        html = C.map({ centre: w.centre, branches: w.branches }, ctx, { p: p, act: true });
      } else if (w.kind === "flow") {
        var fp = A.stagger(t, w.steps.length + (w.cycle ? 1 : 0), 0.1, 0.9);
        fp[0] = A.win(fp[0], 0, 0.6); // the first step has no arrow before it: it pops straight away
        html = C.flow(w, ctx, { p: fp, act: true });
      } else {
        var rs = A.stagger(t, w.spots.length, 0.22, 0.9);
        html = C.picture(w, ctx, { maxH: "520px", width: "58%", color: "#0b6e60", reveal: rs }) || labelList(w, ctx, rs);
      }
      return "<div class=\"sl sl-diagram\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        (w.title ? "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(w.title, ctx) + "</div>" : "") +
        "<div class=\"sld-fig\">" + html + "</div></div>";
    }
  };

  // no picture on this device: the labels as their numbered list, each line popping in turn
  function labelList(w, ctx, rs) {
    var k = 0, html = C.labels(w, ctx);
    return html.replace(/<li dir="auto">/g, function () { return "<li dir=\"auto\"" + SLK.act.slide(rs[k++] || 0, ctx, 30) + ">"; });
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
