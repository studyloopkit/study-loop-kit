/* copy_text — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the
 * same t. The text appears line by line on ruled lines, as it is copied: inside a line, word after word. The text is
 * never changed: it is only cut where the component cuts it (lines on "\n", words on spaces, the spaces kept as
 * written) and escaped; Quran text (quran: true) keeps every character as written (no digit change), the other texts
 * get the lesson's digits. The title comes first. At t = 1 the whole text is shown.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.copy_text = SLK.components.copy_text || {};

  function n3(x) { return String(Math.round(x * 1000) / 1000); }
  function shown(s, v, ctx) { return typeof C.show === "function" ? C.show(s, v, ctx) : SLK.kit.show(s, ctx); }
  function tokens(line) { // [{space} | {word}] that join back into the line exactly
    if (typeof C.words === "function") return C.words(line);
    return String(line).split(/(\s+)/).filter(function (p) { return p !== ""; })
      .map(function (p) { return /^\s+$/.test(p) ? { space: p } : { word: p }; });
  }

  C.slide = {
    css: [
      ".scp-wrap{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:10px}",
      ".scp-title{font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;text-align:center;color:var(--fs-accent,#0b6e60)}",
      ".scp-text{line-height:1.9;overflow-wrap:anywhere}",
      ".scp-l{display:block;border-bottom:2px solid rgba(128,118,100,.5);padding:0 .2em;min-height:1.9em}",
      ".scp-q{font-family:\"Scheherazade\",\"Readex\",\"Geeza Pro\",serif;line-height:2.1}"
    ].join("\n"),

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, tx = C.text(ctx);
      var w = typeof C.view === "function" ? C.view(v) : v;
      if (w.problem || typeof w.text !== "string") return F.paperSlide(v, ctx, t);
      var lines = typeof C.lines === "function" ? C.lines(w) : String(w.text).split("\n");
      var toks = lines.map(tokens), counts = toks.map(function (ts) { return ts.filter(function (x) { return x.space === undefined; }).length; });
      var total = counts.reduce(function (a, b) { return a + b; }, 0);
      var head = F.ease(F.phase(t, 0, 0.1)), title = F.ease(F.phase(t, 0.05, 0.16));
      var ps = F.steps(t, Math.max(1, total), 0.18, 0.95), k = 0;
      var chars = Array.from(String(w.text)).length, nl = lines.length;
      var fs = Math.min(F.size(chars, [[60, 56], [120, 48], [220, 40], [360, 34]], 30), Math.floor(500 / Math.max(1, nl) / 1.95));
      fs = Math.max(24, fs);
      var body = toks.map(function (ts, li) {
        var first = ps[k] === undefined ? 1 : ps[k];
        var html = ts.map(function (x) {
          if (x.space !== undefined) return shown(x.space, w, ctx);
          var p = ps[k++];
          return p >= 1 ? "<span>" + shown(x.word, w, ctx) + "</span>" : "<span style=\"opacity:" + n3(Math.max(0, p)) + "\">" + shown(x.word, w, ctx) + "</span>";
        }).join("");
        return "<span class=\"scp-l\"" + (counts[li] ? (first > 0 ? "" : " style=\"border-bottom-color:transparent\"") : "") + ">" + html + "</span>";
      }).join("");
      return "<div class=\"sl sl-copy_text\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(w.prompt || (tx.paper && tx.paper[1]) || "", ctx) + "</div>" +
        "<div class=\"scp-wrap\" style=\"font-size:" + fs + "px\">" +
        (w.title ? "<div class=\"scp-title\" dir=\"auto\"" + F.enter(title, 10) + ">" + K.show(w.title, ctx) + "</div>" : "") +
        "<div class=\"scp-text" + (w.quran === true ? " scp-q" : "") + "\" dir=\"auto\">" + body + "</div></div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
