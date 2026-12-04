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

  C.slide = {
    css: [
      ".scm-wrap{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:16px}",
      ".scm-bank{display:flex;flex-wrap:wrap;justify-content:center;gap:8px 12px;font-size:.78em}",
      ".scm-bank .sl-card{padding:4px 16px}",
      ".scm-t{width:100%;border-collapse:separate;border-spacing:10px 8px;table-layout:fixed}",
      ".scm-t th,.scm-t td{text-align:center;line-height:1.3;overflow-wrap:anywhere;border-radius:14px;padding:8px 12px}",
      ".scm-t thead th{font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;color:var(--fs-accent,#0b6e60);border-bottom:4px solid var(--fs-accent,#0b6e60);border-radius:0}",
      ".scm-t tbody th{color:var(--fs-muted,#6b6257);font-weight:700;width:28%}",
      ".scm-t td{border:2px dashed rgba(128,118,100,.5)}",
      ".scm-t td.done{border-style:solid;border-color:#0b6e60;background:#fffdf8;color:#2b2620}",
      ".scm-t td span{display:inline-block;font-weight:600}",
      ".scm-t tr.lit th,.scm-t tr.lit td{background:rgba(183,121,31,.18)}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit;
      var w = typeof C.view === "function" ? C.view(v) : v, rows = Array.isArray(w.table) ? w.table : [];
      if (w.problem || !rows.length) return F.paperSlide(v, ctx, t);
      var th = C.things(w), n = rows.length, head = F.ease(F.phase(t, 0, 0.1)), posed = F.ease(F.phase(t, 0.05, 0.16));
      // the first thing's column builds top to bottom, then the second's, rows aligned (SLK.act)
      var A = SLK.act, ps = A.stagger(t, n * 2, 0.2, 0.95), fs = F.size(n, [[3, 40], [4, 36], [6, 30], [8, 26]], 23);
      var first = function (c) { return (typeof C.distinct === "function" ? C.distinct(c || []) : (c || []))[0] || ""; };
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
        "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(C.prompt(w, ctx), ctx) + "</div>" +
        "<div class=\"scm-wrap\" style=\"font-size:" + fs + "px\">" + bank +
        "<table class=\"scm-t\"" + F.enter(posed, 10) + "><thead><tr><th></th><th>" + K.show(th[0], ctx) + "</th><th>" + K.show(th[1], ctx) + "</th></tr></thead>" +
        "<tbody>" + body + "</tbody></table></div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
