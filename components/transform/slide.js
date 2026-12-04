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

  // ---- sizes (estimates from the texts: no DOM here) -----------------------------------------------------------
  function plain(x) { return Array.from(String(x === undefined || x === null ? "" : x).replace(/[\u064b-\u065f\u0670\u0640]/g, "")).length; }
  function em(x) { return /[\u0600-\u06ff]/.test(String(x)) ? 0.5 : 0.56; }
  function lines(x, fs, w) { return Math.max(1, Math.ceil(plain(x) * em(x) * fs * 1.05 / w)); }
  // the heading: 44 px, smaller (down to 36 px) when a long prompt would not fit one line of w px; h = its height
  function heading(text, w) {
    var len = plain(text) * (em(text) - 0.04), fs = len * 44 <= w ? 44 : len * 40 <= w ? 40 : 36;
    return { h: Math.ceil(len * fs / w) * fs * 1.3, style: fs === 44 ? "" : "font-size:" + fs + "px" };
  }
  function styled(css, enter) { return !css ? enter : enter ? enter.replace(" style=\"", " style=\"" + css + ";") : " style=\"" + css + "\""; }

  C.slide = {
    css: [
      /* the table "from → to" as wide as the board: large cards, the rows share its height */
      ".sl-transform{gap:14px}",
      ".stf2-grid{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) 140px minmax(0,1fr);gap:var(--stf2-g,14px) 12px;align-content:center;align-items:stretch}",
      ".stf2-h{font-weight:700;color:var(--fs-muted,#6b6257);font-size:max(.62em,22px);line-height:1.25;text-align:center;overflow-wrap:anywhere}",
      ".stf2-grid .sl-card{display:flex;align-items:center;justify-content:center;text-align:center;line-height:1.3;padding:.16em .6em .22em;font-weight:600}",
      ".stf2-grid .stf2-res{border-color:#0b6e60;border-width:3px;color:#0b6e60;font-weight:700}",
      ".stf2-arrow{align-self:center;height:8px;border-radius:4px;background:var(--fs-accent,#0b6e60);position:relative;margin:0 10px}",
      ".stf2-arrow i{position:absolute;top:-10px;width:0;height:0;border-top:14px solid transparent;border-bottom:14px solid transparent}",
      "[dir=ltr] .stf2-arrow i{right:-8px;border-left:20px solid var(--fs-accent,#0b6e60)}",
      "[dir=rtl] .stf2-arrow i{left:-8px;border-right:20px solid var(--fs-accent,#0b6e60)}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    // the zoom at which the slide (drawn for the board's area, 1152 x 482 px) fits a w x h slot of a layout
    fit: function (v, ctx, w, h) { return Math.max(0.3, Math.min(1, w / 1152, h / 482)); },

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit;
      var w = typeof C.view === "function" ? C.view(v) : v, rows = Array.isArray(w.rows) ? w.rows : [];
      if (w.problem || !rows.length) return F.paperSlide(v, ctx, t);
      var n = rows.length, ps = F.steps(t, n * 3, 0.18, 0.95), head = F.ease(F.phase(t, 0, 0.1)), heads = F.ease(F.phase(t, 0.06, 0.16));
      var origin = ctx.dir === "rtl" ? "100% 50%" : "0 50%";
      var results = rows.map(function (r) { return typeof C.distinct === "function" ? C.distinct(r.alts || [], w) : (r.alts || []); });
      // the board's area is about 1136 x 476 px, the heading in it; a card's text about 440 px wide: the words at the
      // largest size at which every row (and its wraps) fits, the rows closer when they are many
      var prompt = C.prompt(w, ctx), hd = heading(prompt, 1136), gap = n <= 4 ? 14 : n <= 6 ? 10 : 6, fs = 22;
      for (var f = 76; f >= 22; f -= 2) {
        var cw = 486 - f * 1.2 - 8, tall = (w.from || w.to ? Math.max(f * 0.62, 22) * 1.25 + gap : 0) + (n - 1) * gap;
        rows.forEach(function (r, i) { tall += Math.max(lines(r.base, f, cw), lines(results[i].join(" / "), f, cw)) * f * 1.3 + f * 0.38 + 6; });
        if (tall <= 476 - 14 - hd.h) { fs = f; break; }
      }
      var top = (w.from || w.to) ? "<div class=\"stf2-h\"" + F.enter(heads, 8) + ">" + K.show(w.from || "", ctx) + "</div><div></div>" +
        "<div class=\"stf2-h\"" + F.enter(heads, 8) + ">" + K.show(w.to || "", ctx) + "</div>" : "";
      var body = rows.map(function (r, i) {
        var a = ps[3 * i], b = ps[3 * i + 1], c = ps[3 * i + 2];
        var res = results[i].map(function (x) { return K.show(x, ctx); }).join(" / ");
        return "<div class=\"sl-card\" dir=\"auto\"" + F.enter(a, 14) + "><span>" + K.show(r.base, ctx) + "</span></div>" +
          "<div class=\"stf2-arrow\" style=\"transform:scaleX(" + F.n3(b) + ");transform-origin:" + origin + (a > 0 ? "" : ";opacity:0") + "\"><i></i></div>" +
          "<div class=\"sl-card stf2-res\" dir=\"auto\"" + SLK.act.slide(c, ctx, 50) + "><span>" + res + "</span></div>";
      }).join("");
      return "<div class=\"sl sl-transform\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + styled(hd.style, F.enter(head, 12)) + ">" + K.show(prompt, ctx) + "</div>" +
        "<div class=\"stf2-grid\" style=\"font-size:" + fs + "px;--stf2-g:" + gap + "px\">" + top + body + "</div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
