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

  // the letters a reader sees (Arabic vowel marks take no room on the line)
  function vis(s) { return String(s || "").replace(/[\u064b-\u065f\u0670\u06d6-\u06ed]/g, "").length; }

  C.slide = {
    css: [
      /* the text is the board: one large ruled sheet, the lines as large as the board allows; a short title stands
         beside the instruction (a long one on the sheet's first line) */
      ".sl-copy_text{gap:12px}",
      ".scp-top{display:flex;align-items:baseline;justify-content:space-between;gap:24px}",
      ".scp-top .scp-title{flex:none;font-size:36px;line-height:1.3;white-space:nowrap}",
      ".scp-wrap{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:4px;padding:8px 36px 20px;border-radius:28px}",
      ".scp-title{font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;text-align:center;color:var(--fs-accent,#0b6e60)}",
      ".scp-wrap .scp-title{color:#0b6e60;font-size:min(1em,38px);line-height:1.3}",
      ".scp-text{overflow-wrap:break-word}",
      ".scp-l{display:block;border-bottom:2px solid rgba(128,118,100,.5);padding:0 .2em;min-height:calc(var(--scp-lh,1.8)*1em)}",
      ".scp-q{font-family:\"Scheherazade\",\"Readex\",\"Geeza Pro\",serif}"
    ].join("\n"),

    // the zoom at which the slide, planned for the board's area (1152 x 482 px), fits a smaller w x h slot of a layout
    fit: function (v, ctx, w, h) { return Math.max(0.3, Math.min(1, w / 1152, h / 482)); },

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, tx = C.text(ctx);
      var w = typeof C.view === "function" ? C.view(v) : v;
      if (w.problem || typeof w.text !== "string") return F.paperSlide(v, ctx, t);
      var lines = typeof C.lines === "function" ? C.lines(w) : String(w.text).split("\n");
      var toks = lines.map(tokens), counts = toks.map(function (ts) { return ts.filter(function (x) { return x.space === undefined; }).length; });
      var total = counts.reduce(function (a, b) { return a + b; }, 0);
      var head = F.ease(F.phase(t, 0, 0.1)), title = F.ease(F.phase(t, 0.05, 0.16));
      var ps = F.steps(t, Math.max(1, total), 0.18, 0.95), k = 0;
      // the board's plan (the sheet: about 1070 x 383 px inside): the title beside the instruction when both fit one
      // row, then the largest type at which every line (a long one takes two) fits the sheet
      var prompt = w.prompt || (tx.paper && tx.paper[1]) || "", arabic = /[\u0600-\u06ff]/.test(w.text), quran = w.quran === true;
      var beside = !!w.title && vis(prompt) * 0.5 * 44 + vis(w.title) * 0.5 * 36 + 60 <= 1152;
      var per = quran ? 0.42 : arabic ? 0.48 : 0.53, nl = lines.length, lh = quran ? (nl <= 2 ? 2.2 : 1.85) : nl <= 2 ? 2.1 : nl <= 4 ? 1.8 : 1.65;
      var sizes = [76, 68, 62, 56, 52, 48, 44, 40, 36, 33, 30, 27], fs = 24;
      for (var z = 0; z < sizes.length; z++) {
        var f = sizes[z], rows = lines.reduce(function (m, l) { return m + Math.max(1, Math.ceil(vis(l) * per * f / 1040)); }, 0);
        if (rows * lh * f + (w.title && !beside ? Math.min(f, 38) * 1.3 + 4 : 0) <= 383) { fs = f; break; }
      }
      var body = toks.map(function (ts, li) {
        var first = ps[k] === undefined ? 1 : ps[k];
        var html = ts.map(function (x) {
          if (x.space !== undefined) return shown(x.space, w, ctx);
          var p = ps[k++];
          return p >= 1 ? "<span>" + shown(x.word, w, ctx) + "</span>" : "<span style=\"opacity:" + n3(Math.max(0, p)) + "\">" + shown(x.word, w, ctx) + "</span>";
        }).join("");
        return "<span class=\"scp-l\"" + (counts[li] ? (first > 0 ? "" : " style=\"border-bottom-color:transparent\"") : "") + ">" + html + "</span>";
      }).join("");
      var tt = w.title ? "<div class=\"scp-title\" dir=\"auto\"" + F.enter(title, 10) + ">" + K.show(w.title, ctx) + "</div>" : "";
      return "<div class=\"sl sl-copy_text\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"scp-top\"><div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(prompt, ctx) + "</div>" + (beside ? tt : "") + "</div>" +
        "<div class=\"sl-card scp-wrap\" style=\"font-size:" + fs + "px;line-height:" + lh + ";--scp-lh:" + lh + "\">" + (beside ? "" : tt) +
        "<div class=\"scp-text" + (quran ? " scp-q" : "") + "\" dir=\"auto\">" + body + "</div></div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
