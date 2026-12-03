// beat-motion engine. Every export is a pure function of time.
// No CSS transitions, no timers, no state carried between frames: seek(t) owns every pixel.
// Load as a classic script; everything lands on window.M.
(function () {
  const TAU = Math.PI * 2;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, u) => a + (b - a) * u;
  const inv = (a, b, x) => (b === a ? 0 : clamp((x - a) / (b - a)));

  // ---------------------------------------------------------------- springs
  // A spring is {response, damping}: response = period in seconds of the undamped
  // oscillation (Apple/SwiftUI convention), damping = ratio (1 = critical, no overshoot).
  // damping 0.82..0.9 gives the "tiny overshoot at most" look (<1.5%). Below 0.75 is bouncy: banned.
  // Speed communicates weight (motion-principles): fast 0.15-0.3 s = energy, medium 0.3-0.5 = professional,
  // slow 0.5-0.8 = gravity/luxury, very slow 0.8-2 = cinematic. Settle time ~= 1.1 x response for these dampings.
  // Vary them: no more than 2 independent moves per scene on the same preset; slowest scene ~3x the fastest.
  const SPRING = {
    fast: { response: 0.2, damping: 0.88 },     // energy, urgency: ticks, chips, UI feedback
    snappy: { response: 0.28, damping: 0.86 },  // press feedback, knobs, leading edges
    smooth: { response: 0.42, damping: 0.9 },   // container morphs
    soft: { response: 0.6, damping: 0.95 },     // camera, trailing edges
    crit: { response: 0.35, damping: 1 },
    slow: { response: 0.75, damping: 0.97 },    // gravity, luxury: hero reveals, lockups
    cinematic: { response: 1.4, damping: 1 },   // atmosphere: camera drifts, big pulls
  };
  const sp = s => (typeof s === 'string' ? SPRING[s] : s) || SPRING.smooth;

  // General closed form: position at time u after release from x0 with velocity v0, target xt.
  function springAt(u, x0, v0, xt, s) {
    const { response, damping: z } = sp(s), w = TAU / response, A = x0 - xt;
    if (u <= 0) return x0;
    if (z >= 1) { const B = v0 + w * A; return xt + (A + B * u) * Math.exp(-w * u); }
    const wd = w * Math.sqrt(1 - z * z), B = (v0 + z * w * A) / wd;
    return xt + Math.exp(-z * w * u) * (A * Math.cos(wd * u) + B * Math.sin(wd * u));
  }
  // Unit step response 0 -> 1.
  const step = (u, s) => (u <= 0 ? 0 : springAt(u, 0, 0, 1, s));
  // Settling time to within eps of target (for planning; a rest needs this long before a loop seam).
  function settleTime(s, eps = 0.002) { const { response, damping: z } = sp(s); return -Math.log(eps) / (Math.min(z, 1) * TAU / response); }

  // ---------------------------------------------------------------- tracks
  // A value that retargets many times is the SUM of one spring per change:
  //   v(t) = v0 + sum_i (v_i - v_{i-1}) * step(t - t_i)
  // Linear superposition keeps it a pure function of t, and velocity stays continuous
  // through every retarget. keys: [[t, value, spring?], ...] sorted by t.
  // Numbers or arrays of numbers (colors, rects) are both accepted.
  // LOOP: set M.LOOP = T and every track also sums the previous cycle's changes, so
  // v(0) == v(T) exactly (we evaluate at t mod T) and the seam is continuous.
  function track(v0, keys, dflt = 'smooth') {
    const vec = Array.isArray(v0), ch = []; let prev = v0;
    for (const [t, v, s] of keys) { ch.push({ t, d: vec ? v.map((x, k) => x - prev[k]) : v - prev, s: s || dflt }); prev = v; }
    const closed = vec ? prev.every((x, j) => Math.abs(x - v0[j]) < 1e-9) : Math.abs(prev - v0) < 1e-9;
    const f = t => {
      const L = M.LOOP, tt = L ? ((t % L) + L) % L : t;
      const out = vec ? v0.slice() : [v0];
      for (const c of ch) for (let k = 0; k < (L ? 2 : 1); k++) {
        const g = step(tt - c.t + k * L, c.s); if (!g) continue;
        if (vec) for (let j = 0; j < out.length; j++) out[j] += c.d[j] * g; else out[0] += c.d * g;
      }
      if (L && !closed) throw new Error('loop track must end on its start value: ' + JSON.stringify([v0, prev]));
      return vec ? out : out[0];
    };
    f.keys = keys; f.final = prev; return f;
  }

  // Two edges on different springs: the edge moving forward rides the snappy spring,
  // the edge being pulled rides the soft one, so the shape stretches ahead then catches up.
  // keys: [[t, [left, right]], ...]. Used for the liquid tab indicator and the toggle knob.
  function edges(lr0, keys, lead = 'snappy', trail = 'soft') {
    const L = [], R = []; let p = lr0;
    for (const [t, lr] of keys) {
      const right = lr[0] + lr[1] > p[0] + p[1];
      L.push([t, lr[0], right ? trail : lead]); R.push([t, lr[1], right ? lead : trail]); p = lr;
    }
    const l = track(lr0[0], L), r = track(lr0[1], R);
    return t => { const a = l(t), b = r(t); return [Math.min(a, b), Math.max(a, b)]; };
  }

  // ---------------------------------------------------------------- drags
  // Direct manipulation. Before press: base(t). While held: map(cursor(t)) exactly.
  // After release: spring from wherever it was (with its release velocity) to target.
  function drag({ base, press, release, map, target, spring = 'snappy' }) {
    const dt = 1 / 240;
    return t => {
      if (t < press) return base(t);
      if (t <= release) return map(t);
      const x0 = map(release), v0 = (map(release) - map(release - dt)) / dt;
      const xt = typeof target === 'function' ? target(t) : target;
      return springAt(t - release, x0, v0, xt, spring);
    };
  }
  // Rubber band past a limit (iOS formula). x beyond max is compressed; d = the dimension.
  function rubber(x, min, max, d, c = 0.55) {
    if (x > max) { const o = x - max; return max + (1 - 1 / (o * c / d + 1)) * d; }
    if (x < min) { const o = min - x; return min - (1 - 1 / (o * c / d + 1)) * d; }
    return x;
  }

  // ---------------------------------------------------------------- content swap
  // Text/icons inside a morphing container each own an enter and exit window, or they overlap.
  // Exit is fast and starts at the swap; enter waits `gap` so the old content is mostly gone.
  // Returns {o, blur, s, y} to apply to the content layer.
  // In a loop, a window may start before 0 or end after LOOP: the state showing at t=0 is written
  // as [tin - LOOP, tout], e.g. the button that returns at the end: [beat(27) - LOOP, beat(1)].
  function presence(t, tin, tout, { enter = 0.2, exit = 0.12, gap = 0.06, blur = 8, scale = 0.94, rise = 6 } = {}) {
    const L = M.LOOP, tt = L ? ((t % L) + L) % L : t;
    const one = u => {
      if (u < tin + gap) return 0;
      const a = step(u - tin - gap, { response: enter * 1.4, damping: 1 });
      const b = u < tout ? 0 : clamp((u - tout) / exit), e = b * b * (3 - 2 * b);
      return a * (1 - e);
    };
    const k = L ? Math.max(one(tt), one(tt - L), one(tt + L)) : one(tt);
    return { o: k, blur: (1 - k) * blur, s: lerp(scale, 1, k), y: (1 - k) * rise, on: k > 0.001 };
  }
  // Apply presence to an element. Never set will-change.
  function show(el, p) {
    el.style.opacity = p.o.toFixed(4);
    el.style.filter = p.blur > 0.05 ? `blur(${p.blur.toFixed(2)}px)` : 'none';
    el.style.transform = `translateY(${p.y.toFixed(2)}px) scale(${p.s.toFixed(4)})`;
    el.style.visibility = p.on ? 'visible' : 'hidden';
  }

  // ---------------------------------------------------------------- cursor
  // Human pointer: minimum-jerk moves between waypoints (zero velocity and acceleration at
  // each end), so holds are real holds and a loop that starts and ends at rest never stutters.
  // path: [[t, x, y, down?], ...]. A move runs from the previous waypoint's time to this one's.
  const mj = u => { u = clamp(u); return u * u * u * (10 - 15 * u + 6 * u * u); };
  function cursor(path, { lift = 0.08 } = {}) {
    return t => {
      const L = M.LOOP; if (L) t = ((t % L) + L) % L;
      let i = path.findIndex(p => p[0] > t);
      if (i === -1) i = path.length; const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i)];
      const u = i === 0 || i === path.length ? 1 : mj(inv(a[0], b[0], t));
      // arc: small perpendicular lift so moves aren't ruler-straight
      const dx = b[1] - a[1], dy = b[2] - a[2], n = Math.hypot(dx, dy) || 1, bow = Math.sin(Math.PI * u) * n * lift;
      const x = lerp(a[1], b[1], u) - dy / n * bow, y = lerp(a[2], b[2], u) + dx / n * bow;
      return { x, y, down: !!(u >= 1 ? b[3] : a[3]) };
    };
  }
  // A click = press and release; returns path waypoints to splice in.
  const click = (t, x, y, hold = 0.09) => [[t - 0.001, x, y, 0], [t, x, y, 1], [t + hold, x, y, 0]];

  // ---------------------------------------------------------------- camera
  // Zoom so the current state fills `fill` of the frame. rects: [[t, w, h], ...].
  function camera(size, w0, h0, keys, fill = 0.62, s = 'soft') {
    const z = r => Math.min(size * fill / r[0], size * fill / r[1]);
    return track(z([w0, h0]), keys.map(([t, w, h]) => [t, z([w, h]), s]), s);
  }

  // ---------------------------------------------------------------- color, text helpers
  const hex = c => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const rgb = a => `rgb(${a.map(v => Math.round(clamp(v, 0, 255))).join(',')})`;
  // typed text: characters revealed on given times
  const typed = (t, str, t0, cps = 14) => str.slice(0, Math.max(0, Math.floor((t - t0) * cps + 1e-9)));

  // ---------------------------------------------------------------- exits
  // Springs are ease-OUT by nature: right for entrances. Things LEAVING should ease IN (start slow,
  // accelerate away); ease-out exits read as reluctant. Exits are faster than entrances (~0.6x).
  // leave(t, t0, dur, pow) -> 0..1 accelerating; multiply by the exit distance.
  const leave = (t, t0, dur = 0.3, pow = 2.4) => clamp((t - t0) / dur) ** pow;
  // moving BETWEEN two resting positions: symmetric ease in-out
  const between = (t, t0, dur = 0.5) => { const u = clamp((t - t0) / dur); return u * u * (3 - 2 * u); };

  // ---------------------------------------------------------------- general helpers
  // Seeded hash noise in [0,1): never Math.random. hash(3, 7) is the same forever.
  const hash = (i, seed = 0) => { let h = (i * 374761393 + seed * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  // Envelope that fires on real drum hits: pulse(t, GRID.hits.kick) -> 1 at a hit, decaying with `decay` s.
  function pulse(t, times, decay = 0.12, attack = 0.008) {
    const L = M.LOOP, tt = L ? ((t % L) + L) % L : t; let best = 0;
    for (const h of times || []) for (const k of (L ? [-L, 0, L] : [0])) {
      const u = tt - h + k; if (u < -attack || u > decay * 6) continue;
      best = Math.max(best, u < 0 ? 1 + u / attack : Math.exp(-u / decay));
    }
    return best;
  }
  // Draw-on for SVG paths with pathLength="1" and stroke-dasharray="1 1": el.style.strokeDashoffset = drawOn(...)
  const easeOut3 = u => 1 - (1 - clamp(u)) ** 3;
  const drawOn = (t, t0, dur = 0.4) => (1 - easeOut3((t - t0) / dur)).toFixed(4);
  // Number ticker that rides a track: count(value, decimals) -> tabular string.
  const count = (v, dp = 0) => v.toFixed(dp);
  // Kinetic type: wrap each character of el in a span once (at build time), return the spans.
  function splitChars(el) {
    const txt = el.textContent; el.textContent = '';
    return [...txt].map(ch => { const s = document.createElement('span'); s.textContent = ch; s.style.display = 'inline-block'; if (ch === ' ') s.style.width = '0.28em'; el.appendChild(s); return s; });
  }
  // Staggered per-item presence: item i enters at t0 + i*stagger. Returns presence objects.
  const stagger = (t, n, t0, gap, tout = Infinity, o) => Array.from({ length: n }, (_, i) => presence(t, t0 + i * gap, tout, o));

  // ---------------------------------------------------------------- beat grid
  // GRID comes from scripts/beats.py (window.GRID). beat(n) = seconds of beat n from the loop start.
  function beat(n) {
    const G = window.GRID; if (!G) return n * 0.5;
    const i = Math.floor(n), f = n - i, b = G.beats;
    const at = k => k < b.length ? b[k] - b[0] : (b[b.length - 1] - b[0]) + (k - b.length + 1) * G.period;
    return lerp(at(i), at(i + 1), f);
  }

  // ---------------------------------------------------------------- runtime hooks
  // film({duration, seek, cues}) wires the page for render.mjs / verify.mjs:
  //   window.__seek(t), window.__duration, window.__cues, window.__ready.
  // ?t=3.5 shows one time, ?debug=1 draws the beat/state overlay, ?play=1 runs in real time (preview only).
  function film({ duration, seek, cues = [], states = [], width = 1440, height = 1440, loop = true }) {
    M.LOOP = loop ? duration : 0;
    window.__size = { width, height };
    const q = new URLSearchParams(location.search);
    window.__duration = duration; window.__cues = cues; window.__states = states;
    const dbg = q.has('debug') && document.body.appendChild(Object.assign(document.createElement('div'), { id: '__dbg' }));
    if (dbg) dbg.style.cssText = 'position:fixed;left:24px;bottom:20px;font:600 22px/1.3 ui-monospace,monospace;color:#d33;z-index:9;white-space:pre';
    window.__seek = t => {
      const ret = seek(t);   // may be a Promise (e.g. waiting for a video frame image to decode); render/verify await it
      if (dbg) { const b = states.filter(s => s.t <= t + 1e-6).pop(); let n = 0; while (beat(n + 1) <= t + 1e-6) n++; dbg.textContent = `t ${t.toFixed(3)}  beat ${n + 1}  bar ${Math.floor(n / 4) + 1}.${n % 4 + 1}\n${b ? b.name : ''}`; }
      return ret;
    };
    const go = () => {
      window.__seek(+q.get('t') || 0);
      if (q.has('play')) { const t0 = performance.now(); const loop = () => { window.__seek(((performance.now() - t0) / 1000) % duration); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
      window.__ready = true;
    };
    // fonts AND <img> decodes: a fresh page otherwise shows half-loaded icons on its first frames (verify fails determinism)
    Promise.all([document.fonts ? document.fonts.ready : 0, ...[...document.images].map(i => i.decode().catch(() => {}))]).then(go);
  }

  const M = window.M = { TAU, SPRING, clamp, lerp, inv, springAt, step, settleTime, track, edges, drag, rubber, presence, show, cursor, click, camera, hex, rgb, typed, beat, film, LOOP: 0, mj, hash, pulse, drawOn, easeOut3, count, splitChars, stagger, leave, between };
})();
