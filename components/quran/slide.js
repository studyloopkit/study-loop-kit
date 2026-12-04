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

  C.slide = {
    css: [
      ".sqr-card{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:6px;padding:18px 30px}",
      ".sqr-name{font-family:\"Scheherazade\",serif;font-weight:700;text-align:center;color:#0b6e60}",
      ".sqr-bas{font-family:\"Scheherazade\",serif;text-align:center;color:#2b2620}",
      ".sqr-v{font-family:\"Scheherazade\",\"Geeza Pro\",serif;color:#2b2620;margin:0;text-align:right}",
      ".sqr-n{display:inline-block;min-width:1.4em;padding:0 .15em;border:2px solid #0b6e60;border-radius:999px;font-family:\"Readex\",sans-serif;font-size:.45em;text-align:center;color:#0b6e60;vertical-align:.4em}",
      ".sqr-gap{display:inline-block;border-bottom:3px dotted #8c8271;min-width:3em}",
      ".sqr-fill{color:#0b6e60;font-weight:700}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, tx = C.text(ctx);
      var w = C.view(v);
      if (w.problem || !w.verses.length) return F.paperSlide(v, ctx, t);
      var n = w.verses.length, chars = w.verses.reduce(function (s, x) { return s + Array.from(x.text).length; }, 0);
      var fs = Math.max(22, Math.min(F.size(chars, [[60, 58], [140, 48], [260, 40], [420, 32]], 26), Math.floor(470 / (n + (w.basmala ? 1 : 0)) / 1.9)));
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
        "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(w.prompt || tx[w.task] || tx.recite, ctx) + "</div>" +
        "<div class=\"sl-card sqr-card\" lang=\"ar\" dir=\"rtl\" style=\"font-size:" + fs + "px\">" +
        "<div class=\"sqr-name\"" + F.enter(head, 8) + ">" + K.esc(w.name) + "</div>" +
        (w.basmala ? "<div class=\"sqr-bas\"" + F.enter(head, 8) + ">" + K.esc(w.basmala) + "</div>" : "") + body + "</div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
