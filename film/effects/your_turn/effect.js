/* your_turn — the child's turn (film/README.md; the owner's turn(): parts.py). An orange pill with an icon and «دَوْرُكِ!»
 * pops up from below with a springy overshoot, pulses softly (about one breath every 0.8 s of the window), then
 * shrinks away at the end. The words follow the child's gender when the player knows it (ctx.g: "f" or "m"), else
 * the kit's first-person wording (shared films never address a boy or a girl). params.text replaces the words.
 * The board makes the same little room as the countdown ring (scale 0.86 toward its reading-start top corner); the
 * badge sits in the freed bottom strip. At p = 1 nothing is left and the board is back.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.filmfx = SLK.filmfx || {};
  var WORDS = {
    ar: { f: "دَوْرُكِ!", m: "دَوْرُكَ!", n: "دَوْري!" },
    fr: { f: "À toi !", m: "À toi !", n: "À moi !" },
    en: { f: "Your turn!", m: "Your turn!", n: "My turn!" }
  };
  var ICON = { hand: "✋", pencil: "✏️", mic: "🎤", think: "💭" };

  SLK.filmfx.your_turn = function (p, P, ctx) {
    var X = ctx.fx, n = X.n, rtl = ctx.dir === "rtl";
    if (p <= 0 || p >= 1) return {};
    var w = X.pick(ctx, WORDS), g = ctx.g === "f" || ctx.g === "m" ? ctx.g : "n";
    var text = String(P.text || "").replace(/\s+/g, " ").trim() || w[g];
    var icon = ICON[P.icon] || ICON.hand;
    var k = X.ease(X.clamp(p / 0.1)) * (1 - X.easeInOut(X.clamp((p - 0.92) / 0.08)));
    var board = k > 0.001 ? "transform-origin:" + (rtl ? "100% 0" : "0 0") + ";transform:scale(" + n(1 - 0.14 * k, 4) + ")" : "";
    var inn = X.settle(X.clamp((p - 0.02) / 0.09), 0.42, 0.5, 0.6), out = X.easeIn(X.clamp((p - 0.94) / 0.06));
    var secs = +ctx.secs > 0 ? +ctx.secs : 5, breaths = Math.max(2, Math.round(secs / 0.8));
    var pulse = p > 0.12 && p < 0.92 ? 0.06 * Math.pow(Math.sin(Math.PI * breaths * (p - 0.12) / 0.8), 2) : 0;
    var sc = inn * (1 + pulse) * (1 - 0.6 * out);
    var st = "transform:translate(-50%,0) translateY(" + n(40 * (1 - inn), 1) + "px) scale(" + n(sc, 4) + ")" + (inn < 1 || out > 0 ? ";opacity:" + n(Math.min(1, inn * 1.5) * (1 - out)) : "");
    var html = "<div class=\"fx-your_turn\" style=\"" + st + "\" dir=\"" + X.esc(ctx.dir) + "\" lang=\"" + X.esc(ctx.lang) + "\">" +
      "<span class=\"fx-your_turn-i\" aria-hidden=\"true\">" + icon + "</span><span class=\"fx-your_turn-t\">" + X.esc(text) + "</span></div>";
    return { html: html, style: board };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
