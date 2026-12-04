/* do_the_verb — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the
 * same t, every lesson text escaped. The instruction with its verb (and the sheet's own form of it), then the work
 * done the way the verb says, one answer at a time:
 *   circle / underline / cross out / colour: the words (or the sentence) stand; each right word gets its ring, its
 *     line under, its line through or its colour, drawn in;
 *   extract: the words light, and each one is written in the row under the text;
 *   connect: two columns; item after item, a line draws itself to its partner (several may share one);
 *   number: the steps stand in their mixed order; the numbers 1, 2, 3… are written in order.
 * A sentence keeps its own direction. At t = 1 every answer is shown.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.do_the_verb = SLK.components.do_the_verb || {};

  function n3(x) { return String(Math.round(x * 1000) / 1000); }
  // the letters a reader sees (Arabic vowel marks take no room on the line), and a text's width in em
  function vis(s) { return String(s || "").replace(/[\u064b-\u065f\u0670]/g, "").length; }
  function em(s) { s = String(s || ""); return vis(s) * (/[\u0600-\u06ff]/.test(s) ? 0.56 : 0.62); }

  // the mark of one word for the verb, drawn in with p (0..1)
  function mark(action, p) {
    if (p <= 0) return "";
    var s = p >= 1 ? "" : action === "circle" ? " style=\"opacity:" + n3(p) + ";transform:scale(" + n3(1.25 - 0.25 * p) + ")\"" :
      action === "colour" || action === "extract" ? " style=\"opacity:" + n3(p) + "\"" : " style=\"transform:scaleX(" + n3(p) + ")\"";
    var cls = action === "circle" ? "ring" : action === "underline" ? "ul" : action === "cross_out" ? "xo" : "hl";
    return "<i class=\"sdv-" + cls + "\"" + s + "></i>";
  }

  // `room`: the board's height under the instruction (px); the board is 1152 px wide
  function pick(v, ctx, t, F, K, room) {
    var toks = Array.isArray(v.tokens) ? v.tokens : [], targets = [];
    toks.forEach(function (x, i) { if (x.target) targets.push(i); });
    var ps = F.steps(t, targets.length, 0.22, v.action === "extract" ? 0.85 : 0.95), at = {};
    targets.forEach(function (i, k) { at[i] = ps[k]; });
    var word = function (x, i) {
      var p = at[i] === undefined ? 0 : at[i];
      return "<span class=\"sdv-w" + (v.list === false ? "" : " sl-card") + "\" dir=\"auto\">" + mark(v.action, p) + "<span class=\"sdv-t\">" + K.show(x.t, ctx) + "</span></span>";
    };
    var body, sizes, z, f, out0 = v.action === "extract" ? 96 : 0;
    if (v.list === false) {
      // the sentence on one large sheet, as large as the sheet allows (its lines estimated from its letters)
      var n = toks.reduce(function (a, x) { return a + em(x.t || x.gap); }, 0), fs = 24;
      sizes = [72, 66, 60, 54, 50, 46, 42, 38, 34, 30, 27];
      for (z = 0; z < sizes.length; z++) {
        f = sizes[z];
        if (Math.max(1, Math.ceil(n * f * 1.08 / 1050)) * f * 2.05 + 36 <= room - out0) { fs = f; break; }
      }
      body = "<p class=\"sl-card sdv-sent" + (n * fs <= 1000 ? " sdv-one" : "") + "\" dir=\"" + K.esc(C.dirOf(v.text, ctx)) + "\" style=\"font-size:" + fs + "px\">" + toks.map(function (x, i) {
        return x.gap !== undefined ? K.show(x.gap, ctx) : word(x, i);
      }).join("") + "</p>";
    } else {
      // the words as large tiles: the largest type at which their rows fit the board
      var fs2 = 26, ws = toks.map(function (x) { return em(x.t); });
      sizes = [84, 76, 68, 60, 54, 48, 44, 40, 36, 32, 28];
      var cap = F.size(toks.length, [[2, 84], [3, 76], [4, 68], [6, 60]], 54);
      for (z = 0; z < sizes.length; z++) {
        f = sizes[z];
        if (f > cap) continue;
        var rowsN = 1, run = 0;
        if (v.lines) rowsN = toks.length;
        else ws.forEach(function (wd) { var cw = wd * f + 1.5 * f + 4; if (run && run + cw > 1150) { rowsN++; run = 0; } run += cw + 26; });
        var wide = ws.reduce(function (m, wd) { return Math.max(m, wd * f + 1.5 * f); }, 0);
        if (rowsN * (f * 1.3 + 0.62 * f + 4) + (rowsN - 1) * 18 <= room - out0 && wide <= 1140) { fs2 = f; break; }
      }
      body = "<div class=\"sdv-words" + (v.lines ? " sdv-lines" : "") + "\" style=\"font-size:" + fs2 + "px\">" + toks.map(word).join("") + "</div>";
    }
    if (v.action === "extract") {
      var out = targets.map(function (i, k) {
        var q = F.ease(F.phase(t, 0.3 + 0.62 * (k + 0.6) / targets.length, 0.3 + 0.62 * (k + 1) / targets.length));
        return "<span class=\"sl-card sdv-out\" dir=\"auto\"" + F.enter(q, -14) + ">" + K.show(toks[i].t, ctx) + "</span>";
      }).join("");
      body += "<div class=\"sdv-outrow\"><span class=\"sdv-outh\">" + K.esc(C.text(ctx).out) + "</span>" + out + "</div>";
    }
    return body;
  }

  function join(v, ctx, t, F, K, room) {
    var left = v.left || [], right = v.right || [], N = Math.max(left.length, right.length, 1);
    var ps = F.steps(t, left.length, 0.2, 0.95), rtl = ctx.dir === "rtl";
    // the largest rows that fit the board; a card is about 430 px wide inside (a longer text takes two lines)
    var mg = N > 6 ? 3 : 7, fs = 22, sizes = [56, 50, 46, 42, 38, 34, 32, 30, 28, 26, 24];
    var long = left.concat(right.map(function (b, j) { return C.right(v, j, ctx); })).reduce(function (m, x) { return Math.max(m, em(x)); }, 1);
    for (var z = 0; z < sizes.length; z++) {
      var f = sizes[z], lines = Math.max(1, Math.ceil(long * f / 430));
      if (N * (lines * 1.3 * f + 0.57 * f + 4 + 2 * mg) <= room && (lines === 1 || f <= 30)) { fs = f; break; }
    }
    var lines = "", cells = "", hit = {};
    left.forEach(function (a, i) {
      var p = ps[i], j = v.partner[i];
      if (p > 0 && typeof j === "number") {
        var x1 = rtl ? 100 : 0, x2 = rtl ? 0 : 100, y1 = i + 0.5, y2 = j + 0.5;
        lines += "<line x1=\"" + x1 + "\" y1=\"" + n3(y1) + "\" x2=\"" + n3(x1 + (x2 - x1) * p) + "\" y2=\"" + n3(y1 + (y2 - y1) * p) + "\"/>";
        if (p >= 1) hit[j] = true;
      }
      cells += "<div class=\"sl-card sdv-a" + (p > 0 ? " on" : "") + "\" dir=\"auto\" style=\"grid-row:" + (i + 1) + "\">" + K.show(a, ctx) + "</div>";
    });
    right.forEach(function (b, j) {
      cells += "<div class=\"sl-card sdv-b" + (hit[j] ? " on" : "") + "\" dir=\"auto\" style=\"grid-row:" + (j + 1) + "\">" + K.show(C.right(v, j, ctx), ctx) + "</div>";
    });
    return "<div class=\"sdv-join\" style=\"font-size:" + fs + "px;--sdv-m:" + mg + "px;grid-template-rows:repeat(" + N + ",minmax(0,1fr))\">" + cells +
      "<svg class=\"sdv-svg\" viewBox=\"0 0 100 " + N + "\" preserveAspectRatio=\"none\" aria-hidden=\"true\" style=\"grid-row:1/" + (N + 1) + "\">" + lines + "</svg></div>";
  }

  function order(v, ctx, t, F, K, room) {
    var steps = v.steps || [], n = steps.length, ps = F.steps(t, n, 0.2, 0.95);
    // the largest rows that fit the board (a row: its number's box, its sentence on one line of about 1010 px)
    var gap = n > 6 ? 6 : 10, fs = 22, sizes = [54, 50, 46, 42, 38, 34, 30, 28, 26, 24];
    var long = steps.reduce(function (m, x) { return Math.max(m, em(x.t)); }, 1);
    for (var z = 0; z < sizes.length; z++) {
      var f = sizes[z], lines = Math.max(1, Math.ceil(long * f / (1010 - 1.6 * f)));
      if (n * (lines * 1.3 * f + 0.52 * f + 4) + (n - 1) * gap <= room && (lines === 1 || f <= 30)) { fs = f; break; }
    }
    return "<div class=\"sdv-steps\" style=\"font-size:" + fs + "px;gap:" + gap + "px\">" + steps.map(function (s) {
      var p = ps[s.n - 1] === undefined ? 1 : ps[s.n - 1];
      return "<div class=\"sdv-step\"><span class=\"sdv-box" + (p >= 1 ? " done" : "") + "\"><span" + SLK.act.land(p, 24) + ">" +
        K.esc(K.digits(String(s.n), ctx)) + "</span></span><span class=\"sl-card\" dir=\"auto\">" + K.show(s.t, ctx) + "</span></div>";
    }).join("") + "</div>";
  }

  C.slide = {
    css: [
      /* the work fills the board: words as large tiles, a sentence on one large sheet, the two columns of a
         connection or the steps to number as rows that take the board's width and height */
      ".sl-do_the_verb{gap:12px}",
      ".sdv-body{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:16px}",
      ".sl-do_the_verb .dv-sheet{margin:-6px 0 0;font-size:24px;line-height:1.4;color:var(--fs-muted,#6b6257)}",
      ".sdv-ctx{font-size:34px;line-height:1.35;font-weight:600}",
      ".sdv-words{display:flex;flex-wrap:wrap;justify-content:center;gap:18px 26px}",
      ".sdv-lines{flex-direction:column;align-items:center}",
      ".sdv-sent{margin:0;line-height:2.05;text-align:start;padding:10px 40px 16px;border-radius:28px;overflow-wrap:break-word}",
      ".sdv-sent.sdv-one{text-align:center;padding:40px 40px 48px}",
      ".sdv-w{position:relative;display:inline-block;line-height:1.3}",
      ".sdv-words .sdv-w{padding:.26em .75em .36em;border-radius:.55em;font-weight:700;overflow-wrap:break-word}",
      ".sdv-t{position:relative;z-index:1}",
      ".sdv-w i{position:absolute;pointer-events:none}",
      ".sdv-ring{inset:-.18em -.3em;border:.12em solid var(--fs-accent,#0b6e60);border-radius:999px}",
      ".sl-card .sdv-ring{inset:-.08em -.06em;border-color:#0b6e60}",
      ".sdv-ul{left:0;right:0;bottom:-.08em;height:.12em;border-radius:.06em;background:var(--fs-accent,#0b6e60)}",
      ".sl-card .sdv-ul{background:#0b6e60}",
      ".sdv-words .sdv-ul{left:.6em;right:.6em;bottom:.22em}",
      ".sdv-xo{left:-.1em;right:-.1em;top:50%;height:.12em;margin-top:-.06em;border-radius:.06em;background:#c2410c}",
      ".sdv-words .sdv-xo{left:.45em;right:.45em}",
      ".sdv-ul,.sdv-xo{transform-origin:0 50%}",
      ".sdv-w:dir(rtl) .sdv-ul,.sdv-w:dir(rtl) .sdv-xo{transform-origin:100% 50%}",
      ".sdv-hl{inset:-.05em -.15em;border-radius:.3em;background:rgba(250,204,21,.55)}",
      ".sdv-words .sdv-hl{inset:0;border-radius:inherit;background:rgba(250,204,21,.6)}",
      ".sdv-outrow{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:10px 18px;font-size:40px;border-top:3px dashed rgba(128,118,100,.5);padding-top:14px}",
      ".sdv-outh{font-size:.65em;color:var(--fs-muted,#6b6257);font-weight:600}",
      ".sdv-out{padding:4px 22px 6px;border-radius:18px;font-weight:700;color:#0b6e60}",
      ".sdv-join{display:grid;grid-template-columns:minmax(0,1fr) 180px minmax(0,1fr);align-items:center;row-gap:0;max-height:100%}",
      ".sdv-join .sl-card{margin:var(--sdv-m,7px) 0;text-align:center;line-height:1.3;font-weight:600;padding:.25em .6em .32em;border-radius:.6em;overflow-wrap:break-word}",
      ".sdv-a{grid-column:1}.sdv-b{grid-column:3}",
      ".sdv-a.on,.sdv-b.on{border-color:#0b6e60}",
      ".sdv-svg{grid-column:2;width:100%;height:100%;overflow:visible}",
      ".sdv-svg line{stroke:var(--fs-accent,#0b6e60);stroke-width:6;stroke-linecap:round;vector-effect:non-scaling-stroke}",
      ".sdv-steps{display:flex;flex-direction:column;align-items:stretch}",
      ".sdv-step{display:flex;align-items:center;gap:16px}",
      ".sdv-step .sl-card{flex:1;line-height:1.3;font-weight:600;padding:.22em .7em .3em;border-radius:.6em;overflow-wrap:break-word}",
      ".sdv-box{flex:none;width:1.6em;height:1.6em;border:3px dashed rgba(128,118,100,.5);border-radius:.3em;display:flex;align-items:center;justify-content:center;",
      "font-weight:700;color:var(--fs-accent,#0b6e60);background:rgba(236,228,214,.45)}",
      ".sdv-box.done{border-style:solid;border-color:var(--fs-accent,#0b6e60);background:#fffdf8;color:#0b6e60;box-shadow:0 10px 16px -10px rgba(110,60,10,.5)}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    // the zoom at which the slide, planned for the board's area (1152 x 482 px), fits a smaller w x h slot of a layout
    fit: function (v, ctx, w, h) { return Math.max(0.3, Math.min(1, w / 1152, h / 482)); },

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit;
      var w = typeof C.view === "function" ? C.view(v) : v;
      if (w.problem || !(w.tokens || w.left || w.steps)) return F.paperSlide(v, ctx, t);
      var head = F.ease(F.phase(t, 0, 0.1)), posed = F.ease(F.phase(t, 0.05, 0.16));
      var sheet = typeof C.sheetHtml === "function" ? C.sheetHtml(w, ctx) : "";
      // the board under the instruction (482 px high): the sheet's own word for the verb and the question take a line each
      var room = 482 - 57 - 12 - (sheet ? 40 : 0) - (w.question ? 46 + 16 : 0);
      var body = w.mode === "join" ? join(w, ctx, t, F, K, room) : w.mode === "order" ? order(w, ctx, t, F, K, room) : pick(w, ctx, t, F, K, room);
      return "<div class=\"sl sl-do_the_verb\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\" dir=\"auto\"" + F.enter(head, 12) + ">" + C.promptHtml(w, ctx) + "</div>" +
        (sheet ? "<div" + F.enter(head, 8) + ">" + sheet + "</div>" : "") +
        "<div class=\"sdv-body\"" + F.enter(posed, 10) + ">" +
        (w.question ? "<div class=\"sdv-ctx\" dir=\"auto\">" + K.show(w.question, ctx) + "</div>" : "") + body + "</div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
