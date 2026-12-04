/* quran — sample(item, rng) -> variant (contract §4), the verses, and the lesson check of Qur'an text. Pure.
 * The verses come ONLY from the bundled text (data.js: the Tanzil Project's Uthmani text, al-Fatiha and Juz' 'Amma,
 * each verse compared with a second source when it was built: tools/slk_quran.py). An item names the surah and the
 * verses; the variant gets {name, basmala, verses: [{n, text}], words: [[{w, blank?}]]} and is never changed: the
 * text is only cut on spaces (a pause mark ۖ stays a piece of its own) and escaped. The basmala that Tanzil writes at
 * the start of verse 1 (surahs other than 1 and 9) is shown as a heading.
 * task "complete": `blanks` words are hidden, drawn with the rng among the words of 3 letters or more.
 * Problems: a surah that is not bundled, verses out of range, too many verses for the task, a picture on the item.
 *
 * C.skeleton(text) / C.find(text) / C.lint(item): twins of tools/slk_quran.py (fixtures tests/fixtures/quran/): the
 * letters only, the bundled verses a text holds, and the check SLK.kit.check runs on EVERY item of a lesson: Qur'an
 * text typed into another item kind, or taken from a book picture, is refused with the quran item to write instead.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.components = SLK.components || {};
  var C = SLK.components.quran = SLK.components.quran || {};

  C.MAX = { recite: 50, complete: 12, write: 10 };
  C.MIN_LETTERS = 12;
  C.DHIKR = { "1:1": true, "1:2": true }; // the basmala and «الحَمْدُ لِلّٰهِ رَبِّ العالَمينَ», said as a dhikr every day

  // ---- the letters only (twin: slk_quran.skeleton)
  var DAGGER = /[وى][ً-ٟۡ]*ٰ/g;
  var MARKS = /[ؐ-ًؚ-ٰٟۖ-ۭ࣓-ࣿـ‌‍‎‏]/g;
  var ALEFS = /[اٱأإآءٲٳ]/g;
  var NONLETTER = /[^ء-يٱ-ۓ\s]+/g;
  C.skeleton = function (text) {
    var s = String(text === null || text === undefined ? "" : text);
    if (s.normalize) s = s.normalize("NFC");
    s = s.replace(DAGGER, "").replace(MARKS, "").replace(NONLETTER, " ").replace(ALEFS, "");
    s = s.replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/ى/g, "ي").replace(/ة/g, "ه");
    return s.split(/\s+/).filter(function (w) { return w; }).map(function (w) {
      return w.length > 1 && w.charAt(w.length - 1) === "ي" ? w.slice(0, -1) : w;
    }).join("");
  };

  function surahOf(n) { var d = C.data; return d && d.surahs ? d.surahs[String(n)] || null : null; }
  C.bundled = function () { var d = C.data; return d && d.surahs ? Object.keys(d.surahs).map(Number).sort(function (a, b) { return a - b; }) : []; };

  // (heading, verse): the basmala's 4 words at the start of verse 1 of a surah other than 1 and 9 (twin: split_basmala)
  C.splitBasmala = function (surah, n, text) {
    if (surah === 1 || surah === 9 || n !== 1) return ["", text];
    var w = String(text).split(" "), b = surahOf(1);
    if (b && w.length > 4 && C.skeleton(w.slice(0, 4).join(" ")) === C.skeleton(b.verses[0])) return [w.slice(0, 4).join(" "), w.slice(4).join(" ")];
    return ["", text];
  };

  // ---- the bundled verses a text holds, as runs [surah, first, last] (twin: slk_quran.find)
  var windows = null;
  function wins() {
    if (windows) return windows;
    windows = [];
    C.bundled().forEach(function (su) {
      var vs = surahOf(su).verses, sk = vs.map(function (t, i) { return C.skeleton(C.splitBasmala(su, i + 1, t)[1]); });
      for (var i = 0; i < sk.length; i++) {
        if (C.DHIKR[su + ":" + (i + 1)]) continue;
        var acc = "", j = i;
        while (j < sk.length && acc.length < C.MIN_LETTERS) acc += sk[j++];
        if (acc.length >= C.MIN_LETTERS) windows.push([su, i + 1, j, acc]);
      }
    });
    return windows;
  }
  C.find = function (text) {
    var sk = C.skeleton(text);
    if (sk.length < C.MIN_LETTERS) return [];
    var hits = wins().filter(function (w) { return sk.indexOf(w[3]) >= 0; }).map(function (w) { return [w[0], w[1], w[2]]; });
    hits.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1] || a[2] - b[2]; });
    var runs = [];
    hits.forEach(function (h) {
      var r = runs[runs.length - 1];
      if (r && r[0] === h[0] && h[1] <= r[2] + 1) r[2] = Math.max(r[2], h[2]);
      else runs.push(h.slice());
    });
    return runs;
  };

  function texts(v, out, key) {
    if (typeof v === "string") { if (["id", "skill", "type", "image"].indexOf(key) < 0) out.push(v); }
    else if (Array.isArray(v)) v.forEach(function (x) { texts(x, out, ""); });
    else if (v && typeof v === "object") Object.keys(v).forEach(function (k) {
      if (["id", "skill", "type"].indexOf(k) < 0) out.push(k);
      texts(v[k], out, k);
    });
  }
  var PICTURE_WORDS = /(سور[ةه]|سُورَ|آي[ةه]|آيات|آيَة|مُصْحَف|مصحف|sourate|surah|sura\b|verset|verse|qur'?an|coran)/i;

  // the lesson check (SLK.kit.check runs every component's lint on every item): a sentence for a model, or null
  C.lint = function (item) {
    if (!item || typeof item !== "object" || item.type === "quran") return null;
    var m = item.media;
    if (m && typeof m === "object" && typeof m.alt === "string" && (PICTURE_WORDS.test(m.alt) || C.find(m.alt).length)) {
      return "Qur'an text never comes from a book picture: remove this picture and write a quran item instead, " +
        "{\"type\": \"quran\", \"surah\": <number>, \"from\": <first verse>, \"to\": <last verse>}";
    }
    if (item.type === "copy_text" && item.quran === true && !C.find(item.text).length) {
      return "Qur'an text is never typed into a copy_text item: write a quran item instead, {\"type\": \"quran\", " +
        "\"surah\": <number>, \"from\": <first verse>, \"to\": <last verse>, \"task\": \"write\"}";
    }
    var all = [];
    texts(item, all, "");
    var runs = C.find(all.join("\n"));
    if (!runs.length) return null;
    var r = runs[0], name = surahOf(r[0]).name || "";
    return "Qur'an verses (" + name + " " + r[0] + ", " + (r[2] > r[1] ? r[1] + "-" + r[2] : String(r[1])) + ") are typed into this " +
      item.type + " item: the kit never retypes them; write a quran item instead, {\"type\": \"quran\", \"surah\": " + r[0] +
      ", \"from\": " + r[1] + ", \"to\": " + r[2] + "} (\"task\": \"complete\" to complete a verse, \"write\" to copy it); " +
      "the other items name the surah and the verse numbers only";
  };

  // ---- the variant
  function lettersOf(w) { return C.skeleton(w).length; }
  // small linking words are never the word to find (وَلَمْ، فَمَن، لَهُمْ…), nor the name of Allah
  var SMALL = { "ولم": 1, "فلم": 1, "ولن": 1, "ومن": 1, "فمن": 1, "لذن": 1, "لهم": 1, "وهم": 1, "فهم": 1, "ولك": 1, "علي": 1, "عنه": 1, "منه": 1, "فيه": 1, "لله": 1, "ولله": 1, "بلله": 1, "فلله": 1, "تلله": 1 };

  C.sample = function (item, rng) {
    var v = {};
    Object.keys(item).forEach(function (k) { v[k] = item[k]; });
    v.drawn = true;
    var task = C.MAX[v.task] ? v.task : "recite";
    v.task = task;
    var s = surahOf(v.surah);
    var from = typeof v.from === "number" ? v.from : 1;
    v.verses = [];
    v.basmala = "";
    v.name = s ? s.name : "";
    if (!s) {
      v.problem = "surah " + v.surah + " is not in the kit's verified text: only al-Fatiha (1) and Juz' 'Amma (78-114) are bundled";
    } else {
      var to = typeof v.to === "number" ? v.to : s.verses.length;
      v.to = to;
      v.from = from;
      if (from > s.verses.length || to > s.verses.length) v.problem = "surah " + v.surah + " has " + s.verses.length + " verses: from and to must be 1-" + s.verses.length;
      else if (from > to) v.problem = "from (" + from + ") is after to (" + to + ")";
      else if (to - from + 1 > C.MAX[task]) v.problem = "a \"" + task + "\" item takes " + C.MAX[task] + " verses at most: cut it into items (from/to)";
      else {
        for (var n = from; n <= to; n++) {
          var sp = C.splitBasmala(v.surah, n, s.verses[n - 1]);
          if (sp[0]) v.basmala = sp[0];
          v.verses.push({ n: n, text: sp[1] });
        }
      }
    }
    if (!v.problem && v.media) v.problem = "a quran item never shows a book picture: the verses come from the kit's verified text (remove media)";
    // the words, and the hidden ones for "complete"
    v.words = v.verses.map(function (x) { return String(x.text).split(" ").map(function (w) { return { w: w }; }); });
    if (task === "complete" && !v.problem) {
      var cand = [];
      v.words.forEach(function (ws, i) { ws.forEach(function (w, j) { if (lettersOf(w.w) >= 3 && !SMALL[C.skeleton(w.w)]) cand.push([i, j]); }); });
      var want = Math.min(typeof v.blanks === "number" ? v.blanks : 3, cand.length);
      if (!want) v.problem = "these verses have no word to hide: choose more verses";
      var pick = rng && typeof rng.sample === "function" ? rng.sample(cand, want)
        : cand.filter(function (c, k) { return k % Math.max(1, Math.floor(cand.length / want)) === 0; }).slice(0, want);
      pick.forEach(function (c) { v.words[c[0]][c[1]].blank = true; });
    }
    if (rng && rng.seed !== undefined && rng.seed !== null) v.id = item.id + "#" + rng.seed;
    return v;
  };

  C.view = function (v) { return v && v.drawn ? v : C.sample(v || {}, null); };
  C.blanks = function (v) {
    var out = [];
    (v.words || []).forEach(function (ws) { ws.forEach(function (w) { if (w.blank) out.push(w.w); }); });
    return out;
  };
  // a typed word against the hidden one: the same letters (vowel marks, alef and hamza forms, Uthmani spelling ignored)
  C.same = function (typed, word) { var a = C.skeleton(typed); return !!a && a === C.skeleton(word); };

  // ---- shared drawing: the number of a verse (the lesson's digits) and the surah heading
  C.num = function (n, ctx) { return "<span class=\"qr-n\" dir=\"ltr\">" + SLK.kit.esc(SLK.kit.digits(String(n), ctx)) + "</span>"; };
  C.range = function (v, ctx) {
    var tx = C.text(ctx), a = v.from || 1, b = v.to || a;
    return SLK.kit.esc(SLK.kit.digits(b > a ? tx.verses + " " + a + "-" + b : tx.verse + " " + a, ctx));
  };
  C.head = function (v, ctx) {
    return "<div class=\"qr-head\"><b class=\"qr-name\" lang=\"ar\" dir=\"rtl\">" + SLK.kit.esc(v.name) + "</b>" +
      "<span class=\"qr-range\" dir=\"auto\">" + C.range(v, ctx) + "</span></div>";
  };
  // the verses as text (o.blank: "line" draws a hidden word as a dotted gap, "mark" shows it bold; o.trace: grey to
  // write over, each verse followed by a writing line)
  C.verses = function (v, ctx, o) {
    o = o || {};
    var K = SLK.kit;
    var bas = v.basmala ? "<p class=\"qr-bas\">" + K.esc(v.basmala) + "</p>" : "";
    var lines = v.verses.map(function (x, i) {
      var body = (v.words[i] || []).map(function (w) {
        if (w.blank && o.blank === "line") return "<span class=\"qr-gap\" style=\"width:" + Math.min(7, 0.5 * Array.from(C.skeleton(w.w)).length + 1.2).toFixed(1) + "em\"></span>";
        if (w.blank && o.blank === "mark") return "<b class=\"qr-was\">" + K.esc(w.w) + "</b>";
        return K.esc(w.w);
      }).join(" ");
      return "<p class=\"qr-v" + (o.trace ? " qr-trace" : "") + "\"><span class=\"qr-t\">" + body + "</span> " + C.num(x.n, ctx) + "</p>" +
        (o.trace ? "<span class=\"qr-wl\"></span>" : "");
    }).join("");
    return "<div class=\"qr-text\" lang=\"ar\" dir=\"rtl\">" + bas + lines + "</div>";
  };
  C.credit = function (ctx) {
    var s = C.data && C.data.source ? C.data.source : null;
    return s ? "<p class=\"qr-src\" dir=\"ltr\">" + SLK.kit.esc(s.name + " · tanzil.net · " + s.license) + "</p>" : "";
  };

  var TEXT = {
    ar: { verse: "الآيَة", verses: "الآيات", recite: "أَتْلو مِنْ حِفْظي، ثُمَّ أُعْطي الوَرَقَةَ لِلْكَبير.",
      complete: "أُكْمِلُ الآياتِ بِالكَلِماتِ النّاقِصَة.", write: "أَكْتُبُ فَوْقَ الآياتِ الرَّمادِيَّة، ثُمَّ أَنْقُلُها عَلى السَّطْرِ تَحْتَها.",
      reciteKey: "يَتْلو الآياتِ كَما هِيَ، بِحُروفِها وَحَرَكاتِها:", show: "أُظْهِرُ الآياتِ لِلْكَبير", hide: "أُخْفي الآيات",
      finished: "انْتَهَيْتُ", ask: "لِلْكَبير: هَلْ كانَتِ التِّلاوَةُ (أَوِ الكِتابَةُ) صَحيحَة؟", right: "صَحيح ✓", notyet: "لَيْسَ بَعْد",
      give: "أُعْطي الهاتِفَ لِلْكَبير لِيَحْكُم.", notebook: "أَنْقُلُ الآياتِ في كُرّاسي، ثُمَّ أُعْطي الهاتِفَ لِلْكَبير.",
      broken: "⚠ يَحْتاجُ هذا السُّؤالُ إِلى تَصْحيحٍ قَبْلَ اسْتِعْمالِه.", source: "النَّصُّ مِنْ",
      check: "راجَعْتُ:", checks: ["الشَّدَّة ( ّ )", "التَّنْوين", "الهَمْزَة", "المَدّ", "حَرَكَةَ آخِرِ الكَلِمَة"] },
    fr: { verse: "verset", verses: "versets", recite: "Je récite de mémoire, puis je donne la feuille à l’adulte.",
      complete: "Je complète les versets avec les mots qui manquent.", write: "J’écris sur les versets gris, puis je les recopie sur la ligne en dessous.",
      reciteKey: "Il récite les versets tels quels, lettres et voyelles :", show: "J’affiche les versets pour l’adulte", hide: "Je cache les versets",
      finished: "J’ai fini", ask: "Pour l’adulte : la récitation (ou l’écriture) est-elle juste ?", right: "Juste ✓", notyet: "Pas encore",
      give: "Je donne le téléphone à l’adulte.", notebook: "Je recopie les versets dans mon cahier, puis je donne le téléphone à l’adulte.",
      broken: "⚠ Cette question est à corriger avant usage.", source: "Texte :",
      check: "J’ai vérifié :", checks: ["la chadda ( ّ )", "le tanwin", "la hamza", "les voyelles longues", "la voyelle finale"] },
    en: { verse: "verse", verses: "verses", recite: "I recite from memory, then I give the sheet to the adult.",
      complete: "I complete the verses with the missing words.", write: "I write over the grey verses, then I copy them on the line below.",
      reciteKey: "Recites the verses exactly, letters and vowel marks:", show: "I show the verses to the adult", hide: "I hide the verses",
      finished: "I've finished", ask: "For the adult: was the recitation (or the writing) right?", right: "Right ✓", notyet: "Not yet",
      give: "I give the phone to the adult.", notebook: "I copy the verses in my notebook, then I give the phone to the adult.",
      broken: "⚠ This question needs fixing before use.", source: "Text:",
      check: "I checked:", checks: ["the shadda ( ّ )", "the tanwin", "the hamza", "the long vowels", "the last vowel"] }
  };
  C.text = function (ctx) {
    var l = String((ctx && ctx.lang) || "ar").slice(0, 2).toLowerCase();
    return TEXT[l] || TEXT.en;
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
