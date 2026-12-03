/* typewriter — the text appears in reading order (film/README.md). Counted in grapheme clusters (a letter with its
 * vowel marks). A Latin word shows letter by letter; an Arabic word is always drawn whole (its letters keep their
 * joined forms) and uncovered from its right edge, one letter's share at a time, by a clip. Words not reached yet
 * keep their place (hidden), so lines never jump. A caret rides the edge, then blinks out. At p = 1: the plain text.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};

  SLK.filmfx.typewriter = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, text = String(ctx.text || ""), list = X.words(text);
    if (p >= 1) return { html: X.esc(text) };
    var lens = list.map(function (x) { return x.s ? 0 : X.clusters(x.w).length; });
    var total = lens.reduce(function (a, b) { return a + b; }, 0);
    if (!total) return { html: X.esc(text) };
    var typed = Math.floor(X.clamp(p / 0.9) * total + 1e-9), at = 0, caretShown = P.caret !== false, done = typed >= total;
    var blink = done ? Math.floor(p * 48) % 2 === 0 : true;
    var caret = caretShown && blink ? "<i class=\"fx-typewriter-c\" aria-hidden=\"true\"></i>" : "";
    var out = "", placed = false;
    list.forEach(function (x, k) {
      if (x.s) { out += X.esc(x.w); return; }
      var L = lens[k], shown = Math.max(0, Math.min(L, typed - at));
      at += L;
      if (shown >= L) {
        out += X.esc(x.w);
        if (!placed && (typed === at && !done || done && at === total)) { out += caret; placed = true; }
        return;
      }
      if (shown <= 0) { out += "<span class=\"fx-typewriter-h\">" + X.esc(x.w) + "</span>"; return; }
      placed = true;
      if (X.isArabic(x.w)) {
        var cut = n((1 - shown / L) * 100, 2);
        out += "<span class=\"fx-typewriter-a\"><span class=\"fx-typewriter-in\" style=\"clip-path:inset(-20% 0 -20% " + cut + "%)\">" + X.esc(x.w) + "</span>" +
          (caret ? "<i class=\"fx-typewriter-c fx-typewriter-ca\" aria-hidden=\"true\" style=\"left:" + cut + "%\"></i>" : "") + "</span>";
      } else {
        var cl = X.clusters(x.w);
        out += X.esc(cl.slice(0, shown).join("")) + caret + "<span class=\"fx-typewriter-h\">" + X.esc(cl.slice(shown).join("")) + "</span>";
      }
    });
    return { html: out, cls: "fx-typewriter" };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
