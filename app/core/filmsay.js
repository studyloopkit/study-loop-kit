/* Study Loop Kit — word-timed films: when each word of a beat's narration is said, when each part of the beat appears,
 * which key words light up (contract §8.21, film/README.md "Word-timed reveals"). Pure: no DOM, no clock, no storage.
 * Needs app/core/slk.js, kit.js, voice.js and film.js. Twin of the estimate: tools/slk_filmsay.py (tokens, weight,
 * breaks, estimate; parity on tests/fixtures/filmsay/). The map of a recorded clip is made in Python only (make /
 * film: tools/slk_filmsay.analyse, the clip's own pauses matched to the text's phrase ends) and comes with the clip
 * on the page (clips[id].say = {n, w: [s0, e0, s1, e1, …]} in the clip's seconds).
 *
 * SLK.film.sayTokens(text) -> [word]              the narration's words (runs without spaces), as Python counts them
 * SLK.film.sayWeight(word) -> n                    its letters, 3.5 a digit; a dash alone weighs nothing
 * SLK.film.sayBreaks(words) -> [[i, 1 | 0]]        a phrase ends after word i (1: . ! ? ؟ … :, 0: , ، ; ؛)
 * SLK.film.sayEstimate(text, start, length) -> [[s, e]]   words spread by weight, a short rest at each phrase end
 * SLK.film.sayBeat(beat, {clip, mode, base}) -> {w: [[a, b]] (0..1 of base), base, how}
 *        the beat's map in its own time (t = 0..1 of the narration's seconds, base): a clip's own map (how "clip"),
 *        else the estimate over the clip ("letters"), the device voice's time ("device") or the caption's ("read")
 * SLK.film.sayLive(map, heard) -> map             the device voice's word boundaries (heard: [[word, t]]) move the
 *        estimate: the heard words where they were heard, the next ones shifted by the last offset
 * SLK.film.cues(beat, lesson) -> {n, parts, at: [t], end: [t], tok: [word index], keys: [[{word, at}]], say}
 *        each part appears when the narration first names it: the part's own words (a picture's description, an
 *        item's shown words, a callout's kind word «أ\u064eت\u064eذ\u064eك\u064e\u0651ر\u064f» / « À retenir ») found in order in the narration; with
 *        one sentence per part (the script card's rule) inside its own sentence. A part not found comes right after
 *        the part before it (0.45 s) on a layout that keeps its parts together (layout.json "together"), else it sits
 *        between its neighbours. The first part is there from the start. keys: up to 3 key words of a rule or fact part that the
 *        voice says (numbers first, then the longest), each with the moment it is said. Kept per beat object.
 * SLK.film.cueSplit(beat, lesson, t) -> the shape of SLK.film.split (k, local, n, cuts, list, parts, synced)
 * SLK.film.recapCues(beat, lesson, texts) -> {at: [t per row], base}: the recap's rows, the first at once, each next
 *        when the voice names it, else right after the one before (never a third of the beat on an empty card)
 * SLK.film.markWords(html, keys, t, o) -> html     each key word whose moment has come gets a marker sweep
 *        (<mark class="fs-kw">), first occurrence outside tags, the whole word only; o = {base, light, dir}
 * SLK.film.captionSay(chunks, map, u) -> the caption chunk holding the word said at u (null without a map)
 * SLK.film.stepWarp(local, steps) -> the slide's own t: a component that lists its steps (slide.steps(v, ctx) ->
 *        [{at: its own t, text}]) plays step k when the voice says its words (steps: [{at, u}], u = 0..1 of the part)
 * SLK.film.foldWord(word, lang) -> a word without its vowel marks, prefixes and case, for matching
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.film = SLK.film || {};

  var WS_RUN = /[ \t\n\r\v\f\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+/;
  var STRONG = /[.!?؟…:：]["»”)\]]*$/;
  var WEAK = /[,،;؛]["»”)\]]*$/;
  var REST = { 1: 6, 0: 3 };
  var LEAD = 0.3, EARLY = 0.15, SWEEP = 0.55, STAGGER = 0.45;
  var LETTER = /\p{L}/u, DIGIT = /\p{Nd}/u, MARKS = /[\u0300-\u036f\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u08d3-\u08ffـ]/g;

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function r3(x) { var v = Math.floor(x * 1000 + 0.5) / 1000; return v === 0 ? 0 : v; }

  function tokens(text) {
    var s = typeof text === "string" ? text.replace(/^[\s\u00a0\ufeff]+|[\s\u00a0\ufeff]+$/g, "") : "";
    return s ? s.split(WS_RUN).filter(function (w) { return w !== ""; }) : [];
  }
  function weight(word) {
    var n = 0;
    Array.from(String(word)).forEach(function (c) {
      if (c === "ـ") return;
      if (DIGIT.test(c)) n += 3.5;
      else if (LETTER.test(c)) n += 1;
    });
    return n;
  }
  function breaks(ws) {
    var out = [];
    for (var i = 0; i < ws.length - 1; i++) {
      if (STRONG.test(ws[i])) out.push([i, 1]);
      else if (WEAK.test(ws[i])) out.push([i, 0]);
    }
    return out;
  }
  function estimate(text, start, length) {
    var ws = tokens(text), rest = {}, total = 0, acc = 0, out = [];
    if (!ws.length) return out;
    breaks(ws).forEach(function (b) { rest[b[0]] = REST[b[1]]; total += REST[b[1]]; });
    ws.forEach(function (w) { total += weight(w); });
    if (total <= 0) total = 1;
    ws.forEach(function (w, i) {
      var s = start + acc / total * length;
      acc += weight(w);
      out.push([r3(s), r3(start + acc / total * length)]);
      acc += rest[i] || 0;
    });
    return out;
  }

  // the beat's map in 0..1 of its narration's seconds (base): the clip starts LEAD s into the beat
  function sayBeat(beat, o) {
    o = o || {};
    var text = beat && beat.text, n = tokens(text).length, base = +o.base > 0 ? +o.base : 8, clip = o.clip, w = [], how = "read";
    var sc = clip && isObj(clip.say) && Array.isArray(clip.say.w) ? clip.say : null;
    if (clip && +clip.dur > 0 && sc && sc.n === n && sc.w.length === 2 * n) {
      for (var i = 0; i < n; i++) w.push([(LEAD + (+sc.w[2 * i] || 0)) / base, (LEAD + (+sc.w[2 * i + 1] || 0)) / base]);
      how = "clip";
    } else if (clip && +clip.dur > 0) {
      w = estimate(text, LEAD / base, clip.dur / base); how = "letters";
    } else if (o.mode === "device") {
      w = estimate(text, 0.25 / base, Math.max(0.5, base - 0.75) / base); how = "device";
    } else {
      w = estimate(text, 0.04, 0.9);
    }
    return { w: w.map(function (x) { return [clamp(x[0]), clamp(x[1])]; }), base: base, how: how };
  }

  // heard: [[word index, t (0..1 of base)]] from the device voice's boundary events, in the order heard
  function sayLive(map, heard) {
    if (!isObj(map) || !Array.isArray(map.w) || !Array.isArray(heard) || !heard.length) return map;
    var pts = heard.filter(function (h) { return Array.isArray(h) && h[0] >= 0 && h[0] < map.w.length; })
      .sort(function (a, b) { return a[0] - b[0]; });
    if (!pts.length) return map;
    var w = map.w.map(function (x) { return x.slice(); });
    var at = function (j) {
      var lo = null, hi = null;
      pts.forEach(function (p) { if (p[0] <= j) lo = p; if (p[0] >= j && hi === null) hi = p; });
      if (lo && lo[0] === j) return lo[1];
      if (lo && hi) return lo[1] + (hi[1] - lo[1]) * (map.w[j][0] - map.w[lo[0]][0]) / Math.max(1e-6, map.w[hi[0]][0] - map.w[lo[0]][0]);
      var ref = lo || hi;
      return map.w[j][0] + (ref[1] - map.w[ref[0]][0]);
    };
    for (var j = 0; j < w.length; j++) {
      var s = clamp(at(j)), d = map.w[j][1] - map.w[j][0];
      w[j] = [s, clamp(s + d)];
    }
    return { w: w, base: map.base, how: "live" };
  }

  // ------------------------------------------------------------------ matching words

  var STOP = {
    ar: "في من على علي الى إلى عن مع هو هي هم هذا هذه ذلك تلك ثم او أو لا ما ان أن إن كل يا قد لم لن كما التي الذي الذين و ف ب ل ك ه عند بعد قبل حتي حتى كان كانت يكون نحن انا أنا",
    fr: "le la les un une des de du et est en au aux a à dans pour par sur que qui il elle ils elles je ce cette ces son sa ses mon ma mes ne pas plus on se sont avec",
    en: "the a an of and to in is are it its this that on for with as at by be was were he she they we i you"
  };
  var stopSets = {};
  function lang2(l) { l = String(l || "ar").slice(0, 2).toLowerCase(); return STOP[l] ? l : "en"; }
  function fold(word, lang) {
    var s = String(word || "").normalize ? String(word || "").normalize("NFKD") : String(word || "");
    s = s.replace(MARKS, "").toLowerCase().replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[’']/g, "'");
    s = s.replace(/[^\p{L}\p{Nd}']/gu, "");
    if (lang2(lang) === "ar") {
      if (s.length > 3 && /^[وف]/.test(s)) s = s.slice(1);
      if (s.length > 4 && /^[بلك]ال/.test(s)) s = s.slice(1);
      if (s.length > 3 && /^ال/.test(s)) s = s.slice(2);
      else if (s.length > 3 && /^لل/.test(s)) s = s.slice(2);
    } else {
      s = s.replace(/^(l|d|j|qu|n|s|c|m|t)'/, "").replace(/'/g, "");
    }
    return s;
  }
  function stopOf(lang) {
    var l = lang2(lang);
    if (!stopSets[l]) { stopSets[l] = {}; STOP[l].split(" ").forEach(function (w) { stopSets[l][fold(w, l)] = 1; }); }
    return stopSets[l];
  }
  function content(f, lang) { return f.length >= 3 && !stopOf(lang)[f] || /\d/.test(f); }
  function same(a, b) {
    if (!a || !b) return false;
    if (a === b) return true;
    var s = a.length <= b.length ? a : b, l = a.length <= b.length ? b : a;
    return s.length >= 3 && l.length - s.length <= 3 && l.slice(0, s.length) === s;
  }

  // the words that name a part: a picture's description; an item's shown words (and a callout's kind word)
  var KIND_WORDS = { remember: ["تذكر", "اتذكر", "احفظ", "القاعده", "retiens", "retenir", "remember", "rule", "regle"],
    trick: ["حيله", "حيلتي", "astuce", "truc", "trick", "tip"], careful: ["انتبه", "انتبهي", "انتباه", "attention", "careful", "watch"],
    definition: ["تعريف", "definition"], example: ["مثال", "exemple", "example"] };
  function partWords(part, lesson, map, lang) {
    var texts = [], cue = [];
    if (part.kind === "pic") texts.push(part.media && part.media.alt || "");
    else {
      var it = map[part.id];
      if (it) {
        try { texts = texts.concat(SLK.voice.lines(SLK.film.variant(it, lesson), true)); } catch (e) { texts.push(typeof it.text === "string" ? it.text : ""); }
        if (typeof it.title === "string") texts.push(it.title);
        if (it.type === "callout") cue = (KIND_WORDS[it.kind] || KIND_WORDS.remember).map(function (w) { return fold(w, lang); });
      }
    }
    var seen = {}, words = [];
    tokens(texts.join(" ")).forEach(function (w) { var f = fold(w, lang); if (content(f, lang) && !seen[f]) { seen[f] = 1; words.push(f); } });
    return { words: words.slice(0, 40), cue: cue };
  }
  // the first word i in [from, to) that starts a mention: a kind word, or a word of the part with another one within 6
  function mention(fw, from, to, pw) {
    var need = Math.min(2, pw.words.length);
    for (var i = from; i < to; i++) {
      if (pw.cue.some(function (c) { return same(fw[i], c); })) return i;
      if (!need || !pw.words.some(function (x) { return same(fw[i], x); })) continue;
      var hit = {};
      for (var j = i; j < Math.min(to, i + 6); j++) pw.words.forEach(function (x, k) { if (same(fw[j], x)) hit[k] = 1; });
      if (Object.keys(hit).length >= need) return i;
    }
    return -1;
  }

  var memo = typeof WeakMap === "function" ? new WeakMap() : null;
  function cues(beat, lesson) {
    var F = SLK.film, say = beat && isObj(beat.say) && Array.isArray(beat.say.w) ? beat.say : null;
    if (memo && beat && typeof beat === "object") {
      var m = memo.get(beat);
      if (m && m.lesson === lesson && m.say === say && m.text === beat.text) return m.out;
    }
    var lang = isObj(lesson) && lesson.lang ? lesson.lang : "ar", map = Object.create(null);
    (isObj(lesson) && Array.isArray(lesson.items) ? lesson.items : []).forEach(function (it) { if (isObj(it) && typeof it.id === "string" && !map[it.id]) map[it.id] = it; });
    var ps = F.parts(beat, lesson), n = ps.length, ws = tokens(beat && beat.text), N = ws.length;
    var fw = ws.map(function (w) { return fold(w, lang); });
    var w = say && say.w.length === N ? say.w : estimate(beat && beat.text, 0.04, 0.9);
    var base = say && +say.base > 0 ? +say.base : 8;
    // sentence starts (word indexes): with one sentence per part, part k is looked for in sentence k
    var starts = [0];
    for (var i = 0; i < N - 1; i++) if (/[.!?؟…]["»”)]*$/.test(ws[i])) starts.push(i + 1);
    var perSentence = n >= 2 && starts.length === n;
    var tok = [], pws = ps.map(function (p) { return partWords(p, lesson, map, lang); });
    for (var k = 0; k < n; k++) {
      if (k === 0) { tok.push(0); continue; }
      var from = perSentence ? starts[k] : (tok[k - 1] >= 0 ? tok[k - 1] + 1 : prevKnown(tok) + 1);
      var to = perSentence ? (k + 1 < n ? starts[k + 1] : N) : N;
      var hit = mention(fw, Math.max(0, from), to, pws[k]);
      tok.push(perSentence && hit < 0 ? starts[k] : hit);
    }
    // a part the voice never names: on a layout that keeps the parts together on the board (layout.json "together":
    // side, zoom, compare) it comes right after the part before it (a short stagger), so the board never waits empty
    // for it; on a layout that shows one part at a time it sits between its neighbours (each keeps its screen time)
    var lay = beat && typeof beat.layout === "string" && SLK.filmkit && SLK.filmkit.layouts ? SLK.filmkit.layouts[beat.layout] : null;
    var together = !!(lay && lay.together), unnamed = [];
    for (var u0 = 0; u0 < n; u0++) unnamed.push(tok[u0] < 0);
    for (var a = 0; a < n; a++) {
      if (tok[a] >= 0) continue;
      var b = a;
      while (b < n && tok[b] < 0) b++;
      var lo = tok[a - 1], hi = b < n ? tok[b] : N;
      for (var c = a; c < b; c++) tok[c] = Math.min(N - 1, Math.max(lo + 1, Math.round(lo + (hi - lo) * (c - a + 1) / (b - a + 1))));
      a = b;
    }
    for (var q = 1; q < n; q++) if (tok[q] < tok[q - 1]) tok[q] = tok[q - 1];
    var at = tok.map(function (x, k2) {
      if (k2 === 0 || !N) return k2 === 0 ? 0 : k2 / n;
      return clamp(w[Math.min(N - 1, x)][0] - EARLY / base);
    });
    if (together) for (var g = 1; g < n; g++) if (unnamed[g]) at[g] = Math.min(at[g], clamp(at[g - 1] + STAGGER / base));
    for (var z = 1; z < n; z++) if (at[z] < at[z - 1]) at[z] = at[z - 1];
    var end = at.map(function (x, k3) { return k3 + 1 < n ? at[k3 + 1] : 1; });
    // key words: the rule's or the fact's words the voice says in its part's span (numbers first, then the words of
    // the lesson's title and skills, then the longest)
    var topic = [];
    [isObj(lesson) ? lesson.title : ""].concat((isObj(lesson) && Array.isArray(lesson.skills) ? lesson.skills : []).map(function (s) { return isObj(s) ? s.name : ""; }))
      .forEach(function (x) { tokens(x).forEach(function (w) { var f = fold(w, lang); if (content(f, lang)) topic.push(f); }); });
    var keys = ps.map(function (p, k4) {
      var it = p.kind === "item" ? map[p.id] : null;
      if (!it || (it.type !== "callout" && it.type !== "fact")) return [];
      var src = it.type === "callout" ? String(it.text || "") : String(it.back || "") + " " + String(it.front || "");
      var cand = [], seen = {};
      tokens(src).forEach(function (raw) {
        var word = raw.replace(/^[«"“(\[]+|[.,:;!?؟،؛»"”)\]…]+$/g, ""), f = fold(word, lang);
        if (!word || !content(f, lang) || seen[f] || (KIND_WORDS[it.kind] || []).some(function (c) { return same(f, fold(c, lang)); })) return;
        var from2 = tok[k4], to2 = k4 + 1 < n ? tok[k4 + 1] : N;
        for (var j = from2; j < to2; j++) if (same(fw[j], f)) {
          seen[f] = 1;
          cand.push({ word: word, at: clamp(w[j][0]), tok: j, num: /\d/.test(f) ? 1 : 0, top: topic.some(function (x) { return same(x, f); }) ? 1 : 0, len: f.length });
          break;
        }
      });
      return cand.sort(function (x, y) { return (y.num - x.num) || (y.top - x.top) || (y.len - x.len) || (x.tok - y.tok); }).slice(0, 3)
        .sort(function (x, y) { return x.tok - y.tok; }).map(function (x) { return { word: x.word, at: x.at }; });
    });
    var out = { n: n, parts: ps, at: at, end: end, tok: tok, keys: keys, say: { w: w, base: base }, synced: true };
    if (memo && beat && typeof beat === "object") memo.set(beat, { lesson: lesson, say: say, text: beat.text, out: out });
    return out;
  }
  // the recap's rows (texts: one per row, its skill's name and line): the first comes at once after the heading,
  // each next one when the voice names it (two of its content words within six, in order), else right after the
  // row before it (a short stagger): the recap never sits on an empty card -> {at: [0..1 per row], base}
  function recapCues(beat, lesson, texts) {
    var lang = isObj(lesson) && lesson.lang ? lesson.lang : "ar", say = beat && isObj(beat.say) && Array.isArray(beat.say.w) ? beat.say : null;
    var ws = tokens(beat && beat.text), N = ws.length, fw = ws.map(function (x) { return fold(x, lang); });
    var w = say && say.w.length === N ? say.w : estimate(beat && beat.text, 0.04, 0.9), base = say && +say.base > 0 ? +say.base : 8;
    var at = [], from = 0, prev = 0.15 / base;
    (Array.isArray(texts) ? texts : []).forEach(function (txt, i) {
      var seen = {}, pw = { words: [], cue: [] };
      tokens(String(txt || "")).forEach(function (x) { var f = fold(x, lang); if (content(f, lang) && !seen[f]) { seen[f] = 1; pw.words.push(f); } });
      var j = i > 0 && N ? mention(fw, from, N, pw) : -1, a = prev + STAGGER / base;
      if (j >= 0) { from = j + 1; a = Math.max(prev + 0.15 / base, clamp(w[j][0] - EARLY / base)); }
      at.push(clamp(a));
      prev = a;
    });
    return { at: at, base: base };
  }
  function prevKnown(tok) { for (var i = tok.length - 1; i >= 0; i--) if (tok[i] >= 0) return tok[i]; return -1; }

  function cueSplit(beat, lesson, t) {
    var c = cues(beat, lesson), n = c.n, list = c.parts.map(function (x) { return x.kind === "item" ? x.id : null; });
    t = clamp(+t || 0);
    if (n <= 1) return { k: 0, local: t, n: n, cuts: [0], list: list, parts: c.parts, synced: true };
    var k = 0;
    for (var i = 1; i < n; i++) if (t >= c.at[i]) k = i;
    var e = c.end[k], s = c.at[k];
    return { k: k, local: k === n - 1 && t >= 1 ? 1 : e > s ? clamp((t - s) / (e - s)) : 1, n: n, cuts: c.at.slice(), list: list, parts: c.parts, synced: true };
  }

  // ------------------------------------------------------------------ key words, steps

  function markWords(html, keys, t, o) {
    if (!Array.isArray(keys) || !keys.length || typeof html !== "string") return html;
    o = o || {};
    var K = SLK.kit, base = +o.base > 0 ? +o.base : 8, rtl = o.dir === "rtl";
    keys.forEach(function (kw) {
      if (!(t >= kw.at)) return;
      var p = o.light ? 1 : clamp((t - kw.at) * base / SWEEP);
      var want = K.show(kw.word, o.ctx || { digits: "western" });
      if (!want) return;
      var parts = html.split(/(<[^>]*>)/), done = false, inMark = false;
      for (var i = 0; i < parts.length && !done; i++) {
        var s = parts[i];
        if (s.charAt(0) === "<") { if (/^<mark\b/.test(s)) inMark = true; else if (/^<\/mark>/.test(s)) inMark = false; continue; }
        if (inMark) continue;
        var at = -1, from = 0;
        while ((at = s.indexOf(want, from)) >= 0) {
          var before = s.charAt(at - 1), after = s.charAt(at + want.length);
          if ((!before || !/[\p{L}\p{M}\p{Nd}]/u.test(before)) && (!after || !/[\p{L}\p{M}\p{Nd}]/u.test(after))) break;
          from = at + 1;
        }
        if (at < 0) continue;
        var pct = Math.round(p * 100);
        parts[i] = s.slice(0, at) + "<mark class=\"fs-kw\" style=\"background-size:" + pct + "% 42%;background-position:" + (rtl ? "100%" : "0%") + " 88%\">" +
          want + "</mark>" + s.slice(at + want.length);
        done = true;
      }
      html = parts.join("");
    });
    return html;
  }

  // steps: [{at: the slide's own t where step k starts, u: 0..1 of the part where the voice says it}] (increasing)
  function stepWarp(local, steps) {
    var pts = [[0, 0]];
    (Array.isArray(steps) ? steps : []).forEach(function (s) {
      if (!isObj(s) || !(s.u > pts[pts.length - 1][0]) || !(s.at > pts[pts.length - 1][1]) || s.u >= 1 || s.at >= 1) return;
      pts.push([s.u, s.at]);
    });
    pts.push([1, 1]);
    local = clamp(+local || 0);
    for (var i = 1; i < pts.length; i++) {
      if (local <= pts[i][0]) {
        var a = pts[i - 1], b = pts[i];
        return a[1] + (b[1] - a[1]) * (local - a[0]) / Math.max(1e-6, b[0] - a[0]);
      }
    }
    return 1;
  }
  // the steps of an item's slide matched to the narration inside its part (k): [{at, u}]
  function stepsOf(beat, lesson, k, list) {
    var c = cues(beat, lesson), lang = isObj(lesson) && lesson.lang ? lesson.lang : "ar";
    if (!Array.isArray(list) || !list.length || k >= c.n) return [];
    var ws = tokens(beat && beat.text), fw = ws.map(function (w) { return fold(w, lang); });
    var from = c.tok[k], to = k + 1 < c.n ? c.tok[k + 1] : ws.length, a = c.at[k], e = c.end[k], out = [];
    list.forEach(function (s) {
      if (!isObj(s) || typeof s.text !== "string") return;
      var pw = { words: tokens(s.text).map(function (w) { return fold(w, lang); }).filter(function (f) { return content(f, lang); }), cue: [] };
      var j = mention(fw, from, to, pw);
      if (j < 0) return;
      from = j + 1;
      var u = e > a ? clamp((c.say.w[j][0] - EARLY / c.say.base - a) / (e - a)) : 0;
      out.push({ at: +s.at, u: u });
    });
    return out;
  }

  // the caption chunk (SLK.film.captions) holding the word being said at u (0..1 of the narration): the caption
  // follows the voice's own words, not a share of the letters; null without a map
  function captionSay(chunks, map, u) {
    if (!Array.isArray(chunks) || !chunks.length || !isObj(map) || !Array.isArray(map.w) || !map.w.length) return null;
    var k = 0;
    for (var i = 0; i < map.w.length; i++) if (map.w[i][0] <= u) k = i;
    var acc = 0;
    for (var c = 0; c < chunks.length; c++) { acc += tokens(chunks[c]).length; if (k < acc) return chunks[c]; }
    return chunks[chunks.length - 1];
  }

  SLK.film.captionSay = captionSay;
  SLK.film.sayTokens = tokens;
  SLK.film.sayWeight = weight;
  SLK.film.sayBreaks = breaks;
  SLK.film.sayEstimate = estimate;
  SLK.film.sayBeat = sayBeat;
  SLK.film.sayLive = sayLive;
  SLK.film.cues = cues;
  SLK.film.cueSplit = cueSplit;
  SLK.film.recapCues = recapCues;
  SLK.film.markWords = markWords;
  SLK.film.stepWarp = stepWarp;
  SLK.film.stepsOf = stepsOf;
  SLK.film.foldWord = fold;
  SLK.film.SAY = { LEAD: LEAD, EARLY: EARLY, SWEEP: SWEEP, STAGGER: STAGGER };
  SLK.film.kwCss = [
    ".fs-kw{color:inherit;background-color:transparent;background-image:linear-gradient(var(--fs-kw,rgba(255,196,0,.5)),var(--fs-kw,rgba(255,196,0,.5)));background-repeat:no-repeat;border-radius:.12em;padding:0 .06em;-webkit-box-decoration-break:clone;box-decoration-break:clone}"
  ].join("\n");
})(typeof globalThis !== "undefined" ? globalThis : this);
