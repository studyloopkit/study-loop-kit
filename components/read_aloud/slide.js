/* read_aloud — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the
 * same t, every lesson text escaped (with the lesson's digits). The title, then the text, faint, paragraph by
 * paragraph; then it is read along: word after word in reading order the word lights and turns to full ink, as a
 * reader's finger would follow it. The goal (words per minute) comes at the end when the item has one. The text is
 * only cut where the component cuts it (paragraphs on "\n", pieces on spaces, kept as written). At t = 1 the whole
 * text stands plain. With oral questions (optional `questions`) the reading ends at 0.72 and the questions follow
 * (from 0.76), each then its expected answer: at t = 1 they all stand with their answers.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.read_aloud = SLK.components.read_aloud || {};

  function n3(x) { return String(Math.round(x * 1000) / 1000); }

  // ---- sizes (estimates from the texts: no DOM here) -----------------------------------------------------------
  function plain(x) { return Array.from(String(x === undefined || x === null ? "" : x).replace(/[\u064b-\u065f\u0670\u0640]/g, "")).length; }
  function em(x) { return /[\u0600-\u06ff]/.test(String(x)) ? 0.47 : 0.55; }
  function lines(x, fs, w) { return Math.max(1, Math.ceil(plain(x) * em(x) * fs * 1.05 / w)); }
  function largest(hi, lo, fits) { for (var f = hi; f > lo; f -= 2) if (fits(f)) return f; return lo; }
  // the heading: 44 px, smaller (down to 36 px) when a long prompt would not fit one line of w px; h = its height
  function heading(text, w) {
    var len = plain(text) * (em(text) - 0.03), fs = len * 44 <= w ? 44 : len * 40 <= w ? 40 : 36;
    return { h: Math.ceil(len * fs / w) * fs * 1.3, style: fs === 44 ? "" : "font-size:" + fs + "px" };
  }
  function styled(css, enter) { return !css ? enter : enter ? enter.replace(" style=\"", " style=\"" + css + ";") : " style=\"" + css + "\""; }

  // the oral questions part: each question, then its expected answer, in reading order; all shown at t = 1
  function oral(w, ctx, t, qs) {
    var F = SLK.film, K = SLK.kit, tx = C.text(ctx);
    var head = F.ease(F.phase(t, 0.76, 0.8)), ps = F.steps(t, qs.length * 2, 0.8, 0.96);
    // the cards fill the board's area under the heading (about 1136 x 390 px): in one column, or in two when that
    // gives larger letters
    var n = qs.length, hd = heading(tx.oral, 1136), H = 476 - 16 - hd.h, cols = 1, fs = 0;
    [1, 2].forEach(function (c) {
      if (c > n) return;
      var cw = (1136 - (c - 1) * 20) / c - 52, rws = Math.ceil(n / c);
      var f = largest(50, 22, function (g) {
        var tall = 0;
        for (var r = 0; r < rws; r++) {
          var row = 0;
          for (var k = r * c; k < Math.min(n, r * c + c); k++) row = Math.max(row, (lines(qs[k].q, g, cw) + lines(qs[k].a, g, cw)) * g * 1.35 + 4 + 28);
          tall += row;
        }
        return tall + (rws - 1) * 14 <= H;
      });
      if (f > fs) { fs = f; cols = c; }
    });
    return "<div class=\"sl sl-read_aloud\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
      "<div class=\"sl-head\"" + styled(hd.style, F.enter(head, 12)) + ">" + K.esc(tx.oral) + "</div>" +
      "<ol class=\"sra-oq\" style=\"grid-template-columns:repeat(" + cols + ",minmax(0,1fr));font-size:" + fs + "px\">" + qs.map(function (x, i) {
        return "<li class=\"sl-card\"" + F.enter(ps[2 * i], 12) + "><span dir=\"auto\">" + K.show(x.q, ctx) + "</span>" +
          "<b class=\"sra-oqa\" dir=\"auto\"" + F.enter(ps[2 * i + 1], 6) + ">" + K.show(x.a, ctx) + "</b></li>";
      }).join("") + "</ol></div>";
  }

  C.slide = {
    css: [
      /* the text on a page that fills the board, as large as it allows; its title and the goal share the line over it */
      ".sl-read_aloud{gap:14px}",
      ".sra-wrap{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:10px}",
      ".sra-top{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:4px 28px}",
      ".sra-title{font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;font-size:1.1em;line-height:1.3;text-align:center;color:var(--fs-accent,#0b6e60)}",
      ".sra-text{overflow-wrap:anywhere;padding:16px 30px 18px;border-radius:26px}",
      ".sra-text p{margin:0 0 .3em}",
      ".sra-text p:last-child{margin-bottom:0}",
      ".sra-w.on{background:rgba(183,121,31,.28);border-radius:.25em;box-shadow:0 0 0 .12em rgba(183,121,31,.28)}",
      ".sra-oq{flex:1;min-height:0;display:grid;align-content:center;gap:14px 20px;margin:0;padding:0;list-style:none}",
      ".sra-oq li{display:flex;flex-direction:column;justify-content:center;gap:4px;line-height:1.35;padding:12px 26px 14px}",
      ".sra-oq li:last-child:nth-child(odd){grid-column:1/-1}",
      ".sra-oqa{color:#0b6e60}",
      ".sra-goal{flex:none;font-size:26px;line-height:1.35;font-weight:700;color:var(--fs-accent,#0b6e60);background:#fff;border:2px solid currentColor;border-radius:999px;padding:2px 20px 4px;box-shadow:0 8px 14px -9px rgba(0,60,50,.6)}"
    ].join("\n"),

    // the zoom at which the slide (drawn for the board's area, 1152 x 482 px) fits a w x h slot of a layout
    fit: function (v, ctx, w, h) { return Math.max(0.3, Math.min(1, w / 1152, h / 482)); },

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, tx = C.text(ctx);
      var w = typeof C.view === "function" ? C.view(v) : v;
      if (w.problem || typeof w.text !== "string") return F.paperSlide(v, ctx, t);
      var paras = typeof C.paragraphs === "function" ? C.paragraphs(w) : [];
      var nWords = paras.reduce(function (a, p) { return a + p.filter(function (x) { return x.n >= 0; }).length; }, 0);
      var head = F.ease(F.phase(t, 0, 0.1)), title = F.ease(F.phase(t, 0.04, 0.14));
      // with oral questions the reading ends sooner and the questions follow, with their answers (t >= 0.76)
      var qs = typeof C.questions === "function" ? C.questions(w).slice(0, C.MAX_QUESTIONS || 5) : [];
      if (qs.length && t >= 0.76) return oral(w, ctx, t, qs);
      var pin = F.steps(t, paras.length, 0.06, 0.22), from = 0.24, to = qs.length ? 0.72 : 0.92, cur = -1;
      var read = nWords ? (t - from) / (to - from) * nWords : 0; // how many words are read
      if (t > from && t < to) cur = Math.floor(read);
      // the page fills the board's area under the heading (about 1136 px wide): the text at the largest size at
      // which it fits (its paragraphs' lines, 1076 px wide), the title a little larger over it
      var prompt = w.prompt || tx.prompt, hd = heading(prompt, 1136), lh = ctx.dir === "rtl" ? 1.65 : 1.5;
      var ptxt = paras.map(function (p) { return p.map(function (x) { return x.space !== undefined ? x.space : x.word; }).join(""); });
      var topH = function (f) { return w.title || w.wpm ? Math.max(w.title ? f * 1.1 * 1.3 : 0, w.wpm ? 44 : 0) + 10 : 0; };
      var fs = largest(60, 22, function (f) {
        return ptxt.reduce(function (a, p) { return a + lines(p, f, 1076) * f * lh; }, 0) + (ptxt.length - 1) * f * 0.3 + 38 + topH(f) <= 476 - 14 - hd.h;
      });
      var body = paras.map(function (p, pi) {
        var html = p.map(function (x) {
          if (x.space !== undefined) return K.show(x.space, ctx);
          if (t >= to || x.n < 0) return K.show(x.word, ctx);
          var done = x.n < read, on = x.n === cur;
          return "<span class=\"sra-w" + (on ? " on" : "") + "\"" + (done || on ? "" : " style=\"opacity:.3\"") + ">" + K.show(x.word, ctx) + "</span>";
        }).join("");
        return "<p" + F.enter(pin[pi], 8) + ">" + html + "</p>";
      }).join("");
      var goal = w.wpm ? "<div class=\"sra-goal\"" + F.enter(F.ease(F.phase(t, 0.9, 0.98)), 8) + ">" +
        K.esc(K.digits(tx.goal.replace("{n}", w.wpm), ctx)) + "</div>" : "";
      return "<div class=\"sl sl-read_aloud\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + styled(hd.style, F.enter(head, 12)) + ">" + K.show(prompt, ctx) + "</div>" +
        "<div class=\"sra-wrap\" style=\"font-size:" + fs + "px\">" +
        (w.title || goal ? "<div class=\"sra-top\">" + (w.title ? "<div class=\"sra-title\" dir=\"auto\"" + F.enter(title, 10) + ">" + K.show(w.title, ctx) + "</div>" : "") + goal + "</div>" : "") +
        "<div class=\"sl-card sra-text\" dir=\"auto\" style=\"line-height:" + lh + "\">" + body + "</div></div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
