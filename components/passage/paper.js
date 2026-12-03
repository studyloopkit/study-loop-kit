/* passage — paper.render / paper.key (contract §4). Pure strings, no DOM. Every lesson text goes through
 * SLK.kit.show (escape + digits). The sheet: the text in a box, then the numbered sub-questions:
 * a line to write on (short answer), two boxes (true / false), one box per option (choice), or nothing but the
 * instruction (find: the child underlines in the text above). One point per sub-question.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.passage = SLK.components.passage || {};

  var TEXT = {
    ar: { prompt: "أَقْرَأُ النَّصَّ ثُمَّ أُجيبُ.", yes: "صَحيح", no: "خَطَأ",
      find_paper: "في النَّصّ", find_play: "أَلْمِسُ الكَلِماتِ في النَّصّ.", type: "أَكْتُبُ جَوابي هُنا",
      almost: "قَريبٌ جِدًّا! أُراجِعُ كِتابَةَ الكَلِمَة.", empty: "بَقِيَ سُؤالٌ بِلا جَواب. أَلْمِسُ «أَتَحَقَّقُ» مَرَّةً أُخْرى لِأُنْهي.",
      answer: "الجَواب" },
    fr: { prompt: "Je lis le texte, puis je réponds.", yes: "Vrai", no: "Faux",
      find_paper: "dans le texte", find_play: "Je touche les mots dans le texte.", type: "J’écris ma réponse ici",
      almost: "Presque ! Je vérifie l’orthographe.", empty: "Il reste une question sans réponse. Je touche « Vérifier » encore une fois pour finir.",
      answer: "Réponse" },
    en: { prompt: "I read the text, then I answer.", yes: "True", no: "False",
      find_paper: "in the text", find_play: "I tap the words in the text.", type: "I write my answer here",
      almost: "Almost! I check the spelling.", empty: "A question has no answer yet. I tap “Check” again to finish.",
      answer: "Answer" }
  };
  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };

  // accepted answers of a short answer, braces expanded ("{a|b}" -> ["a", "b"])
  C.accepted = function (answer) {
    var alts = SLK.compare ? SLK.compare.alternatives(answer) : [];
    return alts.length ? alts : [String(answer)];
  };

  // the same, without forms that only differ by case, vowel marks or hamza («les enfants|Les enfants»): for the key
  C.shown = function (answer) {
    var seen = [];
    return C.accepted(answer).filter(function (a) {
      var k = SLK.compare ? SLK.compare.normalize(a) : a;
      if (seen.indexOf(k) >= 0) return false;
      seen.push(k);
      return true;
    });
  };

  // the sub-question number, in the lesson's digits
  C.num = function (n, ctx) { return SLK.kit.show(String(n), ctx); };

  C.box = function (v, ctx) {
    var K = SLK.kit;
    return "<div class=\"ps-text\">" +
      (v.title ? "<p class=\"ps-title\">" + K.show(v.title, ctx) + "</p>" : "") +
      String(v.text || "").split(/\n+/).filter(function (p) { return p.trim() !== ""; })
        .map(function (p) { return "<p>" + K.show(p.trim(), ctx) + "</p>"; }).join("") +
      "</div>";
  };

  function sub(q, n, ctx, tx) {
    var K = SLK.kit, body = "";
    if (q.kind === "short") {
      var long = C.accepted(q.answer)[0].length > 28;
      body = "<span class=\"ps-line\"></span>" + (long ? "<span class=\"ps-line\"></span>" : "");
    } else if (q.kind === "tf") {
      body = "<span class=\"ps-opts ps-tf\"><span><i class=\"ps-bx\"></i>" + K.esc(tx.yes) + "</span>" +
        "<span><i class=\"ps-bx\"></i>" + K.esc(tx.no) + "</span></span>";
    } else if (q.kind === "choice") {
      body = "<span class=\"ps-opts\">" + q.options.map(function (o) {
        return "<span><i class=\"ps-bx\"></i>" + K.show(o, ctx) + "</span>";
      }).join("") + "</span>";
    }
    return "<li class=\"ps-sub ps-" + q.kind + "\"><span class=\"ps-n\">" + C.num(n, ctx) + "</span>" +
      "<div class=\"ps-sb\"><p class=\"ps-ask\">" + K.show(q.ask, ctx) +
      (q.kind === "find" ? " <span class=\"ps-where\">(" + K.esc(tx.find_paper) + ")</span>" : "") + "</p>" +
      body + "</div></li>";
  }

  // the answer of one sub-question, as escaped HTML (with v, a find lists the words as written in the text)
  C.answerHtml = function (q, ctx, v) {
    var K = SLK.kit, tx = C.text(ctx);
    if (q.kind === "short") return C.shown(q.answer).map(function (a) { return K.show(a, ctx); }).join(" / ");
    if (q.kind === "tf") return K.esc(q.answer ? tx.yes : tx.no);
    if (q.kind === "choice") return K.show(q.right, ctx);
    if (q.kind === "find") return (v ? C.targetWords(v, q) : q.words).map(function (w) { return "<u>" + K.show(w, ctx) + "</u>"; }).join(" · ");
    return "—";
  };

  C.paper = {
    render: function (v, ctx) {
      var K = SLK.kit, tx = C.text(ctx), qs = C.qs(v);
      return "<div class=\"c-passage\">" +
        "<p class=\"ps-q\">" + K.show(v.prompt || tx.prompt, ctx) + "</p>" +
        C.box(v, ctx) +
        "<ol class=\"ps-subs\">" + qs.map(function (q, i) { return sub(q, i + 1, ctx, tx); }).join("") + "</ol>" +
        "</div>";
    },

    key: function (v, ctx) {
      return "<div class=\"c-passage ps-key\">" + C.qs(v).map(function (q, i) {
        return "<p><span class=\"ps-n\">" + C.num(i + 1, ctx) + "</span> " + C.answerHtml(q, ctx, v) + "</p>";
      }).join("") + "</div>";
    },

    // one point per sub-question
    points: function (v) { return Math.max(1, C.qs(v).length); }
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
