/* truefalse — slide.render(variant, ctx, t) for the film page (contract §4, §8.7). Pure HTML string, same for the same
 * t, every lesson text escaped. Sentence by sentence: the sentence slides in from the reading start, then its verdict
 * (true / false) is stamped beside it and, for a false one that carries it, the right sentence rises under it (SLK.act). At t = 1 every verdict is shown (the answer).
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
      ".stf-list{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:12px}",
      ".stf-row{display:flex;align-items:center;gap:18px}",
      ".stf-row .sl-card{flex:1;line-height:1.3}",
      ".stf-fix{display:block;font-size:.78em;margin-top:4px;color:#17703c;font-weight:600}",
      ".stf-row .sl-tag{min-width:5.2em;text-align:center}",
      SLK.act ? SLK.act.css : ""
    ].join("\n"),

    render: function (v, ctx, t) {
      var F = SLK.film, K = SLK.kit, w = F.pick(ctx, W);
      var list = typeof C.list === "function" ? C.list(v) : (v.statements || []), n = list.length;
      // the same windows as before (the question flow asks just before the last verdict, filmstage askPoint): each
      // sentence slides in from the reading start, then its verdict is stamped (SLK.act)
      var A = SLK.act, ps = A.stagger(t, n * 2, 0.14, 0.94), head = F.ease(F.phase(t, 0, 0.1));
      var fs = F.size(n, [[3, 34], [4, 30], [6, 26], [8, 22]], 19);
      var rows = list.map(function (s, i) {
        var a = ps[2 * i], b = ps[2 * i + 1], judged = b >= 0.2;
        var cls = "sl-card" + (judged ? s.answer ? " sl-ok" : " sl-bad" : "");
        var fix = !s.answer && typeof s.fix === "string" && s.fix ?
          "<span class=\"stf-fix\"" + A.rise(A.win(b, 0.25, 1), 10) + ">" + K.esc(w.fix) + " " + K.show(s.fix, ctx) + "</span>" : "";
        return "<div class=\"stf-row\"" + A.slide(a, ctx, 50) + "><div class=\"" + cls + "\">" + K.show(s.text, ctx) + fix + "</div>" +
          "<span class=\"sl-tag " + (s.answer ? "ok" : "bad") + "\"" + A.stamp(b) + ">" + K.esc(s.answer ? w.yes : w.no) + "</span></div>";
      }).join("");
      return "<div class=\"sl sl-truefalse\" dir=\"" + K.esc(ctx.dir) + "\" lang=\"" + K.esc(ctx.lang) + "\">" +
        "<div class=\"sl-head\"" + F.enter(head, 12) + ">" + K.show(v.prompt || w.prompt, ctx) + "</div>" +
        "<div class=\"stf-list\" style=\"font-size:" + fs + "px\">" + rows + "</div></div>";
    }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
