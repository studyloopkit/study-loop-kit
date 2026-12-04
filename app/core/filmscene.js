/* Study Loop Kit — the film's scene: the framed board, the top row, the caption pill and the illustrations that stand
 * on the board as actors (contract §8.23, film/README.md "The scene"). Pure: no DOM, no clock, no storage. Needs
 * app/core/film.js, filmsay.js and filmstage.js (loaded after them); the art packs come from app/filmkit.js
 * (SLK.filmkit.art, SLK.filmArt: GENERATED from film/art/<pack>/). Without this file a film still plays (no frame, no
 * top row, no caption layer, no actors).
 *
 * The 1280 × 720 stage (the MP4 is the stage at 1.5: 1920 × 1080):
 *   panel   the framed board (a look styles .fs-panel): 22 px from the sides, under the top row's line
 *   top     the top row over the panel's upper edge: the film's ribbon and the book's page chip on the reading-start
 *           side, the star counter (film/effects/star_reward) on the other
 *   area    where the board's content lives: SLK.film.AREA {x, y, w, h}; nothing of a slide, a layout or an effect's
 *           content goes outside it. A beat's illustrations and an effect's own room are cut out of it first
 *   cap     the caption pill at the foot, inside the frame, under the area: the sentence being said, the word being
 *           said lit, the words not said yet lighter; the host's name tag on it
 *
 * SLK.film.GEOM, SLK.film.AREA                     the numbers above
 * SLK.film.scenePlan(beat, lesson, ctx, opts) -> {area, room, actors: [{name, x, y, w, h, gx, gy, flip, …}], scene}
 *        area: the content's rectangle after the beat's illustrations ("art") and its effect's room (effect.json
 *        "room": {side: top | bottom | start | end | all, share}) took theirs; scene: a beat with illustrations or a
 *        moment and no part (no title card is drawn)
 * SLK.film.sceneActors(plan, beat, lesson, ctx, t, opts) -> html   the illustrations: each enters with a spring when its
 *        moment comes, breathes, stands on a soft contact shadow; "beat": true pulses like a heart, "glow": [x, y] a
 *        soft light pulsing at that point (a hand on a chest)
 * SLK.film.sceneFrame(ctx, opts) -> {html}         the panel
 * SLK.film.sceneTop(beat, lesson, ctx, opts) -> {html} | null
 * SLK.film.sceneCap(beat, ctx, u, opts) -> {html} | null    opts.cap = {chunks, who?, credit?}; u = 0..1 of the narration
 * SLK.film.cueOf(beat, lesson, word, nth?) -> t | null      when the voice says `word` (its nth time), 0..1 of the narration
 * SLK.film.honest(media, box) -> box               a book picture's box, never past its own pixels × 1.25 on a 1080p frame
 * SLK.film.art(ctx, name) -> {src, size, anchor, glow?, beat?, faces?} | null   ctx.art (the page's or the app's), else a pack
 * SLK.film.sceneCss
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.film = SLK.film || {};

  var GEOM = { w: 1280, h: 720, scale: 1.5, panel: { l: 22, t: 34, r: 22, b: 18 }, area: { x: 56, y: 78, w: 1168, h: 496 },
    cap: { bottom: 30, side: 60, host: 158, max: 1010 }, gap: 24 };
  var HONEST = 1.25 / GEOM.scale;  // stage px per photo px at most: 1.25 × its own pixels on the 1080p frame
  var ENTER = 0.7, STAGGER = 0.4;

  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function X() { return SLK.film.fx; }
  function esc(s) { return SLK.kit.esc(s); }
  function rect(r) { return { x: r.x, y: r.y, w: r.w, h: r.h }; }
  // a piece of `r` on one side (top | bottom | left | right), `size` px with the gap: [the piece, what is left]
  function cut(r, side, size) {
    var g = GEOM.gap, a = rect(r), b = rect(r);
    if (side === "top") { a.h = size; b.y = r.y + size + g; b.h = r.h - size - g; }
    else if (side === "bottom") { a.y = r.y + r.h - size; a.h = size; b.h = r.h - size - g; }
    else if (side === "left") { a.w = size; b.x = r.x + size + g; b.w = r.w - size - g; }
    else { a.x = r.x + r.w - size; a.w = size; b.w = r.w - size - g; }
    return [a, b];
  }
  function sideOf(word, rtl) { return word === "start" ? (rtl ? "right" : "left") : word === "end" ? (rtl ? "left" : "right") : word; }

  // ------------------------------------------------------------------ book pictures at their honest size

  function honest(m, box) {
    var z = m && Array.isArray(m.size) && m.size[0] > 0 && m.size[1] > 0 ? m.size : null;
    if (!z || !Array.isArray(box)) return box;
    var c = Array.isArray(m.crop) && m.crop.length === 4 ? m.crop : [0, 0, 100, 100];
    var pw = c[2] / 100 * z[0], ph = c[3] / 100 * z[1];
    return [Math.min(box[0], Math.round(pw * HONEST * 10) / 10), Math.min(box[1], Math.round(ph * HONEST * 10) / 10)];
  }

  // a book picture as a print "from my book": a white border, a little tilt, a page tag, its words under it; at its
  // honest size in `box` (o: {tilt: degrees, alt: false to leave the words out, move: css of the photo inside its
  // frame (a slow push), cls}) -> html (a figure as wide as the print; the caller places it), "" without an address
  var BOOK_WORD = { ar: "مِنْ كِتابي", fr: "Dans mon livre", en: "From my book" };
  function bookPrint(m, url, ctx, box, o) {
    var K = SLK.kit, F = SLK.film;
    o = isObj(o) ? o : {};
    if (!m || !url) return "";
    var hb = honest(m, box), pic = K.picture(m, url, { box: hb, cls: "fs-print-img" + (soft(m, hb) ? " fs-soft" : "") });
    if (!pic) return "";
    var z = printSize(m, box), alt = o.alt !== false && typeof m.alt === "string" && m.alt ? "<figcaption>" + K.show(m.alt, ctx) + "</figcaption>" : "";
    var tilt = typeof o.tilt === "number" ? o.tilt : (ctx.dir === "rtl" ? 1.6 : -1.6);
    return "<figure class=\"fs-print" + (o.cls ? " " + o.cls : "") + "\" style=\"width:" + X().n(z[0] + 24, 1) + "px" + (tilt ? ";transform:rotate(" + X().n(tilt, 2) + "deg)" : "") + "\">" +
      "<span class=\"fs-print-tag\">" + K.show(F.pick(ctx, BOOK_WORD), ctx) + "</span>" +
      "<div class=\"fs-print-clip\"><div class=\"fs-print-move\"" + (o.move ? " style=\"" + o.move + "\"" : "") + ">" + pic + "</div></div>" + alt + "</figure>";
  }
  // the photo's size inside its print for a box (its crop's proportions, honest)
  function printSize(m, box) {
    var hb = honest(m, box), z = m && Array.isArray(m.size) && m.size[0] > 0 && m.size[1] > 0 ? m.size : null;
    if (!z) return hb;
    var c = Array.isArray(m.crop) && m.crop.length === 4 ? m.crop : [0, 0, 100, 100], pw = c[2] / 100 * z[0], ph = c[3] / 100 * z[1];
    var k = Math.min(hb[0] / pw, hb[1] / ph);
    return [Math.round(pw * k * 10) / 10, Math.round(ph * k * 10) / 10];
  }

  // a book picture drawn larger than its own pixels on the 1080p frame (between × 1 and × 1.25) gets a very light
  // soften (0.5 px of the stage: 0.75 px of the frame): measured on halftone book scans drawn at × 1.25, a 0.8 px blur
  // takes away about 85 % of the print screen's dots (the high band of the picture's spectrum) for about a quarter of
  // its edges; a picture drawn at its own size or smaller is left as it is (the downscale already averages the dots)
  function soft(m, box) {
    var z = m && Array.isArray(m.size) && m.size[0] > 0 && m.size[1] > 0 ? m.size : null;
    if (!z || !Array.isArray(box)) return false;
    var c = Array.isArray(m.crop) && m.crop.length === 4 ? m.crop : [0, 0, 100, 100];
    return Math.min(box[0] / (c[2] / 100 * z[0]), box[1] / (c[3] / 100 * z[1])) * GEOM.scale > 1.02;
  }

  // ------------------------------------------------------------------ when the voice says a word

  function cueOf(beat, lesson, word, nth) {
    var F = SLK.film;
    if (!beat || typeof word !== "string" || !word || typeof F.cues !== "function") return null;
    var lang = isObj(lesson) && lesson.lang ? lesson.lang : "ar", say = F.cues(beat, lesson).say;
    if (!say || !Array.isArray(say.w)) return null;
    // a number is found as it is written or as the voice says it (40: «أَرْبَعون», « quarante »; a noun's case ending
    // ـون / ـين is the same word)
    var num = /^[0-9]+$/.test(word), fold = function (w) { var f = F.foldWord(w, lang); return num ? f.replace(/ين$/, "ون") : f; };
    var ws = F.sayTokens(beat.text).map(fold), forms = [word];
    if (num && SLK.voice && typeof SLK.voice.spoken === "function") { try { forms.push(SLK.voice.spoken(word, lang)); } catch (e) { /* the digits only */ } }
    var k = Math.max(1, Math.floor(+nth || 1)), best = null;
    forms.forEach(function (form) {
      var want = F.sayTokens(form).map(fold).filter(function (w) { return w; }), left = k;
      if (!want.length) return;
      for (var i = 0; i + want.length <= ws.length; i++) {
        var ok = true;
        for (var j = 0; j < want.length && ok; j++) ok = ws[i + j] === want[j];
        if (ok && --left === 0) { if (say.w[i] && (best === null || say.w[i][0] < best)) best = say.w[i][0]; return; }
      }
    });
    return best;
  }

  // ------------------------------------------------------------------ illustrations (art)

  // a sprite by name: the film's own (ctx.art: the unit's art/ folder, or the page's), else the first pack that has it
  function art(ctx, name) {
    if (typeof name !== "string" || !name) return null;
    var own = ctx && typeof ctx.art === "function" ? ctx.art(name) : null;
    if (isObj(own) && typeof own.src === "string" && own.src) return own;
    var packs = isObj(SLK.filmkit) && isObj(SLK.filmkit.art) ? SLK.filmkit.art : {}, pics = SLK.filmArt || {};
    var slash = name.indexOf("/"), only = slash > 0 ? name.slice(0, slash) : "", nm = slash > 0 ? name.slice(slash + 1) : name;
    var names = Object.keys(packs).sort();
    for (var i = 0; i < names.length; i++) {
      var p = packs[names[i]], s = isObj(p) && isObj(p.sprites) ? p.sprites[nm] : null;
      if ((only && names[i] !== only) || !isObj(s) || !isObj(pics[names[i]]) || typeof pics[names[i]][nm] !== "string") continue;
      return { src: pics[names[i]][nm], size: s.size, anchor: s.anchor, glow: s.glow, beat: !!s.beat, faces: s.faces, kind: s.kind };
    }
    return null;
  }
  function artList(beat, lesson, ctx) {
    var out = [], list = beat && Array.isArray(beat.art) ? beat.art.slice() : [];
    var map = Object.create(null);
    (isObj(lesson) && Array.isArray(lesson.items) ? lesson.items : []).forEach(function (it) { if (isObj(it) && typeof it.id === "string") map[it.id] = it; });
    ((beat && beat.items) || []).forEach(function (id) { if (map[id] && Array.isArray(map[id].art)) list = list.concat(map[id].art); });
    list.forEach(function (o) {
      if (typeof o === "string") o = { sprite: o };
      if (!isObj(o) || typeof o.sprite !== "string" || out.length >= 3) return;
      var spec = art(ctx, o.sprite);
      if (!spec) return;
      var z = Array.isArray(spec.size) && spec.size[0] > 0 && spec.size[1] > 0 ? spec.size : [300, 400];
      out.push({ o: o, spec: spec, name: o.sprite, ar: z[0] / z[1], an: Array.isArray(spec.anchor) && spec.anchor.length === 2 ? spec.anchor : [0.5, 1] });
    });
    return out;
  }
  // a box of height h for sprite a, standing on (cx, foot): never wider than maxw
  function stand(a, cx, foot, h, maxw) {
    var w = h * a.ar;
    if (maxw > 0 && w > maxw) { w = maxw; h = w / a.ar; }
    return { x: cx - a.an[0] * w, y: foot - a.an[1] * h, w: w, h: h };
  }

  function scenePlan(beat, lesson, ctx, opts) {
    var F = SLK.film, A = rect(GEOM.area), rtl = !!(ctx && ctx.dir === "rtl"), g = GEOM.gap;
    var kit = F.kit ? F.kit() : { effects: {} }, fxn = beat && typeof beat.effect === "string" ? beat.effect : "";
    var fx = fxn && isObj(kit.effects[fxn]) ? kit.effects[fxn] : null, rm = fx && isObj(fx.room) ? fx.room : null;
    var nparts = 0;
    try { nparts = F.parts(beat, lesson).length; } catch (e) { nparts = 0; }
    var arts = artList(beat, lesson, ctx);
    // a beat with no part: the title card (the first beat, or a beat with nothing to show), the recap, or a scene:
    // its illustrations and its moment are the board
    // a big host's column at the end of the reading line (opts.hostRoom: px from the stage's edge)
    if (opts && +opts.hostRoom > A.x) A = { x: rtl ? +opts.hostRoom : A.x, y: A.y, w: A.w - (+opts.hostRoom - A.x), h: A.h };
    var scene = !nparts && !(beat && beat.recap) && (arts.length > 0 || !!rm) && (opts && opts.index) > 0;
    var content = !scene, R = rect(A), room = null, actors = [], i, band = false;
    // an effect's own text (a text effect with params.text) stands in a band at the head of the area: the content
    // starts under it (the board is not scaled to make room)
    if (fx && fx.target === "text" && !rm && nparts > 0 && beat && isObj(beat.params) && typeof beat.params.text === "string" && beat.params.text.trim()) {
      R = cut(R, "top", 80)[1];
      band = true;
    }
    var floating = arts.filter(function (a) { return Array.isArray(a.o.at) && a.o.at.length === 2; });
    var placed = arts.filter(function (a) { return floating.indexOf(a) < 0; });
    var foot = function (r) { return r.y + r.h - 6; };
    // one illustration beside content: it stands as tall as the whole area (its column first), and an effect's band
    // (the foot or the head of the board) is cut from the content's part only
    // (a "wide" room, a key-word pill, keeps the whole width: the illustration then stands over it)
    var solo = content && placed.length === 1 && rm && !rm.wide && /^(top|bottom)$/.test(String(rm.side)) ? placed[0] : null;
    if (solo) {
      var sside = sideOf(solo.o.side === "start" ? "start" : "end", rtl), sh0 = R.h * (+solo.o.size > 0 ? +solo.o.size : 0.94);
      var scw = Math.min(sh0 * solo.ar, R.w * 0.36), sp0 = cut(R, sside, Math.round(scw));
      actors.push({ a: solo, box: stand(solo, sp0[0].x + sp0[0].w / 2, foot(sp0[0]), sh0, scw) });
      R = sp0[1];
      placed = [];
    }
    if (rm) {
      var sh = Math.min(0.8, Math.max(0.15, +rm.share || 0.3)), sd = sideOf(String(rm.side || "bottom"), rtl), pc;
      if (sd === "all") {
        if (content) { pc = cut(R, sideOf("start", rtl), Math.round(R.w * 0.56)); room = pc[0]; R = pc[1]; }
        else room = rect(R);
      } else {
        pc = cut(R, sd, Math.round((sd === "top" || sd === "bottom" ? R.h : R.w) * sh));
        room = pc[0]; R = pc[1];
      }
    }
    if (placed.length && !content) {
      if (rm && String(rm.side) === "all") {
        // the moment owns the board: the illustrations stand small in the upper corner at the end of the reading line
        placed.forEach(function (a, k) {
          var h = Math.min(R.h * (+a.o.size > 0 ? +a.o.size : 0.36), 240), w = h * a.ar;
          var cx = rtl ? R.x + 30 + w / 2 + k * (w + 18) : R.x + R.w - 30 - w / 2 - k * (w + 18);
          actors.push({ a: a, box: stand(a, cx, R.y + 8 + h * a.an[1], h, 0) });
        });
      } else {
        // the illustrations are the scene: side by side, the first at the reading start
        var n = placed.length, slot = R.w / n;
        placed.forEach(function (a, k) {
          var cx = rtl ? R.x + R.w - slot * (k + 0.5) : R.x + slot * (k + 0.5);
          if (n === 2) cx = R.x + R.w / 2 + (((k === 0) === rtl) ? 1 : -1) * R.w * 0.2;
          actors.push({ a: a, box: stand(a, cx, foot(R), R.h * (+a.o.size > 0 ? +a.o.size : 0.96), slot * 0.9) });
        });
      }
    } else if (placed.length === 1) {
      var a1 = placed[0], side = sideOf(a1.o.side === "start" ? "start" : "end", rtl), hh = R.h * (+a1.o.size > 0 ? +a1.o.size : 0.94);
      var cw = Math.min(hh * a1.ar, R.w * 0.4), pcs = cut(R, side, Math.round(cw));
      actors.push({ a: a1, box: stand(a1, pcs[0].x + pcs[0].w / 2, foot(pcs[0]), hh, cw) });
      R = pcs[1];
    } else if (placed.length > 1) {
      // two or three with content: they stand in an upper band, the content under them
      var bh = Math.round(R.h * 0.58), top = cut(R, "top", bh), m = placed.length;
      placed.forEach(function (a, k) {
        var fr = m === 2 ? (k === 0 ? 0.22 : 0.78) : [0.16, 0.84, 0.5][k], cx = rtl ? top[0].x + top[0].w * (1 - fr) : top[0].x + top[0].w * fr;
        actors.push({ a: a, box: stand(a, cx, foot(top[0]) + 4, (bh - 4) * (+a.o.size > 0 ? +a.o.size : 1), top[0].w * (m === 2 ? 0.36 : 0.26)) });
      });
      R = top[1];
    }
    floating.forEach(function (a) {
      var h = A.h * (+a.o.size > 0 ? +a.o.size : 0.5);
      actors.push({ a: a, box: stand(a, A.x + A.w * Math.min(1, Math.max(0, +a.o.at[0] || 0)), A.y + A.h * Math.min(1, Math.max(0, +a.o.at[1] || 0)), h, 0) });
    });
    var out = [];
    for (i = 0; i < actors.length; i++) {
      var q = actors[i], b = q.box, sp = q.a.spec, o = q.a.o;
      // it looks toward the middle of the board (a drawing that faces a side is mirrored when it stands on that side)
      var mid = b.x + b.w / 2 < A.x + A.w / 2 ? "right" : "left";
      var flip = typeof o.flip === "boolean" ? o.flip : (sp.faces === "left" || sp.faces === "right") && sp.faces !== mid;
      // a glow only where the script (or make) asks for one: "glow": true (the drawing's own point) or [x, y]
      var gl = Array.isArray(o.glow) && o.glow.length === 2 ? o.glow : o.glow === true && Array.isArray(sp.glow) && sp.glow.length === 2 ? sp.glow : null;
      var g0 = gl || (Array.isArray(sp.glow) && sp.glow.length === 2 ? sp.glow : [0.5, 0.45]);
      var gx = flip ? 1 - g0[0] : g0[0], gy = g0[1];
      out.push({ name: q.a.name, x: Math.round(b.x * 10) / 10, y: Math.round(b.y * 10) / 10, w: Math.round(b.w * 10) / 10, h: Math.round(b.h * 10) / 10,
        gx: Math.round((b.x + gx * b.w) * 10) / 10, gy: Math.round((b.y + gy * b.h) * 10) / 10, glow: !!gl, flip: flip,
        beat: typeof o.beat === "boolean" ? o.beat : !!sp.beat, src: sp.src, when: typeof o.when === "string" ? o.when : "", an: q.a.an, i: i });
    }
    return { area: R, room: room, actors: out, scene: scene, full: A, band: band };
  }

  // a heart's double beat (lub-dub) at `bpm`: 0..1 at s seconds
  function thump(s, bpm) {
    var T = 60 / (bpm || 72), u = ((s % T) + T) % T / T;
    var b = function (c, w) { var d = (u - c) / w; return d > -1 && d < 1 ? Math.pow(Math.cos(d * Math.PI / 2), 2) : 0; };
    return Math.max(b(0.1, 0.1), 0.7 * b(0.32, 0.1));
  }

  function sceneActors(plan, beat, lesson, ctx, t, opts) {
    if (!plan || !plan.actors.length) return "";
    var F = SLK.film, fx = X(), n = fx.n, light = !!(opts && opts.light), html = "";
    var base = beat && isObj(beat.say) && +beat.say.base > 0 ? +beat.say.base : (opts && +opts.base > 0 ? +opts.base : 8), s = t * base;
    plan.actors.forEach(function (a, k) {
      var at = a.when ? cueOf(beat, lesson, a.when) : null, start = at !== null ? Math.max(0, at * base - 0.15) : 0.05 + STAGGER * k;
      // the first beat's poster and a still (t = 1) show everyone; light mode: no motion
      var on = light ? (s >= start ? 1 : 0) : fx.clamp((s - start) / ENTER), e = light ? on : fx.settle(on, 0.5, 0.6, ENTER);
      if (on <= 0) return;
      var live = light ? 0 : 1, ph = k * 1.9;
      var bob = live * 2.2 * Math.sin(2 * Math.PI * s / 2.8 + ph), br = live * 0.012 * Math.sin(2 * Math.PI * s / 3.6 + ph);
      var th = a.beat && live ? thump(s, 76) : 0;
      var sc = (0.72 + 0.28 * e) * (1 + 0.05 * th), sy = 1 + br;
      var tf = "translateY(" + n(46 * (1 - e) + bob, 1) + "px) scale(" + n(sc, 4) + "," + n(sc * sy, 4) + ")";
      var st = "left:" + n(a.x, 1) + "px;top:" + n(a.y, 1) + "px;width:" + n(a.w, 1) + "px;height:" + n(a.h, 1) + "px;transform-origin:" + n(a.an[0] * 100, 1) + "% " + n(a.an[1] * 100, 1) + "%";
      var op = on < 1 ? ";opacity:" + n(Math.min(1, on * 2.2), 3) : "";
      var sh = "<i class=\"fs-actor-sh\" style=\"left:" + n(a.x + a.an[0] * a.w - a.w * 0.36, 1) + "px;top:" + n(a.y + a.an[1] * a.h - 9, 1) + "px;width:" + n(a.w * 0.72, 1) + "px" +
        (on < 1 || live ? ";opacity:" + n(Math.min(1, on * 1.6) * (1 - 0.1 * th), 3) : "") + "\"></i>";
      var glow = "";
      if (a.glow) {
        var gp = live ? thump(s, 76) : 0.5, gr = Math.max(34, a.h * 0.13);
        glow = "<i class=\"fs-actor-glow\" style=\"left:" + n((a.gx - a.x) - gr, 1) + "px;top:" + n((a.gy - a.y) - gr, 1) + "px;width:" + n(2 * gr, 1) + "px;height:" + n(2 * gr, 1) +
          "px;opacity:" + n(0.35 + 0.5 * gp, 3) + ";transform:scale(" + n(0.82 + 0.4 * gp, 3) + ")\"></i>";
      }
      html += (light ? "" : sh) + "<div class=\"fs-actor\" data-sprite=\"" + esc(a.name) + "\" style=\"" + st + ";transform:" + tf + op + "\">" +
        "<img class=\"fs-actor-img\" alt=\"\" src=\"" + esc(a.src) + "\"" + (a.flip ? " style=\"transform:scaleX(-1)\"" : "") + ">" + glow + "</div>";
    });
    return html ? "<div class=\"fs-actors\" aria-hidden=\"true\">" + html + "</div>" : "";
  }

  // ------------------------------------------------------------------ the frame, the top row

  function sceneFrame(ctx, opts) { return { html: "<i class=\"fs-panel\"></i>", style: "", cls: "" }; }

  var PAGE_WORD = { ar: "ص", fr: "p.", en: "p." };
  function sceneTop(beat, lesson, ctx, opts) {
    var F = SLK.film, K = SLK.kit, title = (opts && opts.title) || (isObj(lesson) && lesson.title) || "";
    var nparts = 0;
    try { nparts = F.parts(beat, lesson).length; } catch (e) { nparts = 0; }
    // the title card is its own heading: no ribbon over it
    if (!title || (!nparts && !(beat && beat.recap) && !(opts && opts.index > 0))) return null;
    var rtl = ctx.dir === "rtl", pages = "";
    var skills = isObj(lesson) && Array.isArray(lesson.skills) ? lesson.skills : [], map = Object.create(null);
    (isObj(lesson) && Array.isArray(lesson.items) ? lesson.items : []).forEach(function (it) { if (isObj(it) && typeof it.id === "string") map[it.id] = it; });
    ((beat && beat.items) || []).forEach(function (id) {
      var it = map[id];
      if (pages || !it) return;
      skills.forEach(function (s) { if (isObj(s) && s.id === it.skill && typeof s.pages === "string") pages = s.pages; });
    });
    if (!pages) skills.forEach(function (s) { if (!pages && isObj(s) && typeof s.pages === "string") pages = s.pages; });
    var short = F.headWords ? F.headWords(String(title), 38) : String(title);
    var chip = pages ? "<span class=\"fs-top-pg\" dir=\"ltr\"><i>" + esc(F.pick(ctx, PAGE_WORD)) + "</i> " + esc(K.digits(String(pages).slice(0, 12), ctx)) + "</span>" : "";
    return { html: "<div class=\"fs-top-in fs-top-" + (rtl ? "r" : "l") + "\" dir=\"" + esc(ctx.dir) + "\" lang=\"" + esc(ctx.lang) + "\">" +
      "<span class=\"fs-top-rib\">" + K.show(short, ctx) + "</span>" + chip + "</div>", style: "", cls: "" };
  }

  // ------------------------------------------------------------------ the caption pill

  function sceneCap(beat, ctx, u, opts) {
    var F = SLK.film, K = SLK.kit, c = opts && isObj(opts.cap) ? opts.cap : null;
    if (!c || !Array.isArray(c.chunks) || !c.chunks.length || c.hide) return null;
    var fx = X(), n = fx.n, rtl = ctx.dir === "rtl", host = !!c.host;
    var pos = "fs-cap-in fs-cap-" + (rtl ? "r" : "l") + (host ? " fs-cap-host" : "") + (c.host === "big" ? " fs-cap-big" : "");
    var who = typeof c.who === "string" && c.who ? "<b class=\"fs-cap-who\">" + K.show(c.who, ctx) + "</b>" : "";
    var room = c.host === "big" && opts && +opts.hostRoom > 226 ? " style=\"" + (rtl ? "left:" : "right:") + n(+opts.hostRoom, 0) + "px\"" : "";
    var open = function (st) { return "<div class=\"" + pos + "\"" + room + " dir=\"" + esc(ctx.dir) + "\" lang=\"" + esc(ctx.lang) + "\"><div class=\"fs-cap-pill\"" + (st ? " style=\"" + st + "\"" : "") + ">" + who + "<span class=\"fs-cap-tx\">"; };
    if (typeof c.credit === "string" && c.credit) return { html: open("") + "🎧 " + esc(c.credit) + "</span></div></div>", style: "", cls: "" };
    var map = beat && isObj(beat.say) && Array.isArray(beat.say.w) ? beat.say : null, base = map && +map.base > 0 ? +map.base : 8;
    u = fx.clamp(+u || 0);
    var counts = c.chunks.map(function (x) { return F.sayTokens(x).length; }), total = counts.reduce(function (a, b) { return a + b; }, 0);
    if (!map || map.w.length !== total) {
      // no word moments: the chunk by the letters, no word lit
      return { html: open("") + K.show(K.digits(F.captionAt(c.chunks, u), ctx), ctx) + "</span></div></div>", style: "", cls: "" };
    }
    var k = -1;
    for (var i = 0; i < total; i++) if (map.w[i][0] <= u) k = i;
    var ci = 0, acc = 0;
    while (ci < counts.length - 1 && Math.max(0, k) >= acc + counts[ci]) { acc += counts[ci]; ci++; }
    var ws = F.sayTokens(c.chunks[ci]), said = [], next = [], now = "";
    // the word being said stays lit until the next one starts (a short breath after it at a phrase end)
    var live = k >= 0 && u <= map.w[k][1] + 0.35 / base;
    ws.forEach(function (w, j) {
      var g = acc + j, word = K.show(K.digits(w, ctx), ctx);
      if (g < k || (g === k && !live)) said.push(word);
      else if (g === k) now = word;
      else next.push(word);
    });
    var html = (said.length ? "<span class=\"fs-cap-said\">" + said.join(" ") + "</span> " : "") +
      (now ? "<mark class=\"fs-cap-now\">" + now + "</mark>" : "") +
      (next.length ? (now || said.length ? " " : "") + "<span class=\"fs-cap-next\">" + next.join(" ") + "</span>" : "");
    // a new sentence slides in (the first one is there from the beat's first frame)
    var st = "";
    if (ci > 0 && !(opts && opts.light)) {
      var e = fx.clamp((u - map.w[acc][0]) * base / 0.22 + 0.4);
      if (e < 1) st = "opacity:" + n(e, 3) + ";transform:translateY(" + n(8 * (1 - e), 1) + "px)";
    }
    return { html: open(st) + html + "</span></div></div>", style: "", cls: "" };
  }

  SLK.film.GEOM = GEOM;
  SLK.film.AREA = GEOM.area;
  SLK.film.HONEST = HONEST;
  SLK.film.honest = honest;
  SLK.film.softPic = soft;
  SLK.film.bookPrint = bookPrint;
  SLK.film.printSize = printSize;
  SLK.film.cueOf = cueOf;
  SLK.film.art = art;
  SLK.film.scenePlan = scenePlan;
  SLK.film.sceneActors = sceneActors;
  SLK.film.sceneFrame = sceneFrame;
  SLK.film.sceneTop = sceneTop;
  SLK.film.sceneCap = sceneCap;
  SLK.film.sceneCss = [
    ".fs-frame,.fs-top,.fs-cap{position:absolute;inset:0;pointer-events:none}",
    /* the framed board: warm paper lit from its middle, a soft double border, a deep soft shadow on the backdrop */
    ".fs-panel{position:absolute;left:22px;right:22px;top:34px;bottom:18px;border-radius:30px;background:radial-gradient(ellipse 78% 74% at 50% 40%,#fffefb 0%,#fff9ec 56%,#fbefd8 100%);box-shadow:0 0 0 6px var(--fs-edge,#ecd2a4),0 0 0 9px rgba(255,255,255,.6),0 34px 60px -24px rgba(110,60,10,.6),inset 0 0 0 2px rgba(255,255,255,.95),inset 0 -10px 0 rgba(214,160,80,.10),inset 0 0 110px rgba(226,180,110,.16)}",
    ".fs-light .fs-panel{box-shadow:0 0 0 4px rgba(228,196,140,.7)}",
    /* the board's content never leaves the frame (a camera push, a card sliding in) */
    ".fs-board{clip-path:inset(34px 22px 18px 22px round 30px)}",
    ".fs-area{position:absolute}",
    ".fs-area>.sl,.fs-area>.fl>.sl,.fs-area .fl-card-in>.sl{padding:6px 8px 8px}",
    ".fs-area .fl-card-in{position:absolute;inset:0;transform-origin:50% 45%}",
    ".fs-area .fl-card-fit .sl{padding:2px 8px;justify-content:center}",
    /* the top row */
    ".fs-top-in{position:absolute;top:9px;display:flex;align-items:center;gap:12px;max-width:820px}",
    ".fs-top-r{right:46px}.fs-top-l{left:46px}",
    ".fs-top-rib{font-family:\"Baloo\",\"Readex\",system-ui,\"Geeza Pro\",sans-serif;font-weight:700;font-size:27px;line-height:48px;height:50px;padding:0 30px 2px;border-radius:999px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;background:linear-gradient(180deg,var(--fs-rib1,#1bb39c),var(--fs-rib2,#0d7a6b));box-shadow:0 12px 22px -12px rgba(0,70,60,.75),inset 0 2px 0 rgba(255,255,255,.35),inset 0 -4px 0 rgba(0,0,0,.15)}",
    ".fs-top-pg{font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;font-size:19px;line-height:34px;height:36px;padding:0 16px 2px;border-radius:999px;color:#6b3d00;white-space:nowrap;background:linear-gradient(#ffd97a,#ffb62a);box-shadow:0 8px 16px -9px rgba(120,60,0,.75),inset 0 -3px 0 rgba(0,0,0,.12)}",
    ".fs-top-pg i{font-style:normal;opacity:.75}",
    ".fs-light .fs-top-rib,.fs-light .fs-top-pg{box-shadow:none}",
    /* the caption pill: light on every look, the word being said lit, the words to come lighter */
    ".fs-cap-in{position:absolute;bottom:30px;left:60px;right:60px;display:flex;justify-content:center;pointer-events:none}",
    ".fs-cap-host.fs-cap-r{left:158px}.fs-cap-host.fs-cap-l{right:158px}",
    ".fs-cap-big.fs-cap-r{left:226px}.fs-cap-big.fs-cap-l{right:226px}",
    ".fs-cap-pill{position:relative;box-sizing:border-box;width:940px;max-width:100%;padding:9px 34px 13px;border-radius:26px;background:rgba(255,252,245,.97);box-shadow:0 18px 34px -16px rgba(90,50,10,.55),0 0 0 1px rgba(214,170,110,.28),inset 0 -4px 0 rgba(214,160,80,.16)}",
    ".fs-cap-tx{display:block;font-family:\"Readex\",system-ui,-apple-system,\"Segoe UI\",\"Geeza Pro\",\"Noto Sans Arabic\",Tahoma,sans-serif;font-weight:600;font-size:26px;line-height:1.52;text-align:center;color:#2a1d12;overflow-wrap:anywhere;max-height:80px;overflow:hidden}",
    ".fs-cap-next{color:rgba(42,29,18,.5)}",
    ".fs-cap-now{color:#2a1d12;background:linear-gradient(#ffd45e,#ffbf2f);border-radius:9px;padding:0 .18em .06em;margin:0 -.18em;box-shadow:0 2px 0 rgba(190,120,0,.25);-webkit-box-decoration-break:clone;box-decoration-break:clone}",
    ".fs-cap-who{position:absolute;top:-15px;z-index:1;font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;font-size:17px;line-height:26px;height:28px;padding:0 14px 2px;border-radius:999px;color:#fff;background:linear-gradient(180deg,var(--fs-rib1,#18a894),var(--fs-rib2,#0e7c6d));box-shadow:0 5px 10px -5px rgba(0,60,50,.7)}",
    ".fs-cap-r .fs-cap-who{right:30px}.fs-cap-l .fs-cap-who{left:30px}",
    ".fs-light .fs-cap-pill{box-shadow:0 0 0 2px rgba(214,170,110,.5)}",
    /* a book picture: a print from the child's own book */
    ".fs-print{position:relative;margin:0;padding:12px 12px 10px;border-radius:8px;background:#fff;box-shadow:0 22px 40px -18px rgba(60,40,10,.5),0 2px 6px rgba(60,40,10,.14),inset 0 0 0 1px rgba(60,40,10,.06);transform-origin:50% 40%}",
    ".fs-print-clip{position:relative;overflow:hidden;border-radius:3px;line-height:0;display:flex;justify-content:center}",
    ".fs-print-move{transform-origin:50% 45%}",
    ".fs-soft img,img.fs-soft{filter:blur(.5px)}",
    ".fs-light .fs-soft img,.fs-light img.fs-soft{filter:none}",
    ".fs-print figcaption{margin:8px 2px 0;font-size:21px;line-height:1.35;color:#4a4238;text-align:center;overflow-wrap:anywhere}",
    ".fs-print-tag{position:absolute;top:-15px;inset-inline-start:14px;z-index:1;font-family:\"Baloo\",\"Readex\",system-ui,sans-serif;font-weight:700;font-size:17px;line-height:26px;height:28px;padding:0 13px 2px;border-radius:8px;color:#6b3d00;background:linear-gradient(#ffe08a,#ffc94a);box-shadow:0 6px 10px -6px rgba(120,60,0,.7);transform:rotate(-2deg);white-space:nowrap}",
    ".fs-light .fs-print{box-shadow:none;border:2px solid #e4dccd}",
    /* illustrations */
    ".fs-actors{position:absolute;inset:0;pointer-events:none}",
    ".fs-actor{position:absolute}",
    ".fs-actor-img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;display:block;filter:drop-shadow(0 10px 12px rgba(90,50,10,.18))}",
    ".fs-actor-sh{position:absolute;height:18px;border-radius:50%;background:radial-gradient(closest-side,rgba(60,34,8,.30),rgba(60,34,8,0))}",
    ".fs-actor-glow{position:absolute;border-radius:50%;background:radial-gradient(closest-side,rgba(255,84,120,.85),rgba(255,84,120,.35) 45%,rgba(255,84,120,0));mix-blend-mode:multiply}",
    ".fs-light .fs-actor-img{filter:none}"
  ].join("\n");
})(typeof globalThis !== "undefined" ? globalThis : this);
