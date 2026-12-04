/* source_doc — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure, same HTML for the same t.
 * The document card on the start side first (0 -> 0.18), then the questions one by one on the other side (their own
 * instruction, numbered), then each question's key (its own component's paper.key, in a light card) from t = 0.7;
 * at t = 1 every answer is shown, nothing moving. A document with only a picture shows the picture's description.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.source_doc = SLK.components.source_doc || {};

  // ---- sizes (estimates from the texts: no DOM here) -----------------------------------------------------------
  function plain(x) { return Array.from(String(x === undefined || x === null ? "" : x).replace(/[\u064b-\u065f\u0670\u0640]/g, "")).length; }
  function em(x) { return /[\u0600-\u06ff]/.test(String(x)) ? 0.48 : 0.55; }
  function lines(x, fs, w) { return Math.max(1, Math.ceil(plain(x) * em(x) * fs * 1.05 / w)); }
  function largest(hi, lo, fits) { for (var f = hi; f > lo; f -= 2) if (fits(f)) return f; return lo; }
  // a key's lines of text (its list items, paragraphs or table rows)
  function blocks(key) {
    var text = function (h) { return h.replace(/<[^>]*>/g, "").replace(/&[a-z#0-9]+;/g, "x"); };
    var parts = key.split(/<li|<p[ >]|<tr/).slice(1).map(text).filter(function (x) { return x.trim(); });
    return parts.length ? parts : [text(key)];
  }
  // the key's size beside questions written at f px: a little smaller, 22 px or more while the questions are
  function keySize(f) { return Math.max(Math.round(f * 0.8), Math.min(f, 22)); }

  C.slide = {
    css: [
      /* the document on a tall card on the start side, its questions (each with its key on a card) on the other side */
      ".ssd-grid{flex:1;min-height:0;display:grid;gap:22px}",
      ".ssd-doc{display:flex;flex-direction:column;justify-content:center;color:#2b2620;border-radius:26px;padding:18px 28px 20px;overflow:hidden;line-height:1.65}",
      ".ssd-doc .sd-doc{margin:0;padding:0;border:0;border-radius:0;background:none;line-height:inherit}",
      ".ssd-doc .sd-title{margin:0 0 .15em;font-weight:700;color:#0b6e60}",
      ".ssd-doc .sd-p{margin:0 0 .3em}",
      ".ssd-doc .sd-credit{margin:.3em 0 0;font-size:max(.7em,20px);color:#6b6257}",
      ".ssd-qs{display:flex;flex-direction:column;justify-content:center;gap:12px;min-height:0}",
      ".ssd-q{line-height:1.35;font-weight:600}",
      ".ssd-n{display:inline-block;min-width:1.5em;margin-inline-end:.35em;border-radius:50%;text-align:center;font-weight:700;background:var(--fs-accent,#0b6e60);color:#fff}",
      ".ssd-k{margin-top:6px;font-size:var(--ssd-kf,.8em);font-weight:400;line-height:1.4;padding:8px 18px 10px;max-height:300px;overflow:hidden}",
      ".ssd-k ul,.ssd-k ol{margin:0;padding:0;list-style:none}",
      ".ssd-k p{margin:0}"
    ].join("\n"),

    // the zoom at which the slide (drawn for the board's area, 1152 x 482 px) fits a w x h slot of a layout
    fit: function (v, ctx, w, h) { return Math.max(0.3, Math.min(1, w / 1152, h / 482)); },

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit;
      v = C.view(v);
      var parts = v.parts, n = parts.length;
      var docIn = F.ease(F.phase(t, 0, 0.18));
      var qs = F.steps(t, Math.max(1, n), 0.2, 0.68), ks = F.steps(t, Math.max(1, n), 0.7, 0.97);
      var docHtml = C.doc(v, ctx) || (v.media && typeof v.media.alt === "string" ?
        "<div class=\"sd-doc\"><p class=\"sd-p\" dir=\"auto\">" + K.show(v.media.alt, ctx) + "</p></div>" : "");
      var keys = parts.map(function (p, i) {
        var key = "";
        try { key = SLK.components[p.type].paper.key(p, C.sub(ctx, p.n)); } catch (e) { key = ""; }
        return key;
      });
      // the board's area is about 1136 x 476 px. The document and the questions share its width (the share that
      // gives both the largest letters); each is written at the largest size at which it fits its side
      var paras = typeof v.text === "string" && v.text.trim() ? v.text.split(/\n+/).filter(function (p) { return p.trim(); }) :
        v.media && typeof v.media.alt === "string" && !v.title && !v.credit ? [v.media.alt] : [];
      var labels = parts.map(function (p) { return C.label(p, ctx); }), kb = keys.map(function (k) { return k ? blocks(k) : []; });
      var docSize = function (cw) {
        return largest(56, 22, function (f) {
          var tall = paras.reduce(function (a, p) { return a + lines(p, f, cw) * f * 1.65 + f * 0.3; }, 0);
          return tall + (v.title ? lines(v.title, f, cw) * f * 1.65 + f * 0.15 : 0) + (v.credit ? lines(v.credit, Math.max(f * 0.7, 20), cw) * Math.max(f * 0.7, 20) * 1.65 + f * 0.3 : 0) <= 476 - 44;
        });
      };
      var askSize = function (cw) {
        return largest(40, 18, function (f) {
          var kf = keySize(f), tall = labels.reduce(function (a, l, i) {
            return a + lines(l, f, cw - f * 1.9) * f * 1.35 + (kb[i].length ? kb[i].reduce(function (b, x) { return b + lines(x, kf, cw - 40); }, 0) * kf * 1.4 + 28 : 0);
          }, 0);
          return tall + (n - 1) * 12 <= 476;
        });
      };
      // (questions that fit at no size get the widest side)
      var share = 0.5, fs = 0, qfs = 28;
      [0.6, 0.54, 0.48, 0.42, 0.36].forEach(function (sh) {
        var a = docSize((1136 - 22) * sh - 60), b = askSize((1136 - 22) * (1 - sh)), was = Math.min(fs, qfs * 1.15), now = Math.min(a, b * 1.15);
        if (!fs || now > was || now === was && b <= 18) { fs = a; qfs = b; share = sh; }
      });
      var list = parts.map(function (p, i) {
        var key = keys[i];
        return "<div class=\"ssd-q\"" + F.enter(qs[i], 14) + "><span class=\"ssd-n\">" + K.esc(C.num(p.n, ctx)) + "</span>" +
          "<span dir=\"auto\">" + K.show(labels[i], ctx) + "</span>" +
          (key ? "<div class=\"sl-card ssd-k\"" + F.enter(ks[i], 10) + ">" + key + "</div>" : "") + "</div>";
      }).join("");
      var enter = F.enter(docIn, 16);
      return "<div class=\"sl sl-source_doc\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"ssd-grid\" style=\"grid-template-columns:minmax(0," + Math.round(share * 100) + "fr) minmax(0," + Math.round((1 - share) * 100) + "fr)\">" +
        "<div class=\"sl-card ssd-doc\" style=\"font-size:" + fs + "px" + (enter ? ";" + enter.slice(8, -1) : "") + "\">" + docHtml + "</div>" +
        "<div class=\"ssd-qs\" style=\"font-size:" + qfs + "px;--ssd-kf:" + keySize(qfs) + "px\">" + list + "</div></div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
