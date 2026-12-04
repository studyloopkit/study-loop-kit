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

  C.slide = {
    css: [
      ".sps-grid{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:26px}",
      ".sps-text{background:#fff;border:2px solid #e4dccd;border-radius:20px;padding:16px 24px;overflow:hidden;line-height:1.75}",
      ".sps-text h3{margin:0 0 6px;font-size:1.05em;color:#0b6e60}",
      ".sps-text p{margin:0 0 .4em}",
      ".sps-text mark{background:#fde68a;color:inherit;border-radius:6px;padding:0 .1em;box-shadow:inset 0 -3px 0 #b7791f}",
      ".sps-qs{display:flex;flex-direction:column;justify-content:center;gap:14px;min-height:0;overflow:hidden}",
      ".sps-q{line-height:1.35}",
      ".sps-a{display:block;margin-top:6px;font-weight:700;color:#17703c}",
      ".sps-a.sl-tag{display:inline-block}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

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
      var nWords = paras.reduce(function (a, p) { return a + p.length; }, 0);
      var fs = F.size(nWords, [[45, 32], [80, 27], [120, 23]], 20);
      var text = paras.map(function (p) {
        return "<p>" + p.map(function (x) { return marks[x.i] ? "<mark>" + K.show(x.w, ctx) + "</mark>" : K.show(x.w, ctx); }).join(" ") + "</p>";
      }).join("");
      var qfs = F.size(n, [[2, 30], [4, 25], [6, 21]], 19);
      var list = qs.map(function (q, i) {
        var a = ps[2 * i], b = ps[2 * i + 1], ans;
        if (q.kind === "tf") ans = "<span class=\"sps-a sl-tag " + (q.answer ? "ok" : "bad") + "\"" + SLK.act.stamp(b) + ">" + K.esc(q.answer ? w.yes : w.no) + "</span>";
        else ans = "<span class=\"sps-a\"" + SLK.act.rise(b, 14) + ">" + K.show(answerOf(q), ctx) + "</span>";
        return "<div class=\"sl-card sps-q\"" + SLK.act.slide(a, ctx, 50) + ">" + K.show(q.ask, ctx) + ans + "</div>";
      }).join("");
      return "<div class=\"sl sl-passage\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sps-grid\"><div class=\"sps-text\" style=\"font-size:" + fs + "px\"><div" + F.enter(textIn, 10) + ">" +
        (v.title ? "<h3>" + K.show(v.title, ctx) + "</h3>" : "") + text + "</div></div>" +
        "<div class=\"sps-qs\" style=\"font-size:" + qfs + "px\">" + list + "</div></div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
