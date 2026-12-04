/* your_turn — the child's turn (film/README.md; the owner's turn(): parts.py). An orange pill with an icon and «دَوْرُكِ!»
 * pops up from below with a springy overshoot, pulses softly (about one breath every 0.8 s of the window), then
 * shrinks away at the end. The words follow the child's gender when the player knows it (ctx.g: "f" or "m"), else
 * the kit's first-person wording (shared films never address a boy or a girl). params.text replaces the words.
 * The board is never moved: in a question's flow the badge stands where the caption was (the caption is away while
 * the child thinks); named on a beat (beat.effect) it has its own room (effect.json "room": the foot of the board's
 * area, over the caption). At p = 1 nothing is left.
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
    // the question's flow (no room in ctx): the caption's place; a beat's own effect: the middle of its room
    var R = ctx.room !== null && typeof ctx.room === "object" ? ctx.room : null;
    var pos = R ? "left:" + n(R.x + R.w / 2, 1) + "px;top:" + n(R.y + R.h / 2 - 39, 1) + "px;bottom:auto;" : "";
    var inn = X.settle(X.clamp((p - 0.02) / 0.09), 0.42, 0.5, 0.6), out = X.easeIn(X.clamp((p - 0.94) / 0.06));
    var secs = +ctx.secs > 0 ? +ctx.secs : 5, breaths = Math.max(2, Math.round(secs / 0.8));
    var pulse = p > 0.12 && p < 0.92 ? 0.06 * Math.pow(Math.sin(Math.PI * breaths * (p - 0.12) / 0.8), 2) : 0;
    var sc = inn * (1 + pulse) * (1 - 0.6 * out);
    var st = pos + "transform:translate(-50%,0) translateY(" + n(40 * (1 - inn), 1) + "px) scale(" + n(sc, 4) + ")" + (inn < 1 || out > 0 ? ";opacity:" + n(Math.min(1, inn * 1.5) * (1 - out)) : "");
    var html = "<div class=\"fx-your_turn\" style=\"" + st + "\" dir=\"" + X.esc(ctx.dir) + "\" lang=\"" + X.esc(ctx.lang) + "\">" +
      "<span class=\"fx-your_turn-i\" aria-hidden=\"true\">" + icon + "</span><span class=\"fx-your_turn-t\">" + X.esc(text) + "</span></div>";
    return { html: html };
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
