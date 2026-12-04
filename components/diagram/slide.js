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

  // the letters a reader sees (Arabic vowel marks take no room on the line), and a text's width in em
  function vis(s) { return String(s || "").replace(/[\u064b-\u065f\u0670]/g, "").length; }
  function em(s) { s = String(s || ""); return vis(s) * (/[\u0600-\u06ff]/.test(s) ? 0.56 : 0.62); }

  C.slide = {
    css: (typeof C.summaryCss === "string" ? C.summaryCss + "\n" : "") + [
      /* the drawing fills the board: a map as tall as the board (its boxes spread, its lines thick), a flow's steps as
         big tiles in one row when they fit, a picture as tall as the board; the boxes are cards (depth) */
      ".sl-diagram{gap:12px}",
      ".sl-diagram .sld-fig{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center}",
      ".sl-diagram .dg{--dgc:var(--fs-accent,#0b6e60);--dgs:#e3f3ef;font-size:1em;margin:0}",
      ".sl-diagram .dg-g{width:100%;margin:0 auto;grid-template-columns:36% 28% 36%;min-height:var(--sld-h,0px)}",
      ".sl-diagram .dg-g>.dg-br,.sl-diagram .dg-g>.dg-centre{margin:6px 0}",
      ".sl-diagram .dg-centre{font-size:1.3em;line-height:1.3;padding:.36em .8em .46em;border-radius:.7em;max-width:calc(100% - 20px);overflow-wrap:break-word;box-shadow:0 22px 34px -18px rgba(0,60,50,.7),inset 0 2px 0 rgba(255,255,255,.3),inset 0 -6px 0 rgba(0,0,0,.14)}",
      ".sl-diagram .dg-br{--c:#0b6e60;border-width:3px;border-radius:20px;padding:6px 20px 9px;max-width:calc(100% - 16px);overflow-wrap:break-word;background:linear-gradient(180deg,#fff 0%,#fffaf0 100%);color:#2b2620;box-shadow:0 18px 30px -18px rgba(110,60,10,.42),0 4px 10px -6px rgba(110,60,10,.2),inset 0 2px 0 rgba(255,255,255,.95),inset 0 -5px 0 rgba(214,160,80,.16)}",
      ".sl-diagram .dg-bn{font-size:1em}.sl-diagram .dg-bd{font-size:max(22px,.72em);line-height:1.3}",
      ".sl-diagram .dg-lines{stroke-width:5px}",
      ".sl-diagram .dg-row{justify-content:center;row-gap:30px}",
      ".sl-diagram .dg-step{font-size:1em;font-weight:700;line-height:1.3;min-height:2.5em;align-items:center;padding:.2em .55em .3em;border-width:3px;border-color:#0b6e60;border-radius:.55em;gap:.3em;background:linear-gradient(180deg,#fff 0%,#fffaf0 100%);color:#2b2620;box-shadow:0 18px 30px -18px rgba(110,60,10,.42),0 4px 10px -6px rgba(110,60,10,.2),inset 0 2px 0 rgba(255,255,255,.95),inset 0 -5px 0 rgba(214,160,80,.16);transform-origin:50% 50%}",
      ".sl-diagram .dg-sn{flex:none;display:inline-flex;align-items:center;justify-content:center;min-width:1.5em;height:1.5em;border-radius:50%;background:#0b6e60;color:#fff;font-size:.62em}",
      ".sl-diagram .dg-back{background:#eef7f4;border-style:dashed}",
      ".sl-diagram .dg-link{margin:0 8px}.sl-diagram .dg-link small{font-size:max(22px,.5em);white-space:nowrap}",
      ".sl-diagram .dg-arw{width:1.7em;min-width:56px;height:.7em;min-height:24px}",
      ".sl-diagram .dg-pic{font-size:34px}",
      ".sl-diagram .dg-nopic{align-self:center;min-width:62%;padding:18px 48px 24px;border:2px solid #eadfcb;border-radius:28px;background:linear-gradient(180deg,#fff 0%,#fffaf0 100%);color:#2b2620;box-shadow:0 18px 30px -18px rgba(110,60,10,.42),inset 0 2px 0 rgba(255,255,255,.95),inset 0 -5px 0 rgba(214,160,80,.16)}",
      ".sl-diagram .dg-alt{font-size:26px;margin:0 0 10px;color:#5b5248}",
      ".sl-diagram .dg-labels{font-size:1em;font-weight:600;line-height:1.5;padding-inline-start:1.4em}",
      ".fs-chalkboard .sl-diagram .dg-centre{color:#1e3b30}",
      ".slk-light .sl-diagram .dg-centre,.slk-light .sl-diagram .dg-br,.slk-light .sl-diagram .dg-step{box-shadow:none}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    // the zoom at which the slide, planned for the board's area (1152 x 482 px), fits a smaller w x h slot of a layout
    fit: function (v, ctx, w, h) { return Math.max(0.3, Math.min(1, w / 1152, h / 482)); },

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, w = C.view(v);
      if (w.problem) return F.paperSlide(v, ctx, t);
      var head = F.ease(F.phase(t, 0, 0.12)), html, fs = 34, tall = 0;
      var room = w.title ? 413 : 478; // the board under the title (px)
      // SLK.act: a map's centre pops, then each branch's line draws itself and its box pops at its end; a flow's arrows
      // draw themselves, each step popping at the head; a picture's dots show, their leader lines draw and the labels pop
      var A = SLK.act;
      if (w.kind === "map") {
        var p = [A.win(t, 0.06, 0.2)].concat(A.stagger(t, w.branches.length, 0.22, 0.9));
        html = C.map({ centre: w.centre, branches: w.branches }, ctx, { p: p, act: true });
        // the largest type at which the fullest side fits the board (a box: its name, its details on one or two lines)
        var m = Math.ceil(w.branches.length / 2), sizes = [44, 40, 36, 32, 30, 28, 26];
        fs = 24;
        for (var z = 0; z < sizes.length; z++) {
          var f = sizes[z], df = Math.max(22, f * 0.72), boxH = 0;
          w.branches.forEach(function (b) {
            var d = (b.details || []).join(" · ");
            var h = Math.max(1, Math.ceil(em(b.name) * f / 350)) * f * 1.35 + (d ? Math.max(1, Math.ceil(em(d) * 0.9 * df / 350)) * df * 1.3 : 0) + 21 + 12;
            boxH = Math.max(boxH, h);
          });
          if (boxH * m <= room && em(w.centre) * f * 1.3 <= 2 * 250) { fs = f; break; }
        }
        tall = m <= 1 ? 0 : Math.min(room - 8, m * 190);
      } else if (w.kind === "flow") {
        var fp = A.stagger(t, w.steps.length + (w.cycle ? 1 : 0), 0.1, 0.9);
        fp[0] = A.win(fp[0], 0, 0.6); // the first step has no arrow before it: it pops straight away
        html = C.flow(w, ctx, { p: fp, act: true });
        // the largest type at which the steps stand in one row (two rows for a long flow)
        var n = w.steps.length + (w.cycle ? 1 : 0), letters = w.steps.reduce(function (a, x) { return a + em(x); }, 0) + (w.cycle ? em(w.steps[0]) + 1.2 : 0);
        var aw = w.arrow ? em(w.arrow) : 0;
        var need = function (f) { return letters * f + n * (1.25 * f + 1.1 * f + 8) + (n - 1) * (Math.max(1.7 * f, 56, aw * Math.max(22, f / 2)) + 16); };
        var fsz = [56, 50, 46, 42, 38, 34, 30], y;
        fs = 28;
        for (y = 0; y < fsz.length; y++) if (need(fsz[y]) <= 1140) { fs = fsz[y]; break; }
        if (fs === 28) for (y = 2; y < fsz.length; y++) if (need(fsz[y]) <= 1140 * 1.7) { fs = fsz[y]; break; }
      } else {
        var rs = A.stagger(t, w.spots.length, 0.22, 0.9);
        fs = F.size(w.spots.length, [[3, 50], [4, 44], [6, 34]], 28);
        html = C.picture(w, ctx, { maxH: (room - 12) + "px", width: "58%", color: "#0b6e60", reveal: rs }) || labelList(w, ctx, rs);
      }
      return "<div class=\"sl sl-diagram\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        (w.title ? "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(w.title, ctx) + "</div>" : "") +
        "<div class=\"sld-fig\" style=\"font-size:" + fs + "px" + (tall ? ";--sld-h:" + tall + "px" : "") + "\">" + html + "</div></div>";
    }
  };

  // no picture on this device: the labels as their numbered list, each line popping in turn
  function labelList(w, ctx, rs) {
    var k = 0, html = C.labels(w, ctx);
    return html.replace(/<li dir="auto">/g, function () { return "<li dir=\"auto\"" + SLK.act.slide(rs[k++] || 0, ctx, 30) + ">"; });
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
