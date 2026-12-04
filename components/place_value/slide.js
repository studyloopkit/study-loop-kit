/* place_value — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the
 * same t, every text escaped. Each number (written, drawn as blocks, or said in words) stands with its table of
 * places (written left to right, … hundreds, tens, units, each head in its colour). Then one number after the other
 * is broken up as the book teaches: the units first, then the tens, then the hundreds; the digit (or the blocks) of
 * the place being written is lit while its digit drops into its column. At most 6 numbers are drawn. At t = 1 every
 * table is filled.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.place_value = SLK.components.place_value || {};

  var MAX = 6;
  var HUE = ["#c0392b", "#176638", "#a04000", "#5b3fd6", "#1d4f91"]; // the book's place colours (chips with white text)

  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

  // ---- sizes (estimates from the texts: no DOM here) -----------------------------------------------------------
  function plain(x) { return Array.from(String(x === undefined || x === null ? "" : x).replace(/[\u064b-\u065f\u0670\u0640]/g, "")).length; }
  function wide(x) { return plain(x) * (/[\u0600-\u06ff]/.test(String(x)) ? 0.5 : 0.56); } // em
  // the table of places at fs px (its heads' chips cf px or more): a column is as wide as its box or as its head's
  // longest word (a head of two words takes two lines)
  function table(tx, places, fs, cf0) {
    var cf = Math.max(0.42 * fs, cf0), w = 0.12 * fs, lines = 1;
    for (var i = 0; i < places; i++) {
      var words = String(tx.places[i] || "").split(/\s+/), longest = words.reduce(function (m, x) { return Math.max(m, wide(x)); }, 0);
      if (words.length > 1) lines = 2;
      w += Math.max(1.3 * fs + 4, (longest + 0.9) * cf) + 0.12 * fs;
    }
    return { w: w, h: lines * cf * 1.2 + 0.3 * cf + 0.12 * fs + 1.35 * fs + 8 };
  }
  // what a number is broken up from (its digits, its blocks or its words) in a room of rw px: its height at fs, or
  // -1 when it does not fit (a row card: beside the table; a tile: over it)
  function source(q, ctx, fs, tile, rw) {
    if (q.task === "blocks" && typeof C.blocks === "function") {
      var a = C.blocks(q.x).attrs;
      return Math.min((tile ? 2.5 : 2.3) * fs, a.height * rw / a.width);
    }
    if (q.task === "number" && typeof C.words === "function") {
      var f = (tile ? 0.8 : 0.72) * fs, text = C.words(q, ctx);
      if (text.split(/\s+/).some(function (x) { return wide(x) * f > rw; })) return -1;
      return Math.max(1, Math.ceil(wide(text) * f * 1.12 / rw)) * f * 1.35;
    }
    var d = (tile ? 2.1 : 1.5) * fs;
    return String(q.x).length * 0.66 * d > rw ? -1 : d * 1.1;
  }
  // the largest size at which every number fits a card of cw x ch px, as a row (source = table, each in its half)
  // or as a tile (source over its table)
  function largest(qs, tx, places, ctx, tile, cw, ch, cf0) {
    for (var fs = 96; fs > 22; fs -= 2) {
      var tb = table(tx, places, fs, cf0), rw = tile ? cw : cw - 1.5 * fs - Math.max(tb.w, (cw - 1.5 * fs) / 2);
      if (tb.w <= cw && rw > 0 && qs.every(function (q) {
        var h = source(q, ctx, fs, tile, rw);
        return h >= 0 && (tile ? h + 1.1 * fs + tb.h : Math.max(h, tb.h)) <= ch;
      })) return fs;
    }
    return 22;
  }

  function one(q, places, P, ctx) {
    var F = SLK.film, K = SLK.kit, tx = C.text(ctx), s = String(q.x), len = s.length, lit = -1, i;
    var ps = [];
    for (i = 0; i < len; i++) {
      ps.push(F.ease(F.phase(P, i / len, (i + 0.8) / len)));
      if (ps[i] > 0 && ps[i] < 1) lit = i;
    }
    var src;
    if (q.task === "blocks" && typeof C.blocks === "function") {
      src = "<div class=\"spv-blocks" + (lit >= 0 ? " spv-on" + lit : "") + "\">" + C.svgHtml(C.blocks(q.x)) + "</div>";
    } else if (q.task === "number" && typeof C.words === "function") {
      src = "<div class=\"spv-words\">" + K.show(C.words(q, ctx), ctx) + "</div>";
    } else {
      var num = "";
      for (var j = 0; j < len; j++) {
        var pl = len - 1 - j;
        num += "<span class=\"spv-d" + (pl === lit ? " spv-lit" : "") + "\" style=\"border-color:" + HUE[pl % 5] + "\">" + K.show(s.charAt(j), ctx) + "</span>";
      }
      src = "<div class=\"spv-x\" dir=\"ltr\">" + num + "</div>";
    }
    var head = "", row = "";
    for (i = places - 1; i >= 0; i--) {
      var d = i < len ? String(q.digits[i]) : "";
      head += "<th><span class=\"spv-h\" style=\"background:" + HUE[i % 5] + "\">" + K.esc(tx.places[i] || "") + "</span></th>";
      row += "<td class=\"" + (i === lit ? "spv-lit" : "") + "\" style=\"border-top-color:" + HUE[i % 5] + "\"><span" +
        (d === "" ? "" : SLK.act.land(i < len ? ps[i] : 0, 44)) + ">" + K.show(d, ctx) + "</span></td>";
    }
    return "<div class=\"spv-src\">" + src + "</div><div class=\"spv-eq\">=</div>" +
      "<table class=\"spv-t\" dir=\"ltr\"><tr>" + head + "</tr><tr>" + row + "</tr></table>";
  }

  C.slide = {
    css: [
      /* the numbers as large cards that fill the board: rows (number = table) or tiles side by side (number over its table) */
      ".sl-place_value{gap:14px}",
      ".spv-top{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 26px}",
      ".spv-list{flex:1;min-height:0;display:grid;gap:14px 20px;align-content:stretch}",
      ".spv-q{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(auto,1fr);align-items:center;justify-items:center;gap:.4em;padding:12px 20px 14px;min-width:0;border-radius:26px}",
      ".spv-tiles .spv-q{display:flex;flex-direction:column;justify-content:center;gap:.1em}",
      ".spv-src{display:flex;justify-content:center;align-items:center;min-width:0;max-width:100%}",
      ".spv-x{font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;font-size:1.5em;line-height:1.1;display:flex;gap:.06em}",
      ".spv-tiles .spv-x{font-size:2.1em}",
      ".spv-d{border-bottom:.09em solid;padding:0 .04em;border-radius:.12em .12em 0 0}",
      ".spv-words{font-size:.72em;line-height:1.35;font-weight:600;text-align:center;overflow-wrap:normal}",
      ".spv-tiles .spv-words{font-size:.8em;max-width:100%}",
      ".spv-blocks{min-width:0;max-width:100%}",
      ".spv-blocks svg{display:block;height:2.3em;max-width:100%;width:auto}",
      ".spv-tiles .spv-blocks svg{height:2.5em}",
      ".spv-blocks.spv-on0 .pv-u,.spv-blocks.spv-on1 .pv-t,.spv-blocks.spv-on2 .pv-h{filter:drop-shadow(0 0 .12em #b45309)}",
      ".spv-blocks.spv-on0 .pv-h,.spv-blocks.spv-on0 .pv-t,.spv-blocks.spv-on1 .pv-h,.spv-blocks.spv-on1 .pv-u,.spv-blocks.spv-on2 .pv-t,.spv-blocks.spv-on2 .pv-u{opacity:.35}",
      ".spv-eq{font-weight:700;color:#6b6257;line-height:1.1}",
      ".spv-t{border-collapse:separate;border-spacing:.12em 0}",
      ".spv-t th{padding:0 0 .12em;vertical-align:bottom}",
      ".spv-h{display:block;color:#fff;font-size:max(.42em,var(--spv-cf,20px));font-weight:700;line-height:1.2;border-radius:.6em;padding:.15em .4em;width:min-content;min-width:100%;overflow-wrap:normal;box-shadow:0 5px 8px -5px rgba(60,30,0,.6)}",
      ".spv-t td{width:1.3em;height:1.35em;text-align:center;font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;",
      "border:2px solid #d8cdb9;border-top-width:.12em;border-radius:.16em;color:#0b6e60;background:#fff}",
      ".spv-t td span{display:inline-block}",
      ".spv-t td.spv-lit,.spv-d.spv-lit{background:rgba(183,121,31,.2)}",
      ".spv-how{font-size:28px;line-height:1.4;font-weight:600;color:var(--fs-muted,#6b6257)}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    // the zoom at which the slide (drawn for the board's area, 1152 x 482 px) fits a w x h slot of a layout
    fit: function (v, ctx, w, h) { return Math.max(0.3, Math.min(1, w / 1152, h / 482)); },

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, tx = C.text(ctx);
      if (v.problem || !Array.isArray(v.qs) || !v.qs.length) return F.paperSlide(v, ctx, t);
      var qs = v.qs.slice(0, MAX), n = qs.length, places = Math.max(2, v.places || 2);
      var head = F.ease(F.phase(t, 0, 0.1)), posed = F.ease(F.phase(t, 0.04, 0.16));
      // the heading and its hint share a line when they fit; the cards get the board's area under them (about
      // 1136 px wide): the layout (tiles side by side, or rows in one or two columns) that gives the largest digits
      var ask = v.prompt || tx.prompt, top = wide(ask) * 44 + (tx.how ? 26 + wide(tx.how) * 28 : 0) <= 1080 ? 1 : 2;
      var H = 476 - 14 - (top === 1 || !tx.how ? 58 : 100), best = null;
      // (the heads' chips are 20 px or more; only many numbers of five places get smaller ones, 15 px)
      [20, 15].forEach(function (cf) {
        if (best && best.fs >= 28) return;
        [[true, n <= 4 ? n : 3], [false, 1], [false, 2]].forEach(function (c) {
          var cols = Math.min(c[1], n), rws = Math.ceil(n / cols);
          var fs = largest(qs, tx, places, ctx, c[0], (1136 - (cols - 1) * 20) / cols - 46, (H - (rws - 1) * 14) / rws - 30, cf);
          if (!best || fs > best.fs) best = { fs: fs, cols: cols, tile: c[0], cf: cf };
        });
      });
      var a = 0.18, b = 0.96, slot = (b - a) / n;
      var list = qs.map(function (q, k) {
        var P = clamp01((t - a - slot * k) / (slot * 0.94));
        return "<div class=\"sl-card spv-q\"" + F.enter(posed, 12) + ">" + one(q, places, P, ctx) + "</div>";
      }).join("");
      var how = tx.how ? "<div class=\"spv-how\"" + F.enter(posed, 8) + ">" + K.esc(tx.how) + "</div>" : "";
      return "<div class=\"sl sl-place_value\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"spv-top\"><div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(ask, ctx) + "</div>" + how + "</div>" +
        "<div class=\"spv-list" + (best.tile ? " spv-tiles" : "") + "\" style=\"grid-template-columns:repeat(" + best.cols + ",minmax(0,1fr));font-size:" + best.fs + "px" + (best.cf === 20 ? "" : ";--spv-cf:" + best.cf + "px") + "\">" + list + "</div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
