/* highlight — coloured highlighters take a line apart (film/README.md; ported from the older film compiler's
 * "highlight_extract" block and the owner's hand-made «ماذا؟ أَيْنَ؟ مَتى؟» station). Each word of params.words (up to
 * three; else the longest word) is wrapped whole in one span, so its letters stay joined; a marker sweeps behind it
 * from the reading start (right in Arabic), one word after the other (a light marker under dark letters of its own
 * colour: readable on a paper look and on a dark board alike), and its tag (params.tags[k]: the question it answers)
 * pops as a chip on the line, just before its word (24 px letters at least; never above the line, where the film's
 * top row or the board's own content may be). The chip opens its own place smoothly (its width grows with its pop),
 * so the line never jumps. At p = 1 every marker and tag is drawn, nothing moves.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};

  SLK.filmfx.highlight = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, text = String(ctx.text || ""), list = X.words(text);
    var want = Array.isArray(P.words) ? P.words.filter(function (w) { return typeof w === "string" && w.trim(); }).slice(0, 3) : [];
    var tags = Array.isArray(P.tags) ? P.tags : [];
    var marks = [];  // [{i: index in list, tag}]
    want.forEach(function (w, k) {
      var i = X.findWord(list, w);
      if (i >= 0 && !marks.some(function (m) { return m.i === i; })) marks.push({ i: i, tag: typeof tags[k] === "string" ? tags[k] : "" });
    });
    // the outline names words that are not in this text (a beat's other item): the line stays plain
    if (!marks.length && want.length) return { html: X.esc(text) };
    if (!marks.length) {
      var j = X.longest(list, false);
      if (j < 0) return { html: X.esc(text) };
      marks.push({ i: j, tag: typeof tags[0] === "string" ? tags[0] : "" });
    }
    var N = marks.length, span = N > 1 ? 0.62 / (N - 1) : 0, len = 0.38, origin = ctx.dir === "rtl" ? "100%" : "0";
    var at = {};
    marks.forEach(function (m, k) { at[m.i] = { k: k, tag: m.tag, u: p >= 1 ? 1 : X.clamp((p - k * span) / len) }; });
    var out = "";
    list.forEach(function (x, i) {
      var m = at[i];
      if (!m) { out += X.esc(x.w); return; }
      if (m.u <= 0) { out += "<span class=\"fx-highlight-w fx-highlight-c" + m.k + "\"><span class=\"fx-highlight-t\">" + X.esc(x.w) + "</span></span>"; return; }
      var sweep = X.easeInOut(X.clamp(m.u / 0.7)), pop = X.settle(X.clamp((m.u - 0.35) / 0.65), 0.5, 0.55), w = X.clamp(pop);
      var mstyle = sweep >= 1 ? "" : " style=\"transform-origin:" + origin + " 50%;transform:scaleX(" + n(sweep) + ")\"";
      var tst = m.u >= 1 ? "" : " style=\"max-width:" + n(9 * w, 2) + "em;margin-inline-end:" + n(0.28 * w, 3) + "em;transform:scale(" + n(0.4 + 0.6 * pop) + ")\"";
      var tag = m.tag && pop > 0 ? "<b class=\"fx-highlight-tag\" dir=\"auto\"" + tst + ">" + X.esc(m.tag) + "</b>" : "";
      // the chip and its word never part at a line's end
      out += "<span class=\"fx-highlight-g fx-highlight-c" + m.k + (sweep >= 0.5 ? " fx-highlight-on" : "") + "\">" + tag +
        "<span class=\"fx-highlight-w\"><i class=\"fx-highlight-mark\" aria-hidden=\"true\"" + mstyle + "></i><span class=\"fx-highlight-t\">" + X.esc(x.w) + "</span></span></span>";
    });
    return { html: out, cls: "fx-highlight" };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
