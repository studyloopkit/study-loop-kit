/* word_order — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the
 * same t, every lesson text escaped. Each sentence: its mixed words in a row, and under it the empty places of the
 * sentence. Word after word, in the sentence's order, a word leaves its place in the mixed row and travels down to
 * its place (the first word takes its capital back), then the end mark comes. Each sentence keeps its own direction.
 * The path of a travelling word is estimated from the words' lengths; it ends with no transform, so t = 1 is the
 * plain sentence whatever the font.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.word_order = SLK.components.word_order || {};

  var GAP = 0.4, PAD = 0.9, ROW = 1.62, BETWEEN = 0.5; // em: gap between tiles, tile padding + border, row height, rows apart

  function plainLen(s) { return Array.from(String(s).replace(/[ً-ٰٟـؐ-ؚۖ-ۭ]/g, "")).length; }
  function width(s) { return plainLen(s) * 0.52 + PAD; }
  function n3(x) { return String(Math.round(x * 1000) / 1000); }
  // the heading: 44 px, smaller (down to 36 px) when a long prompt would not fit one line of w px; h = its height
  function heading(text, w) {
    var len = plainLen(text) * (/[\u0600-\u06ff]/.test(String(text)) ? 0.46 : 0.52), fs = len * 44 <= w ? 44 : len * 40 <= w ? 40 : 36;
    return { h: Math.ceil(len * fs / w) * fs * 1.3, style: fs === 44 ? "" : "font-size:" + fs + "px" };
  }
  function styled(css, enter) { return !css ? enter : enter ? enter.replace(" style=\"", " style=\"" + css + ";") : " style=\"" + css + "\""; }

  // the tiles of a line in the right order, as indexes into line.tiles (the mixed order)
  function order(v, line) {
    var want = null;
    (Array.isArray(v.sentences) ? v.sentences : []).forEach(function (s, i) {
      if (want || typeof s !== "string" || typeof C.parse !== "function") return;
      var p = C.parse(s, i + 1, v.hide_capital);
      if (p.line && p.line.sentence === line.sentence) want = p.line.tiles;
    });
    var used = line.tiles.map(function () { return false; }), out = [];
    if (want && want.length === line.tiles.length) {
      want.forEach(function (w) {
        for (var k = 0; k < line.tiles.length; k++) if (!used[k] && line.tiles[k] === w) { used[k] = true; out.push(k); return; }
      });
      if (out.length === line.tiles.length) return out;
    }
    // not found (should not happen): the sentence read left to right, matching tiles greedily
    out = []; used = line.tiles.map(function () { return false; });
    var rest = String(line.sentence || "").toLowerCase();
    while (out.length < line.tiles.length) {
      var best = -1;
      for (var j = 0; j < line.tiles.length; j++) {
        if (used[j]) continue;
        var w = line.tiles[j].toLowerCase();
        if (rest.indexOf(w) === 0) { best = j; break; }
        if (best < 0) best = j;
      }
      used[best] = true; out.push(best);
      rest = rest.slice(line.tiles[best].length).replace(/^\s+/, "");
    }
    return out;
  }

  // the centre of each tile from the row's centre (em, start-based) for tiles of widths ws
  function centres(ws) {
    var W = ws.reduce(function (a, b) { return a + b; }, 0) + GAP * Math.max(0, ws.length - 1), x = -W / 2, out = [];
    ws.forEach(function (w) { out.push(x + w / 2); x += w + GAP; });
    return out;
  }

  function pair(v, line, ps, endP, ctx) {
    var F = SLK.film, K = SLK.kit, dir = line.dir === "ltr" ? "ltr" : "rtl", sgn = dir === "rtl" ? -1 : 1;
    var ord = order(v, line), tiles = line.tiles;
    var from = centres(tiles.map(width)), to = centres(ord.map(function (k) { return width(tiles[k]); }));
    if (line.end) to = to.map(function (x) { return x - (0.5 + GAP) / 2; }); // the end mark widens the lower row
    var pOf = []; // progress of tile k (mixed index)
    ord.forEach(function (k, pos) { pOf[k] = ps[pos]; });
    var top = tiles.map(function (w, k) {
      return "<span class=\"swo-tile swo-ghost" + (pOf[k] > 0 ? " gone" : "") + "\">" + K.show(w, ctx) + "</span>";
    }).join("");
    var bottom = ord.map(function (k, pos) {
      var p = ps[pos], word = typeof C.atPlace === "function" ? C.atPlace(line, tiles[k], pos) : tiles[k];
      var style = "";
      if (p <= 0) style = " style=\"opacity:0\"";
      else if (p < 1) {
        var dx = (from[k] - to[pos]) * sgn * (1 - p), dy = -(ROW + BETWEEN) * (1 - p);
        style = " style=\"transform:translate(" + n3(dx) + "em," + n3(dy) + "em)\"";
      }
      return "<span class=\"swo-slot\"><span class=\"swo-tile swo-move" + (p > 0 && p < 1 ? " flying" : "") + "\"" + style + ">" + K.show(word, ctx) + "</span></span>";
    }).join("");
    var end = line.end ? "<span class=\"swo-end\"" + F.enter(endP, 0) + ">" + K.show(line.end, ctx) + "</span>" : "";
    return "<div class=\"sl-card swo-pair\" dir=\"" + dir + "\"><div class=\"swo-row\">" + top + "</div>" +
      "<div class=\"swo-row swo-to\">" + bottom + end + "</div></div>";
  }

  C.slide = {
    css: [
      /* each sentence on its own card as wide as the board: its mixed words, and under them the sentence being built */
      ".sl-word_order{gap:14px}",
      ".swo-list{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center}",
      ".swo-in{display:flex;flex-direction:column;gap:12px}",
      ".swo-pair{display:flex;flex-direction:column;gap:" + BETWEEN + "em;padding:12px 16px 14px;border-radius:26px}",
      ".swo-row{display:flex;flex-wrap:nowrap;justify-content:center;align-items:center;gap:" + GAP + "em;height:" + ROW + "em}",
      ".swo-tile{display:inline-block;white-space:nowrap;line-height:1.3;padding:.08em .4em .12em;border-radius:.35em;border:2px solid #e4d6bb;",
      "background:linear-gradient(180deg,#fff 0%,#fff6e3 100%);color:#2b2620;box-shadow:0 7px 12px -6px rgba(110,60,10,.45),inset 0 -3px 0 rgba(214,160,80,.2)}",
      ".swo-ghost.gone{background:transparent;box-shadow:none;border-style:dashed;border-color:rgba(128,118,100,.4);color:transparent}",
      ".swo-slot{display:inline-block;border-radius:.35em;border:2px dashed rgba(128,118,100,.5)}",
      ".swo-slot .swo-tile{display:block;margin:-2px;border-color:#0b6e60;font-weight:600;background:linear-gradient(180deg,#fff 0%,#e9f6f1 100%);box-shadow:0 7px 12px -6px rgba(0,70,60,.5),inset 0 -3px 0 rgba(11,110,96,.16)}",
      ".swo-slot .swo-move.flying{box-shadow:0 14px 24px -8px rgba(60,40,10,.45)}",
      ".swo-end{font-weight:700;font-size:1.1em;padding:0 .05em}"
    ].join("\n"),

    // the zoom at which the slide (drawn for the board's area, 1152 x 482 px) fits a w x h slot of a layout
    fit: function (v, ctx, w, h) { return Math.max(0.3, Math.min(1, w / 1152, h / 482)); },

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, tx = C.text(ctx);
      var w = typeof C.view === "function" ? C.view(v) : v;
      var lines = Array.isArray(w.lines) ? w.lines : [];
      if (w.problem || !lines.length) return F.paperSlide(v, ctx, t);
      var head = F.ease(F.phase(t, 0, 0.1)), posed = F.ease(F.phase(t, 0.04, 0.16));
      var total = lines.reduce(function (a, l) { return a + l.tiles.length + 1; }, 0);
      var ps = F.steps(t, total, 0.2, 0.95), k = 0;
      var widest = lines.reduce(function (m, l) {
        return Math.max(m, l.tiles.reduce(function (a, x) { return a + width(x) + GAP; }, 0) + 0.6);
      }, 1);
      // the board's area is about 1136 x 476 px, the heading in it: the words at the largest size at which the
      // widest row fits a card (1090 px) and the cards (two rows of words each) fit the height
      var prompt = w.prompt || tx.prompt, hd = heading(prompt, 1136), nl = lines.length;
      var room = 476 - 14 - hd.h - nl * 30 - (nl - 1) * 12;
      var fs = Math.max(20, Math.min(84, Math.floor(1090 / widest), Math.floor(room / (nl * (2 * ROW + BETWEEN)))));
      var body = lines.map(function (l) {
        var mine = ps.slice(k, k + l.tiles.length), endP = ps[k + l.tiles.length];
        k += l.tiles.length + 1;
        return pair(w, l, mine, endP, ctx);
      }).join("");
      return "<div class=\"sl sl-word_order\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + styled(hd.style, F.enter(head, 12)) + ">" + K.show(prompt, ctx) + "</div>" +
        "<div class=\"swo-list\" style=\"font-size:" + fs + "px\"><div class=\"swo-in\"" + F.enter(posed, 10) + ">" + body + "</div></div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
