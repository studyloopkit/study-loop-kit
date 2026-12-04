/* kashida — Arabic's own stretch (film/README.md). The key word (params.word, else the longest word that can take
 * a kashida) lengthens with tatweel (U+0640) at its best joint: after seen/sad first, then near the end, never inside
 * lam-alef, after the letter's vowel marks, so every letter keeps its joined form. The count rides a spring (a small
 * overshoot), a streak of light runs under the word and a sheen crosses it. A word with no joint (or a French word)
 * spreads its letters instead (a French word; an Arabic one such as الله only gets the light). At p = 1 the word rests stretched, plain.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};

  SLK.filmfx.kashida = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, text = String(ctx.text || ""), list = X.words(text), ar = X.isArabic(text);
    var i = X.findWord(list, P.word);
    // the word the outline names is not in this text (a beat's other item, a line still being said): nothing stretches
    if (i < 0 && P.word && String(P.word).trim()) return { html: X.esc(text) };
    if (i < 0) i = X.longest(list, ar);
    if (i < 0) return { html: X.esc(text) };
    var max = Math.max(2, Math.min(12, Math.round(+P.max || 6)));
    var s = p >= 1 ? 1 : X.settle(p, 0.62, 0.5, 1.5);
    var word = list[i].w, stretched = ar ? X.kashida(word, Math.max(0, Math.round(max * s))) : null;
    var inner, wstyle = "";
    if (stretched !== null) inner = X.esc(stretched);
    else {
      inner = X.esc(word);
      // a French word spreads its letters; an Arabic word with no joint (الله) keeps its letters joined: light only
      if (s > 0 && !ar) wstyle = "letter-spacing:" + n(0.09 * s, 3) + "em";
    }
    var streak = "", lit = Math.sin(Math.PI * X.clamp(p / 0.85));
    if (p > 0 && p < 1 && lit > 0.02) {
      streak = "<i class=\"fx-kashida-streak\" aria-hidden=\"true\" style=\"opacity:" + n(lit) + ";transform:scaleX(" + n(0.2 + 0.8 * X.ease(p / 0.6)) + ")\"></i>";
    }
    var sheen = p > 0.5 && p < 1 ? "background-position:" + n(140 - 180 * X.easeInOut((p - 0.5) / 0.5), 1) + "% 0" : "";
    var st = [wstyle, sheen].filter(Boolean).join(";");
    var out = "";
    list.forEach(function (x, k) {
      if (k !== i) { out += X.esc(x.w); return; }
      out += "<span class=\"fx-kashida-w" + (p > 0 ? " fx-kashida-on" : "") + "\"" + (st ? " style=\"" + st + "\"" : "") + ">" + inner + streak + "</span>";
    });
    return { html: out, cls: "fx-kashida" };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
