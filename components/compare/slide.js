/* compare — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the same
 * t, every lesson text escaped. The table stands with its two things as heads and its rows (the word box above it
 * when the cells are words to place). The first thing's column builds top to bottom, then the second's, rows aligned:
 * the row being filled lights and its cell's words drop in and settle (SLK.act); a word of the box fades once it is
 * in the table. At t = 1 the table is full, nothing moving.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.compare = SLK.components.compare || {};

  // the letters a reader sees (Arabic vowel marks take no room on the line)
  function vis(s) { return String(s || "").replace(/[\u064b-\u065f\u0670]/g, "").length; }
  // a text's width in em of a bold line (an estimate: Arabic letters are narrower than Latin ones)
  function em(s) { s = String(s || ""); return vis(s) * (/[\u0600-\u06ff]/.test(s) ? 0.56 : 0.62); }

  C.slide = {
    css: [
      /* the table is the board: it takes the whole width, its rows as large as the board allows; a cell waits as a
         soft slot and becomes a card once it is filled */
      ".sl-compare{gap:10px}",
      ".sl-compare>.scm-q40{font-size:40px}.sl-compare>.scm-q36{font-size:36px}",
      ".scm-wrap{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:10px}",
      ".scm-bank{display:flex;flex-wrap:wrap;justify-content:center;gap:8px 12px;font-size:24px}",
      ".scm-bank .sl-card{padding:3px 14px 5px;border-radius:14px;line-height:1.3;font-weight:600}",
      ".scm-t{width:100%;border-collapse:separate;border-spacing:10px 6px;table-layout:fixed;margin:-6px 0}",
      ".scm-t th,.scm-t td{text-align:center;line-height:1.3;overflow-wrap:break-word;border-radius:14px;padding:6px 12px}",
      ".scm-t thead th{font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;color:var(--fs-accent,#0b6e60);border-bottom:4px solid var(--fs-accent,#0b6e60);border-radius:0;padding:2px 12px 6px}",
      ".scm-t tbody th{color:var(--fs-muted,#6b6257);font-weight:700;width:26%}",
      ".scm-t td{border:2px solid transparent;background:rgba(236,228,214,.55);box-shadow:inset 0 2px 8px rgba(60,40,10,.10)}",
      ".scm-t td.done{border-color:#0b6e60;color:#2b2620;background:linear-gradient(180deg,#fff 0%,#fffaf0 100%);box-shadow:0 12px 18px -14px rgba(110,60,10,.5),inset 0 2px 0 rgba(255,255,255,.95),inset 0 -4px 0 rgba(214,160,80,.16)}",
      ".scm-t td span{display:inline-block;font-weight:700}",
      ".scm-t tr.lit th,.scm-t tr.lit td{background:rgba(183,121,31,.18)}",
      ".slk-light .scm-t td{box-shadow:none}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    // the zoom at which the slide, planned for the board's area (1152 x 482 px), fits a smaller w x h slot of a layout
    fit: function (v, ctx, w, h) { return Math.max(0.3, Math.min(1, w / 1152, h / 482)); },

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit;
      var w = typeof C.view === "function" ? C.view(v) : v, rows = Array.isArray(w.table) ? w.table : [];
      if (w.problem || !rows.length) return F.paperSlide(v, ctx, t);
      var th = C.things(w), n = rows.length, head = F.ease(F.phase(t, 0, 0.1)), posed = F.ease(F.phase(t, 0.05, 0.16));
      // the first thing's column builds top to bottom, then the second's, rows aligned (SLK.act)
      var A = SLK.act, ps = A.stagger(t, n * 2, 0.2, 0.95);
      var first = function (c) { return (typeof C.distinct === "function" ? C.distinct(c || []) : (c || []))[0] || ""; };
      var words = function (c) { return (typeof C.distinct === "function" ? C.distinct(c || []) : (c || [])).join(" / "); };
      // the largest rows that fit the board (an estimate from the letters: the board 1152 x 482, the prompt, the word
      // box, a cell about 390 px wide; a long cell takes two lines)
      var prompt = C.prompt(w, ctx), pl = vis(prompt), qfs = F.size(pl, [[46, 44], [54, 40]], 36), room = 482 - qfs * 1.3 * (pl > 62 ? 2 : 1) - 10;
      var tiles = Array.isArray(w.tiles) ? w.tiles : [];
      if (tiles.length) {
        var bw = tiles.reduce(function (m, x) { return m + em(x) * 24 + 46; }, 0);
        room -= Math.max(1, Math.ceil(bw / 1100)) * 45 + 8;
      }
      var sizes = [46, 42, 38, 36, 34, 32, 30, 28, 26, 24], fs = 22;
      for (var z = 0; z < sizes.length; z++) {
        var f = sizes[z], lines = function (x, wd) { return Math.max(1, Math.ceil(em(x) * f / wd)); };
        var tall = (f * 1.3 + 14) + rows.reduce(function (m, r) {
          var l = Math.max(lines(r.attr, 260), lines(words((r.cells || [])[0]), 380), lines(words((r.cells || [])[1]), 380));
          return m + l * f * 1.3 + 16;
        }, 0) + (n + 2) * 6;
        if (tall <= room) { fs = f; break; }
      }
      var placed = Object.create(null);
      var body = rows.map(function (r, i) {
        var busy = function (p) { return p > 0 && p < 1; }, lit = busy(ps[i]) || busy(ps[n + i]) ? " class=\"lit\"" : "";
        return "<tr" + lit + "><th scope=\"row\">" + K.show(r.attr, ctx) + "</th>" + (r.cells || []).slice(0, 2).map(function (c, j) {
          var p = ps[j * n + i], all = (typeof C.distinct === "function" ? C.distinct(c || []) : (c || [])).map(function (x) { return K.show(x, ctx); }).join(" / ");
          if (p >= 0.5) placed[first(c)] = (placed[first(c)] || 0) + 1;
          return "<td class=\"" + (p >= 1 ? "done" : "") + "\"><span" + A.drop(p, 34) + ">" + all + "</span></td>";
        }).join("") + "</tr>";
      }).join("");
      var bank = "";
      if (Array.isArray(w.tiles) && w.tiles.length) {
        var seen = Object.create(null);
        bank = "<div class=\"scm-bank\"" + F.enter(posed, 8) + ">" + w.tiles.map(function (x) {
          seen[x] = (seen[x] || 0) + 1;
          var used = (placed[x] || 0) >= seen[x];
          return "<span class=\"sl-card" + (used ? " sl-dim" : "") + "\" dir=\"auto\">" + K.show(x, ctx) + "</span>";
        }).join("") + "</div>";
      }
      return "<div class=\"sl sl-compare\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head" + (qfs < 44 ? " scm-q" + qfs : "") + "\"" + F.enter(head, 12) + ">" + K.show(prompt, ctx) + "</div>" +
        "<div class=\"scm-wrap\" style=\"font-size:" + fs + "px\">" + bank +
        "<table class=\"scm-t\"" + F.enter(posed, 10) + "><thead><tr><th></th><th>" + K.show(th[0], ctx) + "</th><th>" + K.show(th[1], ctx) + "</th></tr></thead>" +
        "<tbody>" + body + "</tbody></table></div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
