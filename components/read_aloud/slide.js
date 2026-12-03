/* read_aloud — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the
 * same t, every lesson text escaped (with the lesson's digits). The title, then the text, faint, paragraph by
 * paragraph; then it is read along: word after word in reading order the word lights and turns to full ink, as a
 * reader's finger would follow it. The goal (words per minute) comes at the end when the item has one. The text is
 * only cut where the component cuts it (paragraphs on "\n", pieces on spaces, kept as written). At t = 1 the whole
 * text stands plain.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.read_aloud = SLK.components.read_aloud || {};

  function n3(x) { return String(Math.round(x * 1000) / 1000); }

  C.slide = {
    css: [
      ".sra-wrap{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:10px}",
      ".sra-title{font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;text-align:center;color:var(--fs-accent,#0b6e60)}",
      ".sra-text{line-height:1.75;overflow-wrap:anywhere}",
      ".sra-text p{margin:0 0 .35em}",
      ".sra-w.on{background:rgba(183,121,31,.28);border-radius:.25em;box-shadow:0 0 0 .12em rgba(183,121,31,.28)}",
      ".sra-goal{align-self:center;font-size:26px;font-weight:700;color:var(--fs-accent,#0b6e60);border:2px solid currentColor;border-radius:999px;padding:2px 18px}"
    ].join("\n"),

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, tx = C.text(ctx);
      var w = typeof C.view === "function" ? C.view(v) : v;
      if (w.problem || typeof w.text !== "string") return F.paperSlide(v, ctx, t);
      var paras = typeof C.paragraphs === "function" ? C.paragraphs(w) : [];
      var nWords = paras.reduce(function (a, p) { return a + p.filter(function (x) { return x.n >= 0; }).length; }, 0);
      var head = F.ease(F.phase(t, 0, 0.1)), title = F.ease(F.phase(t, 0.04, 0.14));
      var pin = F.steps(t, paras.length, 0.06, 0.22), from = 0.24, to = 0.92, cur = -1;
      var read = nWords ? (t - from) / (to - from) * nWords : 0; // how many words are read
      if (t > from && t < to) cur = Math.floor(read);
      var fs = F.size(nWords, [[40, 44], [70, 38], [100, 33], [125, 29]], 26);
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
        "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(w.prompt || tx.prompt, ctx) + "</div>" +
        "<div class=\"sra-wrap\" style=\"font-size:" + fs + "px\">" +
        (w.title ? "<div class=\"sra-title\" dir=\"auto\"" + F.enter(title, 10) + ">" + K.show(w.title, ctx) + "</div>" : "") +
        "<div class=\"sra-text\" dir=\"auto\">" + body + "</div>" + goal + "</div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
