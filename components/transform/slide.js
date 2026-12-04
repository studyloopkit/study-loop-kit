/* transform — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the same
 * t, every lesson text escaped. A table "from → to" (its two heads from the item); row after row: the base word, the
 * arrow that draws itself in the reading direction, then the result (every accepted form, once). At t = 1 every
 * result is written.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.transform = SLK.components.transform || {};

  C.slide = {
    css: [
      ".stf2-grid{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) 150px minmax(0,1fr);gap:14px 12px;align-content:center;align-items:center}",
      ".stf2-h{font-weight:700;color:var(--fs-muted,#6b6257);font-size:.72em;text-align:center;overflow-wrap:anywhere}",
      ".stf2-grid .sl-card{text-align:center;line-height:1.3}",
      ".stf2-res{border-color:#0b6e60;color:#0b6e60;font-weight:700}",
      ".stf2-arrow{height:7px;border-radius:4px;background:var(--fs-accent,#0b6e60);position:relative;margin:0 8px}",
      ".stf2-arrow i{position:absolute;top:-9px;width:0;height:0;border-top:12px solid transparent;border-bottom:12px solid transparent}",
      "[dir=ltr] .stf2-arrow i{right:-6px;border-left:18px solid var(--fs-accent,#0b6e60)}",
      "[dir=rtl] .stf2-arrow i{left:-6px;border-right:18px solid var(--fs-accent,#0b6e60)}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit;
      var w = typeof C.view === "function" ? C.view(v) : v, rows = Array.isArray(w.rows) ? w.rows : [];
      if (w.problem || !rows.length) return F.paperSlide(v, ctx, t);
      var n = rows.length, ps = F.steps(t, n * 3, 0.18, 0.95), head = F.ease(F.phase(t, 0, 0.1)), heads = F.ease(F.phase(t, 0.06, 0.16));
      var fs = F.size(n, [[3, 46], [4, 42], [6, 34], [8, 28]], 24), origin = ctx.dir === "rtl" ? "100% 50%" : "0 50%";
      var top = (w.from || w.to) ? "<div class=\"stf2-h\"" + F.enter(heads, 8) + ">" + K.show(w.from || "", ctx) + "</div><div></div>" +
        "<div class=\"stf2-h\"" + F.enter(heads, 8) + ">" + K.show(w.to || "", ctx) + "</div>" : "";
      var body = rows.map(function (r, i) {
        var a = ps[3 * i], b = ps[3 * i + 1], c = ps[3 * i + 2];
        var res = (typeof C.distinct === "function" ? C.distinct(r.alts || [], w) : (r.alts || [])).map(function (x) { return K.show(x, ctx); }).join(" / ");
        return "<div class=\"sl-card\" dir=\"auto\"" + F.enter(a, 14) + ">" + K.show(r.base, ctx) + "</div>" +
          "<div class=\"stf2-arrow\" style=\"transform:scaleX(" + F.n3(b) + ");transform-origin:" + origin + (a > 0 ? "" : ";opacity:0") + "\"><i></i></div>" +
          "<div class=\"sl-card stf2-res\" dir=\"auto\"" + SLK.act.slide(c, ctx, 50) + ">" + res + "</div>";
      }).join("");
      return "<div class=\"sl sl-transform\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(C.prompt(w, ctx), ctx) + "</div>" +
        "<div class=\"stf2-grid\" style=\"font-size:" + fs + "px\">" + top + body + "</div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
