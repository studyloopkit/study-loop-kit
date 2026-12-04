/* quran — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML, the same for the same t.
 * The surah's name, the basmala, then the verses one after another with their numbers (complete: the hidden words as
 * gaps, filled in from t = 0.8). At t = 1 everything is shown. Text exactly as bundled, escaped; on a light card in
 * every look. The recitation audio a film will use is the item's `reciter` (credited); the slide shows no picture.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.quran = SLK.components.quran || {};

  function n3(x) { return String(Math.round(x * 1000) / 1000); }

  // ---- sizes (estimates from the letters: no DOM here; the text itself is never touched) ------------------------
  function plain(x) { return Array.from(String(x === undefined || x === null ? "" : x).replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g, "")).length; }
  function largest(hi, lo, fits) { for (var f = hi; f > lo; f -= 2) if (fits(f)) return f; return lo; }
  // the heading: 44 px, smaller (down to 36 px) when a long prompt would not fit one line of w px; h = its height
  function heading(text, w) {
    var len = plain(text) * (/[\u0600-\u06ff]/.test(String(text)) ? 0.46 : 0.52), fs = len * 44 <= w ? 44 : len * 40 <= w ? 40 : 36;
    return { h: Math.ceil(len * fs / w) * fs * 1.3, style: fs === 44 ? "" : "font-size:" + fs + "px" };
  }
  function styled(css, enter) { return !css ? enter : enter ? enter.replace(" style=\"", " style=\"" + css + ";") : " style=\"" + css + "\""; }

  var LH = 1.7, EM = 0.39; // the verses' line height; a letter's mean width (em) in the Qur'an's font

  C.slide = {
    css: [
      /* the card fills the board; the verses as large as it allows: one per line while they are few and short,
         else flowing one after the other as on a page of the mushaf (each verse still ends with its number) */
      ".sl-quran{gap:16px}",
      ".sqr-card{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:0;padding:14px 32px 18px;border-radius:26px}",
      ".sqr-name{font-family:\"Scheherazade\",serif;font-weight:700;font-size:.72em;line-height:1.5;text-align:center;color:#0b6e60}",
      ".sqr-bas{font-family:\"Scheherazade\",serif;line-height:" + LH + ";text-align:center;color:#2b2620}",
      ".sqr-vs{text-align:center;line-height:" + LH + "}",
      ".sqr-v{font-family:\"Scheherazade\",\"Geeza Pro\",serif;color:#2b2620;margin:0;text-align:center}",
      ".sqr-flow .sqr-v{display:inline}",
      ".sqr-flow .sqr-n{margin-left:.7em}",
      ".sqr-n{display:inline-block;min-width:1.4em;padding:0 .15em;border:2px solid #0b6e60;border-radius:999px;font-family:\"Readex\",sans-serif;font-size:max(.42em,20px);line-height:1.35;text-align:center;color:#0b6e60;vertical-align:.45em}",
      ".sqr-gap{display:inline-block;border-bottom:3px dotted #8c8271;min-width:3em}",
      ".sqr-fill{color:#0b6e60;font-weight:700}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    // the zoom at which the slide (drawn for the board's area, 1152 x 482 px) fits a w x h slot of a layout
    fit: function (v, ctx, w, h) { return Math.max(0.3, Math.min(1, w / 1152, h / 482)); },

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, tx = C.text(ctx);
      var w = C.view(v);
      if (w.problem || !w.verses.length) return F.paperSlide(v, ctx, t);
      var n = w.verses.length;
      // the board's area is about 1136 x 476 px, the heading in it; the card's text area about 1070 px wide
      var prompt = w.prompt || tx[w.task] || tx.recite, hd = heading(prompt, 1136);
      var room = 476 - 16 - hd.h - 36, lens = w.verses.map(function (x) { return plain(x.text) * EM + 1.3; });
      var top = function (f) { return f * 0.72 * 1.5 + (w.basmala ? f * LH : 0); };
      var perLine = largest(84, 22, function (f) {
        return top(f) + lens.reduce(function (a, l) { return a + Math.ceil(l * f * 1.04 / 1070) * f * LH; }, 0) <= room;
      });
      var flowing = largest(84, 22, function (f) {
        return top(f) + Math.ceil(lens.reduce(function (a, l) { return a + l + 0.5; }, 0) * f * 1.1 / 1070) * f * LH <= room;
      });
      var flow = flowing > perLine * 1.15, fs = flow ? flowing : perLine;
      var head = F.ease(F.phase(t, 0, 0.1)), ps = F.steps(t, n, 0.12, 0.78), fill = F.ease(F.phase(t, 0.8, 0.95));
      var body = w.verses.map(function (x, i) {
        var line = (w.words[i] || []).map(function (wd) {
          if (!wd.blank || w.task !== "complete") return K.esc(wd.w);
          return fill >= 1 ? "<span class=\"sqr-fill\">" + K.esc(wd.w) + "</span>"
            : "<span class=\"sqr-gap\">" + (fill > 0 ? "<span class=\"sqr-fill\" style=\"opacity:" + n3(fill) + "\">" + K.esc(wd.w) + "</span>" : "") + "</span>";
        }).join(" ");
        var p = ps[i];
        return "<p class=\"sqr-v\"" + (p >= 1 ? "" : " style=\"opacity:" + n3(Math.max(0, p)) + "\"") + ">" + line + " <span class=\"sqr-n\" dir=\"ltr\"" + (p > 0 ? SLK.act.pop(SLK.act.win(p, 0.45, 1), 0.5) : "") + ">" +
          K.esc(K.digits(String(x.n), ctx)) + "</span></p>";
      }).join("");
      return "<div class=\"sl sl-quran\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + styled(hd.style, F.enter(head, 12)) + ">" + K.show(prompt, ctx) + "</div>" +
        "<div class=\"sl-card sqr-card\" lang=\"ar\" dir=\"rtl\" style=\"font-size:" + fs + "px\">" +
        "<div class=\"sqr-name\"" + F.enter(head, 8) + ">" + K.esc(w.name) + "</div>" +
        (w.basmala ? "<div class=\"sqr-bas\"" + F.enter(head, 8) + ">" + K.esc(w.basmala) + "</div>" : "") +
        "<div class=\"sqr-vs" + (flow ? " sqr-flow" : "") + "\">" + body + "</div></div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
