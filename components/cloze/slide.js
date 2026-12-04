/* cloze — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the same t,
 * every lesson text escaped. The text with its gaps as dotted boxes that glow softly twice; then the answers (the
 * first one written) slide down into their gaps one after the other and settle (SLK.act). Gaps the variant shows filled are filled from the start. At t = 1 every gap is
 * filled (the answer).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.cloze = SLK.components.cloze || {};

  var PROMPT = { ar: "أُكْمِلُ.", fr: "Je complète.", en: "I fill in the gaps." };

  C.slide = {
    css: [
      ".scz-text{flex:1;min-height:0;display:flex;align-items:center;line-height:2.05;overflow-wrap:anywhere}",
      ".scz-text p{margin:0}",
      ".scz-gap{display:inline-block;min-width:2.6em;padding:0 .3em;margin:0 .1em;border-bottom:4px dotted #b7791f;line-height:1.3;text-align:center}",
      ".scz-gap.done{border-bottom:4px solid #17703c;background:#e3f4e8;border-radius:10px 10px 0 0}",
      ".scz-gap.given{border-bottom:4px solid #ddd3c3;color:#6b6257}",
      ".scz-ans{font-weight:700;color:#17703c}.scz-gap.given .scz-ans{color:#6b6257;font-weight:400}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    // the slide's own t up to which no answer shows (the gaps empty): the question flow holds it there (filmstage)
    ask: 0.235,

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit;
      var w = typeof C.view === "function" ? C.view(v) : v;
      var parts = Array.isArray(w.parts) ? w.parts : [];
      var hidden = parts.filter(function (p) { return p && p.blank && p.hide; }).length;
      // the answers slide into their gaps one by one (from 0.24: the question flow asks at 0.235, filmstage askPoint);
      // before that the empty gaps glow softly twice, still again when the question is asked (SLK.act)
      var A = SLK.act, ps = A.stagger(t, hidden, 0.24, 0.92), glow = A.pulse(t, 0.12, 0.232, 2), head = F.ease(F.phase(t, 0, 0.1)), body = F.ease(F.phase(t, 0.06, 0.2));
      var len = parts.reduce(function (n, p) { return n + String(p.text || (p.blank && p.blank[0]) || "").length; }, 0);
      var fs = F.size(len, [[110, 46], [220, 38], [380, 31], [520, 27]], 23), k = 0;
      var html = parts.map(function (p) {
        if (!p) return "";
        if (!p.blank) return K.show(p.text, ctx);
        var ans = K.show(p.blank[0] || "", ctx);
        if (!p.hide) return "<span class=\"scz-gap given\"><span class=\"scz-ans\">" + ans + "</span></span>";
        var q = ps[k++], gl = q <= 0 && glow > 0.01 ? " style=\"background:rgba(183,121,31," + A.n(0.2 * glow) + ")\"" : "";
        return "<span class=\"scz-gap" + (q >= 1 ? " done" : "") + "\"" + gl + "><span class=\"scz-ans\" data-ans=\"1\"" +
          (q > 0 && q < 1 ? A.move(q, { y: -46, s: 1.25, fade: 0.25, extra: "display:inline-block;position:relative;z-index:1;" }) : q <= 0 ? " style=\"opacity:0\"" : "") + ">" + ans + "</span></span>";
      }).join("");
      return "<div class=\"sl sl-cloze\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(w.prompt || F.pick(ctx, PROMPT), ctx) + "</div>" +
        "<div class=\"scz-text\" style=\"font-size:" + fs + "px\"><p" + F.enter(body, 10) + ">" + html.replace(/\n/g, "<br>") + "</p></div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
