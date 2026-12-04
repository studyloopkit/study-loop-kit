/* Study Loop Kit — recorded read-aloud clips (plan §7.2, §15.1 F1–F3; contract §2 core). Pure: no DOM, no storage,
 * no clock; the network and the clip store are passed in (the page gives fetch and SLK.assets, tests give mocks).
 * Mirrored in tools/slk_voice.py; both run tests/fixtures/voice/*.json and tests/test_voice.py compares them.
 *
 * What is read aloud (one notion for the device voice and the clips):
 *   SLK.voice.lines(variant, all?) -> [text]   the item's texts as the child sees them, in order: the question or
 *        instruction, then options, cards, statements, steps… (never an answer: a cloze gap is read as "…").
 *        all = true gives every text the item can ever show (all options, all cards): the clips to make.
 *   SLK.voice.speechText(variant, lang) -> the text the device voice reads (lines, spoken, one per line)
 *   SLK.voice.lessonLines(lesson) -> [{item, text, spoken, lang}]   every line of a lesson, once (by spoken text)
 * Numbers are said, never shown, as words (the text on screen never changes):
 *   SLK.voice.words(n, lang, {ordinal, feminine, year}) -> words | null    0 … 999 999 999 (ar, fr, en); else null
 *   SLK.voice.spoken(text, lang) -> text with every number written as words (ar: full vowel marks)
 *     ar: nominative, genitive after a preposition or a noun in idafa (في 1954 -> في أَلْفٍ وَتِسْعِمِائَةٍ…), 3–10
 *         before a counted noun in the construct, feminine for -ات plurals (بين 6 أشهر و3 سنوات -> بَيْنَ سِتَّةِ أَشْهُرٍ
 *         وَثَلَاثِ سَنَوات); "الـ70" is an ordinal (السَّبْعونَ); a day before a month is an ordinal ("1 نوفمبر" ->
 *         أَوَّلُ نوفمبر, "5 جويلية" -> الخَامِسُ مِنْ جويلية); "1954م" adds لِلْمِيلادِ, "3م" is metres; 3,5 -> فاصِلَة
 *     fr: 1er, 1re, 2e, 2ème are ordinals; 3,5 -> virgule.   en: 1st, 2nd, 21st…; 1,000 groups; 3.5 -> point;
 *     fr, ar, en: a space before exactly three digits groups thousands (4 560, 200 000); a list is written with
 *         commas; -5 minus; 1/2 a half; 8-9 and 1954-1962 a range; en: a 4-digit year 1100–2099 (no comma) is read
 *         as a year: nineteen fifty-four
 *     a number with a leading zero or over 999 999 999 is read digit by digit
 * Clips:
 *   SLK.voice.clipKey(spoken, voice, lang) -> "v" + 16 hex   the clip's name (assets/audio/<key>.wav in a lesson file)
 *   SLK.voice.hash16(bytesOrText) -> 16 hex                   two FNV-1a 32 over the UTF-8 bytes
 *   SLK.voice.prompt(texts, lang) -> "## Director's notes …\n\n## Transcript:\n…"   (systemInstruction is not
 *        supported by the speech models, and a plain "Read this as…" prompt once had the notes read aloud)
 *   SLK.voice.request(texts, voice, lang, style?) -> the generateContent body; SLK.voice.url(model)
 *        style: a film host's own voice direction (avatar.json persona.voice.style): one short line of plain
 *        English, kept in the notes ("Character: …"), never in the transcript; SLK.voice.cleanStyle drops anything
 *        that is not such a line (a line break, a heading, a colon, digits, quotes, another script)
 *   SLK.voice.audioOf(json) -> {ok, bytes (a WAV), mime} | {ok: false, code: "no_audio"}
 *   SLK.voice.toWav(bytes, mime) -> a WAV: gemini-3.8-flash-tts sends a finished WAV (RIFF), older models raw PCM
 *        (audio/L16;rate=24000) which gets a 44-byte header; never wrapped twice
 *   SLK.voice.readWav(bytes) -> {ok, rate, channels, bits, samples: Int16Array (first channel), duration}
 *   SLK.voice.wav(samples, rate) -> bytes
 *   SLK.voice.split(wavBytes, n) -> {ok, pieces: [wav], cuts: [[from, to] samples], found, reason?}
 *        n lines read in one request, cut at the n-1 clearest pauses found by energy on the PCM (20 ms frames,
 *        silent below 4 % of the loudest frame). Refused ("count") when fewer than n-1 pauses of 0.24 s exist or the
 *        shortest chosen pause is under 0.4 s, and ("unclear") when it is not clearly longer (×1.3) than the next one
 *   SLK.voice.batches(lines, {batch, chars}) -> [[line…]]   same language, at most `batch` lines and `chars` letters
 *   SLK.voice.errorKind(status, text) -> key | daily | minute | busy | model | offline | region | other (a 429 is
 *        "daily" only when its text names the day; region: the service refuses the country, FAILED_PRECONDITION)
 *   SLK.voice.retryDelay(text) -> seconds | null
 *   SLK.voice.makeClips(o) -> Promise<{total, done, made, requests, stop, exhausted, failed, splits}>
 *        the queue: o = {lines: [{spoken, lang}], voice, key, models?, exhausted?, have(key) -> Promise<bool>,
 *        save(key, wav, meta) -> Promise<{ok, code?}>, fetch, sleep(ms) -> Promise, gapMs (21000), batch (5),
 *        chars (500), maxRequests, busyWaits ([30000, 90000]), stopped() -> bool, onProgress(res), onRequest(info)}
 *        Sequential. Lines whose clip exists are never asked again (checked again before each request). A batch whose
 *        audio does not split into one piece per line is asked again one line per request. A daily-quota 429 moves
 *        to the next model of the chain (quota is per model) and that model is never asked again that day; when every
 *        model is out: stop "daily". 503/500: wait and retry twice, then stop "busy". Per-minute 429: wait the
 *        given delay and retry. Wrong key: stop "key". No connection: stop "offline". A full store: stop "quota".
 *        The key goes in the x-goog-api-key header only: never in a URL, a result, a message or a log.
 *   SLK.voice.withClips(lesson, clips) -> a copy of the lesson whose "assets" name each clip:
 *        "assets/audio/<key>.wav": {"kind": "voice", "text", "voice", "lang"}   (the mapping the app reads back)
 *   SLK.voice.withoutAudio(lesson) -> a copy without sound entries in "assets" (links and light files)
 *   SLK.voice.clipsOf(lesson) -> [{path, key, text, voice, lang}]   the clips a lesson file names (key checked; only
 *        for a line of this lesson, in its language, with a voice name)
 *   SLK.voice.pacificDay(ms) -> day number at Google's quota reset (midnight Pacific, with daylight saving time)
 *   SLK.voice.playable(wavBytes) -> bool   a WAV of at least 0.2 s with sound in it
 * MODELS: the chain gemini-3.8-flash-tts -> gemini-3.1-flash-tts-preview -> gemini-2.5-flash-preview-tts.
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};

  var BASE = "https://generativelanguage.googleapis.com/v1beta/";
  var MODELS = ["gemini-3.8-flash-tts", "gemini-3.1-flash-tts-preview", "gemini-2.5-flash-preview-tts"];
  var DEFAULT_VOICE = "Sulafat";
  // calm voices offered in Settings (Google's own one-word characters)
  var VOICES = ["Sulafat", "Kore", "Achernar", "Vindemiatrix", "Leda", "Charon", "Iapetus"];
  var GAP = "…";
  var SPLIT = { frameMs: 20, silentPermille: 40, minGap: 12, lineGap: 20, ratio10: 13, pad: 5 };

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function str(s) { return typeof s === "string" ? s.replace(/\s+/g, " ").trim() : ""; }

  // ------------------------------------------------------------------ hashing (UTF-8 bytes, FNV-1a 32 twice)

  function utf8(s) {
    s = String(s);
    var out = [], i = 0;
    for (; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length) {
        var d = s.charCodeAt(i + 1);
        if (d >= 0xDC00 && d <= 0xDFFF) { c = 0x10000 + ((c - 0xD800) << 10) + (d - 0xDC00); i++; }
      }
      if (c >= 0xD800 && c <= 0xDFFF) c = 0xFFFD;
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xC0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xF0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }

  function hex8(h) { var s = (h >>> 0).toString(16); while (s.length < 8) s = "0" + s; return s; }
  function hash16(input) {
    var b = typeof input === "string" ? utf8(input) : input;
    var h1 = 2166136261, h2 = 2166136261 ^ 0x5bd1e995, i, n = b.length;
    for (i = 0; i < n; i++) { h1 ^= b[i]; h1 = Math.imul(h1, 16777619); }
    h2 ^= 35; h2 = Math.imul(h2, 16777619); // "#" first, so the two halves differ
    for (i = 0; i < n; i++) { h2 ^= b[i]; h2 = Math.imul(h2, 16777619); }
    return hex8(h1) + hex8(h2);
  }

  function clipKey(spoken, voice, lang) {
    return "v" + hash16(String(lang || "") + "\n" + String(voice || "") + "\n" + String(spoken || ""));
  }

  // ------------------------------------------------------------------ number words: Arabic (full vowel marks)

  var AR = {
    unit: ["صِفْرٌ", "وَاحِدٌ", "اِثْنَانِ", "ثَلَاثَةٌ", "أَرْبَعَةٌ", "خَمْسَةٌ", "سِتَّةٌ", "سَبْعَةٌ", "ثَمَانِيَةٌ", "تِسْعَةٌ", "عَشَرَةٌ"],
    construct: ["", "", "", "ثَلَاثَةُ", "أَرْبَعَةُ", "خَمْسَةُ", "سِتَّةُ", "سَبْعَةُ", "ثَمَانِيَةُ", "تِسْعَةُ", "عَشَرَةُ"],
    teen: ["", "أَحَدَ عَشَرَ", "اِثْنَا عَشَرَ", "ثَلَاثَةَ عَشَرَ", "أَرْبَعَةَ عَشَرَ", "خَمْسَةَ عَشَرَ", "سِتَّةَ عَشَرَ",
      "سَبْعَةَ عَشَرَ", "ثَمَانِيَةَ عَشَرَ", "تِسْعَةَ عَشَرَ"],
    ten: ["", "", "عِشْرُونَ", "ثَلَاثُونَ", "أَرْبَعُونَ", "خَمْسُونَ", "سِتُّونَ", "سَبْعُونَ", "ثَمَانُونَ", "تِسْعُونَ"],
    hundred: ["", "مِائَةٌ", "مِائَتَانِ", "ثَلَاثُمِائَةٍ", "أَرْبَعُمِائَةٍ", "خَمْسُمِائَةٍ", "سِتُّمِائَةٍ", "سَبْعُمِائَةٍ",
      "ثَمَانِمِائَةٍ", "تِسْعُمِائَةٍ"],
    hundredOf: ["", "مِائَةُ", "مِائَتَا", "ثَلَاثُمِائَةِ", "أَرْبَعُمِائَةِ", "خَمْسُمِائَةِ", "سِتُّمِائَةِ", "سَبْعُمِائَةِ",
      "ثَمَانِمِائَةِ", "تِسْعُمِائَةِ"],
    ord: ["", "الأَوَّلُ", "الثَّانِي", "الثَّالِثُ", "الرَّابِعُ", "الخَامِسُ", "السَّادِسُ", "السَّابِعُ", "الثَّامِنُ", "التَّاسِعُ", "العَاشِرُ"],
    ordUnit: ["", "الحَادِي", "الثَّانِي", "الثَّالِثُ", "الرَّابِعُ", "الخَامِسُ", "السَّادِسُ", "السَّابِعُ", "الثَّامِنُ", "التَّاسِعُ"],
    ordTeen: ["", "الحَادِيَ عَشَرَ", "الثَّانِيَ عَشَرَ", "الثَّالِثَ عَشَرَ", "الرَّابِعَ عَشَرَ", "الخَامِسَ عَشَرَ", "السَّادِسَ عَشَرَ",
      "السَّابِعَ عَشَرَ", "الثَّامِنَ عَشَرَ", "التَّاسِعَ عَشَرَ"],
    ordTen: ["", "", "العِشْرُونَ", "الثَّلَاثُونَ", "الأَرْبَعُونَ", "الخَمْسُونَ", "السِّتُّونَ", "السَّبْعُونَ", "الثَّمَانُونَ", "التِّسْعُونَ"],
    ordHundred: ["", "المِائَةُ", "المِائَتَانِ", "الثَّلَاثُمِائَةِ", "الأَرْبَعُمِائَةِ", "الخَمْسُمِائَةِ", "السِّتُّمِائَةِ", "السَّبْعُمِائَةِ",
      "الثَّمَانِمِائَةِ", "التِّسْعُمِائَةِ"],
    first: "أَوَّلُ", point: "فَاصِلَةٌ", ad: "لِلْمِيلَادِ", ah: "لِلْهِجْرَةِ"
  };

  // "وَ" before the next word; a word that starts with hamzat al-wasl (اِ) loses its vowel: وَاثْنَانِ
  function wa(w) { return "وَ" + (w.charAt(0) === "ا" && w.charAt(1) === "ِ" ? "ا" + w.slice(2) : w); }
  function arJoin(parts) { return parts.map(function (p, i) { return i ? wa(p) : p; }).join(" "); }

  function arBelow100(n) {
    if (n <= 10) return AR.unit[n];
    if (n < 20) return AR.teen[n - 10];
    var u = n % 10, t = Math.floor(n / 10);
    return u ? arJoin([AR.unit[u], AR.ten[t]]) : AR.ten[t];
  }

  function arBelow1000(n) {
    var h = Math.floor(n / 100), r = n % 100, parts = [];
    if (h) parts.push(AR.hundred[h]);
    if (r) parts.push(arBelow100(r));
    return arJoin(parts);
  }

  // k thousands (or millions): one, two, 3–10 (plural, genitive), 11–99 (singular, accusative), hundreds…
  function arScale(k, W) {
    if (k === 1) return [W.one];
    if (k === 2) return [W.two];
    if (k <= 10) return [AR.construct[k] + " " + W.plural];
    if (k < 100) return [arBelow100(k) + " " + W.acc];
    var h = Math.floor(k / 100), r = k % 100;
    if (!r) return [AR.hundredOf[h] + " " + W.gen];
    if (r === 1) return [AR.hundredOf[h] + " " + W.gen, W.one];
    if (r === 2) return [AR.hundredOf[h] + " " + W.gen, W.two];
    if (r <= 10) return [AR.hundred[h], AR.construct[r] + " " + W.plural];
    return [AR.hundred[h], arBelow100(r) + " " + W.acc];
  }
  var AR_K = { one: "أَلْفٌ", two: "أَلْفَانِ", plural: "آلَافٍ", acc: "أَلْفًا", gen: "أَلْفٍ" };
  var AR_M = { one: "مِلْيُونٌ", two: "مِلْيُونَانِ", plural: "مَلَايِينَ", acc: "مِلْيُونًا", gen: "مِلْيُونٍ" };

  function arCardinal(n) {
    if (n === 0) return AR.unit[0];
    var m = Math.floor(n / 1000000), k = Math.floor(n / 1000) % 1000, r = n % 1000, parts = [];
    if (m) parts = parts.concat(arScale(m, AR_M));
    if (k) parts = parts.concat(arScale(k, AR_K));
    if (r) parts.push(arBelow1000(r));
    return arJoin(parts);
  }

  function arOrdinal(n) {
    if (n < 1 || n > 999) return null;
    var h = Math.floor(n / 100), r = n % 100, parts = [], rest = null;
    if (r) {
      if (r <= 10) rest = AR.ord[r];
      else if (r < 20) rest = AR.ordTeen[r - 10];
      else {
        var u = r % 10, t = Math.floor(r / 10);
        rest = u ? AR.ordUnit[u] + " " + wa(AR.ordTen[t]) : AR.ordTen[t];
      }
    }
    if (h) parts.push(AR.ordHundred[h]);
    if (rest) parts.push(rest);
    return arJoin(parts);
  }

  // ------------------------------------------------------------------ French

  var FR = {
    unit: ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize",
      "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"],
    ten: ["", "", "vingt", "trente", "quarante", "cinquante", "soixante"]
  };

  function frBelow100(n) {
    if (n < 20) return FR.unit[n];
    var t = Math.floor(n / 10), u = n % 10;
    if (t === 7 || t === 9) {
      var base = t === 7 ? "soixante" : "quatre-vingt", r = n - (t === 7 ? 60 : 80);
      if (t === 7 && r === 11) return "soixante et onze";
      return base + "-" + FR.unit[r];
    }
    if (t === 8) return u ? "quatre-vingt-" + FR.unit[u] : "quatre-vingts";
    if (!u) return FR.ten[t];
    if (u === 1) return FR.ten[t] + " et un";
    return FR.ten[t] + "-" + FR.unit[u];
  }

  // plural "s" of cents / quatre-vingts only at the very end of the number (deux cents, deux cent mille)
  function frBelow1000(n, last) {
    var h = Math.floor(n / 100), r = n % 100, out = [];
    if (h) out.push(h === 1 ? "cent" : FR.unit[h] + (r === 0 && last ? " cents" : " cent"));
    if (r) {
      var w = frBelow100(r);
      if (!last && w === "quatre-vingts") w = "quatre-vingt";
      out.push(w);
    }
    return out.join(" ");
  }

  function frCardinal(n) {
    if (n === 0) return FR.unit[0];
    var m = Math.floor(n / 1000000), k = Math.floor(n / 1000) % 1000, r = n % 1000, out = [];
    if (m) out.push(frBelow1000(m, true) + (m === 1 ? " million" : " millions"));
    if (k) out.push(k === 1 ? "mille" : frBelow1000(k, false) + " mille");
    if (r) out.push(frBelow1000(r, true));
    return out.join(" ");
  }

  function frOrdinal(n, feminine) {
    if (n === 1) return feminine ? "première" : "premier";
    var w = frCardinal(n);
    if (/(vingts|cents)$/.test(w)) w = w.slice(0, -1);
    if (/cinq$/.test(w)) return w + "uième";
    if (/neuf$/.test(w)) return w.slice(0, -1) + "vième";
    if (/e$/.test(w)) w = w.slice(0, -1);
    return w + "ième";
  }

  // ------------------------------------------------------------------ English (British "and", as Kid's Box reads)

  var EN = {
    unit: ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
      "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"],
    ten: ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]
  };

  function enBelow100(n) {
    if (n < 20) return EN.unit[n];
    var u = n % 10;
    return EN.ten[Math.floor(n / 10)] + (u ? "-" + EN.unit[u] : "");
  }

  function enBelow1000(n) {
    var h = Math.floor(n / 100), r = n % 100;
    if (!h) return enBelow100(r);
    return EN.unit[h] + " hundred" + (r ? " and " + enBelow100(r) : "");
  }

  function enCardinal(n) {
    var m = Math.floor(n / 1000000), k = Math.floor(n / 1000) % 1000, r = n % 1000, out = [];
    if (!m && !k) return enBelow1000(r);
    if (m) out.push(enBelow1000(m) + " million");
    if (k) out.push(enBelow1000(k) + " thousand");
    if (r) out.push((r < 100 ? "and " : "") + enBelow1000(r));
    return out.join(" ");
  }

  function enYear(n) {
    if (n < 1100 || n > 2099 || n % 1000 === 0) return null;
    if (n >= 2000 && n < 2010) return enCardinal(n);
    var a = Math.floor(n / 100), b = n % 100;
    if (!b) return enBelow100(a) + " hundred";
    return enBelow100(a) + " " + (b < 10 ? "oh " + EN.unit[b] : enBelow100(b));
  }

  var EN_ORD = { one: "first", two: "second", three: "third", five: "fifth", eight: "eighth", nine: "ninth", twelve: "twelfth" };
  function enOrdinal(n) {
    var w = enCardinal(n), m = /([a-z]+)$/.exec(w), last = m[1], head = w.slice(0, w.length - last.length);
    if (EN_ORD[last]) return head + EN_ORD[last];
    if (/y$/.test(last)) return head + last.slice(0, -1) + "ieth";
    return head + last + "th";
  }

  // ------------------------------------------------------------------ words(n, lang, opts)

  var MAX = 999999999;
  function lang2(lang) { return String(lang || "").slice(0, 2).toLowerCase(); }

  function words(n, lang, opts) {
    opts = opts || {};
    var L = lang2(lang);
    if (typeof n !== "number" || !isFinite(n) || n < 0 || n > MAX || Math.floor(n) !== n) return null;
    if (L === "ar") return opts.ordinal ? arOrdinal(n) : arCardinal(n);
    if (L === "fr") return opts.ordinal ? (n >= 1 ? frOrdinal(n, !!opts.feminine) : null) : frCardinal(n);
    if (L === "en") {
      if (opts.ordinal) return n >= 1 ? enOrdinal(n) : null;
      if (opts.year) { var y = enYear(n); if (y) return y; }
      return enCardinal(n);
    }
    return null;
  }

  function digitWords(s, L) {
    var out = [];
    for (var i = 0; i < s.length; i++) out.push(words(+s.charAt(i), L));
    return out.join(" ");
  }

  // ------------------------------------------------------------------ spoken(text, lang)

  var AR_LETTER = /[ء-يٱ-ۓ]/;
  var LATIN_LETTER = /[A-Za-zÀ-ɏ]/;
  var MARKS = /[ً-ٰٟـ]/g;
  var MONTHS = ["جانفي", "فيفري", "مارس", "أفريل", "افريل", "ماي", "جوان", "جويلية", "أوت", "اوت", "سبتمبر", "أكتوبر", "اكتوبر",
    "نوفمبر", "ديسمبر", "يناير", "فبراير", "أبريل", "ابريل", "مايو", "يونيو", "يوليو", "أغسطس", "اغسطس"];

  function isDigit(c) { return c >= "0" && c <= "9"; }
  function letterOf(L) { return L === "ar" ? AR_LETTER : LATIN_LETTER; }

  function toWestern(s) {
    return s.replace(/[٠-٩]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); })
      .replace(/[۰-۹]/g, function (c) { return String(c.charCodeAt(0) - 0x06f0); });
  }

  function nextWord(s, i) {
    while (i < s.length && s.charAt(i) === " ") i++;
    var j = i;
    while (j < s.length && s.charAt(j) !== " " && !/[.,،؛:!?؟()«»"]/.test(s.charAt(j))) j++;
    return s.slice(i, j);
  }

  // ---- Arabic grammar around a number (speech only): case after a preposition or a noun in idafa, a counted noun
  // after 3–10 (construct, gender by polarity), a day before a month (ordinal), م after a number (era or metres).
  var AR_GEN_WORDS = ["في", "من", "الى", "إلى", "على", "عن", "حتى", "منذ", "مذ", "بين", "سنة", "سنه", "عام", "نحو",
    "حوالي", "حوالى", "قبل", "بعد", "خلال", "مع", "عند", "لمدة", "مدة", "طوال", "يوم", "ليلة", "صباح", "مساء", "تاريخ",
    "بتاريخ", "سالب"];
  var AR_NOT_NOUN = ["في", "من", "الى", "إلى", "على", "عن", "او", "أو", "ثم", "هو", "هي", "هم", "و", "ف", "مع", "حتى",
    "قد", "لا", "ما", "ان", "أن", "إن", "كان", "كانت", "م", "هـ", "ه"];
  // feminine counted nouns: plurals in -ات (except the masculine ones below) and a few broken plurals
  var AR_FEM = ["سنين", "دقائق", "جمل", "اوراق", "أوراق", "قصص", "حصص", "فواكه", "نساء", "ليال", "ليالي", "مدن"];
  var AR_MASC_AT = ["حيوانات", "نباتات", "امتحانات", "اختبارات", "اجتماعات", "مطارات", "قطارات", "مشروبات", "مستشفيات",
    "ملفات", "سجلات", "حمامات", "مكونات", "أصوات", "اصوات", "أوقات", "اوقات", "أبيات", "ابيات", "أموات", "اموات",
    "بيانات", "تمرينات", "مخلوقات"];
  var AR_FEM_CONSTRUCT = ["", "", "", "ثَلَاثُ", "أَرْبَعُ", "خَمْسُ", "سِتُّ", "سَبْعُ", "ثَمَانِي", "تِسْعُ", "عَشْرُ"];
  var AR_METRE = { one: "مِتْرٌ وَاحِدٌ", two: "مِتْرَانِ", plural: "أَمْتَارٍ", acc: "مِتْرًا", gen: "مِتْرٍ" };
  var AR_MINUS = "سَالِبُ";

  function arPlain(w) { return String(w || "").replace(MARKS, ""); }

  // the genitive of a nominative number phrase, word by word (اِثْنَانِ → اِثْنَيْنِ, عِشْرُونَ → عِشْرِينَ, ٌ → ٍ, ُ → ِ)
  function arGen(phrase) {
    return phrase.split(" ").map(function (w) {
      return w.replace(/ثْنَا$/, "ثْنَيْ").replace(/تَا$/, "تَيْ").replace(/انِ$/, "يْنِ")
        .replace(/ُ(ّ?)ونَ$/, "ِ$1ينَ").replace(/ُ(ّ?)مِائَ/, "ِ$1مِائَ")
        .replace(/ٌ(ّ?)$/, "ٍ$1").replace(/ُ(ّ?)$/, "ِ$1");
    }).join(" ");
  }
  function arCased(phrase, c) { return c === "gen" ? arGen(phrase) : phrase; }

  // the word written just before the number at `from` (marks removed) and whether it is glued to it (عام1830, وَ3)
  function arPrev(s, from) {
    var glued = from > 0 && s.charAt(from - 1) !== " ";
    var head = s.slice(0, from).replace(/\s+$/, ""), m = /[^\s]*$/.exec(head);
    return { word: arPlain(m ? m[0] : "").replace(/^[«("(]+/, ""), glued: glued };
  }

  function arCaseOf(prev, last) {
    var w = prev.word;
    if (w === "و" || w === "ف") return last || "nom"; // a number joined by "and" takes the case of the one before
    if (prev.glued && /^[وف]?(ب|ل|ك|لل)$/.test(w)) return "gen";
    var bare = w.length > 2 ? w.replace(/^[وف]/, "") : w;
    if (AR_GEN_WORDS.indexOf(w) >= 0 || AR_GEN_WORDS.indexOf(bare) >= 0) return "gen";
    if (MONTHS.indexOf(w) >= 0) return "gen"; // a year after a month: نوفمبر 1954
    return "nom";
  }

  function arCounted(next) {
    var w = arPlain(next);
    if (!w || !AR_LETTER.test(w.charAt(0)) || AR_NOT_NOUN.indexOf(w) >= 0 || /^(ال|وال|فال)/.test(w) || MONTHS.indexOf(w) >= 0) return null;
    if (AR_FEM.indexOf(w) >= 0 || (/ات$/.test(w) && AR_MASC_AT.indexOf(w) < 0)) return "f";
    return "m";
  }

  // F1/2 etc.: the simple fractions children read
  var FRACTIONS = {
    ar: { "1/2": "نِصْفٌ", "1/3": "ثُلُثٌ", "1/4": "رُبُعٌ", over: "عَلَى" },
    fr: { "1/2": "un demi", "1/3": "un tiers", "1/4": "un quart", over: "sur" },
    en: { "1/2": "one half", "1/3": "one third", "1/4": "one quarter", over: "over" }
  };

  // One number at s[i] (a digit). Returns {from, to, say, gcase}: the text from..to is replaced by say.
  function readNumber(s, i, L, last) {
    var from = i, j = i;
    var fr0 = /^([0-9]{1,2})\/([0-9]{1,2})(?![0-9\/])/.exec(s.slice(i));
    if (fr0 && (i === 0 || !/[0-9\/]/.test(s.charAt(i - 1)))) {
      var F = FRACTIONS[L], key = +fr0[1] + "/" + +fr0[2];
      var below = words(+fr0[2], L);
      return { from: from, to: i + fr0[0].length, say: F[key] || words(+fr0[1], L) + " " + F.over + " " + (L === "ar" ? arGen(below) : below) };
    }
    while (j < s.length && isDigit(s.charAt(j))) j++;
    var digits = s.slice(i, j), frac = null, to = j, ordinal = false, feminine = false, year = false, after = "", metre = false;
    // thousands groups: en 1,000 · 12,500; fr, ar and en 4 560 · 200 000 (a space, every space already made plain,
    // before exactly three digits): numbers in a list are written with commas or words between them
    var gseps = L === "en" ? ", " : L === "fr" || L === "ar" ? " " : "";
    if (gseps && digits.length <= 3) {
      var k = j, grouped = digits, gsep = s.charAt(j);
      while (k < s.length && gsep && gseps.indexOf(gsep) >= 0 && s.charAt(k) === gsep && /^[0-9]{3}(?![0-9])/.test(s.slice(k + 1, k + 5))) {
        grouped += s.slice(k + 1, k + 4); k += 4;
      }
      if (k !== j) { digits = grouped; to = j = k; }
      else year = L === "en";
    } else if (L === "en") year = true;
    // decimals: ar , . ٫ · fr , · en .
    var sep = s.charAt(j), seps = L === "ar" ? ",.٫" : L === "fr" ? "," : L === "en" ? "." : "";
    if (sep && seps.indexOf(sep) >= 0 && isDigit(s.charAt(j + 1))) {
      var k2 = j + 1;
      while (k2 < s.length && isDigit(s.charAt(k2))) k2++;
      frac = s.slice(j + 1, k2);
      to = k2;
    }
    var rest = s.slice(to), prev = L === "ar" ? arPrev(s, from) : null;
    var n = digits.length > 9 || (digits.length > 1 && digits.charAt(0) === "0") ? null : +digits;
    if (frac === null) {
      if (L === "fr") {
        var m = /^(ère|ere|re|er|ème|eme|è|e)(?![A-Za-zÀ-ɏ])/.exec(rest);
        if (m) { ordinal = true; feminine = /^(ère|ere|re)$/.test(m[1]); to += m[1].length; }
      } else if (L === "en") {
        var m2 = /^(st|nd|rd|th)(?![A-Za-z])/i.exec(rest);
        if (m2) { ordinal = true; to += m2[1].length; }
      } else if (L === "ar") {
        var pre = s.slice(Math.max(0, from - 4), from), mm = /الـ ?$/.exec(pre);
        if (mm) { ordinal = true; from -= mm[0].length; }
      }
    }
    if (L === "ar") {
      // م after a number: the era for a year (four digits, or after سنة / عام), else metres; هـ: the Hijri era
      var m3 = /^ ?(م|هـ)(?![ء-ي])/.exec(rest);
      if (m3 && !ordinal) {
        var yearish = n !== null && frac === null && (n >= 1000 || ["سنة", "سنه", "عام"].indexOf(prev.word.replace(/^[وف](?=..)/, "")) >= 0);
        if (m3[1] === "هـ" || yearish) after = m3[1] === "م" ? AR.ad : AR.ah;
        else metre = true;
        to += m3[0].length;
      }
    }
    var say, gcase = null;
    if (n === null) say = digitWords(digits, L);
    else if (ordinal && L === "ar" && !arOrdinal(n)) {
      var ws = arCardinal(n).split(" "); // الـ1000: الأَلْفُ
      ws[0] = "ال" + ws[0].replace(/ٌ$/, "ُ").replace(/ٍ$/, "ِ");
      say = ws.join(" ");
    } else if (ordinal) say = words(n, L, { ordinal: true, feminine: feminine }) || words(n, L);
    else if (L === "ar") {
      gcase = arCaseOf(prev, last);
      var next = nextWord(s, to);
      if (frac === null && !metre && !after && n >= 1 && n <= 31 && MONTHS.indexOf(arPlain(next)) >= 0) {
        // a day before a month: أَوَّلُ نوفمبر, الخامِسُ مِنْ جويلية (the day is meant, an ordinal)
        say = n === 1 ? arCased(AR.first, gcase) : arCased(arOrdinal(n), gcase) + " مِنْ";
      } else if (metre) {
        say = frac !== null ? arCardinal(n) : n >= 1 && n <= 999 ? arJoin(arScale(n, AR_METRE)) : arCardinal(n) + " مِنَ الأَمْتَارِ";
        say = arCased(say, gcase);
      } else {
        var counted = frac === null && n >= 3 && n <= 10 && s.charAt(to) === " " ? arCounted(next) : null;
        say = arCased(counted === "f" ? AR_FEM_CONSTRUCT[n] : counted === "m" ? AR.construct[n] : arCardinal(n), gcase);
      }
    } else say = words(n, L, { year: year && frac === null && digits.length === 4 });
    if (frac !== null) {
      var fw = frac.length > 1 && frac.charAt(0) === "0" || frac.length > 9 ? digitWords(frac, L) : words(+frac, L);
      say += " " + (L === "ar" ? AR.point : L === "fr" ? "virgule" : "point") + " " + fw;
      if (metre) say += " مِتْرٍ";
    }
    if (after) say += " " + after;
    return { from: from, to: to, say: say, gcase: gcase };
  }

  var MINUS = { ar: AR_MINUS, fr: "moins", en: "minus" };
  var RANGE = { ar: "إِلَى", fr: "à", en: "to" };

  // dates and ranges written with "-" and no spaces (2026-11-01, 1954-1962, 8-9) and a minus sign (-5) are said in
  // words; "5 - 3" (with spaces) is left as written
  function dashes(s, L) {
    return s.replace(/(^|[^0-9])([0-9]{4})-([0-9]{1,2})-([0-9]{1,2})(?![0-9])/g, function (all, a, y, m, d) {
      return a + y + " " + (+m) + " " + (+d);
    }).replace(/(^|[^0-9-])([0-9]{1,4})-([0-9]{1,4})(?![0-9-])/g, function (all, a, x, y) {
      return a + x + " " + RANGE[L] + " " + y;
    }).replace(/(^|[\s(«])-(?=[0-9])/g, function (all, a) { return a + MINUS[L] + " "; });
  }

  function spoken(text, lang) {
    var L = lang2(lang);
    var s = toWestern(String(text === undefined || text === null ? "" : text))
      .replace(/[‎‏‪-‮⁦-⁩]/g, "").replace(/\s+/g, " ").trim();
    if (L !== "ar" && L !== "fr" && L !== "en") return s;
    s = dashes(s, L);
    var out = "", i = 0, letter = letterOf(L), last = null;
    while (i < s.length) {
      var c = s.charAt(i);
      if (!isDigit(c)) { out += c; i++; continue; }
      var r = readNumber(s, i, L, last);
      if (r.gcase) last = r.gcase;
      out = out.slice(0, out.length - (i - r.from));
      if (out && letter.test(out.charAt(out.length - 1))) out += " ";
      out += r.say;
      if (r.to < s.length && (letter.test(s.charAt(r.to)) || isDigit(s.charAt(r.to)))) out += " ";
      i = r.to;
    }
    return out.replace(/\s+/g, " ").trim();
  }

  // ------------------------------------------------------------------ what is read aloud

  function blanksOf(text) {
    if (SLK.compare && typeof SLK.compare.blanks === "function") return SLK.compare.blanks(text);
    var parts = [], re = /\{([^{}]*)\}/g, last = 0, m;
    while ((m = re.exec(text))) {
      var alts = m[1].split("|").map(function (a) { return a.replace(/\s+/g, " ").trim(); }).filter(Boolean);
      if (!alts.length) continue;
      if (m.index > last) parts.push({ text: text.slice(last, m.index) });
      parts.push({ blank: alts });
      last = re.lastIndex;
    }
    if (last < text.length) parts.push({ text: text.slice(last) });
    return parts;
  }

  function clozeText(parts, all) {
    var s = "";
    parts.forEach(function (p) {
      if (p && Object.prototype.hasOwnProperty.call(p, "blank")) s += (all || p.hide !== false) ? " " + GAP + " " : (p.blank && p.blank[0]) || "";
      else if (p && typeof p.text === "string") s += p.text;
    });
    return str(s);
  }

  function optText(o) { return typeof o === "string" ? o : isObj(o) && typeof o.text === "string" ? o.text : ""; }

  var LINES = {
    choice: function (v, all, push) {
      push(v.question);
      (Array.isArray(v.options) ? v.options : []).forEach(function (o) { push(optText(o)); });
    },
    classify: function (v, all, push) {
      push(v.prompt);
      var groups = isObj(v.groups) ? v.groups : {}, names = Object.keys(groups);
      names.forEach(push);
      if (!all && Array.isArray(v.order)) { v.order.forEach(push); return; }
      names.forEach(function (g) { (Array.isArray(groups[g]) ? groups[g] : []).forEach(push); });
    },
    cloze: function (v, all, push) {
      push(v.prompt);
      var parts = !all && Array.isArray(v.parts) ? v.parts : blanksOf(typeof v.text === "string" ? v.text : "");
      // every gap is read as "…", also one the variant shows filled in: one line per cloze, so its clip always exists
      push(clozeText(parts, true));
      if (!all) { (Array.isArray(v.tiles) ? v.tiles : []).forEach(push); return; }
      if (v.bank === true || Array.isArray(v.bank)) {
        blanksOf(typeof v.text === "string" ? v.text : "").forEach(function (p) { if (p.blank && p.blank.length) push(p.blank[0]); });
        (Array.isArray(v.bank) ? v.bank : []).forEach(function (w) { if (typeof w === "string") push(w.trim()); });
      }
    },
    fact: function (v, all, push) { push(v.front); push(v.back); push(v.example); },
    match: function (v, all, push) {
      push(v.prompt);
      (Array.isArray(v.columns) ? v.columns : []).forEach(push);
      var pairs = (Array.isArray(v.pairs) ? v.pairs : []).filter(function (p) { return Array.isArray(p); });
      pairs.forEach(function (p) { push(p[0]); });
      if (!all && Array.isArray(v.second)) v.second.forEach(push);
      else pairs.forEach(function (p) { push(p[1]); });
    },
    passage: function (v, all, push) {
      push(v.title);
      push(v.prompt);
      String(typeof v.text === "string" ? v.text : "").split(/\n+/).forEach(push);
      if (!all && Array.isArray(v.qs)) {
        v.qs.forEach(function (q) {
          if (!isObj(q)) return;
          push(q.ask);
          if (q.kind === "choice" && Array.isArray(q.options)) q.options.forEach(push);
        });
        return;
      }
      var qs = isObj(v.questions) ? v.questions : {};
      Object.keys(qs).forEach(function (ask) {
        push(ask);
        if (Array.isArray(qs[ask])) qs[ask].forEach(push);
      });
      Object.keys(isObj(v.find) ? v.find : {}).forEach(push);
    },
    sequence: function (v, all, push) {
      push(v.prompt);
      (!all && Array.isArray(v.order) ? v.order : Array.isArray(v.steps) ? v.steps : []).forEach(push);
    },
    truefalse: function (v, all, push) {
      push(v.prompt);
      if (!all && Array.isArray(v.statements)) { v.statements.forEach(function (s) { push(optText(s)); }); return; }
      (Array.isArray(v["true"]) ? v["true"] : []).forEach(push);
      (Array.isArray(v["false"]) ? v["false"] : []).forEach(function (f) { push(Array.isArray(f) ? f[0] : f); });
    }
  };

  function lines(v, all) {
    var out = [];
    if (!isObj(v) || typeof v.type !== "string" || !LINES[v.type]) return out;
    var seen = all ? Object.create(null) : null;
    LINES[v.type](v, !!all, function (s) {
      s = str(s);
      if (!s) return;
      if (seen) { if (seen[s]) return; seen[s] = true; }
      out.push(s);
    });
    return out;
  }

  function speechText(v, lang) {
    return lines(v, false).map(function (l) { return spoken(l, lang); }).filter(Boolean).join("\n");
  }

  function lessonLang(lesson) { return lang2(isObj(lesson) && lesson.lang) || "ar"; }

  function lessonLines(lesson) {
    var out = [], seen = Object.create(null), L = lessonLang(lesson);
    (isObj(lesson) && Array.isArray(lesson.items) ? lesson.items : []).forEach(function (it) {
      lines(it, true).forEach(function (t) {
        var sp = spoken(t, L);
        if (!sp || seen[sp]) return;
        seen[sp] = true;
        out.push({ item: isObj(it) && typeof it.id === "string" ? it.id : null, text: t, spoken: sp, lang: L });
      });
    });
    return out;
  }

  // ------------------------------------------------------------------ the request

  var STYLE = {
    ar: "a calm, warm and clear female teacher reading to a 9-year-old child, in Modern Standard Arabic (fusha) " +
      "with every vowel and case ending, at a slow, even pace",
    fr: "a calm, warm and clear female teacher reading to a 9-year-old child, in standard French, at a slow, even pace",
    en: "a calm, warm and clear female teacher reading to a 9-year-old child, in clear standard English, at a slow, even pace"
  };

  var STYLE_RE = /^[A-Za-z][A-Za-z ,;'-]{10,158}[a-z]$/;
  function cleanStyle(style) { return typeof style === "string" && STYLE_RE.test(style) ? style : ""; }
  function notes(lang, style, several) {
    var L = lang2(lang), out = "Style: " + (STYLE[L] || STYLE.en) + ".", own = cleanStyle(style);
    if (own) out += "\nCharacter: " + own + ".";
    if (several) out += "\nRead every line of the transcript once, in order, exactly as written. " +
      "After each line, stay silent for two full seconds before the next one.";
    return out;
  }

  function prompt(texts, lang, style) {
    var list = (Array.isArray(texts) ? texts : [texts]).map(str).filter(Boolean);
    return "## Director's notes\n" + notes(lang, style, list.length > 1) + "\n\n## Transcript:\n" + list.join("\n\n");
  }

  function request(texts, voice, lang, style) {
    return {
      contents: [{ parts: [{ text: prompt(texts, lang, style) }] }],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice || DEFAULT_VOICE } } }
      }
    };
  }

  function url(model) { return BASE + "models/" + encodeURIComponent(model) + ":generateContent"; }

  // ------------------------------------------------------------------ audio bytes

  var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  var B64I = (function () { var t = {}; for (var i = 0; i < 64; i++) t[B64.charAt(i)] = i; t["-"] = 62; t._ = 63; return t; })();
  function fromB64(s) {
    s = String(s).replace(/[\s=]/g, "");
    var out = new Uint8Array(Math.floor(s.length * 3 / 4)), o = 0, acc = 0, bits = 0;
    for (var i = 0; i < s.length; i++) {
      var v = B64I[s.charAt(i)];
      if (v === undefined) return null;
      acc = (acc << 6) | v; bits += 6;
      if (bits >= 8) { bits -= 8; out[o++] = (acc >> bits) & 255; }
    }
    return out.subarray(0, o);
  }
  function toB64(b) {
    var out = "", i = 0;
    for (; i + 2 < b.length; i += 3) {
      var v = (b[i] << 16) | (b[i + 1] << 8) | b[i + 2];
      out += B64.charAt(v >> 18) + B64.charAt((v >> 12) & 63) + B64.charAt((v >> 6) & 63) + B64.charAt(v & 63);
    }
    if (b.length - i === 1) { var x = b[i] << 16; out += B64.charAt(x >> 18) + B64.charAt((x >> 12) & 63) + "=="; }
    else if (b.length - i === 2) { var y = (b[i] << 16) | (b[i + 1] << 8); out += B64.charAt(y >> 18) + B64.charAt((y >> 12) & 63) + B64.charAt((y >> 6) & 63) + "="; }
    return out;
  }

  function isWav(b) {
    return !!b && b.length >= 12 && b[0] === 82 && b[1] === 73 && b[2] === 70 && b[3] === 70 &&
      b[8] === 87 && b[9] === 65 && b[10] === 86 && b[11] === 69;
  }

  function rateOf(mime) { var m = /rate=([0-9]+)/i.exec(String(mime || "")); return m ? +m[1] : 24000; }

  function header(dataLen, rate, channels) {
    var h = new Uint8Array(44), ch = channels || 1;
    function s4(o, t) { for (var i = 0; i < 4; i++) h[o + i] = t.charCodeAt(i); }
    function u32(o, v) { h[o] = v & 255; h[o + 1] = (v >>> 8) & 255; h[o + 2] = (v >>> 16) & 255; h[o + 3] = (v >>> 24) & 255; }
    function u16(o, v) { h[o] = v & 255; h[o + 1] = (v >>> 8) & 255; }
    s4(0, "RIFF"); u32(4, 36 + dataLen); s4(8, "WAVE"); s4(12, "fmt "); u32(16, 16); u16(20, 1); u16(22, ch);
    u32(24, rate); u32(28, rate * ch * 2); u16(32, ch * 2); u16(34, 16); s4(36, "data"); u32(40, dataLen);
    return h;
  }

  function wrap(pcm, rate) {
    var len = pcm.length - (pcm.length % 2), out = new Uint8Array(44 + len);
    out.set(header(len, rate || 24000, 1));
    out.set(pcm.subarray ? pcm.subarray(0, len) : pcm.slice(0, len), 44);
    return out;
  }

  function toWav(bytes, mime) { return isWav(bytes) ? bytes : wrap(bytes, rateOf(mime)); }

  function readWav(b) {
    if (!isWav(b)) return { ok: false };
    function u32(i) { return (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0; }
    function u16(i) { return b[i] | (b[i + 1] << 8); }
    var pos = 12, rate = 24000, channels = 1, bits = 16, off = -1, len = 0;
    while (pos + 8 <= b.length) {
      var id = String.fromCharCode(b[pos], b[pos + 1], b[pos + 2], b[pos + 3]), size = u32(pos + 4);
      if (id === "fmt " && pos + 24 <= b.length) { channels = u16(pos + 10) || 1; rate = u32(pos + 12) || 24000; bits = u16(pos + 22) || 16; }
      if (id === "data") {
        off = pos + 8;
        len = size === 0 || size === 0xFFFFFFFF || off + size > b.length ? b.length - off : size;
        break;
      }
      pos += 8 + size + (size % 2);
    }
    if (off < 0 || bits !== 16) return { ok: false };
    var frameBytes = 2 * channels, n = Math.floor(len / frameBytes), samples = new Int16Array(n);
    for (var i = 0; i < n; i++) {
      var p = off + i * frameBytes, v = b[p] | (b[p + 1] << 8);
      samples[i] = v >= 32768 ? v - 65536 : v;
    }
    return { ok: true, rate: rate, channels: channels, bits: bits, samples: samples, duration: n / rate };
  }

  function wav(samples, rate) {
    var pcm = new Uint8Array(samples.length * 2);
    for (var i = 0; i < samples.length; i++) { var v = samples[i] & 0xFFFF; pcm[2 * i] = v & 255; pcm[2 * i + 1] = v >> 8; }
    return wrap(pcm, rate);
  }

  function audioOf(json) {
    var parts = [];
    try { parts = json.candidates[0].content.parts || []; } catch (e) { parts = []; }
    var chunks = [];
    parts.forEach(function (p) {
      var d = p && (p.inlineData || p.inline_data);
      if (!d || typeof d.data !== "string" || !d.data) return;
      var bytes = fromB64(d.data);
      if (bytes && bytes.length) chunks.push({ bytes: bytes, mime: String(d.mimeType || d.mime_type || "") });
    });
    if (!chunks.length) return { ok: false, code: "no_audio" };
    if (chunks.length === 1) return { ok: true, bytes: toWav(chunks[0].bytes, chunks[0].mime), mime: chunks[0].mime };
    var all = [], rate = 24000;
    chunks.forEach(function (c) {
      var w = readWav(toWav(c.bytes, c.mime));
      if (w.ok) { rate = w.rate; all.push(w.samples); }
    });
    var n = all.reduce(function (a, s) { return a + s.length; }, 0), joined = new Int16Array(n), o = 0;
    all.forEach(function (s) { joined.set(s, o); o += s.length; });
    return { ok: true, bytes: wav(joined, rate), mime: chunks[0].mime };
  }

  // ------------------------------------------------------------------ splitting one take into lines

  function split(bytes, n) {
    var w = readWav(bytes);
    if (!w.ok) return { ok: false, reason: "not_wav", pieces: [], cuts: [], found: 0 };
    var S = w.samples, frame = Math.max(1, Math.round(w.rate * SPLIT.frameMs / 1000)), F = Math.floor(S.length / frame);
    var sums = [], peak = 0, i, k;
    for (i = 0; i < F; i++) {
      var sum = 0;
      for (k = i * frame; k < (i + 1) * frame; k++) sum += S[k] < 0 ? -S[k] : S[k];
      sums.push(sum);
      if (sum > peak) peak = sum;
    }
    if (!peak) return { ok: false, reason: "silent", pieces: [], cuts: [], found: 0 };
    var silent = sums.map(function (x) { return x * 1000 <= peak * SPLIT.silentPermille; });
    var first = silent.indexOf(false), last = silent.lastIndexOf(false), gaps = [], a = -1;
    for (i = first; i <= last; i++) {
      if (silent[i] && a < 0) a = i;
      if (!silent[i] && a >= 0) { gaps.push({ a: a, b: i - 1, len: i - a }); a = -1; }
    }
    var cands = gaps.filter(function (g) { return g.len >= SPLIT.minGap; });
    var found = cands.length + 1;
    n = Math.max(1, Math.floor(n || 1));
    var fail = function (why) { return { ok: false, reason: why, pieces: [], cuts: [], found: found }; };
    if (cands.length < n - 1) return fail("count");
    var sorted = cands.slice().sort(function (x, y) { return y.len - x.len || x.a - y.a; });
    var chosen = sorted.slice(0, n - 1);
    if (n > 1) {
      var L1 = chosen[chosen.length - 1].len;
      if (L1 < SPLIT.lineGap) return fail("count");
      if (sorted.length > n - 1 && L1 * 10 < sorted[n - 1].len * SPLIT.ratio10) return fail("unclear");
    }
    chosen.sort(function (x, y) { return x.a - y.a; });
    var pad = SPLIT.pad * frame, total = S.length, cuts = [], start = Math.max(0, first * frame - pad);
    chosen.forEach(function (g) {
      var mid = Math.floor((g.a + g.b + 1) * frame / 2);
      cuts.push([start, Math.min(g.a * frame + pad, mid)]);
      start = Math.max((g.b + 1) * frame - pad, mid);
    });
    cuts.push([start, Math.min(total, (last + 1) * frame + pad)]);
    if (last === F - 1) cuts[cuts.length - 1][1] = total;
    return {
      ok: true, found: found, cuts: cuts, rate: w.rate,
      pieces: cuts.map(function (c) { return wav(S.subarray(c[0], c[1]), w.rate); })
    };
  }

  // ------------------------------------------------------------------ batches, errors

  function batches(list, opts) {
    opts = opts || {};
    var max = opts.batch > 0 ? Math.floor(opts.batch) : 5, chars = opts.chars > 0 ? opts.chars : 500;
    var out = [], cur = [], size = 0;
    (Array.isArray(list) ? list : []).forEach(function (l) {
      var len = String(l.spoken || "").length;
      if (cur.length && (cur.length >= max || size + len > chars || cur[0].lang !== l.lang)) { out.push(cur); cur = []; size = 0; }
      cur.push(l);
      size += len;
    });
    if (cur.length) out.push(cur);
    return out;
  }

  function errorKind(status, text) {
    var t = String(text || "");
    if (!status) return "offline";
    if (status === 400 && /API[_ ]?KEY|api key/i.test(t)) return "key";
    if (status === 400 && /FAILED_PRECONDITION|location is not supported|not supported in your (country|region)/i.test(t)) return "region";
    if (status === 401 || status === 403) return "key";
    if (status === 404) return "model";
    if (status === 429) {
      // only a 429 that names the day is the daily quota; any other one is waited out (it may pass in a minute)
      return /PerDay|per day|per_day|daily/i.test(t) ? "daily" : "minute";
    }
    if (status >= 500) return "busy";
    return "other";
  }

  function retryDelay(text) {
    var t = String(text || ""), m = /"retryDelay"\s*:\s*"([0-9.]+)s"/.exec(t) || /retry in ([0-9.]+)\s*s/i.exec(t);
    return m ? Math.ceil(+m[1]) : null;
  }

  // ------------------------------------------------------------------ the queue

  // a clip far longer than its words could take: the voice went on (a long silence, or words repeated); a slow
  // reader says about 2 words a second, 3 times that plus a margin is never a good take (Python: too_long)
  function tooLong(seconds, spoken) {
    var words = String(spoken || "").split(/\s+/).filter(Boolean).length;
    return seconds > Math.max(20, 3 * (words / 2 + 1));
  }

  function makeClips(o) {
    o = o || {};
    var voice = o.voice || DEFAULT_VOICE, chain = Array.isArray(o.models) && o.models.length ? o.models.slice() : MODELS.slice();
    var res = { total: 0, done: 0, made: 0, requests: 0, stop: null, exhausted: (o.exhausted || []).slice(),
      failed: [], splits: [] };
    var sleep = typeof o.sleep === "function" ? o.sleep : function () { return Promise.resolve(); };
    var stopped = typeof o.stopped === "function" ? o.stopped : function () { return false; };
    var gapMs = typeof o.gapMs === "number" ? o.gapMs : 21000;
    var waits = Array.isArray(o.busyWaits) ? o.busyWaits : [30000, 90000];
    var maxReq = typeof o.maxRequests === "number" ? o.maxRequests : Infinity;
    var seen = Object.create(null), list = [];
    (o.lines || []).forEach(function (l) {
      var sp = str(l && l.spoken), L = lang2(l && l.lang) || "ar";
      if (!sp) return;
      var key = clipKey(sp, voice, L);
      if (seen[key]) return;
      seen[key] = true;
      list.push({ key: key, spoken: sp, lang: L });
    });
    res.total = list.length;
    function progress() { if (o.onProgress) { try { o.onProgress(res); } catch (e) { /* the screen's problem */ } } }
    function have(l) { return Promise.resolve(o.have ? o.have(l.key) : false).then(function (x) { return !!x; }, function () { return false; }); }
    function filterMissing(ls) {
      return Promise.all(ls.map(have)).then(function (hs) { return ls.filter(function (_, i) { return !hs[i]; }); });
    }
    function model() {
      for (var i = 0; i < chain.length; i++) if (res.exhausted.indexOf(chain[i]) < 0) return chain[i];
      return null;
    }
    var queue = [];

    function save(l, bytes, m) {
      return Promise.resolve(o.save(l.key, bytes, { text: l.spoken, voice: voice, lang: l.lang, model: m })).then(function (r) {
        if (r && r.ok === false) { if (r.code === "quota") res.stop = "quota"; return false; }
        res.done++; res.made++;
        progress();
        return true;
      });
    }

    function call(batch, tries) {
      var m = model();
      if (!m) { res.stop = "daily"; return Promise.resolve(null); }
      if (res.requests >= maxReq) { res.stop = "budget"; return Promise.resolve(null); } // a refused call counts too
      res.requests++;
      if (o.onRequest) { try { o.onRequest({ model: m, lines: batch.length, n: res.requests }); } catch (e) { /* ignore */ } }
      var status = 0, text = "";
      return Promise.resolve().then(function () {
        return o.fetch(url(m), {
          method: "POST",
          headers: { "x-goog-api-key": o.key, "content-type": "application/json" },
          body: JSON.stringify(request(batch.map(function (l) { return l.spoken; }), voice, batch[0].lang, o.style))
        });
      }).then(function (r) {
        status = r.status;
        return r.text();
      }, function () { status = 0; return ""; }).then(function (t) {
        text = t || "";
        if (status === 200) {
          var j = null;
          try { j = JSON.parse(text); } catch (e) { j = null; }
          var a = j ? audioOf(j) : { ok: false };
          if (a.ok) return { ok: true, bytes: a.bytes, model: m };
          return { ok: false, kind: "other" };
        }
        var kind = errorKind(status, text);
        if (kind === "daily" || kind === "model") {
          res.exhausted.push(m);
          if (!model()) { res.stop = "daily"; return null; }
          return sleep(gapMs).then(function () { return call(batch, tries); });
        }
        if (kind === "minute" || kind === "busy") {
          tries = tries || 0;
          if (tries >= waits.length) { res.stop = "busy"; return null; }
          var d = kind === "minute" ? Math.min(90, retryDelay(text) || 30) * 1000 : waits[tries];
          return sleep(d).then(function () { return stopped() ? null : call(batch, tries + 1); });
        }
        if (kind === "key" || kind === "offline" || kind === "region") { res.stop = kind; return null; }
        return { ok: false, kind: "other" };
      });
    }

    function step(first) {
      if (res.stop) return Promise.resolve(res);
      if (stopped()) { res.stop = "stopped"; return Promise.resolve(res); }
      if (!queue.length) return Promise.resolve(res);
      if (res.requests >= maxReq) { res.stop = "budget"; return Promise.resolve(res); }
      var b = queue.shift();
      return filterMissing(b.lines).then(function (miss) {
        res.done += b.lines.length - miss.length;
        if (b.lines.length !== miss.length) progress();
        if (!miss.length) return step(first);
        return (first ? Promise.resolve() : sleep(gapMs)).then(function () {
          if (stopped()) { res.stop = "stopped"; return null; }
          return call(miss, 0);
        }).then(function (r) {
          if (!r) return res.stop ? res : step(false);
          if (!r.ok) {
            if (miss.length > 1) { queue = miss.map(function (l) { return { lines: [l] }; }).concat(queue); return step(false); }
            res.failed.push(miss[0].key);
            return step(false);
          }
          var parts = split(r.bytes, miss.length);
          res.splits.push({ lines: miss.length, ok: parts.ok, found: parts.found, reason: parts.reason || null });
          if (!parts.ok && miss.length > 1) {
            queue = miss.map(function (l) { return { lines: [l] }; }).concat(queue);
            return step(false);
          }
          // one line that is silent or not a WAV is never kept as a clip (it would play nothing, and never be remade)
          if (!parts.ok) { res.failed.push(miss[0].key); return step(false); }
          var pieces = parts.pieces, keep = [];
          // a take the voice ran on (tooLong): recorded again once, alone; still too long, never kept
          miss.forEach(function (l, i) {
            if (!tooLong(readWav(pieces[i]).duration || 0, l.spoken)) { keep.push([l, pieces[i]]); return; }
            (res.tooLong = res.tooLong || []).push(l.key);
            if (l.again) res.failed.push(l.key);
            else queue.unshift({ lines: [Object.assign({}, l, { again: true })] });
          });
          var chainP = Promise.resolve(true);
          keep.forEach(function (k) { chainP = chainP.then(function (go) { return go && !res.stop ? save(k[0], k[1], r.model) : false; }); });
          return chainP.then(function () { return step(false); });
        });
      });
    }

    return filterMissing(list).then(function (miss) {
      res.done = list.length - miss.length;
      progress();
      queue = batches(miss, o).map(function (b) { return { lines: b }; });
      return step(true);
    });
  }

  // ------------------------------------------------------------------ the quota day

  // Google resets the free quota at midnight Pacific time (daylight saving time from the second Sunday of March,
  // 2:00, to the first Sunday of November, 2:00): the day number since 1970 there
  function pacificDay(ms) {
    var y = new Date(ms).getUTCFullYear();
    function sunday(month, nth) { var first = new Date(Date.UTC(y, month, 1)).getUTCDay(); return 1 + (7 - first) % 7 + 7 * (nth - 1); }
    var start = Date.UTC(y, 2, sunday(2, 2), 10), end = Date.UTC(y, 10, sunday(10, 1), 9);
    var off = ms >= start && ms < end ? 7 : 8;
    return Math.floor((ms - off * 3600000) / 86400000);
  }

  // a clip worth keeping: a WAV with sound in it (a lesson file's clip, or one a service sent)
  function playable(bytes) {
    var w = readWav(bytes);
    if (!w.ok || w.duration < 0.2) return false;
    return split(bytes, 1).ok;
  }

  // ------------------------------------------------------------------ clips inside a lesson file

  var CLIP_PATH = /^assets\/audio\/(v[0-9a-f]{16})\.wav$/;
  var SOUND = /\.(mp3|ogg|oga|m4a|wav|opus)$/i;
  var VOICE_NAME = /^[A-Z][a-z]{1,23}$/;

  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }

  function withoutAudio(lesson) {
    if (!isObj(lesson)) return lesson;
    var L = clone(lesson);
    if (isObj(L.assets)) {
      Object.keys(L.assets).forEach(function (p) { if (SOUND.test(p)) delete L.assets[p]; });
      if (!Object.keys(L.assets).length) delete L.assets;
    }
    return L;
  }

  function withClips(lesson, clips) {
    var L = withoutAudio(lesson);
    if (!isObj(L)) return L;
    (Array.isArray(clips) ? clips : []).forEach(function (c) {
      if (!c || typeof c.key !== "string" || !/^v[0-9a-f]{16}$/.test(c.key)) return;
      if (!isObj(L.assets)) L.assets = {};
      L.assets["assets/audio/" + c.key + ".wav"] = { kind: "voice", text: String(c.text || ""), voice: String(c.voice || ""), lang: String(c.lang || "") };
    });
    return L;
  }

  function clipsOf(lesson) {
    var out = [];
    if (!isObj(lesson) || !isObj(lesson.assets)) return out;
    // a clip counts only for a line of this very lesson, in its language: a file cannot bring sound for another
    // lesson's lines (the device's store keeps clips by line, for every lesson)
    var own = Object.create(null), L = lessonLang(lesson);
    lessonLines(lesson).forEach(function (l) { own[l.spoken] = true; });
    Object.keys(lesson.assets).forEach(function (p) {
      var m = CLIP_PATH.exec(p), a = lesson.assets[p];
      if (!m || !isObj(a) || typeof a.text !== "string" || typeof a.voice !== "string" || typeof a.lang !== "string") return;
      if (clipKey(a.text, a.voice, a.lang) !== m[1]) return; // a mapping that does not name its own clip is ignored
      if (a.lang !== L || !own[a.text] || !VOICE_NAME.test(a.voice)) return;
      out.push({ path: p, key: m[1], text: a.text, voice: a.voice, lang: a.lang });
    });
    return out;
  }

  SLK.voice = {
    MODELS: MODELS, VOICES: VOICES, DEFAULT_VOICE: DEFAULT_VOICE, BASE: BASE, GAP: GAP, SPLIT: SPLIT,
    words: words, spoken: spoken, lines: lines, speechText: speechText, lessonLines: lessonLines,
    hash16: hash16, clipKey: clipKey, prompt: prompt, request: request, url: url, cleanStyle: cleanStyle, notes: notes,
    fromB64: fromB64, toB64: toB64, isWav: isWav, toWav: toWav, readWav: readWav, wav: wav, audioOf: audioOf,
    split: split, batches: batches, errorKind: errorKind, retryDelay: retryDelay, makeClips: makeClips, tooLong: tooLong,
    withClips: withClips, withoutAudio: withoutAudio, clipsOf: clipsOf, pacificDay: pacificDay, playable: playable
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
