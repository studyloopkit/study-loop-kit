/* truefalse — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the same
 * t, every lesson text escaped. The sentences slide in from the reading start one after the other; only then (after
 * the question is asked, slide.ask) each verdict (true / false) is stamped beside its sentence and, for a false one that
 * carries it, the right sentence rises under it (SLK.act). At t = 1 every verdict is shown (the answer).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.truefalse = SLK.components.truefalse || {};

  var W = {
    ar: { prompt: "أَقْرَأُ: صَحيحٌ أَمْ خَطَأ؟", yes: "✓ صَحيح", no: "✗ خَطَأ", fix: "الصَّواب:" },
    fr: { prompt: "Je lis : vrai ou faux ?", yes: "✓ Vrai", no: "✗ Faux", fix: "La phrase juste :" },
    en: { prompt: "I read: true or false?", yes: "✓ True", no: "✗ False", fix: "The true sentence:" }
  };

  C.slide = {
    css: [
      ".stf-list{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:16px}",
      ".stf-row{display:flex;align-items:center;gap:20px}",
      ".stf-row .sl-card{flex:1;line-height:1.4;padding:14px 28px 16px}",
      ".stf-fix{display:block;font-size:.78em;margin-top:4px;color:#17703c;font-weight:600}",
      ".stf-row .sl-tag{min-width:5.2em;text-align:center}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    // every sentence is read before any verdict (no answer shows up to the slide's own t = 0.63): the question flow
    // holds it there, then the verdicts are stamped one after the other
    ask: 0.63,

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, w = F.pick(ctx, W);
      var list = typeof C.list === "function" ? C.list(v) : (v.statements || []), n = list.length;
      // the sentences slide in from the reading start one after the other (0.14 - 0.6), then (from 0.66, after the
      // question flow asks at 0.63) their verdicts are stamped one by one (SLK.act): no verdict before every sentence
      var A = SLK.act, pa = A.stagger(t, n, 0.14, 0.6), pv = A.stagger(t, n, 0.66, 0.94), head = F.ease(F.phase(t, 0, 0.1));
      // each sentence is read aloud by the child: large (44 px and more on the 1080p frame up to five sentences)
      var fs = F.size(n, [[1, 50], [2, 44], [3, 38], [4, 34], [5, 30], [6, 26], [8, 22]], 19);
      var rows = list.map(function (s, i) {
        var a = pa[i], b = pv[i], judged = b >= 0.2;
        var cls = "sl-card" + (judged ? s.answer ? " sl-ok" : " sl-bad" : "");
        var fix = !s.answer && typeof s.fix === "string" && s.fix ?
          "<span class=\"stf-fix\" data-ans=\"1\"" + A.rise(A.win(b, 0.25, 1), 10) + ">" + K.esc(w.fix) + " " + K.show(s.fix, ctx) + "</span>" : "";
        return "<div class=\"stf-row\"" + A.slide(a, ctx, 50) + "><div class=\"" + cls + "\">" + K.show(s.text, ctx) + fix + "</div>" +
          "<span class=\"sl-tag " + (s.answer ? "ok" : "bad") + "\" data-ans=\"1\"" + A.stamp(b) + ">" + K.esc(s.answer ? w.yes : w.no) + "</span></div>";
      }).join("");
      return "<div class=\"sl sl-truefalse\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(v.prompt || w.prompt, ctx) + "</div>" +
        "<div class=\"stf-list\" style=\"font-size:" + fs + "px\">" + rows + "</div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
