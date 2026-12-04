/* clean — the default look's studio background, a pure function of the film's time (film/README.md; the owner's
 * studio(): nq.py). Three large soft colour fields drift very slowly (periods of 70 to 110 s, a few dozen px), with
 * a faint dot pattern that fades toward the edges and a warm floor glow. Colours: three per subject (ctx.subject:
 * history, science, math…; the default teal, saffron and coral), turned by the lesson part (ctx.part: the beat's
 * skill), so each part of the film has its own light. Fixed in light mode (no motion, no dots).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmStyles = SLK.filmStyles || {};
  var S = SLK.filmStyles.clean = SLK.filmStyles.clean || {};
  var TINTS = {
    any: ["#7fd6c8", "#ffc75a", "#ff9a7a"],
    history: ["#ffc75a", "#9fd8ff", "#f4a6a0"],
    geography: ["#9fe3b0", "#9fd8ff", "#ffc75a"],
    science: ["#9fe3b0", "#7fd6c8", "#ffd27a"],
    math: ["#9fd8ff", "#c6b3ff", "#ffc75a"],
    arabic: ["#7fd6c8", "#ffc75a", "#ff9a7a"],
    islamic: ["#9fe3b0", "#ffd27a", "#7fd6c8"],
    french: ["#9fd8ff", "#ffb0c4", "#ffc75a"],
    english: ["#c6b3ff", "#9fd8ff", "#ffc75a"],
    civic: ["#ffb0c4", "#9fd8ff", "#9fe3b0"]
  };
  // where each field rests (x, y, size) and how far it drifts (dx, dy) in one slow period (seconds)
  var FIELDS = [[1010, -170, 820, -110, 56, 96], [-210, 330, 760, 130, -46, 78], [1060, 560, 680, -70, -60, 110]];

  S.bg = function (time, ctx) {
    var n = ctx.fx.n, t = ctx.light ? 0 : Math.floor(time * 10) / 10;
    var set = TINTS[ctx.subject] || TINTS.any, k = Math.max(0, Math.floor(+ctx.part || 0)) % 3, out = "";
    for (var i = 0; i < 3; i++) {
      var f = FIELDS[i], c = set[(i + k) % 3], w = 2 * Math.PI / f[5];
      var x = f[0] + (ctx.light ? 0 : f[3] * Math.sin(w * t + i * 1.7)), y = f[1] + (ctx.light ? 0 : f[4] * Math.sin(w * 0.8 * t + i * 0.9));
      out += "<i class=\"fs-cl-field\" style=\"left:" + n(x, 1) + "px;top:" + n(y, 1) + "px;width:" + f[2] + "px;height:" + f[2] + "px;" +
        "background:radial-gradient(circle," + c + " 0," + c + "8c 38%," + c + "00 70%)\"></i>";
    }
    if (!ctx.light) out += "<i class=\"fs-cl-dots\"></i>";
    return out + "<i class=\"fs-cl-floor\"></i>";
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
