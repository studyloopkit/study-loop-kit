/* Study Loop Kit — SLK.act: the motion of a component's film slide (contract §4, §8.7). Pure: no DOM, no clock, no
 * storage; every value a function of the slide's progress, so a frame is the same however it is reached (seek-safe,
 * the MP4 export draws the full motion). `python3 slk.py bundle` puts this file in app/components.js (after the
 * conventions), so every page that draws slides has it; it also loads alone.
 *
 * The content ACTS instead of fading in: a card flies from the pool into its column, a line draws itself to its
 * partner, a chip drops onto the time line, a verdict is stamped, a word slides into its gap. Each slide.js keeps its
 * teaching order and its timing (SLK.film.steps / phase); SLK.act only shapes how a part arrives.
 *
 * Rules every helper keeps:
 *   - at p >= 1 it returns "" (no style, no class, no element): t = 1 is exactly the slide at rest, as before;
 *   - at p <= 0 it returns ` style="opacity:0"` (the part is not there yet: the tests' teaching-order check reads it);
 *   - in between, the style carries `--a:1`, so light mode (`.slk-light`, reduced motion) drops the movement and
 *     keeps only the fade (SLK.act.css: transform none, lines drawn whole, no clip): the end state or a simple fade,
 *     never a blank frame.
 *
 * Numbers
 *   SLK.act.clamp(x) · n(x) (a short number, 3 decimals, no "-0") · ease(x) (cubic out) · smooth(x) · inOut(x)
 *   SLK.act.spring(u, response, damping)   the unit step response of a spring at u seconds
 *   SLK.act.settle(p, k?)                   0 -> 1 with a small overshoot, exactly 1 at p = 1 (k: 0 soft .. 1 bouncy)
 *   SLK.act.back(p, s?)                     ease-out-back: overshoots by s (default 1.6) then rests at 1
 *   SLK.act.bump(p)                         0 -> 1 -> 0 (a pulse inside a window), 0 outside
 *   SLK.act.pulse(t, a, b, k?)              k soft bumps between a and b (0 at both ends and outside)
 *   SLK.act.count(p, from, to)              the whole number reached at p (a counter that runs)
 *   SLK.act.lerp(a, b, u)
 *   SLK.act.side(ctx)                       +1 when the reading starts on the left (ltr), -1 on the right (rtl)
 * Timing
 *   SLK.act.stagger(t, n, from?, to?, len?) -> [raw 0..1 per part]: the parts one after the other between from and to
 *        (default 0.12 .. 0.9), each over `len` of the slide (default min(85 % of its slot, 0.18)); the same slots as
 *        SLK.film.steps, NOT eased (each act shapes its own curve)
 *   SLK.act.win(t, a, b)                    the raw 0..1 of t between a and b
 * Styles (an attribute string to put in a tag: "" at rest, ` style="opacity:0"` before)
 *   SLK.act.move(p, o)   the general act: o = {x, y (px the part starts away from its place), s (its start scale),
 *        r (its start rotation, deg), rx (its start tilt back, deg, in perspective), lift (px of an arc over the way), fade (share of p for the fade, default .35),
 *        curve: "settle" | "back" | "ease" (default settle), origin (transform-origin), extra (more css)}
 *   SLK.act.drop(p, dy?)     falls dy px (default 36) onto its place and settles (a digit, a chip, an answer)
 *   SLK.act.land(p, dy?)     a written answer (a digit, a word in a gap) falls dy px (default 30) a little large and
 *                            settles in its box: inline text, so it is an inline-block while it moves
 *   SLK.act.flip(p)          turns down like a card flipped onto the board (rotateX -75° -> 0)
 *   SLK.act.rise(p, dy?)     comes up dy px (default 22) and settles (a statement, an option, a row)
 *   SLK.act.slide(p, ctx, dx?) comes in from the reading start side (dx px, default 46) and settles
 *   SLK.act.pop(p, s0?)      grows from s0 (default .4) with an overshoot (a label, a badge, a box)
 *   SLK.act.stamp(p)         slams down from 1.7× with a twist and settles (a verdict, a tick)
 *   SLK.act.unfold(p, origin?) opens from a thin strip (scaleY .06 -> 1, origin default "50% 0")
 *   SLK.act.grow(p, ctx|origin) scaleX 0 -> 1 from the reading start (a bar, an arrow)
 *   SLK.act.wipe(p, ctx)     uncovers from the reading start (clip-path), for a line of text
 *   SLK.act.fade(p)          opacity only
 *   SLK.act.drawAttr(p)      for an SVG path or line: ` pathLength="1" style="stroke-dasharray:1 1;stroke-dashoffset:…"`
 *                            (drawn from its start), "" at rest, ` style="opacity:0"` before
 *   SLK.act.css              the light-mode rule (each choreographed slide's css ends with it)
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};

  function clamp(x) { x = +x; return !(x > 0) ? 0 : x > 1 ? 1 : x; }
  function n(x) { var v = Math.round((+x || 0) * 1000) / 1000; return String(v === 0 ? 0 : v); }
  function ease(x) { x = clamp(x); return 1 - Math.pow(1 - x, 3); }
  function smooth(x) { x = clamp(x); return x * x * (3 - 2 * x); }
  function inOut(x) { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function lerp(a, b, u) { return a + (b - a) * u; }
  function spring(u, response, damping) {
    if (u <= 0) return 0;
    var w = 2 * Math.PI / (response || 0.4), z = damping === undefined ? 0.8 : damping;
    if (z >= 1) return 1 - Math.exp(-w * u) * (1 + w * u);
    var wd = w * Math.sqrt(1 - z * z);
    return 1 - Math.exp(-z * w * u) * (Math.cos(wd * u) + (z * w / wd) * Math.sin(wd * u));
  }
  // a spring over p (the part's own window, about half a second) that rests exactly at 1 when p = 1
  function settle(p, k) {
    if (p >= 1) return 1;
    if (p <= 0) return 0;
    var b = k === undefined ? 0.5 : clamp(k), damp = 0.78 - 0.3 * b;
    var s = spring(p * 0.95, 0.42, damp), tail = smooth((p - 0.8) / 0.2);
    return s + (1 - s) * tail;
  }
  function back(p, s) {
    if (p >= 1) return 1;
    if (p <= 0) return 0;
    var c = s === undefined ? 1.6 : s, u = p - 1;
    return 1 + (c + 1) * u * u * u + c * u * u;
  }
  function bump(p) { return p <= 0 || p >= 1 ? 0 : Math.sin(Math.PI * p); }
  function pulse(t, a, b, k) {
    if (!(t > a && t < b)) return 0;
    var u = (t - a) / (b - a) * (k || 2), s = Math.sin(Math.PI * u);
    return s * s;
  }
  function count(p, from, to) { return Math.round(lerp(+from || 0, +to || 0, clamp(p))); }
  function side(ctx) { return ctx && ctx.dir === "rtl" ? -1 : 1; }
  function win(t, a, b) { return b <= a ? (t >= b ? 1 : 0) : clamp((t - a) / (b - a)); }
  function stagger(t, count, from, to, len) {
    var a = from === undefined ? 0.12 : from, b = to === undefined ? 0.9 : to, out = [];
    if (!(count > 0)) return out;
    var slot = (b - a) / count, L = len === undefined ? Math.min(slot * 0.85, 0.18) : len;
    for (var i = 0; i < count; i++) out.push(win(t, a + slot * i, a + slot * i + L));
    return out;
  }

  var HIDE = " style=\"opacity:0\"";
  function curveOf(name, p) { return name === "back" ? back(p) : name === "ease" ? ease(p) : settle(p, name === "soft" ? 0.1 : 0.5); }
  // the general act: from an offset (x, y px), a scale and a rotation to the part's own place, with a quick fade
  function move(p, o) {
    if (p >= 1) return "";
    if (!(p > 0)) return HIDE;
    o = o || {};
    var k = curveOf(o.curve, p), rest = 1 - k, op = clamp(p / (o.fade || 0.35)), tr = [];
    var x = (+o.x || 0) * rest, y = (+o.y || 0) * rest - (+o.lift || 0) * Math.sin(Math.PI * clamp(p));
    if (x || y) tr.push("translate(" + n(x) + "px," + n(y) + "px)");
    if (o.s !== undefined && +o.s !== 1) tr.push("scale(" + n(lerp(+o.s, 1, k)) + ")");
    if (o.sy !== undefined) tr.push("scaleY(" + n(Math.max(0, lerp(+o.sy, 1, k))) + ")");
    if (o.r) tr.push("rotate(" + n(+o.r * rest) + "deg)");
    if (o.rx) tr.unshift("perspective(900px) rotateX(" + n(+o.rx * rest) + "deg)");
    var st = (op < 1 ? "opacity:" + n(op) + ";" : "") + (tr.length ? "transform:" + tr.join(" ") + ";" : "") +
      (tr.length && o.origin ? "transform-origin:" + o.origin + ";" : "") + (o.extra || "") + "--a:1";
    return " style=\"" + st + "\"";
  }
  function drop(p, dy) { return move(p, { y: -(dy === undefined ? 36 : dy), fade: 0.3 }); }
  function land(p, dy) { return move(p, { y: -(dy === undefined ? 30 : dy), s: 1.35, fade: 0.3, extra: "display:inline-block;" }); }
  function flip(p) { return move(p, { rx: -75, y: -10, fade: 0.3, curve: "soft", origin: "50% 0" }); }
  function rise(p, dy) { return move(p, { y: dy === undefined ? 22 : dy, curve: "soft" }); }
  function slideIn(p, ctx, dx) { return move(p, { x: -side(ctx) * (dx === undefined ? 46 : dx), curve: "soft" }); }
  function pop(p, s0) { return move(p, { s: s0 === undefined ? 0.4 : s0, curve: "back", fade: 0.25 }); }
  function stamp(p) { return move(p, { s: 1.7, r: -12, curve: "settle", fade: 0.2 }); }
  function unfold(p, origin) { return move(p, { sy: 0.06, origin: origin || "50% 0", fade: 0.3, curve: "soft" }); }
  function grow(p, how) {
    if (p >= 1) return "";
    if (!(p > 0)) return HIDE;
    var origin = typeof how === "string" ? how : side(how) < 0 ? "100% 50%" : "0 50%";
    return " style=\"transform:scaleX(" + n(inOut(p)) + ");transform-origin:" + origin + ";--a:1\"";
  }
  function wipe(p, ctx) {
    if (p >= 1) return "";
    if (!(p > 0)) return HIDE;
    var c = n((1 - ease(p)) * 100);
    return " style=\"clip-path:inset(0 " + (side(ctx) < 0 ? "0 0 " + c + "%" : c + "% 0 0") + ");--a:1\"";
  }
  function fade(p) {
    if (p >= 1) return "";
    if (!(p > 0)) return HIDE;
    return " style=\"opacity:" + n(p) + "\"";
  }
  function drawAttr(p) {
    if (p >= 1) return "";
    if (!(p > 0)) return HIDE;
    var d = inOut(p);
    return " pathLength=\"1\" style=\"stroke-dasharray:1 1;stroke-dashoffset:" + n(1 - d) + (p < 0.15 ? ";opacity:" + n(p / 0.15) : "") + ";--a:1\"";
  }

  SLK.act = {
    clamp: clamp, n: n, ease: ease, smooth: smooth, inOut: inOut, lerp: lerp, spring: spring, settle: settle, back: back,
    bump: bump, pulse: pulse, count: count, side: side, win: win, stagger: stagger,
    move: move, drop: drop, land: land, flip: flip, rise: rise, slide: slideIn, pop: pop, stamp: stamp, unfold: unfold, grow: grow, wipe: wipe,
    fade: fade, drawAttr: drawAttr,
    // light mode (reduced motion): the part stands in its place and only fades; a line is drawn whole
    css: ".slk-light .sl [style*=\"--a:\"]{transform:none!important;clip-path:none!important;stroke-dashoffset:0!important}"
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
