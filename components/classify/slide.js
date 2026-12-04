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

  // the letters a reader sees (Arabic vowel marks take no room on the line)
  function vis(s) { return String(s || "").replace(/[\u064b-\u065f\u0670]/g, "").length; }
  // a text's width in em of a bold line (an estimate: Arabic letters are narrower than Latin ones)
  function em(s) { s = String(s || ""); return vis(s) * (/[\u0600-\u06ff]/.test(s) ? 0.56 : 0.62); }

  // The board's numbers (the slide's own box on the stage: SLK.film.AREA, 1168 × 496, its padding 6 / 8 / 8) and the
  // slide's own CSS below: the same numbers size the cards and place the pool, so they are kept in one place.
  var BOX = { w: 1168, x: 8, top: 6, bottom: 488, gap: 12, colGap: 22, colPad: 15, nameH: 61, colFoot: 15, cardPad: 22, cardGap: 8 };
  // the largest cards that fit: {fs, sub (cards side by side in a column), qfs (the prompt), pool (room for the pool)}
  function fit(groups, cards, perCol, prompt) {
    var G = Math.max(1, groups.length), n = cards.length, most = perCol.reduce(function (a, b) { return Math.max(a, b); }, 0);
    var qfs = SLK.film.size(vis(prompt), [[44, 44], [52, 40]], 36), qlines = vis(prompt) > 62 ? 2 : 1;
    var inW = BOX.w - 2 * BOX.x, colW = (inW - BOX.colGap * (G - 1)) / G, listW = colW - 2 * BOX.colPad;
    var listTop = BOX.top + qfs * 1.3 * qlines + BOX.gap + BOX.nameH;
    var longest = cards.reduce(function (m, c) { return Math.max(m, em(c)); }, 0.5);
    var sizes = [52, 48, 44, 40, 38, 36, 34, 32, 30, 28, 26, 24, 22], best = null, subs = G <= 2 && most >= 3 ? 2 : 1;
    var geo = function (fs, sub) {
      var cardW = (listW - BOX.cardGap * (sub - 1)) / sub, h = fs * 1.3 + BOX.cardPad, rows = Math.ceil(most / sub);
      // the pool: the waiting cards stay readable (24 px or more), in as few rows as that allows
      var scMin = Math.max(0.55, 24 / fs), perMax = Math.max(1, Math.floor(inW / (scMin * cardW + 14)));
      var prow = Math.max(1, Math.ceil(n / perMax)), per = Math.max(1, Math.ceil(n / prow));
      var colEnd = listTop + rows * (h + BOX.cardGap) - BOX.cardGap + BOX.colFoot;
      // as large as the row and the room under the columns allow (never under scMin: then there is no pool)
      var scH = (BOX.bottom - 12 - colEnd - prow * 10) / (prow * h), pool = scH >= scMin, pad = 0;
      var sc = Math.max(scMin, Math.min(0.85, (inW / per - 14) / cardW, pool ? scH : 1));
      // room left under the columns goes into the cards (taller tiles), never past 26 px each
      if (pool) pad = Math.max(0, Math.min(26, Math.floor((BOX.bottom - prow * 10 - 12 - colEnd - prow * h * sc) / (rows + prow * sc))));
      else if (colEnd <= BOX.bottom) pad = Math.max(0, Math.min(26, Math.floor((BOX.bottom - colEnd) / rows)));
      h += pad;
      var ph = h * sc + 10;
      return { fs: fs, sub: sub, qfs: qfs, G: G, colW: colW, cardW: cardW, h: h, pad: pad, sc: sc, ph: ph, poolTop: BOX.bottom - prow * ph, per: per, prow: prow, listTop: listTop,
        pool: pool, fits: colEnd <= BOX.bottom, line: longest * fs + 36 <= cardW };
    };
    // first with the pool under the columns, then without it (the cards drop from their column's name)
    for (var pass = 0; pass < 2 && !best; pass++) {
      for (var i = 0; i < sizes.length && !best; i++) {
        for (var sub = 1; sub <= subs; sub++) {
          var g = geo(sizes[i], sub);
          if (g.line && (pass === 0 ? g.pool : g.fits)) { best = g; break; }
        }
      }
    }
    return best || geo(22, subs);
  }

  C.slide = {
    css: [
      // the columns are as tall as their cards (never a tall empty frame; the waiting pool sits clear under them)
      ".sl-classify{gap:12px}",
      ".sl-classify>.scl-q40{font-size:40px}.sl-classify>.scl-q36{font-size:36px}",
      ".scl-cols{flex:1;min-height:0;display:grid;gap:22px;align-items:start}",
      ".scl-col{border:3px solid;border-radius:26px;padding:10px 12px 12px;display:flex;flex-direction:column;gap:8px;min-height:0;box-shadow:0 18px 30px -20px rgba(110,60,10,.4),inset 0 2px 0 rgba(255,255,255,.7)}",
      ".scl-name{font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;font-size:32px;text-align:center;line-height:40px;height:40px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
      ".scl-list{display:grid;gap:8px;min-height:0}",
      ".scl-card{text-align:center;line-height:1.3;padding:calc(8px + var(--scl-pad,0px)/2) 14px calc(10px + var(--scl-pad,0px)/2);border-radius:18px;font-weight:600}",
      ".scl-g0{border-color:#0b6e60;background:#e5f3ef}.scl-g0 .scl-name{color:#0b6e60}",
      ".scl-g1{border-color:#b7791f;background:#fbf0dc}.scl-g1 .scl-name{color:#8a5a12}",
      ".scl-g2{border-color:#7a3e8c;background:#f3e8f6}.scl-g2 .scl-name{color:#6a2f7c}",
      ".scl-g3{border-color:#2563a6;background:#e5eef8}.scl-g3 .scl-name{color:#1f528a}",
      ".slk-light .scl-tray{display:none}.slk-light .scl-col{box-shadow:none}",
      // the pool's tray: a soft, borderless shade (an empty dashed frame looks broken once its cards have left)
      ".scl-tray{position:absolute;left:4px;right:4px;z-index:0;border-radius:22px;background:rgba(236,228,214,.55);box-shadow:inset 0 2px 10px rgba(60,40,10,.10)}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    // no answer shows up to the slide's own t = 0.19 (the columns and the pool): the stage holds it there
    ask: 0.19,

    // the zoom at which the slide, planned for the board's area (1152 x 482 px), fits a smaller w x h slot of a layout
    fit: function (v, ctx, w, h) { return Math.max(0.3, Math.min(1, w / 1152, h / 482)); },

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, A = SLK.act;
      var groups = C.groupNames(v), cards = C.cards(v), gone = A.stagger(t, cards.length, 0.2, 0.92);
      var colIn = F.ease(F.phase(t, 0.03, 0.12)); // in place before the pool fills (a column that still moves would hide it)
      var perCol = groups.map(function (g) { return cards.filter(function (m) { return C.groupsOf(v, m).indexOf(g) >= 0; }).length; });
      var prompt = v.prompt || F.pick(ctx, PROMPT), g = fit(groups, cards, perCol, prompt), fs = g.fs;
      var fly = flights(t, groups, cards, g, ctx);
      var cols = groups.map(function (name, gi) {
        var row = 0;
        var list = cards.map(function (m, k) {
          if (C.groupsOf(v, m).indexOf(name) < 0) return "";
          // a card leaving the pool for its column shows the answer (data-ans: film-qa's answer_leak)
          return "<div class=\"sl-card scl-card\"" + (gone[k] > 0 ? " data-ans=\"1\"" : "") + fly(k, gi, row++) + ">" + K.show(m, ctx) + "</div>";
        }).join("");
        return "<div class=\"scl-col scl-g" + (gi % 4) + "\"" + F.enter(colIn, 14) + ">" +
          "<div class=\"scl-name\">" + K.show(name, ctx) + "</div>" +
          "<div class=\"scl-list\" style=\"font-size:" + fs + "px;--scl-pad:" + g.pad + "px;grid-template-columns:repeat(" + g.sub + ",minmax(0,1fr))\">" + list + "</div></div>";
      }).join("");
      var head = F.ease(F.phase(t, 0, 0.1));
      return "<div class=\"sl sl-classify\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head" + (g.qfs < 44 ? " scl-q" + g.qfs : "") + "\"" + F.enter(head, 12) + ">" + K.show(prompt, ctx) + "</div>" +
        "<div class=\"scl-cols\" style=\"grid-template-columns:repeat(" + Math.max(1, groups.length) + ",minmax(0,1fr))\">" + cols + "</div>" +
        fly.tray + "</div>";
    }
  };

  // The choreography (SLK.act): the cards wait in a pool at the foot of the board (smaller, in one or two rows), then
  // one by one, in teaching order, each flies in an arc into its column and settles there. The places are estimated
  // from the board's layout (fit: the slide's box, the columns' grid); the flight ends with no transform, so the card
  // rests exactly where the column puts it whatever the font. When the columns are too full for a pool under them,
  // each card drops from its column's name instead (never over a card already sorted).
  function flights(t, groups, cards, g, ctx) {
    var A = SLK.act, n = cards.length, rtl = ctx.dir === "rtl";
    var ps = A.stagger(t, n, 0.2, 0.92), pin = A.stagger(t, n, 0.12, 0.2, 0.05);
    var h = g.h, step = h + BOX.cardGap, per = g.per, rows = g.prow, sc = g.sc, ph = g.ph, poolTop = g.poolTop, pool = g.pool;
    var inW = BOX.w - 2 * BOX.x;
    var cx = function (gi, row) {
      var x = BOX.x + gi * (g.colW + BOX.colGap) + BOX.colPad + (row % g.sub) * (g.cardW + BOX.cardGap) + g.cardW / 2;
      return rtl ? BOX.w - x : x;
    };
    // the pool's tray: under the waiting cards until the last one has left (never at rest)
    var last = ps.length ? ps[ps.length - 1] : 1, trayIn = A.ease(A.win(t, 0.1, 0.15)), trayOut = A.ease(A.win(last, 0, 0.6));
    var trayOp = pool && n ? trayIn * (1 - trayOut) : 0;
    var fn = function (k, gi, row) {
      var p = ps[k], line = Math.floor(row / g.sub), x = cx(gi, row), y = g.listTop + line * step + h / 2;
      if (p >= 1) return "";
      if (!pool) return p > 0 ? A.move(p, { y: -Math.min(160, 70 + line * step), s: 0.85, fade: 0.25 }) : " style=\"opacity:0\"";
      var r = Math.floor(k / per), inRow = Math.min(per, n - r * per), j = k - r * per;
      var slotW = inW / per, px = BOX.w / 2 + (j - (inRow - 1) / 2) * slotW * (rtl ? -1 : 1), py = poolTop + r * ph + ph / 2;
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
