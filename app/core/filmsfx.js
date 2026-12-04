/* Study Loop Kit — the film's quiet sound effects (decision "sfx"; film/README.md). Pure: no DOM, no clock, no
 * storage. Twin: tools/slk_sfx.py (the same cues and the same samples, checked by tests/test_filmsfx.py on
 * tests/fixtures/filmsfx/). The film page plays them with WebAudio (app/ui/film.js); `slk.py video --mix` mixes them
 * into the MP4's sound.
 *
 * Sounds (synthesised, mono, RATE Hz, each normalised so its loudest 50 ms sit at REF dBFS):
 *   whoosh  soft filtered air (a card or a part arrives)      click   a small wooden tick (each second of a countdown)
 *   chime   two bright bell notes (a star is earned)          shimmer a sprinkle of high partials (a title, a pause)
 *   pop     a round little pop (a map's first pill)
 * SLK.filmSfx.cues(beats, lesson, durations, opts) -> [{t, sound, gain, beat, group?}]   seconds of the film, sorted;
 *   gain in dB against REF (it already holds LEVEL: the cue sits LEVEL dB under a narration at REF)
 *   opts: {plans: SLK.film.quizPlan(...), kit: {effects: {name: effect.json}} (else SLK.filmkit)}
 *   Where: a soft whoosh when a new beat starts, a shimmer on the opening title, the sounds an effect.json lists
 *   ("sfx": [{at, sound, gain?, each?}], at = 0..1 of its window), on a question beat a click each second of the
 *   thinking time and a chime when the star pops. Sparse: by priority (chime, clicks, shimmer, effect sounds, pop,
 *   the beat whoosh), a cue is dropped when another is within GAP s or when the 10 s around it would hold more than
 *   DENSITY cues a second (a countdown's clicks count as one cue).
 *   Never under a recitation or the adhan: a beat that shows a Qur'an item, carries a recitation or speaks of the
 *   adhan (hushed) gets no cue at all, not even its whoosh (the religious rules, contract §8.19).
 * SLK.filmSfx.hushed(beat, lesson) -> true | false
 * SLK.filmSfx.synth(name) -> [sample] (−1..1) at RATE; SLK.filmSfx.SOUNDS, RATE, REF, LEVEL
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};

  var RATE = 22050, REF = -20, LEVEL = -11, GAP = 1.2, DENSITY = 0.35, SPAN = 10;
  var SOUNDS = ["whoosh", "click", "chime", "shimmer", "pop"];
  // how loud each sound sits against the others (dB), and which goes first when two compete
  var OFFSET = { whoosh: -2, click: -7, chime: 0, shimmer: -3, pop: -4 };
  var PRI = { chime: 1, click: 2, shimmer: 3, whoosh: 3, pop: 4 };

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function r3(x) { return Math.round(x * 1000) / 1000; }
  function kitOf(opts) {
    var k = isObj(opts) && isObj(opts.kit) ? opts.kit : SLK.filmkit;
    return isObj(k) && isObj(k.effects) ? k.effects : {};
  }

  // a beat no sound plays under (twin: hushed in tools/slk_sfx.py): a Qur'an item, a recitation, the adhan
  var ADHAN = /(اذان|يؤذن|مؤذن|adhan|adhân|azan|appel à la prière|call to prayer)/i;
  function bare(s) {
    return String(s || "").replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "").replace(/[أإآٱ]/g, "ا");
  }
  function hushed(b, lesson) {
    if (!isObj(b)) return false;
    if (b.recitation) return true;
    var items = isObj(lesson) && Array.isArray(lesson.items) ? lesson.items : [];
    var quran = (b.items || []).some(function (id) { return items.some(function (it) { return isObj(it) && it.id === id && it.type === "quran"; }); });
    return quran || ADHAN.test(bare(b.text));
  }

  function cues(beats, lesson, durations, opts) {
    opts = opts || {};
    var fx = kitOf(opts), plans = Array.isArray(opts.plans) ? opts.plans : [], cand = [], start = 0, group = 0;
    (Array.isArray(beats) ? beats : []).forEach(function (b, i) {
      var d = Math.max(0.5, +durations[i] || 0), q = plans[i] && plans[i].type ? plans[i] : null;
      var base = q ? Math.max(0.5, d - q.think - q.reveal) : d;
      var items = (b && b.items) || [], media = b && b.media;
      if (i > 0) cand.push({ t: start + 0.05, sound: "whoosh", gain: -3, pri: 5, beat: b.id });
      if (i === 0 && !items.length && !media) cand.push({ t: start + 0.4, sound: "shimmer", gain: 0, pri: 3, beat: b.id });
      var spec = b && typeof b.effect === "string" ? fx[b.effect] : null;
      if (isObj(spec) && Array.isArray(spec.sfx) && Array.isArray(spec.window)) {
        var w0 = +spec.window[0] || 0, w1 = +spec.window[1] || 1;
        spec.sfx.forEach(function (s) {
          if (!isObj(s) || SOUNDS.indexOf(s.sound) < 0) return;
          var t0 = start + base * (w0 + (+s.at || 0) * (w1 - w0)), g = typeof s.gain === "number" ? s.gain : 0;
          if (s.each === "second") {
            // one per second the effect counts: its "seconds" param (the beat's, else the default), spread evenly over
            // the rest of its window; without that param, one per whole second of the window
            group++;
            var span = base * (w1 - w0) * (1 - (+s.at || 0)), ps = isObj(spec.params) && isObj(spec.params.properties) ? spec.params.properties : {};
            var want = isObj(b.params) && typeof b.params.seconds === "number" ? b.params.seconds : isObj(ps.seconds) ? ps.seconds["default"] : null;
            var n = typeof want === "number" && want >= 1 ? Math.round(want) : Math.max(1, Math.floor(span + 1e-9));
            for (var k = 0; k < n; k++) cand.push({ t: t0 + k * span / n, sound: s.sound, gain: g, pri: PRI[s.sound], beat: b.id, group: group });
          } else cand.push({ t: t0, sound: s.sound, gain: g, pri: PRI[s.sound], beat: b.id });
        });
      }
      if (q) {
        group++;
        for (var c = 0; c < Math.round(q.think); c++) cand.push({ t: start + base + c, sound: "click", gain: 0, pri: 2, beat: b.id, group: group });
        if (+q.reveal > 0) cand.push({ t: start + base + q.think + q.reveal * 0.3 + 0.05, sound: "chime", gain: 0, pri: 1, beat: b.id });
      }
      if (hushed(b, lesson)) cand = cand.filter(function (c) { return c.beat !== b.id; });
      start += d;
    });
    cand.forEach(function (c, i) { c.t = r3(c.t); c.i = i; });
    var order = cand.slice().sort(function (a, b) { return a.pri - b.pri || a.t - b.t || a.i - b.i; });
    var kept = [], groups = {}, droppedGroups = {};
    function units(t, except) {
      var seen = {}, n = 0;
      kept.forEach(function (k) {
        if (Math.abs(k.t - t) > SPAN / 2) return;
        if (k.group) { if (k.group === except || seen[k.group]) return; seen[k.group] = true; }
        n++;
      });
      return n;
    }
    order.forEach(function (c) {
      if (c.group && droppedGroups[c.group]) return;
      if (c.group && groups[c.group]) { kept.push(c); return; }
      var near = kept.some(function (k) { return Math.abs(k.t - c.t) < GAP && !(c.group && k.group === c.group); });
      if (near || units(c.t, c.group) + 1 > DENSITY * SPAN) { if (c.group) droppedGroups[c.group] = true; return; }
      if (c.group) groups[c.group] = true;
      kept.push(c);
    });
    // a group whose later clicks would land on another cue keeps only the clicks that stay clear
    kept = kept.filter(function (c) {
      if (!c.group) return true;
      return !kept.some(function (k) { return k !== c && k.group !== c.group && Math.abs(k.t - c.t) < 0.5; });
    });
    return kept.sort(function (a, b) { return a.t - b.t || a.i - b.i; }).map(function (c) {
      var o = { t: c.t, sound: c.sound, gain: r3(LEVEL + OFFSET[c.sound] + c.gain), beat: String(c.beat) };
      if (c.group) o.group = c.group;
      return o;
    });
  }

  // ------------------------------------------------------------------ the sounds (deterministic synthesis)

  function lcg(seed) {
    var x = seed >>> 0;
    return function () { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; };
  }
  var TAU = 2 * Math.PI;

  function click() {
    var n = Math.round(RATE * 0.06), out = [], rnd = lcg(16);
    for (var i = 0; i < n; i++) {
      var t = i / RATE;
      out.push(0.6 * (rnd() * 2 - 1) * Math.exp(-t / 0.0015) + 0.8 * Math.sin(TAU * 1750 * t) * Math.exp(-t / 0.012) +
        0.35 * Math.sin(TAU * 3500 * t) * Math.exp(-t / 0.006));
    }
    return out;
  }
  function pop() {
    var n = Math.round(RATE * 0.14), out = [], ph = 0;
    for (var i = 0; i < n; i++) {
      var t = i / RATE, f = 380 + 700 * Math.exp(-t / 0.02);
      ph += TAU * f / RATE;
      out.push(Math.sin(ph) * Math.exp(-t / 0.045) * Math.min(1, t / 0.002));
    }
    return out;
  }
  function whoosh() {
    var d = 0.6, n = Math.round(RATE * d), out = [], rnd = lcg(1), low = 0, band = 0;
    for (var i = 0; i < n; i++) {
      var t = i / RATE, x = t / d, s = Math.sin(Math.PI * x);
      var fc = 320 + 2300 * s * s, f = 2 * Math.sin(Math.PI * fc / RATE), inp = rnd() * 2 - 1;
      low += f * band;
      var high = inp - low - 1.1 * band;
      band += f * high;
      var e = x < 0.6 ? Math.pow(Math.sin(Math.PI / 2 * x / 0.6), 2) : Math.pow(Math.cos(Math.PI / 2 * (x - 0.6) / 0.4), 2);
      out.push(band * e);
    }
    return out;
  }
  function chime() {
    var d = 1.3, n = Math.round(RATE * d), out = [], notes = [[0, 1318.5], [0.11, 1975.5]], parts = [[1, 1], [2, 0.35], [2.76, 0.18]];
    for (var i = 0; i < n; i++) {
      var t = i / RATE, v = 0;
      for (var a = 0; a < notes.length; a++) {
        var u = t - notes[a][0];
        if (u < 0) continue;
        var att = Math.min(1, u / 0.003);
        for (var k = 0; k < parts.length; k++) v += parts[k][1] * Math.sin(TAU * notes[a][1] * parts[k][0] * u) * Math.exp(-u * parts[k][0] / 0.38) * att;
      }
      out.push(v);
    }
    return out;
  }
  function shimmer() {
    var d = 1.4, n = Math.round(RATE * d), out = [], rnd = lcg(6), ps = [];
    for (var k = 0; k < 18; k++) ps.push([2400 + 3600 * rnd(), 0.55 * rnd(), 0.5 + 0.5 * rnd()]);
    for (var i = 0; i < n; i++) {
      var t = i / RATE, v = 0;
      for (var j = 0; j < ps.length; j++) {
        var u = t - ps[j][1];
        if (u < 0) continue;
        v += ps[j][2] * Math.sin(TAU * ps[j][0] * u) * Math.exp(-u / 0.3) * Math.min(1, u / 0.004);
      }
      out.push(v * Math.min(1, t / 0.15) * Math.min(1, (d - t) / 0.3));
    }
    return out;
  }
  var MAKERS = { whoosh: whoosh, click: click, chime: chime, shimmer: shimmer, pop: pop };

  // the loudest 50 ms of the sound at REF dBFS, its peak never over 0.9
  function normalise(x) {
    var w = Math.round(RATE * 0.05), hop = Math.round(w / 2), best = 0, peak = 0;
    for (var s = 0; s + w <= Math.max(w, x.length); s += hop) {
      var e = 0;
      for (var i = s; i < Math.min(x.length, s + w); i++) e += x[i] * x[i];
      best = Math.max(best, Math.sqrt(e / w));
    }
    for (var j = 0; j < x.length; j++) peak = Math.max(peak, Math.abs(x[j]));
    var k = best > 0 ? Math.pow(10, REF / 20) / best : 1;
    if (peak * k > 0.9) k = 0.9 / peak;
    return x.map(function (v) { return v * k; });
  }
  var cache = {};
  function synth(name) {
    if (!MAKERS[name]) return [];
    if (!cache[name]) cache[name] = normalise(MAKERS[name]());
    return cache[name].slice();
  }

  SLK.filmSfx = { cues: cues, hushed: hushed, synth: synth, SOUNDS: SOUNDS.slice(), RATE: RATE, REF: REF, LEVEL: LEVEL, GAP: GAP, DENSITY: DENSITY, OFFSET: OFFSET };
})(typeof globalThis !== "undefined" ? globalThis : this);
