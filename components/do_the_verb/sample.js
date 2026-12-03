/* do_the_verb — sample(item, rng, env) -> variant (contract §4). Pure, deterministic for a given rng.
 * The child practises the school's instruction itself: the item names a teacher's verb and either another item of
 * the lesson (`from`, read through env.lesson: SLK.kit.variant's third argument) or a few inline words.
 *
 * action  circle · underline · cross_out · connect · number, read from `verb` (the action name, or the teacher's verb
 *         in Arabic, French or English, vowel marks and case forgiven: أُحيطُ, j'entoure, souligne, أَشْطُبُ …)
 * mode    "pick"  (circle, underline, cross_out): tokens [{t, target} | {gap: text}], list = true for a word list,
 *                 false for a sentence (text with {braces}); question: a line above the words (a choice question)
 *         "join"  (connect): left [texts], right [texts], partner[i] = index in right (several left may share one
 *                 right: a word to its group, a sentence to true / false); tf: true when right is [true, false]
 *         "order" (number): steps [{t, n}] in the drawn (mixed) order, n = its right place 1..count
 * kind    what the app's own instruction says (paper/play C.prompt): answer · wrong · true · false · group · odd ·
 *         pairs · tf · groups · steps · inline; group = the classify group named in it
 * response "selected" for a pick with one target (choosing one), else "action" (contract §5: no promotion on a guess)
 * problem an item the app cannot show: an unknown verb, a verb that does not fit the source, no source, too little
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.do_the_verb = SLK.components.do_the_verb || {};

  function isObj(x) { return x !== null && typeof x === "object" && !Array.isArray(x); }
  function str(x) { return typeof x === "string" && x.trim() !== "" ? x.trim() : null; }
  function texts(list) { return (Array.isArray(list) ? list : []).map(str).filter(Boolean); }

  function norm(s) {
    var t = String(s || "");
    if (SLK.compare && typeof SLK.compare.normalize === "function") t = SLK.compare.normalize(t, "", { accents: false });
    else t = t.toLowerCase();
    return t.replace(/[’'_\-]/g, " ").replace(/\s+/g, " ").trim();
  }
  C.norm = norm;

  // the teacher's words for each action (the profile's instruction_verbs, plus French and English); compared with norm
  var VERBS = {
    circle: ["circle", "أحيط", "أحط", "أحيط بدائرة", "أحط بدائرة", "أضع دائرة حول", "ضع دائرة حول", "entoure", "entourer",
      "j entoure", "i circle"],
    underline: ["underline", "أضع خطا تحت", "ضع خطا تحت", "أسطر", "أسطر تحت", "سطر", "سطر تحت", "souligne", "souligner",
      "je souligne", "i underline"],
    cross_out: ["cross out", "cross_out", "strike", "أشطب", "أشطب على", "barre", "barrer", "je barre", "raye", "rayer",
      "je raye", "i cross out"],
    colour: ["colour", "color", "ألون", "لون", "colorie", "colorier", "je colorie", "i colour", "i color"],
    extract: ["extract", "pick out", "أستخرج", "أستخرج من", "releve", "relever", "je releve", "extrais", "j extrais",
      "i extract", "i pick out"],
    connect: ["connect", "join", "link", "أربط", "أربط بسهم", "أصل", "أصل بسهم", "صل", "صل بسهم", "relie", "relier",
      "je relie", "relie par une fleche", "je relie par une fleche", "i join", "i connect"],
    number: ["number", "أرقم", "رقم", "numerote", "numeroter", "je numerote", "i number"]
  };
  // the forms a teacher prints on a sheet (imperatives, with the arrow…): the app shows them next to its own
  // first-person verb, so the child meets the exam's wording («صِلْ بِسَهْمٍ» = أَرْبِطُ)
  var PICK = { circle: 1, underline: 1, cross_out: 1, colour: 1, extract: 1 };
  C.picks = Object.keys(PICK);
  var BY_WORD = null;
  C.action = function (verb) {
    if (!BY_WORD) {
      BY_WORD = Object.create(null);
      Object.keys(VERBS).forEach(function (a) { VERBS[a].forEach(function (w) { BY_WORD[norm(w)] = a; }); });
    }
    var k = norm(verb).replace(/[.:!،؛]+$/, "").trim();
    return BY_WORD[k] || null;
  };
  C.actions = Object.keys(VERBS);

  function typeOf(name) {
    if (typeof name !== "string") return null;
    var specs = SLK.specs || {}, low = name.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(specs, name)) return name;
    if (Object.prototype.hasOwnProperty.call(specs, low)) return low;
    var keys = Object.keys(specs);
    for (var i = 0; i < keys.length; i++) {
      var al = specs[keys[i]] && specs[keys[i]].aliases;
      if (Array.isArray(al) && al.some(function (a) { return typeof a === "string" && a.toLowerCase() === low; })) return keys[i];
    }
    return low;
  }

  function source(item, env) {
    var L = env && isObj(env.lesson) && Array.isArray(env.lesson.items) ? env.lesson.items : null;
    if (!L) return null;
    for (var i = 0; i < L.length; i++) if (isObj(L[i]) && L[i].id === item.from && L[i] !== item) return L[i];
    return null;
  }

  function showOf(item, src, dflt) {
    var n = typeof item.show === "number" ? item.show : src && typeof src.show === "number" ? src.show : dflt;
    return Math.max(2, Math.min(8, Math.floor(n)));
  }

  // a word list: targets and others, at most n, every target kept first (at least one other when there is one)
  function words(rng, targets, others, n) {
    var t = rng.shuffle(targets), o = rng.shuffle(others);
    var no = Math.min(o.length, Math.max(1, n - t.length)), nt = Math.max(1, Math.min(t.length, n - no));
    var list = t.slice(0, nt).map(function (x) { return { t: x, target: true }; })
      .concat(o.slice(0, no).map(function (x) { return { t: x, target: false }; }));
    return rng.shuffle(list);
  }

  // a sentence: the {braced} words are the targets, every other word can be tapped too
  function sentence(text) {
    var parts = SLK.compare && typeof SLK.compare.blanks === "function" ? SLK.compare.blanks(text) : [{ text: text }];
    var out = [];
    parts.forEach(function (p, k) {
      if (p.blank) { out.push({ t: p.blank[0], target: true }); return; }
      var bits = p.text.split(/(\s+)/), last = bits.length - 1;
      bits.forEach(function (w, i) {
        if (!w) return;
        // a piece glued to a braced word (وَ{قَرَأَ}, {mange}nt) stays plain text: it is not a word of its own
        var glued = (i === 0 && k > 0 && parts[k - 1].blank) || (i === last && k + 1 < parts.length && parts[k + 1].blank);
        if (glued || /^\s+$/.test(w) || !/[0-9A-Za-zÀ-ɏء-ي٠-٩۰-۹]/.test(w)) out.push({ gap: w });
        else out.push({ t: w, target: false });
      });
    });
    return out;
  }

  // Which of `texts` the answers name, as the choice component reads it: the exact text first (spaces forgiven); else
  // the one text equal once vowel marks, hamza forms, capitals and accents are forgiven. {right: [index], problem}
  function same(s) { return String(s).replace(/\s+/g, " ").trim(); }
  function rightOf(list, answer) {
    var right = [], bad = null;
    (Array.isArray(answer) ? answer : [answer]).forEach(function (a) {
      if (typeof a !== "string" || !a.trim()) return;
      var i, hit = -1, s = same(a), n = norm(a);
      for (i = 0; i < list.length && hit < 0; i++) if (same(list[i]) === s) hit = i;
      if (hit < 0) {
        for (i = 0; i < list.length; i++) {
          if (norm(list[i]) !== n) continue;
          if (hit >= 0) { bad = "the answer \"" + a + "\" fits several words: copy it exactly, with its vowel marks"; return; }
          hit = i;
        }
      }
      if (hit < 0) bad = bad || "the answer \"" + a + "\" is not one of the words";
      else if (right.indexOf(hit) < 0) right.push(hit);
    });
    return { right: right, problem: bad };
  }
  C.rightOf = rightOf;

  // the teacher's own form of the verb (an imperative, «صِلْ بِسَهْمٍ»), when it is not the app's first-person verb
  // nor the plain action name: the views print it next to the app's verb
  var NAMES = ["circle", "underline", "cross out", "cross_out", "strike", "colour", "color", "extract", "pick out", "connect",
    "join", "link", "number"];
  function sheetForm(verb, a) {
    var w = str(verb);
    if (!w) return null;
    w = w.replace(/[.:!،؛]+$/, "").trim();
    var n = norm(w);
    if (NAMES.indexOf(n) >= 0) return null;
    var mine = Object.keys(TEXT).some(function (l) { return norm(TEXT[l].verb[a]) === n; });
    return mine ? null : w;
  }

  function pickFrom(v, src, type, rng, item) {
    var n = showOf(item, src, type === "classify" ? 6 : 4), a = v.action;
    if (type === "choice") {
      var opts = (Array.isArray(src.options) ? src.options : []).map(function (o) { return isObj(o) ? str(o.text) : str(o); }).filter(Boolean);
      // the choice's own reading: options differ by their exact text (كَتَبَ / كُتِبَ, a / à)
      var hit = rightOf(opts, src.answer);
      if (hit.problem) { v.srcProblem = hit.problem; return null; }
      var right = opts.filter(function (o, i) { return hit.right.indexOf(i) >= 0; });
      var wrong = opts.filter(function (o, i) { return hit.right.indexOf(i) < 0; });
      v.question = str(src.question);
      var drawn = words(rng, right, wrong, Math.max(n, right.length + 1));
      if (a === "cross_out") drawn.forEach(function (w) { w.target = !w.target; });
      v.kind = a === "cross_out" ? "wrong" : "answer";
      v.several = drawn.filter(function (w) { return w.target; }).length > 1;
      return drawn;
    }
    if (type === "truefalse") {
      var tr = texts(src["true"]);
      var fa = (Array.isArray(src["false"]) ? src["false"] : []).map(function (f) { return Array.isArray(f) ? str(f[0]) : str(f); }).filter(Boolean);
      var nt = Math.max(1, Math.min(tr.length, Math.ceil(n / 2))), nf = Math.max(1, Math.min(fa.length, n - nt));
      var list = rng.sample(tr, nt).map(function (x) { return { t: x, target: a !== "cross_out" }; })
        .concat(rng.sample(fa, nf).map(function (x) { return { t: x, target: a === "cross_out" }; }));
      v.kind = a === "cross_out" ? "false" : "true";
      v.list = true;
      v.lines = true;
      return rng.shuffle(list);
    }
    if (type === "classify") {
      var g = isObj(src.groups) ? src.groups : {}, names = Object.keys(g).filter(function (k) { return texts(g[k]).length; });
      if (names.length < 2) return null;
      var name = rng.pick(names);
      var mine = texts(g[name]), rest = [];
      names.forEach(function (k) { if (k !== name) rest = rest.concat(texts(g[k])); });
      if (a === "cross_out") {
        // the odd one out: members of one group and one word of another
        var ms = rng.sample(mine, Math.min(mine.length, Math.max(2, n - 1)));
        v.kind = "odd";
        return rng.shuffle(ms.map(function (x) { return { t: x, target: false }; }).concat([{ t: rng.pick(rest), target: true }]));
      }
      v.kind = "group";
      v.group = name;
      return words(rng, rng.sample(mine, Math.min(mine.length, Math.max(1, Math.floor(n / 2)))), rest, n);
    }
    return null;
  }

  function joinFrom(v, src, type, rng, item) {
    var n = showOf(item, src, 4);
    if (type === "match") {
      var pairs = (Array.isArray(src.pairs) ? src.pairs : []).filter(function (p) { return Array.isArray(p) && str(p[0]) && str(p[1]); });
      v.kind = "pairs";
      return rng.sample(pairs, Math.min(n, pairs.length)).map(function (p) { return [str(p[0]), str(p[1])]; });
    }
    if (type === "truefalse") {
      var tr = texts(src["true"]);
      var fa = (Array.isArray(src["false"]) ? src["false"] : []).map(function (f) { return Array.isArray(f) ? str(f[0]) : str(f); }).filter(Boolean);
      var nt = Math.max(1, Math.min(tr.length, Math.ceil(n / 2))), nf = Math.max(1, Math.min(fa.length, n - nt));
      v.kind = "tf";
      v.tf = true;
      return rng.sample(tr, nt).map(function (x) { return [x, "\u0001true"]; })
        .concat(rng.sample(fa, nf).map(function (x) { return [x, "\u0001false"]; }));
    }
    if (type === "classify") {
      var g = isObj(src.groups) ? src.groups : {}, names = Object.keys(g).filter(function (k) { return texts(g[k]).length; });
      if (names.length < 2) return null;
      var all = [];
      names.forEach(function (k) { texts(g[k]).forEach(function (m) { all.push([m, k]); }); });
      // every group named at least once when there is room
      var firsts = names.map(function (k) { return rng.pick(all.filter(function (p) { return p[1] === k; })); });
      var more = rng.shuffle(all.filter(function (p) { return firsts.indexOf(p) < 0; }));
      v.kind = "groups";
      return firsts.concat(more).slice(0, Math.max(n, Math.min(names.length, 6)));
    }
    return null;
  }

  function board(v, pairs, rng) {
    // left keeps the drawn order mixed; right lists each partner once (several left may share it), mixed
    var left = rng.shuffle(pairs);
    var right = [];
    left.forEach(function (p) { if (right.indexOf(p[1]) < 0) right.push(p[1]); });
    right = v.tf ? ["\u0001true", "\u0001false"] : rng.shuffle(right);
    v.left = left.map(function (p) { return p[0]; });
    v.partner = left.map(function (p) { return right.indexOf(p[1]); });
    v.right = right.map(function (r) { return r.charAt(0) === "\u0001" ? "" : r; });
    v.tfWords = v.tf ? ["true", "false"] : null;
  }

  C.sample = function (item, rng, env) {
    var v = {};
    Object.keys(item).forEach(function (k) { v[k] = item[k]; });
    var a = C.action(item.verb);
    v.action = a;
    v.drawn = true;
    if (rng.seed !== undefined && rng.seed !== null) v.id = item.id + "#" + rng.seed;
    if (!a) { v.problem = "the verb \"" + String(item.verb) + "\" is not one the app knows: write one of the teacher's verbs on the card (أُحيطُ, ضَعْ خَطًّا تَحْتَ, أَشْطُبُ, لَوِّنْ, اِسْتَخْرِجْ, صِلْ, رَقِّمْ…) or circle, underline, cross_out, colour, extract, connect, number"; return v; }
    v.mode = a === "connect" ? "join" : a === "number" ? "order" : "pick";
    var sf = sheetForm(item.verb, a);
    if (sf) v.sheet = sf;

    var src = null, type = null;
    if (str(item.from)) {
      src = source(item, env);
      if (!src) { v.problem = "\"from\" names no item of this lesson (\"" + item.from + "\")"; return v; }
      type = typeOf(src.type);
    }

    if (v.mode === "pick") {
      var toks = null;
      if (src) toks = pickFrom(v, src, type, rng, item);
      else if (str(item.text)) { toks = sentence(item.text); v.kind = "inline"; v.list = false; }
      else if (Array.isArray(item.words)) {
        var ws = texts(item.words), hit = rightOf(ws, item.answer);
        if (hit.problem) { v.problem = hit.problem; return v; }
        toks = rng.shuffle(ws.map(function (w, i) { return { t: w, target: hit.right.indexOf(i) >= 0 }; }));
        v.kind = "inline";
        v.list = true;
      }
      if (!toks && v.srcProblem) { v.problem = "the item \"" + item.from + "\" named in \"from\" needs fixing first: " + v.srcProblem; delete v.srcProblem; return v; }
      if (!toks) {
        v.problem = src ? "the verb " + a + " cannot use a " + type + " item: use choice, truefalse or classify"
          : "write \"words\" and \"answer\", or a \"text\" with the words to mark in {braces}";
        return v;
      }
      if (v.list === undefined) v.list = true;
      v.tokens = toks;
      var nt = toks.filter(function (x) { return x.target; }).length, nw = toks.filter(function (x) { return x.t !== undefined; }).length;
      if (!nt) v.problem = "nothing to " + a.replace("_", " ") + ": no word is a right one";
      else if (nt === nw) v.problem = "every word is a right one: add words that must stay unmarked";
      else if (v.kind === "inline" && !str(item.prompt)) v.problem = "write the teacher's instruction in \"prompt\" (it says which words to " + a.replace("_", " ") + ")";
      v.response = nt === 1 ? "selected" : "action";
      return v;
    }

    if (v.mode === "join") {
      var pairs = null;
      if (src) pairs = joinFrom(v, src, type, rng, item);
      else if (Array.isArray(item.pairs)) {
        pairs = item.pairs.filter(function (p) { return Array.isArray(p) && str(p[0]) && str(p[1]); })
          .map(function (p) { return [str(p[0]), str(p[1])]; });
        if (typeof item.show === "number") pairs = rng.sample(pairs, Math.min(pairs.length, Math.floor(item.show)));
        v.kind = "pairs";
      }
      if (!pairs || pairs.length < 2) {
        v.problem = src ? "connect cannot use a " + type + " item: use match, truefalse or classify" : "write at least 2 \"pairs\" [[a, b], …]";
        return v;
      }
      board(v, pairs, rng);
      v.response = "action";
      return v;
    }

    // order
    var steps = null;
    if (src) {
      if (type === "sequence") {
        steps = texts(src.steps);
        var k = Math.min(steps.length, showOf(item, src, 5));
        var keep = rng.sample(steps.map(function (s, i) { return i; }), k).sort(function (x, y) { return x - y; });
        steps = keep.map(function (i) { return steps[i]; });
        v.kind = "steps";
      }
    } else if (Array.isArray(item.steps)) {
      steps = texts(item.steps);
      v.kind = "steps";
    }
    if (!steps || steps.length < 3) {
      v.problem = src ? "number needs a sequence item in \"from\"" : "write at least 3 \"steps\", in the right order";
      return v;
    }
    var order = steps.map(function (s, i) { return { t: s, n: i + 1 }; });
    var mixed = rng.shuffle(order);
    // never in the right order already
    if (mixed.every(function (s, i) { return s.n === i + 1; })) mixed.push(mixed.shift());
    v.steps = mixed;
    v.response = "action";
    return v;
  };

  // The drawn variant; an item that was not sampled is drawn with its own id as the seed (no lesson: inline only).
  C.view = function (v) {
    return v && v.drawn ? v : C.sample(v || {}, SLK.rng(String((v && v.id) || "do_the_verb")), null);
  };

  // The points of a variant: one per word to mark, link or step
  C.count = function (v) {
    if (v.problem) return 1;
    if (v.mode === "pick") return Math.max(1, v.tokens.filter(function (x) { return x.target; }).length);
    if (v.mode === "join") return v.left.length;
    return v.steps.length;
  };

  // ------------------------------------------------------------------ words (ar / fr / en, first person)
  var TEXT = {
    ar: {
      answer: ["أُحيطُ الجَوابَ الصَّحيح.", "أُحيطُ الأَجْوِبَةَ الصَّحيحَة."],
      answer_u: ["أَضَعُ خَطًّا تَحْتَ الجَوابِ الصَّحيح.", "أَضَعُ خَطًّا تَحْتَ الأَجْوِبَةِ الصَّحيحَة."],
      wrong: "أَشْطُبُ الأَجْوِبَةَ الخاطِئَة.",
      "true": "أُحيطُ الجُمَلَ الصَّحيحَة.",
      true_u: "أَضَعُ خَطًّا تَحْتَ الجُمَلِ الصَّحيحَة.",
      "false": "أَشْطُبُ الجُمَلَ الخاطِئَة.",
      group: "أُحيطُ ما يَنْتَمي إِلى: {g}",
      group_u: "أَضَعُ خَطًّا تَحْتَ ما يَنْتَمي إِلى: {g}",
      odd: "أَشْطُبُ الكَلِمَةَ الدَّخيلَة.",
      pairs: "أَرْبِطُ بِسَهْمٍ كُلَّ عُنْصُرٍ بِما يُناسِبُه.",
      tf: "أَرْبِطُ كُلَّ جُمْلَةٍ بِـ «صَحيح» أَوْ «خَطَأ».",
      groups: "أَرْبِطُ كُلَّ كَلِمَةٍ بِمَجْموعَتِها.",
      steps: "أُرَقِّمُ مِنْ 1 إِلى {n} حَسَبَ التَّرْتيب.",
      tfWords: ["صَحيح", "خَطَأ"],
      verb: { circle: "أُحيطُ", underline: "أَضَعُ خَطًّا تَحْتَ", cross_out: "أَشْطُبُ", colour: "أُلَوِّنُ", extract: "أَسْتَخْرِجُ",
        connect: "أَرْبِطُ", number: "أُرَقِّمُ" },
      sheet: "في الوَرَقَة:",
      out: "أَكْتُبُ ما اسْتَخْرَجْتُ:",
      sample: "كَلِمَة",
      tapPick: "أَلْمِسُ الكَلِمَة. أَلْمِسُها مَرَّةً أُخْرى لِأُلْغِيَ.",
      tapJoin: "أَلْمِسُ عُنْصُرًا ثُمَّ ما يُناسِبُهُ في العَمودِ الآخَر. أَلْمِسُهُ مَرَّةً أُخْرى لِأُلْغِيَ.",
      tapOrder: "أَلْمِسُ الجُمَلَ بِالتَّرْتيب: الأولى، ثُمَّ الثّانِيَة… أَلْمِسُ رَقْمًا لِأَمْحُوَه.",
      meaning: "هذا مَعْنى الفِعْل:",
      missed: "فاتَني",
      broken: "⚠ يَحْتاجُ هذا السُّؤالُ إِلى تَصْحيح."
    },
    fr: {
      answer: ["J’entoure la bonne réponse.", "J’entoure les bonnes réponses."],
      answer_u: ["Je souligne la bonne réponse.", "Je souligne les bonnes réponses."],
      wrong: "Je barre les mauvaises réponses.",
      "true": "J’entoure les phrases vraies.",
      true_u: "Je souligne les phrases vraies.",
      "false": "Je barre les phrases fausses.",
      group: "J’entoure ce qui va avec : {g}",
      group_u: "Je souligne ce qui va avec : {g}",
      odd: "Je barre l’intrus.",
      pairs: "Je relie chaque élément à ce qui lui correspond.",
      tf: "Je relie chaque phrase à « vrai » ou « faux ».",
      groups: "Je relie chaque mot à son groupe.",
      steps: "Je numérote de 1 à {n} dans l’ordre.",
      tfWords: ["vrai", "faux"],
      verb: { circle: "J’entoure", underline: "Je souligne", cross_out: "Je barre", colour: "Je colorie", extract: "Je relève",
        connect: "Je relie", number: "Je numérote" },
      sheet: "Sur la feuille :",
      out: "J’écris ce que j’ai relevé :",
      sample: "mot",
      tapPick: "Je touche un mot. Je le touche encore pour annuler.",
      tapJoin: "Je touche un élément, puis ce qui va avec dans l’autre colonne. Je le touche encore pour annuler.",
      tapOrder: "Je touche les phrases dans l’ordre : la première, puis la deuxième… Je touche un numéro pour l’effacer.",
      meaning: "Ce que veut dire le verbe :",
      missed: "oublié",
      broken: "⚠ Question à corriger."
    },
    en: {
      answer: ["I circle the right answer.", "I circle the right answers."],
      answer_u: ["I underline the right answer.", "I underline the right answers."],
      wrong: "I cross out the wrong answers.",
      "true": "I circle the true sentences.",
      true_u: "I underline the true sentences.",
      "false": "I cross out the false sentences.",
      group: "I circle what belongs to: {g}",
      group_u: "I underline what belongs to: {g}",
      odd: "I cross out the odd one out.",
      pairs: "I join each one to its partner.",
      tf: "I join each sentence to “true” or “false”.",
      groups: "I join each word to its group.",
      steps: "I number them from 1 to {n} in order.",
      tfWords: ["true", "false"],
      verb: { circle: "I circle", underline: "I underline", cross_out: "I cross out", colour: "I colour", extract: "I pick out",
        connect: "I join", number: "I number" },
      sheet: "On the sheet:",
      out: "I write what I picked out:",
      sample: "word",
      tapPick: "I tap a word. I tap it again to undo.",
      tapJoin: "I tap one, then its partner in the other column. I tap it again to undo.",
      tapOrder: "I tap the sentences in order: the first, then the second… I tap a number to rub it out.",
      meaning: "What the verb means:",
      missed: "missed",
      broken: "⚠ This question needs fixing."
    }
  };
  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };

  // The instruction: the item's own prompt, else the app's words for the verb and its source. Lesson text ({g})
  // is put in by the caller after escaping: here {g} and {n} stay as markers.
  C.prompt = function (v, ctx) {
    var tx = C.text(ctx), u = v.action === "underline";
    if (str(v.prompt)) return { text: v.prompt };
    var k = v.kind, s;
    if (k === "answer") s = (u ? tx.answer_u : tx.answer)[v.several ? 1 : 0];
    else if (k === "true") s = u ? tx.true_u : tx["true"];
    else if (k === "group") s = u ? tx.group_u : tx.group;
    else if (k === "steps") s = tx.steps.replace("{n}", String(v.steps ? v.steps.length : 0));
    else s = tx[k] || tx.verb[v.action] || "";
    // colour and extract use the circle wording with their own verb (أُلَوِّنُ الجَوابَ…, Je relève les…)
    if ((v.action === "colour" || v.action === "extract") && (k === "answer" || k === "true" || k === "group") &&
      s.indexOf(tx.verb.circle) === 0) s = tx.verb[v.action] + s.slice(tx.verb.circle.length);
    return { text: s, group: k === "group" ? v.group : null };
  };

  // the direction of a sentence: its first strong letter (an Arabic sentence runs right to left on screen and on paper
  // even when its words are separate buttons, which dir="auto" would skip), else the lesson's
  C.dirOf = function (text, ctx) {
    var m = /[A-Za-zÀ-ɏ\u0590-\u08ff]/.exec(String(text || ""));
    if (m) return /[\u0590-\u08ff]/.test(m[0]) ? "rtl" : "ltr";
    return (ctx && ctx.dir) || "rtl";
  };

  // the right column's word i (a lesson text, or "true" / "false" in the sheet's language)
  C.right = function (v, j, ctx) {
    return v.tfWords ? C.text(ctx).tfWords[j] : v.right[j];
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
