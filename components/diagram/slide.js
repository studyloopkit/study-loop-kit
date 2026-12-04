/* diagram — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the same
 * t, every lesson text escaped. The same drawing as the summary and the app (draw.js), large on the board, revealed
 * in reading order: a map's centre, then each branch with its line; a flow's steps one by one, each with the arrow
 * that leads to it (a cycle's way back last); a picture's labels one by one beside it (every dot shown at once, the
 * labels keep their places; the film shows no plain picture before it: "own_media"). At t = 1 everything is shown, nothing moves. The slide's css starts from summary.css.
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
      ".sl-diagram .dg-labels{font-size:32px}"
    ].join("\n"),

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, w = C.view(v);
      if (w.problem) return F.paperSlide(v, ctx, t);
      var head = F.ease(F.phase(t, 0, 0.12)), html;
      if (w.kind === "map") {
        var p = [F.ease(F.phase(t, 0.06, 0.2))].concat(F.steps(t, w.branches.length, 0.22, 0.9));
        html = C.map({ centre: w.centre, branches: w.branches }, ctx, { p: p });
      } else if (w.kind === "flow") {
        html = C.flow(w, ctx, { p: F.steps(t, w.steps.length + (w.cycle ? 1 : 0), 0.1, 0.9) });
      } else {
        var shown = 0;
        F.steps(t, w.spots.length, 0.22, 0.9).forEach(function (x) { if (x > 0.5) shown++; });
        html = C.picture(w, ctx, { maxH: "520px", width: "58%", color: "#0b6e60", shown: shown }) || C.labels(w, ctx);
      }
      return "<div class=\"sl sl-diagram\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        (w.title ? "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(w.title, ctx) + "</div>" : "") +
        "<div class=\"sld-fig\">" + html + "</div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
