/* classify — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure: an HTML string for the 16:9
 * stage (1280 × 720), the same for the same t, every lesson text through SLK.kit.show. Step by step: the instruction,
 * the group columns and the cards in a pool at the foot of the board, then each card flies from the pool into its
 * group and settles, in the order the child would meet them (SLK.act). At t = 1 every card is in its column (the
 * answer), nothing moving.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.classify = SLK.components.classify || {};

  var PROMPT = { ar: "أُصَنِّفُ.", fr: "Je classe.", en: "I sort." };

  C.slide = {
    css: [
      // the columns are as tall as their cards (never a tall empty frame; the waiting pool sits clear under them)
      ".scl-cols{flex:1;min-height:0;display:grid;gap:22px;align-items:start}",
      ".scl-col{border:3px solid;border-radius:24px;padding:14px 14px 16px;display:flex;flex-direction:column;gap:10px;min-height:0}",
      ".scl-name{font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;font-size:34px;text-align:center;line-height:1.25;overflow-wrap:anywhere}",
      ".scl-list{display:flex;flex-direction:column;gap:10px;min-height:0}",
      ".scl-card{text-align:center;line-height:1.3}",
      ".scl-g0{border-color:#0b6e60;background:#e5f3ef}.scl-g0 .scl-name{color:#0b6e60}",
      ".scl-g1{border-color:#b7791f;background:#fbf0dc}.scl-g1 .scl-name{color:#8a5a12}",
      ".scl-g2{border-color:#7a3e8c;background:#f3e8f6}.scl-g2 .scl-name{color:#6a2f7c}",
      ".scl-g3{border-color:#2563a6;background:#e5eef8}.scl-g3 .scl-name{color:#1f528a}",
      ".slk-light .scl-tray{display:none}",
      // the pool's tray: a soft, borderless shade (an empty dashed frame looks broken once its cards have left)
      ".scl-tray{position:absolute;left:52px;right:52px;z-index:0;border-radius:22px;background:rgba(236,228,214,.55);box-shadow:inset 0 2px 10px rgba(60,40,10,.10)}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    // no answer shows up to the slide's own t = 0.19 (the columns and the pool): the stage holds it there
    ask: 0.19,

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, A = SLK.act;
      var groups = C.groupNames(v), cards = C.cards(v), gone = A.stagger(t, cards.length, 0.2, 0.92);
      var colIn = F.ease(F.phase(t, 0.03, 0.12)); // in place before the pool fills (a column that still moves would hide it)
      var perCol = groups.map(function (g) { return cards.filter(function (m) { return C.groupsOf(v, m).indexOf(g) >= 0; }).length; });
      var most = perCol.reduce(function (a, b) { return Math.max(a, b); }, 0);
      var fs = F.size(most, [[3, 36], [5, 32], [7, 27], [9, 23]], 20);
      var fly = flights(t, groups, cards, fs, ctx, most);
      var cols = groups.map(function (g, gi) {
        var row = 0;
        var list = cards.map(function (m, k) {
          if (C.groupsOf(v, m).indexOf(g) < 0) return "";
          // a card leaving the pool for its column shows the answer (data-ans: film-qa's answer_leak)
          return "<div class=\"sl-card scl-card\"" + (gone[k] > 0 ? " data-ans=\"1\"" : "") + fly(k, gi, row++) + ">" + K.show(m, ctx) + "</div>";
        }).join("");
        return "<div class=\"scl-col scl-g" + (gi % 4) + "\"" + F.enter(colIn, 14) + ">" +
          "<div class=\"scl-name\">" + K.show(g, ctx) + "</div>" +
          "<div class=\"scl-list\" style=\"font-size:" + fs + "px\">" + list + "</div></div>";
      }).join("");
      return "<div class=\"sl sl-classify\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + F.enter(F.ease(F.phase(t, 0, 0.1)), 12) + ">" + K.show(v.prompt || F.pick(ctx, PROMPT), ctx) + "</div>" +
        "<div class=\"scl-cols\" style=\"grid-template-columns:repeat(" + Math.max(1, groups.length) + ",minmax(0,1fr))\">" + cols + "</div>" +
        fly.tray + "</div>";
    }
  };

  // The choreography (SLK.act): the cards wait in a pool at the foot of the board (smaller, in one or two rows), then
  // one by one, in teaching order, each flies in an arc into its column and settles there. The places are estimated
  // from the stage's layout (1280 × 720, the columns' grid); the flight ends with no transform, so the card rests
  // exactly where the column puts it whatever the font. When the columns are too full for a pool under them, each
  // card drops from its column's name instead (never over a card already sorted).
  function flights(t, groups, cards, fs, ctx, most) {
    var A = SLK.act, n = cards.length, G = Math.max(1, groups.length), rtl = ctx.dir === "rtl";
    var ps = A.stagger(t, n, 0.2, 0.92), pin = A.stagger(t, n, 0.12, 0.2, 0.05);
    var colW = (1160 - 22 * (G - 1)) / G, cardW = colW - 34, h = fs * 1.3 + 24;
    var listTop = 114 + 3 + 14 + 43 + 10, bottom = 668;
    var per = n <= 3 ? Math.max(1, n) : Math.ceil(n / 2), rows = Math.ceil(n / per);
    var sc = Math.max(0.42, Math.min(0.8, (1160 / per - 14) / cardW)), ph = h * sc + 10, poolTop = bottom - rows * ph;
    var pool = listTop + most * (h + 10) <= poolTop + 4;
    var cx = function (gi) { var x = 60 + gi * (colW + 22) + colW / 2; return rtl ? 1280 - x : x; };
    // the pool's tray: under the waiting cards until the last one has left (never at rest)
    var last = ps.length ? ps[ps.length - 1] : 1, trayIn = A.ease(A.win(t, 0.1, 0.15)), trayOut = A.ease(A.win(last, 0, 0.6));
    var trayOp = pool && n ? trayIn * (1 - trayOut) : 0;
    var fn = function (k, gi, row) {
      var p = ps[k], x = cx(gi), y = listTop + row * (h + 10) + h / 2;
      if (p >= 1) return "";
      if (!pool) return p > 0 ? A.move(p, { y: -Math.min(160, 70 + row * (h + 10)), s: 0.85, fade: 0.25 }) : " style=\"opacity:0\"";
      var r = Math.floor(k / per), inRow = Math.min(per, n - r * per), j = k - r * per;
      var slotW = 1160 / per, px = 640 + (j - (inRow - 1) / 2) * slotW * (rtl ? -1 : 1), py = poolTop + r * ph + ph / 2;
      var dx = px - x, dy = py - y;
      if (p <= 0) {
        var q = pin[k];
        if (q <= 0) return " style=\"opacity:0\"";
        return " style=\"" + (q < 1 ? "opacity:" + A.n(A.ease(q)) + ";" : "") + "transform:translate(" + A.n(dx) + "px," + A.n(dy + 18 * (1 - A.ease(q))) +
          "px) scale(" + A.n(sc) + ");position:relative;z-index:1;--a:1\"";
      }
      return A.move(p, { x: dx, y: dy, s: sc, curve: "soft", fade: 0.01, extra: "position:relative;z-index:2;box-shadow:0 14px 26px rgba(60,40,10,.22);" });
    };
    fn.tray = trayOp > 0 ? "<div class=\"scl-tray\" aria-hidden=\"true\" style=\"top:" + A.n(poolTop - 6) + "px;height:" + A.n(rows * ph + 4) +
      "px;opacity:" + A.n(trayOp) + "\"></div>" : "";
    return fn;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
