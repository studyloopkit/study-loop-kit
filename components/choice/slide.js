/* choice — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the same
 * t, every lesson text escaped. The question, the options rising in one by one, a short pause, then the right
 * option(s) light up with a stamped ✓ and the others fade (SLK.act). At t = 1 the answer is shown. A picture option shows its picture only through
 * ctx.assetUrl (else its text).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.choice = SLK.components.choice || {};

  C.slide = {
    css: [
      /* the question in its own large card, the options as big tiles (short answers side by side) or rows */
      ".sl-choice{gap:20px}",
      ".sl-choice .sch-q{flex:none;text-align:center;line-height:1.35;color:#0b6e60;text-shadow:none;-webkit-text-stroke:0;padding:14px 34px 18px;border-radius:26px;background:linear-gradient(180deg,#fff 0%,#fffaf0 100%);box-shadow:0 22px 34px -20px rgba(110,60,10,.45),0 4px 10px -6px rgba(110,60,10,.2),inset 0 2px 0 rgba(255,255,255,.95),inset 0 -6px 0 rgba(214,160,80,.16)}",
      ".sch-opts{flex:1;min-height:0;display:grid;gap:18px 24px;align-content:center}",
      ".sch-opt{position:relative;display:flex;align-items:center;gap:14px;line-height:1.3;padding:12px 28px 14px}",
      ".sch-tiles .sch-opt{justify-content:center;text-align:center;min-height:132px;font-weight:700;border-radius:26px}",
      ".sch-opt img{max-height:150px;max-width:220px;border-radius:12px}",
      ".sch-mark{margin-inline-start:auto;font-weight:700;color:#17703c;display:inline-block}",
      ".sch-tiles .sch-mark{position:absolute;top:-18px;inset-inline-start:-14px;margin:0;width:54px;height:54px;border-radius:50%;text-align:center;font-size:34px;line-height:54px;color:#fff;background:radial-gradient(circle at 35% 30%,#7be07a,#2e9c3a);box-shadow:0 8px 16px -6px rgba(0,80,0,.7)}",
      ".sl-choice .sch-opt.sl-ok{border-width:4px}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    // no answer shows up to the slide's own t = 0.66 (the tick comes at 0.7): the question flow holds it there
    ask: 0.66,

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit;
      var w = typeof C.view === "function" ? C.view(v) : v;
      var opts = Array.isArray(w.options) ? w.options : [], n = opts.length;
      // the options rise in one after the other; at the answer (0.7, after the question flow asks at 0.66) the right
      // one's tick is stamped (the flow's answer_reveal hides that tick and rings the card itself: no double motion)
      var A = SLK.act, ps = A.stagger(t, n, 0.16, 0.62), head = F.ease(F.phase(t, 0, 0.12)), rv = A.win(t, 0.7, 0.84), reveal = F.ease(rv);
      var short = typeof C.short === "function" ? C.short(w) : false;
      // short answers (numbers, one or two words): a row of big tiles; else rows (two columns from four on)
      var long = opts.reduce(function (m, o) { return Math.max(m, String(o.text || "").length); }, 0);
      var tiles = short && n <= 4 && long <= 16 && !opts.some(function (o) { return typeof C.imageUrl === "function" && C.imageUrl(o, ctx); });
      var cols = tiles ? n : short && n > 2 ? 2 : n > 3 && long <= 40 ? 2 : 1;
      var fs = tiles ? F.size(n, [[2, 76], [3, 66]], 54) : F.size(n, [[3, 44], [4, 40], [6, 32]], 30);
      var qfs = F.size(String(w.question || "").length, [[45, 54], [80, 48], [140, 42]], 36);
      var items = opts.map(function (o, i) {
        var url = typeof C.imageUrl === "function" ? C.imageUrl(o, ctx) : null;
        var cls = "sl-card sch-opt" + (reveal >= 0.5 ? o.right ? " sl-ok" : " sl-dim" : "");
        return "<div class=\"" + cls + "\"" + A.move(ps[i], { y: 30, s: 0.9, curve: "soft" }) + ">" +
          (url ? "<img src=\"" + K.esc(url) + "\" alt=\"" + K.esc(o.alt || o.text) + "\">" : "") +
          "<span>" + K.show(o.text, ctx) + "</span>" +
          (o.right ? "<span class=\"sch-mark\" data-ans=\"1\"" + A.stamp(rv) + ">✓</span>" : "") + "</div>";
      }).join("");
      return "<div class=\"sl sl-choice\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head sch-q\" style=\"font-size:" + qfs + "px" + (head >= 1 ? "" : head <= 0 ? ";opacity:0" : ";opacity:" + F.n3(head) + ";transform:translateY(" + F.n3(12 * (1 - head)) + "px)") + "\">" + K.show(w.question, ctx) + "</div>" +
        "<div class=\"sch-opts" + (tiles ? " sch-tiles" : "") + "\" style=\"grid-template-columns:repeat(" + cols + ",minmax(0,1fr));font-size:" + fs + "px\">" + items + "</div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
