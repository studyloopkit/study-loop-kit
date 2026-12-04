/* passage — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the same
 * t, every lesson text escaped. The text appears (with its title) on the start side; then question by question on
 * the other side: the question, then its answer (a short answer, true / false, the right option, or the words to
 * find, which light up in the text). At t = 1 every answer is shown.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.passage = SLK.components.passage || {};

  var W = {
    ar: { yes: "✓ صَحيح", no: "✗ خَطَأ" },
    fr: { yes: "✓ Vrai", no: "✗ Faux" },
    en: { yes: "✓ True", no: "✗ False" }
  };

  function answerOf(q) {
    if (q.kind === "short") {
      var alts = typeof C.shown === "function" ? C.shown(q.answer) : [String(q.answer)];
      return alts[0] || "";
    }
    if (q.kind === "choice") return q.right;
    if (q.kind === "find") return (q.words || []).join(" · ");
    return null;
  }

  // ---- sizes (estimates from the texts: no DOM here) -----------------------------------------------------------
  function plain(x) { return Array.from(String(x === undefined || x === null ? "" : x).replace(/[\u064b-\u065f\u0670\u0640]/g, "")).length; }
  function em(x) { return /[\u0600-\u06ff]/.test(String(x)) ? 0.48 : 0.55; }
  function width(x, fs) { return plain(x) * em(x) * fs * 1.05; }
  function lines(x, fs, w) { return Math.max(1, Math.ceil(width(x, fs) / w)); }
  function largest(hi, lo, fits) { for (var f = hi; f > lo; f -= 2) if (fits(f)) return f; return lo; }

  C.slide = {
    css: [
      /* the text on a tall card on the start side, its questions as cards on the other side: both fill the board's
         height; with no question the text takes the whole board */
      ".sps-grid{flex:1;min-height:0;display:grid;gap:22px}",
      ".sps-text{display:flex;flex-direction:column;justify-content:center;padding:18px 28px 20px;border-radius:26px;overflow:hidden}",
      ".sps-text h3{margin:0 0 .15em;font-size:1.05em;line-height:1.4;color:#0b6e60}",
      ".sps-text p{margin:0 0 .3em}",
      ".sps-text p:last-child{margin-bottom:0}",
      ".sps-text mark{background:#fde68a;color:inherit;border-radius:6px;padding:0 .1em;box-shadow:inset 0 -3px 0 #b7791f}",
      ".sps-qs{display:flex;flex-direction:column;justify-content:center;gap:12px;min-height:0}",
      ".sps-q{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 .7em;line-height:1.35;padding:10px 22px 12px}",
      ".sps-a{margin-inline-start:auto;font-weight:700;color:#17703c}",
      ".sps-a.sl-tag{display:inline-block;color:#fff;font-size:.82em}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    // the zoom at which the slide (drawn for the board's area, 1152 x 482 px) fits a w x h slot of a layout
    fit: function (v, ctx, w, h) { return Math.max(0.3, Math.min(1, w / 1152, h / 482)); },

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, w = F.pick(ctx, W);
      var qs = typeof C.qs === "function" ? C.qs(v) : (v.qs || []), n = qs.length;
      var ps = F.steps(t, n * 2, 0.22, 0.95), textIn = F.ease(F.phase(t, 0, 0.16));
      var marks = {};
      qs.forEach(function (q, i) {
        if (q.kind !== "find" || ps[2 * i + 1] < 0.5 || typeof C.targets !== "function") return;
        C.targets(v, q).forEach(function (k) { marks[k] = true; });
      });
      var paras = typeof C.paragraphs === "function" ? C.paragraphs(v.text) :
        String(v.text || "").split(/\n+/).map(function (p) { return p.split(/\s+/).filter(Boolean).map(function (x, i) { return { w: x, i: i }; }); });
      // the board's area is about 1136 x 476 px. The text and the questions share its width (the share that gives
      // both the largest letters); each is written at the largest size at which it fits its side
      var ptxt = paras.map(function (p) { return p.map(function (x) { return x.w; }).join(" "); }), lh = ctx.dir === "rtl" ? 1.7 : 1.5;
      var answers = qs.map(function (q) { return q.kind === "tf" ? (q.answer ? w.yes : w.no) : String(answerOf(q) || ""); });
      var textSize = function (cw, cap) {
        return largest(cap || 60, 22, function (f) {
          var tall = ptxt.reduce(function (a, p) { return a + lines(p, f, cw) * f * lh; }, 0) + (ptxt.length - 1) * f * 0.3;
          return tall + (v.title ? lines(v.title, f * 1.05, cw) * f * 1.47 + f * 0.16 : 0) <= 476 - 44;
        });
      };
      var askSize = function (cw) {
        return largest(44, 20, function (f) {
          var tall = qs.reduce(function (a, q, i) {
            var one = width(q.ask, f) + width(answers[i], f) + f * 1.6 <= cw; // the answer ends the question's line when both fit
            return a + (one ? 1 : lines(q.ask, f, cw) + lines(answers[i], f, cw)) * f * 1.35 + 26;
          }, 0);
          return tall + (n - 1) * 12 <= 476;
        });
      };
      var share = 1, fs = 0, qfs = 30;
      if (!n) fs = textSize(1136 - 60, 84);
      else [0.62, 0.56, 0.5, 0.44, 0.38].forEach(function (sh) {
        var a = textSize((1136 - 22) * sh - 60), b = askSize((1136 - 22) * (1 - sh) - 48);
        if (Math.min(a, b * 1.15) > Math.min(fs, qfs * 1.15) || !fs) { fs = a; qfs = b; share = sh; }
      });
      // a text of one or two lines is centred on its card
      var short = !v.title && ptxt.length === 1 && lines(ptxt[0], fs, (n ? (1136 - 22) * share : 1136) - 60) <= 2;
      var text = paras.map(function (p) {
        return "<p>" + p.map(function (x) { return marks[x.i] ? "<mark>" + K.show(x.w, ctx) + "</mark>" : K.show(x.w, ctx); }).join(" ") + "</p>";
      }).join("");
      var list = qs.map(function (q, i) {
        var a = ps[2 * i], b = ps[2 * i + 1], ans;
        if (q.kind === "tf") ans = "<span class=\"sps-a sl-tag " + (q.answer ? "ok" : "bad") + "\"" + SLK.act.stamp(b) + ">" + K.esc(q.answer ? w.yes : w.no) + "</span>";
        else ans = "<span class=\"sps-a\"" + SLK.act.rise(b, 14) + ">" + K.show(answerOf(q), ctx) + "</span>";
        return "<div class=\"sl-card sps-q\"" + SLK.act.slide(a, ctx, 50) + "><span>" + K.show(q.ask, ctx) + "</span>" + ans + "</div>";
      }).join("");
      return "<div class=\"sl sl-passage\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sps-grid\" style=\"grid-template-columns:" + (n ? "minmax(0," + Math.round(share * 100) + "fr) minmax(0," + Math.round((1 - share) * 100) + "fr)" : "minmax(0,1fr)") + "\">" +
        "<div class=\"sl-card sps-text\" style=\"font-size:" + fs + "px;line-height:" + lh + (short ? ";text-align:center" : "") + "\"><div" + F.enter(textIn, 10) + ">" +
        (v.title ? "<h3>" + K.show(v.title, ctx) + "</h3>" : "") + text + "</div></div>" +
        (n ? "<div class=\"sps-qs\" style=\"font-size:" + qfs + "px\">" + list + "</div>" : "") + "</div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
