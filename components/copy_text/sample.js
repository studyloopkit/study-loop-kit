/* copy_text — sample(item, rng) -> variant (contract §4), and the help stage. Pure.
 * The text is never changed: no digit change for Quran text (quran: true), no normalising, no trimming of lines,
 * nothing replaced; it is only split for display (lines on "\n", words on spaces) and escaped. The variant is the
 * item with its defaults and drawn: true; problem when quran is true and the text holds a number (verse numbers
 * must not be written in: the loader would turn ١ into 1, and a number is not part of what is learnt by heart).
 *
 * Four stages of help, 0-3: trace (grey text to write over) -> copy (the text beside the pad) -> hints (the first
 * letter of each word) -> alone (the text hidden until the child has finished). With env (SLK.kit.variant's third
 * argument {lesson, events}, as for cloze fading) the variant gets `stage` from the child's answers on this item:
 * final events of this lesson, corrections applied, oldest first, replayed from stage 0: a right answer (score/max
 * >= 0.75) moves one stage on (to 3 at most), a wrong one one stage back; an answer given alone (support "none",
 * which only stage 3 gives) puts the stage at 3 when right and 2 when wrong. env.stage (0-3) forces a stage.
 * Without env (goldens, the loader's check) there is no `stage` and both views use 0 (trace).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.copy_text = SLK.components.copy_text || {};

  C.sample = function (item, rng, env) {
    var v = {};
    Object.keys(item).forEach(function (k) { v[k] = item[k]; });
    v.drawn = true;
    var st = C.stage(item, env);
    if (st !== null) v.stage = st;
    // below the last stage the sheet shows the text (or its first letters): marked on paper, that is not an alone
    // answer (SLK.paper.record keeps support "unknown" for it, as play does)
    if ((st === null ? 0 : st) < 3) v.helped = true;
    var nw = typeof v.text === "string" ? v.text.split(/\s+/).filter(function (w) { return LETTER.test(w); }).length : 0;
    var nl = typeof v.text === "string" ? v.text.split("\n").length : 0;
    if (typeof v.text !== "string" || !v.text.trim()) v.problem = "the text is empty";
    else if (nw > C.MAX_WORDS) v.problem = "the text has " + nw + " words: keep it to " + C.MAX_WORDS + " words or fewer (one page, one trace); cut it into two items";
    else if (nl > C.MAX_LINES) v.problem = "the text has " + nl + " lines: keep it to " + C.MAX_LINES + " lines or fewer; cut it into two items";
    else if (v.quran === true && /[0-9٠-٩۰-۹]/.test(v.text)) {
      v.problem = "write the Quran text without verse numbers: one verse per line";
    }
    if (rng && rng.seed !== undefined && rng.seed !== null) v.id = item.id + "#" + rng.seed;
    return v;
  };

  C.MAX_WORDS = 60;
  C.MAX_LINES = 8;
  C.TRACE_WORDS = 8; // the trace stage shows one piece of at most this many words at a time (a drawing layer the
                     // size of the whole text would leave no room to scroll the page)

  C.view = function (v) { return v && v.drawn ? v : C.sample(v || {}, null); };

  // the pieces traced one at a time: each line, cut after every TRACE_WORDS words (spaces kept as written)
  C.chunks = function (v) {
    var out = [];
    C.lines(v).forEach(function (line) {
      var parts = String(line).split(/(\s+)/), cur = "", n = 0;
      parts.forEach(function (p) {
        if (p !== "" && !/^\s+$/.test(p)) {
          if (n === C.TRACE_WORDS) { out.push(cur.replace(/\s+$/, "")); cur = ""; n = 0; }
          n++;
        } else if (!cur) return;
        cur += p;
      });
      out.push(cur);
    });
    return out;
  };

  function isObj(x) { return x !== null && typeof x === "object" && !Array.isArray(x); }
  function itemOf(ref) { var t = String(ref || ""), i = t.indexOf("#"); return i < 0 ? t : t.slice(0, i); }
  function right(e) { return typeof e.score === "number" && typeof e.max === "number" && e.max > 0 && e.score / e.max >= 0.75; }

  // final events of the lesson, corrections applied, oldest first (the same reading as cloze fading)
  function history(env) {
    var list = Array.isArray(env.events) ? env.events.filter(isObj) : [];
    var lid = isObj(env.lesson) && SLK.kit && typeof SLK.kit.lessonKey === "function" ? SLK.kit.lessonKey(env.lesson) : null;
    list = list.filter(function (e) { return (e.status === undefined || e.status === "final") && (!lid || e.lesson === lid); });
    var hidden = Object.create(null);
    list.forEach(function (e) { if (typeof e.replaces === "string") hidden[e.replaces] = true; });
    return list.filter(function (e) { return !hidden[e.id]; }).map(function (e, k) { return { e: e, k: k }; })
      .sort(function (a, b) { var x = String(a.e.t || ""), y = String(b.e.t || ""); return x < y ? -1 : x > y ? 1 : a.k - b.k; })
      .map(function (x) { return x.e; });
  }

  // the help stage (0-3) from the child's answers, or null without env
  C.stage = function (item, env) {
    if (!isObj(env)) return null;
    if (typeof env.stage === "number" && isFinite(env.stage)) return Math.max(0, Math.min(3, Math.floor(env.stage)));
    var s = 0;
    history(env).forEach(function (e) {
      if (itemOf(e.item) !== item.id) return;
      if (e.support === "none") s = right(e) ? 3 : 2;
      else s = right(e) ? Math.min(3, s + 1) : Math.max(0, s - 1);
    });
    return s;
  };

  // the stage the views draw
  C.stageOf = function (v) { return typeof v.stage === "number" && v.stage >= 0 && v.stage <= 3 ? Math.floor(v.stage) : 0; };

  // ---- the text as it is shown: lines, and words with their spaces (nothing is changed or dropped)
  C.lines = function (v) { return String(v.text || "").split("\n"); };

  // A combining mark (vowel marks, Quranic marks, small high letters): it stays with the letter before it.
  function isMark(c) {
    var n = c.charCodeAt(0);
    return (n >= 0x0300 && n <= 0x036f) || (n >= 0x0610 && n <= 0x061a) || (n >= 0x064b && n <= 0x065f) || n === 0x0670 ||
      (n >= 0x06d6 && n <= 0x06dc) || (n >= 0x06df && n <= 0x06e8) || (n >= 0x06ea && n <= 0x06ed) ||
      (n >= 0x08d3 && n <= 0x08ff) || (n >= 0xfe20 && n <= 0xfe2f) || n === 0x200c || n === 0x200d;
  }
  var LETTER = /[A-Za-zÀ-ɏء-يٮ-ۓەۺ-ۿݐ-ݿ0-9]/;
  C.HOLD_MS = 800; // the adult's press and hold before the verdict buttons show

  // [{space} | {word, head, rest}] for one line: head = the first letter with its marks; rest = how many letters
  // follow (the length of the gap shown at the hints stage). A piece with no letter (a pause mark) stays whole.
  C.words = function (line) {
    var out = [], parts = String(line).split(/(\s+)/);
    parts.forEach(function (p) {
      if (p === "") return;
      if (/^\s+$/.test(p)) { out.push({ space: p }); return; }
      var cs = Array.from(p);
      if (!LETTER.test(p)) { out.push({ word: p, head: p, rest: 0 }); return; }
      var i = 0;
      while (i < cs.length && !LETTER.test(cs[i])) i++; // an opening quote or bracket stays in the head
      // the head: one letter; for an Arabic word with the article (الماضي, وَالآثار, بِالقَلَم, لِلْمَدْرَسَة) the article
      // and the letter after it, since «ا» alone would give no help
      var want = 1 + article(cs, i), j = i, got = 0;
      while (j < cs.length && got < want) {
        if (!isMark(cs[j])) got++;
        j++;
        while (j < cs.length && isMark(cs[j])) j++;
      }
      var rest = 0;
      for (var k = j; k < cs.length; k++) if (!isMark(cs[k])) rest++;
      out.push({ word: p, head: cs.slice(0, j).join(""), rest: rest });
    });
    return out;
  };

  // how many letters of an Arabic article come before the letter that starts the word itself, from letter i:
  // ال (2), a one-letter prefix + ال (وَال، بِال، فَال، كَال: 3), لِلْـ (لِ + لْ: 2); 0 when there is none, or when nothing
  // would be left to hide after the head
  var ALIF = { "ا": 1, "ٱ": 1 };
  function article(cs, i) {
    var L = [];
    for (var k = i; k < cs.length; k++) if (!isMark(cs[k])) L.push(cs[k]);
    var n = 0;
    if (ALIF[L[0]] && L[1] === "ل") n = 2;
    else if ("وفبك".indexOf(L[0]) >= 0 && L[0] && ALIF[L[1]] && L[2] === "ل") n = 3;
    else if (L[0] === "ل" && L[1] === "ل") n = 2;
    return n && L.length > n + 1 ? n : 0;
  }

  // A hint letter in Arabic script keeps its joined (initial) form before the gap: a zero-width joiner after it,
  // in the hint only (the text itself is never changed).
  C.hintHead = function (w) {
    return w.rest && /[\u0620-\u06ff\u0750-\u077f]/.test(w.head) ? w.head + "\u200d" : w.head;
  };

  // the text as shown: escaped, with the lesson's digits unless it is Quran text (shown exactly as written)
  C.show = function (s, v, ctx) {
    return v.quran === true ? SLK.kit.esc(s) : SLK.kit.show(s, ctx);
  };
  C.plain = function (s, v, ctx) {
    return v.quran === true ? String(s) : SLK.kit.digits(s, ctx);
  };

  // writing lines on paper: one per short line of text, more for a long one (2 to 14)
  C.paperLines = function (v) {
    var n = 0;
    C.lines(v).forEach(function (l) { n += Math.max(1, Math.ceil(Array.from(l).length / 42)); });
    return Math.max(2, Math.min(14, n));
  };

  var TEXT = {
    ar: {
      stages: ["أَخُطُّ فَوْقَه", "أَنْقُلُ", "مَعَ تَلْميح", "وَحْدي"],
      play: [
        "أَخُطُّ بِإِصْبَعي فَوْقَ الكَلِماتِ الرَّمادِيَّة، ثُمَّ أَكْتُبُها في كُرّاسي.",
        "أَقْرَأُ النَّصّ، ثُمَّ أَنْقُلُهُ في الإِطارِ أَوْ في كُرّاسي.",
        "أَكْتُبُ النَّصَّ كامِلًا: الحَرْفُ الأَوَّلُ مِنْ كُلِّ كَلِمَةٍ يُساعِدُني.",
        "أَكْتُبُ النَّصَّ مِنْ ذاكِرَتي، ثُمَّ أُظْهِرُهُ لِأَتَحَقَّق."
      ],
      paper: [
        "أَكْتُبُ فَوْقَ النَّصِّ الرَّمادِيّ، ثُمَّ أَنْقُلُهُ عَلى السُّطور.",
        "أَنْقُلُ النَّصَّ عَلى السُّطور.",
        "أَكْتُبُ النَّصَّ كامِلًا عَلى السُّطور: الحَرْفُ الأَوَّلُ يُساعِدُني.",
        "أَكْتُبُ النَّصَّ مِنْ ذاكِرَتي عَلى السُّطور."
      ],
      give: "أُعْطي الهاتِفَ لِلْكَبير لِيَحْكُم.",
      hold: "لِلْكَبير: اِضْغَطْ مُطَوَّلًا هُنا",
      prev: "السّابِق", next: "التّالي",
      pad: "أَكْتُبُ هُنا بِإِصْبَعي:",
      clear: "أَمْسَحُ",
      finished: "انْتَهَيْتُ",
      ask: "لِلْكَبير: هَلْ كُتِبَ النَّصُّ صَحيحًا، بِحُروفِهِ وَحَرَكاتِه؟",
      right: "صَحيح ✓",
      notyet: "لَيْسَ بَعْد",
      text: "النَّصّ:",
      broken: "⚠ يَحْتاجُ هذا السُّؤالُ إِلى تَصْحيحٍ قَبْلَ اسْتِعْمالِه."
    },
    fr: {
      stages: ["Je repasse", "Je recopie", "Avec indices", "Sans modèle"],
      play: [
        "Je repasse avec mon doigt sur les mots gris, puis je les écris dans mon cahier.",
        "Je lis le texte, puis je le recopie dans le cadre ou dans mon cahier.",
        "J’écris tout le texte : la première lettre de chaque mot m’aide.",
        "J’écris le texte de mémoire, puis je l’affiche pour vérifier."
      ],
      paper: [
        "J’écris sur le texte gris, puis je le recopie sur les lignes.",
        "Je recopie le texte sur les lignes.",
        "J’écris tout le texte sur les lignes : la première lettre m’aide.",
        "J’écris le texte de mémoire sur les lignes."
      ],
      give: "Je donne le téléphone à l’adulte.",
      hold: "Pour l’adulte : appuyez longuement ici",
      prev: "Précédent", next: "Suivant",
      pad: "J’écris ici avec mon doigt :",
      clear: "J’efface",
      finished: "J’ai fini",
      ask: "Pour l’adulte : le texte est-il bien écrit, lettre par lettre ?",
      right: "Juste ✓",
      notyet: "Pas encore",
      text: "Le texte :",
      broken: "⚠ Cette question est à corriger avant usage."
    },
    en: {
      stages: ["I trace", "I copy", "With hints", "On my own"],
      play: [
        "I trace over the grey words with my finger, then I write them in my notebook.",
        "I read the text, then I copy it in the box or in my notebook.",
        "I write the whole text: the first letter of each word helps me.",
        "I write the text from memory, then I show it to check."
      ],
      paper: [
        "I write over the grey text, then I copy it on the lines.",
        "I copy the text on the lines.",
        "I write the whole text on the lines: the first letter helps me.",
        "I write the text from memory on the lines."
      ],
      give: "I give the phone to the adult.",
      hold: "For the adult: press and hold here",
      prev: "Previous", next: "Next",
      pad: "I write here with my finger:",
      clear: "I clear",
      finished: "I've finished",
      ask: "For the adult: is the text written right, letter by letter?",
      right: "Right ✓",
      notyet: "Not yet",
      text: "The text:",
      broken: "⚠ This question needs fixing before use."
    }
  };
  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
