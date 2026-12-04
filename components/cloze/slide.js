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

  // the letters a reader sees (Arabic vowel marks take no room on the line)
  function vis(s) { return String(s || "").replace(/[\u064b-\u065f\u0670]/g, "").length; }

  var PROMPT = { ar: "أُكْمِلُ.", fr: "Je complète.", en: "I fill in the gaps." };

  C.slide = {
    css: [
      /* the text is the board: one large sheet, its lines as large as the board allows */
      ".sl-cloze{gap:14px}",
      ".scz-text{flex:1;min-height:0;display:flex;align-items:center;line-height:1.95;overflow-wrap:break-word;padding:12px 38px 18px;border-radius:28px}",
      ".scz-text p{margin:0;width:100%}",
      ".scz-short p{text-align:center}",
      ".scz-gap{display:inline-block;min-width:2.6em;padding:0 .3em;margin:0 .1em;border-bottom:4px dotted #b7791f;line-height:1.3;text-align:center}",
      ".scz-gap.done{border-bottom:4px solid #17703c;background:#e3f4e8;border-radius:10px 10px 0 0}",
      ".scz-gap.given{border-bottom:4px solid #ddd3c3;color:#6b6257}",
      ".scz-ans{font-weight:700;color:#17703c}.scz-gap.given .scz-ans{color:#6b6257;font-weight:400}",
      /* on a dark look the sheet stays paper: its answers keep the ink colours */
      ".fs-chalkboard .sl-card.scz-text .scz-ans{color:#17703c}.fs-chalkboard .sl-card.scz-text .scz-gap.given .scz-ans{color:#6b6257}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    // the slide's own t up to which no answer shows (the gaps empty): the question flow holds it there (filmstage)
    ask: 0.235,

    // the zoom at which the slide, planned for the board's area (992 x 482 px), fits a smaller w x h slot of a layout
    fit: function (v, ctx, w, h) { return Math.max(0.3, Math.min(1, w / 992, h / 482)); },

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit;
      var w = typeof C.view === "function" ? C.view(v) : v;
      var parts = Array.isArray(w.parts) ? w.parts : [];
      var hidden = parts.filter(function (p) { return p && p.blank && p.hide; }).length;
      // the answers slide into their gaps one by one (from 0.24: the question flow asks at 0.235, filmstage askPoint);
      // before that the empty gaps glow softly twice, still again when the question is asked (SLK.act)
      var A = SLK.act, ps = A.stagger(t, hidden, 0.24, 0.92), glow = A.pulse(t, 0.12, 0.232, 2), head = F.ease(F.phase(t, 0, 0.1)), body = F.ease(F.phase(t, 0.06, 0.2));
      // the largest type at which the text fits its sheet (an estimate from its letters and its own line breaks; the
      // sheet of a question beat: about 910 x 375 px inside, the ring and the host keep a column)
      var lens = [0];
      parts.forEach(function (p) {
        if (!p) return;
        if (p.blank) { lens[lens.length - 1] += Math.max(6, vis(p.blank[0]) + 2); return; }
        String(p.text || "").split("\n").forEach(function (seg, i) { if (i) lens.push(0); lens[lens.length - 1] += vis(seg); });
      });
      var wide = parts.some(function (p) { return p && /[\u0600-\u06ff]/.test(String(p.text || "")); }) ? 0.48 : 0.54; // a letter's width in em
      var sizes = [54, 48, 44, 40, 36, 33, 30, 27, 24], fs = 22, short = false, k = 0;
      for (var z = 0; z < sizes.length; z++) {
        var per = 910 / (wide * sizes[z]) * 0.9, room = Math.floor(375 / (1.95 * sizes[z]));
        var need = lens.reduce(function (m, n) { return m + Math.max(1, Math.ceil(n / per)); }, 0);
        if (need <= room) { fs = sizes[z]; short = need === 1; break; }
      }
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
        "<div class=\"sl-card scz-text" + (short ? " scz-short" : "") + "\" style=\"font-size:" + fs + "px\"><p" + F.enter(body, 10) + ">" + html.replace(/\n/g, "<br>") + "</p></div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
