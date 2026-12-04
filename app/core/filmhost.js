/* Study Loop Kit — the film's host: a small character beside the board (contract §8.18, film/README.md "An avatar").
 * Pure: no DOM, no clock, no storage. Needs app/core/film.js and filmstage.js; the avatars themselves come from
 * app/filmkit.js (SLK.filmkit.avatars, SLK.filmAvatars[name].css: GENERATED from film/avatars/<name>/).
 * Twin of the choice: tools/slk_avatars.py pick (tests/test_avatars.py checks both on the same cases).
 *
 * The owner's audiences looked at a talking character instead of the board, and found characters everywhere too much
 * in maths. So the host: stands in the free margin at the end of the reading line (left in Arabic, right in French),
 * on the back plane (drawn under the board, which makes room for it: never on the board's content); is small and
 * still while the board explains (only its mouth moves, with the voice); is bigger on the title, points at a book
 * picture, steps up beside the ring when it is the child's turn, cheers on a star and the recap, waves goodbye at the
 * end; steps out of beats with a dense board or a stage effect that owns the margin. Light mode: one still pose.
 *
 * SLK.film.avatars() -> {name: avatar.json}
 * SLK.film.hostPick({device, script, kit, lesson, avatars?}) -> name | null
 *        the parent's choice on this device, then the film's "host", then the kit's (SLK.config.filmHost): "none" stops,
 *        "auto" / "" / an unknown name asks the next; in the end "auto" = the kit's own host (finch), none in maths
 * SLK.film.hostBeat(beat, lesson, index?) -> {on, role: title | recap | beat | explain, why}   is there a host on this beat, how big
 *        (explain: a layout whose layout.json says "host": "explain", on a beat that teaches; "off": none)
 * SLK.film.hostFrame(name, st, ctx) -> {html, room: {scale, origin}, box: {x, y, w, h}} | null
 *        st = {role, s (seconds into the beat), dur, first, last, talk: [a, b] | null (seconds the voice speaks),
 *        env ("0123…": the mouth levels of the recorded clip, 12.5 a second from talk[0]), text (the narration, for
 *        the mouth when no clip), point: [[a, b]] (seconds pointing at a picture), quiz: [base, think, reveal] | null,
 *        say (a word of the host's praise, shown in a small bubble while it cheers on a star), light, seed}
 * SLK.film.hostPersona(name) -> the avatar's character (avatar.json "persona", contract §8.22) | null
 * SLK.film.hostLine(name, kind, ctx, seed) -> one of its lines in the child's form (ctx.lang, ctx.g): greeting,
 *        signoff, turn, catchphrase; praise and retry hold several, the seed (a whole number) picks one; "" when
 *        the host has no such line in that language. Twin: tools/slk_avatars.py line
 *        (tests/fixtures/avatars/persona.json)
 * SLK.film.hostApply(out, beat, lesson, ctx, t, opts) -> out   (compose's last step: opts.host = {name, first, last,
 *        talk, env, text}; adds out.host and wraps the board in the room it makes)
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.film = SLK.film || {};

  var DEFAULT = "finch";
  // the host's height on the 1280 × 720 stage: about 40 % of the frame on the title, 37 % on the recap, 28 % at "your turn" and a
  // cheer; modest while the board explains (it stands in the caption's row, beside the pill: contract §8.23)
  var SIZE = { title: 300, recap: 264, beat: 118, turn: 204, explain: 124 };
  var BIG = 150;                                                 // from this height on, the board's area leaves it a column
  var TEACH = { callout: 1, fact: 1, diagram: 1, quran: 1 };
  var EDGE = 20, FOOT = 22, GAP = 26, LIFT = 160;               // margins; LIFT: above the countdown ring
  var MIN_ROOM = 0.82;
  // stage effects the host stays with (the others own the margin or the whole stage: the host steps out)
  var KEEP_FX = { push_in: 1, ken_burns: 1, part_banner: 1 };
  // boards that fill the stage: the host steps out of the beat
  var DENSE_TYPES = { compare: 1, source_doc: 1, passage: 1, classify: 1, match: 1, times_table: 1, column_arithmetic: 1 };
  var DENSE_WORDS = 45;
  var MOUTH_FPS = 12.5;

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function has(o, k) { return isObj(o) && Object.prototype.hasOwnProperty.call(o, k); }
  function X() { return SLK.film.fx; }
  function clamp(x, a, b) { a = a === undefined ? 0 : a; b = b === undefined ? 1 : b; return x < a ? a : x > b ? b : x; }
  function n(x, d) { var k = Math.pow(10, d === undefined ? 2 : d), v = Math.round((+x || 0) * k) / k; return String(v === 0 ? 0 : v); }
  // a small fixed hash of a text and a number (the same everywhere): 0 .. 1
  function hash(seed, i) {
    var h = 2166136261, s = String(seed) + ":" + i;
    for (var k = 0; k < s.length; k++) { h ^= s.charCodeAt(k); h = Math.imul ? Math.imul(h, 16777619) : (h * 16777619) | 0; }
    h ^= h >>> 13; h = Math.imul ? Math.imul(h, 1274126177) : (h * 1274126177) | 0; h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  function avatars() { var k = SLK.filmkit; return isObj(k) && isObj(k.avatars) ? k.avatars : {}; }
  function word(v) { return typeof v === "string" ? v.trim().toLowerCase() : ""; }

  // the host is a character (avatar.json "persona"): its own lines, in the child's form
  function hostPersona(name) {
    var sp = typeof name === "string" ? avatars()[name] : null;
    return sp && isObj(sp.persona) && isObj(sp.persona.lines) ? sp.persona : null;
  }
  function hostLine(name, kind, ctx, seed) {
    var p = hostPersona(name), l = String((ctx && ctx.lang) || "").slice(0, 2).toLowerCase();
    if (l !== "ar" && l !== "fr" && l !== "en") l = "en";
    var ls = p && isObj(p.lines[l]) ? p.lines[l] : null, v = ls && has(ls, kind) ? ls[kind] : null;
    if (Array.isArray(v)) {
      v = v.filter(function (x) { return typeof x === "string" && x.trim(); });
      var k = Math.floor(+seed || 0);
      v = v.length ? v[((k % v.length) + v.length) % v.length] : "";
    }
    if (typeof v !== "string" || !v.trim()) return "";
    var g = ctx && (ctx.g === "f" || ctx.g === "m") ? ctx.g : null;
    return String(SLK.film.gendered ? SLK.film.gendered(v, g) : v).replace(/\s+/g, " ").trim();
  }

  function hostPick(o) {
    o = isObj(o) ? o : {};
    var av = isObj(o.avatars) ? o.avatars : avatars(), list = [o.device, o.script, o.kit];
    for (var i = 0; i < list.length; i++) {
      var w = word(list[i]);
      if (!w || w === "auto") continue;
      if (w === "none") return null;
      if (has(av, w)) return w;
    }
    if (SLK.film.subjectOf && SLK.film.subjectOf(o.lesson) === "math") return null;
    return has(av, DEFAULT) ? DEFAULT : null;
  }

  function lessonItems(lesson) {
    var map = Object.create(null);
    (isObj(lesson) && Array.isArray(lesson.items) ? lesson.items : []).forEach(function (it) { if (isObj(it) && typeof it.id === "string" && !map[it.id]) map[it.id] = it; });
    return map;
  }

  function hostBeat(beat, lesson, index) {
    if (!isObj(beat)) return { on: false, role: "beat", why: "none" };
    if (beat.effect === "custom") return { on: false, role: "beat", why: "scene" };
    var fx = typeof beat.effect === "string" ? beat.effect : "", spec = fx && isObj(SLK.filmkit) && isObj(SLK.filmkit.effects) ? SLK.filmkit.effects[fx] : null;
    // (an effect that draws in its own room of the board's area, effect.json "room", leaves the host its corner)
    if (spec && spec.target === "stage" && !KEEP_FX[fx] && !isObj(spec.room)) return { on: false, role: "beat", why: "effect" };
    var map = lessonItems(lesson), ids = Array.isArray(beat.items) ? beat.items : [], shown = 0;
    for (var i = 0; i < ids.length; i++) {
      var it = map[ids[i]];
      if (!it) continue;
      shown++;
      if (DENSE_TYPES[it.type]) return { on: false, role: "beat", why: "dense" };
      var w = 0;
      try { w = SLK.film.itemWords(SLK.film.variant(it, lesson)); } catch (e) { w = 0; }
      if (w >= DENSE_WORDS) return { on: false, role: "beat", why: "dense" };
    }
    var media = SLK.film.mediaList ? SLK.film.mediaList(beat.media).length : 0;
    // a scene (no part, but illustrations or a moment in its own room: contract §8.23) is the board's, not the host's
    // (the film's first beat keeps its title card, and the host its big moment, whatever stands beside the title)
    var scene = index !== 0 && !shown && !media && !beat.recap && ((Array.isArray(beat.art) && beat.art.length > 0) || (spec && isObj(spec.room)));
    if (scene) return { on: true, role: "beat", why: "" };
    if (!shown && !media) return { on: true, role: beat.recap ? "recap" : "title", why: "" };
    // a layout says where the host goes (film/layouts/<name>/layout.json "host", contract §8.21): off (the board
    // fills the screen), or explain: a little bigger while the board teaches (a rule, a fact, a book picture), and it
    // points at each part as the voice names it; never on a question beat (the child looks at the question)
    var lay = typeof beat.layout === "string" && isObj(SLK.filmkit) && isObj(SLK.filmkit.layouts) ? SLK.filmkit.layouts[beat.layout] : null;
    if (lay && lay.host === "off") return { on: false, role: "beat", why: "layout" };
    if (lay && lay.host === "explain" && beat.quiz !== "ask") {
      var last = ids.length ? map[ids[ids.length - 1]] : null, teach = media > 0;
      ids.forEach(function (id) { if (map[id] && TEACH[map[id].type]) teach = true; });
      if (teach && !(last && /^(choice|truefalse|cloze)$/.test(last.type))) return { on: true, role: "explain", why: "" };
    }
    return { on: true, role: "beat", why: "" };
  }

  // the mouth: 0 = shut, 1..3 = more open. From the clip's levels when the film has a recorded voice; else from the
  // narration's sentences spread over the talking time (a short pause between two), syllables about 7 a second
  function mouth(st, s) {
    var tk = Array.isArray(st.talk) ? st.talk : null;
    if (!tk || s < tk[0] || s >= tk[1]) return 0;
    var u = s - tk[0];
    if (typeof st.env === "string" && st.env) {
      var c = st.env.charCodeAt(Math.floor(u * MOUTH_FPS)) - 48;
      return c >= 0 && c <= 3 ? c : 0;
    }
    var len = tk[1] - tk[0], ss = [];
    try { ss = SLK.film.sentences ? SLK.film.sentences(st.text || "") : []; } catch (e) { ss = []; }
    if (ss.length > 1) {
      var all = 0, acc = 0;
      ss.forEach(function (x) { all += Math.max(1, x.length); });
      for (var i = 0; i < ss.length - 1; i++) {
        acc += Math.max(1, ss[i].length);
        var cut = len * acc / all;
        if (u > cut - 0.16 && u < cut + 0.16) return 0;
      }
    }
    var syl = Math.floor(u * 7.2), r = hash(st.seed || "host", syl);
    if (r < 0.14) return 0;
    return r < 0.45 ? 1 : r < 0.8 ? 2 : 3;
  }

  // blinks: short, at irregular moments 2.2 to 5.2 s apart (fixed by the seed), never while talking
  function blinking(st, s) {
    var t = 1.1 + 1.4 * hash(st.seed || "host", "b0");
    for (var i = 1; i < 40 && t < s + 0.2; i++) {
      if (s >= t && s < t + 0.16) return true;
      t += 2.2 + 3.0 * hash(st.seed || "host", "b" + i);
    }
    return false;
  }

  function frames(spec, pose) { return isObj(spec.poses) && Array.isArray(spec.poses[pose]) ? spec.poses[pose].length : 0; }

  function hostFrame(name, st, ctx) {
    var spec = avatars()[name];
    if (!spec || !Array.isArray(spec.size)) return null;
    st = isObj(st) ? st : {};
    var F = X(), rtl = !!(ctx && ctx.dir === "rtl"), light = !!st.light, s = Math.max(0, +st.s || 0), D = +st.dur > 0 ? +st.dur : 8;
    var role = SIZE[st.role] ? st.role : "beat";
    // the question's stages from the beat's seconds: ask (the narration), think (your turn), reveal (the answer)
    var q = Array.isArray(st.quiz) && st.quiz.length === 3 ? st.quiz : null, stage = "", qp = 0, kq = 0;
    if (q) {
      if (s < q[0]) stage = "ask";
      else if (s < q[0] + q[1]) { stage = "think"; qp = (s - q[0]) / q[1]; }
      else { stage = "reveal"; qp = clamp((s - q[0] - q[1]) / q[2]); }
      // the ring (film/effects/countdown_ring): in over [0, 0.1] of the thinking time, away over [0.92, 1]
      if (stage === "think") kq = F.ease(clamp(qp / 0.1)) * (1 - F.easeInOut(clamp((qp - 0.92) / 0.08)));
      if (light) kq = kq > 0.5 ? 1 : 0;
    }
    // the question's room (SLK.film.quizRoom: the board steps aside from "your turn" to the end of the cheer): the
    // host is big in it, lifted above the ring while the ring is there
    var kr = q && typeof SLK.film.quizRoom === "function" ? SLK.film.quizRoom(stage, qp, light) : 0;
    var H = SIZE[role], aw = +spec.size[0] || 200, ah = +spec.size[1] || 240, W = H * aw / ah;
    if (kr > 0) { H = F.mix(SIZE[role], SIZE.turn, kr); W = H * aw / ah; }
    // the pose and its frame
    var pose = "idle", k = 0, m = light ? 0 : mouth(st, s), y = 0, rot = 0, sc = 1, op = 1, dx = 0;
    var pointing = false;
    (Array.isArray(st.point) ? st.point : []).forEach(function (w) { if (Array.isArray(w) && s >= w[0] && s < w[1]) pointing = true; });
    var bye = !!st.last && s >= D - 2.0 && s < D - 0.5;
    var cheer = (role === "recap" && s >= 0.25 && s < 1.75) || (stage === "reveal" && qp >= 0.3 && qp < 0.95);
    if (!light) {
      if (bye) { pose = frames(spec, "wave") ? "wave" : "cheer"; k = Math.floor((s - (D - 2.0)) * 4); }
      else if (cheer) { pose = "cheer"; k = Math.floor(s * 6); }
      else if (stage === "think" && frames(spec, "think")) { pose = "think"; k = Math.floor(s * 0.8); }
      else if ((stage === "think" || pointing) && frames(spec, "point")) { pose = "point"; k = m > 0 ? 1 : 0; }
      else if (m > 0) { pose = "talk"; k = m - 1; }
      else if (frames(spec, "blink") && blinking(st, s)) pose = "blink";
      var nf = frames(spec, pose);
      if (!nf) { pose = "idle"; nf = frames(spec, "idle"); }
      if (pose === "talk") k = Math.min(nf - 1, Math.round(k * (nf - 1) / 2));
      else k = ((k % nf) + nf) % nf;
      if (pose === "point" && nf < 2) k = 0;
      // motion: the entrance hop on the first beat, small hops while cheering, a lean toward the board when pointing,
      // the goodbye hop out at the very end; otherwise still
      if (st.first && s < 0.9) {
        var e = F.settle(clamp(s / 0.9), 0.42, 0.5, 0.9);
        y = (1 - e) * (H + 40);
        rot = (1 - e) * -10;
        op = clamp(s / 0.18);
      }
      if (cheer) {
        // a cheer is the host's big moment: small hops, and it grows a little (still clear of the board's room)
        var c0 = stage === "reveal" ? 0.3 : 0.25 / D, c1 = stage === "reveal" ? 0.95 : 1.75 / D, cu = stage === "reveal" ? qp : s / D;
        var bump = F.smooth(clamp((cu - c0) / ((c1 - c0) * 0.2))) * (1 - F.smooth(clamp((cu - c1) / ((c1 - c0) * 0.2) + 1)));
        y -= Math.abs(Math.sin(Math.PI * s * 2.2)) * 12;
        // (on a star it grows only as far as the question's column lets a wide character: never onto the board)
        var grow = stage === "reveal" ? Math.min(0.14, Math.max(0, 2 * (((SLK.film.QUIZ_COL || 216) - EDGE - 2) / W - 1))) : 0.14;
        sc = 1 + grow * bump;
      }
      if (pointing || stage === "think") dx = 6;
      if (st.last && s >= D - 0.5) {
        var u = clamp((s - (D - 0.5)) / 0.5);
        y += F.easeIn(u) * (H + 60);
        op = 1 - u;
      }
    }
    var lift = q ? LIFT * kq : 0;
    // where it stands: the end of the reading line (left in Arabic), its feet on the stage's foot
    var flip = (spec.faces === "left") === rtl; // the drawing must look toward the board
    var x0 = EDGE + dx, bottom = FOOT + lift;
    var cls = "fs-host-in fs-host-" + (rtl ? "l" : "r");
    var style = (rtl ? "left:" : "right:") + n(x0, 1) + "px;bottom:" + n(bottom, 1) + "px;width:" + n(W, 1) + "px;height:" + n(H, 1) + "px";
    var tf = [];
    if (y) tf.push("translateY(" + n(y, 1) + "px)");
    if (rot) tf.push("rotate(" + n(rtl ? -rot : rot, 2) + "deg)");
    if (sc !== 1) tf.push("scale(" + n(sc, 3) + ")");
    if (tf.length) style += ";transform:" + tf.join(" ");
    if (op < 1) style += ";opacity:" + n(Math.max(0, op), 3);
    var anc = Array.isArray(spec.anchor) ? spec.anchor : [0.5, 1];
    // the shadow stays on the floor while the host hops (it shrinks as the feet leave it)
    var shadow = light ? "" : "<i class=\"fs-host-sh\" style=\"left:" + n(+anc[0] * 100, 1) + "%;bottom:" + n((1 - (+anc[1])) * H - 7, 1) + "px" +
      (y < 0 ? ";transform:translateY(" + n(-y / sc, 1) + "px) scale(" + n(1 - Math.min(0.4, -y / 60), 3) + ")" : "") + "\"></i>";
    var art = "<i class=\"fs-host-art av-" + name + " av-" + name + "-" + pose + "-" + k + "\"" + (flip ? " style=\"transform:scaleX(-1)\"" : "") + "></i>";
    // a word of the host's own praise while it cheers on a star (never in light mode: one still pose)
    var say = "";
    if (!light && cheer && stage === "reveal" && typeof st.say === "string" && st.say) {
      var ks = F.ease(clamp((qp - 0.3) / 0.1)) * (1 - F.easeIn(clamp((qp - 0.86) / 0.09)));
      say = "<b class=\"fs-host-say\" dir=\"" + (rtl ? "rtl" : "ltr") + "\" style=\"opacity:" + n(ks, 3) + ";transform:scale(" + n(0.6 + 0.4 * ks, 3) + ")\">" + SLK.kit.esc(st.say) + "</b>";
    }
    var html = "<div class=\"" + cls + "\" style=\"" + style + "\" data-pose=\"" + pose + "\">" + shadow + art + say + "</div>";
    // no room is taken by scaling the board any more (contract §8.23): a modest host stands in the caption's row, a
    // big one in the column the board's area leaves it (hostRoom), the question's host in the question's room
    var scale = 1;
    var bx = rtl ? x0 : 1280 - x0 - W;
    return { html: html, room: { scale: +n(scale, 4), origin: rtl ? "100% 0" : "0 0" }, box: { x: +n(bx - W * (sc - 1) / 2, 1), y: +n(720 - bottom - H * sc, 1), w: +n(W * sc, 1), h: +n(H * sc, 1) }, pose: pose };
  }

  function hostApply(out, beat, lesson, ctx, t, opts) {
    var h = opts && opts.host;
    if (!isObj(h) || typeof h.name !== "string" || !avatars()[h.name] || !out) return out;
    var hb = hostBeat(beat, lesson, opts && opts.index);
    if (!hb.on) return out;
    var base = +opts.base > 0 ? +opts.base : +opts.seconds > 0 ? +opts.seconds : 8;
    var q = isObj(opts.quiz) && opts.quiz.type ? opts.quiz : null;
    var D = base + (q ? (+q.think || 0) + (+q.reveal || 0) : 0), s = clamp(+t || 0) * D;
    // a book picture: the host points at it while the part comes in
    var point = [];
    try {
      var sp = SLK.film.split(beat, lesson, 0);
      (sp.parts || []).forEach(function (p, i) {
        if (p.kind === "pic") point.push([sp.cuts[i] * base + 0.35, sp.cuts[i] * base + 2.3]);
        else if (hb.role === "explain" && i > 0) point.push([sp.cuts[i] * base + 0.2, sp.cuts[i] * base + 1.8]);
      });
    } catch (e) { point = []; }
    var r = hostFrame(h.name, { role: hb.role, s: s, dur: D, first: !!h.first, last: !!h.last, talk: Array.isArray(h.talk) ? h.talk : null,
      env: typeof h.env === "string" ? h.env : "", text: typeof h.text === "string" ? h.text : (beat && beat.text) || "", point: point,
      quiz: q ? [base, +q.think || 0, +q.reveal || 0] : null, light: !!opts.light, seed: String((beat && beat.id) || "") + ":" + (opts.index || 0),
      say: q && q.mode !== "ask" ? hostLine(h.name, "praise", ctx, Math.max(0, Math.floor(+opts.stars || 0))) : "" }, ctx);
    if (!r) return out;
    // the back plane: when the camera pushes in (push_in), the host softens with the background
    var bs = out.bg && typeof out.bg.style === "string" ? /filter:[^;]*/.exec(out.bg.style) : null;
    out.host = { html: r.html, style: bs ? bs[0] : "", cls: "" };
    if (r.room.scale < 1) {
      out.board.html = "<div class=\"fs-host-room\" style=\"transform-origin:" + r.room.origin + ";transform:scale(" + r.room.scale + ")\">" + out.board.html + "</div>";
    }
    return out;
  }

  // the column (px of the stage, from its edge at the end of the reading line) a big host needs on this beat: the
  // board's area leaves it (SLK.film.scenePlan); 0 for a modest host or none
  function hostRoom(beat, lesson, opts) {
    var h = opts && opts.host, spec = isObj(h) && typeof h.name === "string" ? avatars()[h.name] : null;
    if (!spec || !Array.isArray(spec.size)) return 0;
    var hb = hostBeat(beat, lesson, opts && opts.index), H = SIZE[hb.role] || 0;
    if (!hb.on || H < BIG) return 0;
    return Math.round(EDGE + H * (+spec.size[0] || 200) / (+spec.size[1] || 240) + GAP);
  }

  SLK.film.avatars = avatars;
  SLK.film.hostRoom = hostRoom;
  SLK.film.hostPick = hostPick;
  SLK.film.hostBeat = hostBeat;
  SLK.film.hostFrame = hostFrame;
  SLK.film.hostApply = hostApply;
  SLK.film.hostPersona = hostPersona;
  SLK.film.hostLine = hostLine;
  SLK.film.HOST = { DEFAULT: DEFAULT, SIZE: SIZE, KEEP_FX: KEEP_FX, DENSE_TYPES: DENSE_TYPES, DENSE_WORDS: DENSE_WORDS };
  SLK.film.hostCss = [
    ".fs-host{pointer-events:none}",
    ".fs-host-room{position:absolute;inset:0}",
    ".fs-host-in{position:absolute;transform-origin:50% 100%}",
    ".fs-host-art{position:absolute;inset:0;background-repeat:no-repeat;background-position:50% 100%;background-size:contain;image-rendering:auto}",
    ".fs-host-sh{position:absolute;width:62%;height:16px;margin-left:-31%;border-radius:50%;background:radial-gradient(closest-side,rgba(24,32,40,.26),rgba(24,32,40,0))}",
    ".fs-light .fs-host-sh{display:none}",
    ".fs-host-say{position:absolute;bottom:100%;margin-bottom:8px;width:max-content;max-width:150px;padding:5px 10px;border-radius:14px;background:#fff;color:#1d2a33;border:2px solid #1d2a33;font-weight:700;font-size:18px;line-height:1.3;text-align:center;box-shadow:0 3px 0 rgba(24,32,40,.16)}",
    ".fs-host-l .fs-host-say{left:0;transform-origin:0 100%}",
    ".fs-host-r .fs-host-say{right:0;transform-origin:100% 100%}"
  ].join("\n");
})(typeof globalThis !== "undefined" ? globalThis : this);
