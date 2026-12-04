/* answer_reveal — the answer stands out (film/README.md; the owner's quiz(): parts.py). It does not draw the answer:
 * the component's slide marks it (.sl-ok on the right choice, .sl-dim on the others, a filled blank); this effect
 * gives the board a class whose rules (effect.css) grow the right choice with a green ring (an outline: it stays in light mode) and a round tick, grey and
 * shrink the others, and light a filled blank, all scaled by one value --fxr that springs 0 -> 1 with a small
 * overshoot. At p = 1 the answer rests marked (--fxr: 1).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};

  SLK.filmfx.answer_reveal = function (p, P, ctx) {
    var X = ctx.fx;
    if (p <= 0) return {};
    var k = X.settle(p, 0.42, 0.45, 1.4);
    return { cls: "fx-answer_reveal", style: "--fxr:" + X.n(k, 3) };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
