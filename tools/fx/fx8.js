// motion-effects vol. 8: "powers of ten". 12 techniques from one studied product-demo reel (field-study.md §4): a paper-
// textured, pencil-narrated film that never hard-cuts. It dives into a button, pulls out to a wall of hundreds of cards,
// falls into a black hole, re-emerges through rings and hyperspace, and closes on its brand motif (three bars + a mascot).
// Original implementations and content (a teal droplet mascot, amber/teal/violet bars, Arabic prompt copy).
(() => {
  const { clamp, lerp, hash } = window.M;
  const FX = window.FX, { S, back, P, chain, el, pos, T, O, cursor, smooth, mono } = FX._h;
  const presence = window.M.presence, TAU = Math.PI * 2, NS = 'http://www.w3.org/2000/svg';
  const sv = (p, tag, a = {}) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); p.appendChild(e); return e; };
  const svgEl = p => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('width', 400); s.setAttribute('height', 250); s.style.cssText = pos + 'overflow:visible'; p.appendChild(s); return s; };
  const canvas = p => { const g = document.createElement('canvas'); const D = window.FX_DPR || 2; g.width = 400 * D; g.height = 250 * D; g.style.cssText = pos + 'width:400px;height:250px'; p.appendChild(g); const c = g.getContext('2d'); c.setTransform(D, 0, 0, D, 0, 0); return c; };
  const PAPER = '#f1ede4', INKC = '#2a2622', NAVY = '#15122e', BARS = ['#f5b53a', '#2bb3a3', '#8b6cf0'], TEAL = '#1fb5a3';
  const AR = "font-family:Tajawal,'Readex Pro',sans-serif;direction:rtl;";
  // paper: warm base + deterministic fibre noise (an SVG turbulence filter, so every frame is identical)
  const paper = st => { st.style.background = PAPER; const s = svgEl(st); const f = sv(sv(s, 'defs'), 'filter', { id: 'pp' + (FX._pp = (FX._pp || 0) + 1) }); sv(f, 'feTurbulence', { type: 'fractalNoise', baseFrequency: 0.9, numOctaves: 2, seed: 3 }); sv(f, 'feColorMatrix', { values: '0 0 0 0 0.3  0 0 0 0 0.26  0 0 0 0 0.2  0 0 0 0.09 0' }); sv(s, 'rect', { width: 400, height: 250, filter: `url(#${f.id})` }); return s; };
  // line boil: hand-drawn wobble that changes 12 times a second (never smooth, like re-drawn frames)
  const boil = (d, u, amp = 0.8) => { const k = Math.floor(u * 12); let i = 0; return d.replace(/-?\d+(\.\d+)?/g, n => (+n + (hash(i++, k) - 0.5) * 2 * amp).toFixed(1)); };
  const drop = (p, size = 44) => el(p, `${pos}width:${size}px;height:${size}px`, `<svg viewBox="0 0 44 44" width="${size}" height="${size}"><path d="M22 3 C 30 14, 38 22, 38 29 A 16 14 0 0 1 6 29 C 6 22, 14 14, 22 3 Z" fill="${TEAL}" stroke="${INKC}" stroke-width="2"/><circle cx="17" cy="27" r="2.6" fill="${INKC}"/><circle cx="27" cy="27" r="2.6" fill="${INKC}"/><path d="M18 33 Q 22 36 26 33" fill="none" stroke="${INKC}" stroke-width="2" stroke-linecap="round"/></svg>`);

  // 109 Mascot → input: the mascot pops in with squash-and-stretch, a pill grows out of it and the mascot shrinks into
  //     the pill's leading icon; the request types in and the send button (the brand's three bars) wakes up
  FX.mascot_to_input = (st) => {
    paper(st); const pill = el(st, `${pos}height:34px;border-radius:17px;background:#fff;border:2px solid ${INKC};overflow:hidden`); const txt = el(pill, `${pos}right:40px;top:6px;${AR}font-weight:700;font-size:15px;color:${INKC};white-space:nowrap`);
    const send = el(pill, `${pos}left:6px;top:5px;width:22px;height:20px;display:flex;gap:2px`, BARS.map(c => `<i style="flex:1;border-radius:3px;background:${c};border:1px solid ${INKC};display:block"></i>`).join('')); const m = drop(st, 44);
    return { seek(u) {
      const pop = S(u, 0.15, { response: 0.35, damping: 0.45 }), sq = 1 + 0.25 * Math.sin(Math.min(1, (u - 0.15) / 0.35) * Math.PI) * (u > 0.15 ? 1 : 0), grow = P(u, 0.9, { response: 0.5, damping: 0.8 });
      const w = lerp(40, 300, grow); pill.style.width = w + 'px'; T(pill, 200 - w / 2, 108); O(pill, clamp(grow * 3));
      const mx = lerp(178, 200 + w / 2 - 38, grow), my = lerp(90, 111, grow), ms = lerp(1, 0.6, grow); T(m, mx, my, ms * pop); m.style.transform += ` scale(${(1 / sq).toFixed(3)},${sq.toFixed(3)}) rotate(${(20 * (1 - pop)).toFixed(1)}deg)`; O(m, clamp(pop * 2) * back(u));
      const Tx = 'اجعل هذا درسًا مصوّرًا'; txt.textContent = Tx.slice(0, Math.floor(clamp((u - 1.4) / 0.9) * Tx.length));
      send.querySelectorAll('i').forEach((b, i) => b.style.transform = `scaleY(${(0.6 + 0.4 * S(u, 2.4 + i * 0.08, { response: 0.3, damping: 0.5 })).toFixed(3)})`);
    } };
  };

  // 110 Dive into the button: the camera plunges into the send button along radial speed lines until one of its bars
  //     fills the frame. The colour of that bar becomes the next scene: a portal made of the UI itself
  FX.dive_into_button = (st) => {
    paper(st); const cam = el(st, `${pos}width:400px;height:250px;transform-origin:0 0`);
    const pill = el(cam, `${pos}left:60px;top:108px;width:280px;height:34px;border-radius:17px;background:#fff;border:2px solid ${INKC}`, `<div style="position:absolute;right:16px;top:6px;${AR}font-weight:700;font-size:14px;color:${INKC}">اجعل هذا درسًا</div>`);
    const btn = el(pill, `${pos}left:8px;top:5px;width:24px;height:20px;display:flex;gap:2px`, BARS.map(c => `<i style="flex:1;border-radius:3px;background:${c};border:1px solid ${INKC};display:block"></i>`).join(''));
    const s = svgEl(st), lines = Array.from({ length: 36 }, (_, i) => sv(s, 'line', { stroke: INKC, 'stroke-width': 0.8, 'stroke-linecap': 'round' }));
    const flood = el(st, `${pos}width:400px;height:250px;background:${BARS[1]}`);
    return { seek(u) {
      const z = Math.exp(4.2 * smooth((u - 0.6) / 1.2)) * back(u) + (1 - back(u)), fx = 60 + 8 + 12 + 2, fy = 108 + 15; cam.style.transform = `translate(${(200 - fx * z).toFixed(1)}px,${(125 - fy * z).toFixed(1)}px) scale(${z.toFixed(3)})`;
      const lk = smooth((u - 0.7) / 0.3) * (1 - smooth((u - 1.6) / 0.2)); lines.forEach((l, i) => { const a = i / 36 * TAU + hash(i, 1) * 0.2, r0 = 40 + hash(i, 2) * 60 + (u * 300) % 120, r1 = r0 + 30 + hash(i, 3) * 60;
        l.setAttribute('x1', 200 + Math.cos(a) * r0); l.setAttribute('y1', 125 + Math.sin(a) * r0); l.setAttribute('x2', 200 + Math.cos(a) * r1); l.setAttribute('y2', 125 + Math.sin(a) * r1); l.setAttribute('opacity', lk * 0.7); });
      O(flood, smooth((u - 1.7) / 0.12) * back(u));
    } };
  };

  // 111 Paper fan: one page fans out into a whole stack (the sources), holds, then gathers back into one
  FX.paper_fan = (st) => {
    st.style.background = NAVY; const pages = Array.from({ length: 9 }, (_, i) => el(st, `${pos}left:165px;top:52px;width:70px;height:94px;background:#fbfaf6;border:1px solid #cfcabf;box-shadow:0 4px 10px rgba(0,0,0,.35);transform-origin:50% 140%`, `<div style="margin:8px 7px 5px;height:4px;width:34px;background:#222;border-radius:2px"></div>` + Array.from({ length: 9 }, (_, k) => `<div style="margin:3px 7px;height:2px;width:${40 + (k * 13 + i * 7) % 16}px;background:#b9b4aa"></div>`).join('')));
    return { seek(u) {
      const f = P(u, 0.4, { response: 0.55, damping: 0.72 }) * (1 - S(u, 2.6, { response: 0.45, damping: 0.9 })), inn = S(u, 0.1, { response: 0.4, damping: 0.8 });
      pages.forEach((p, i) => { const k = i - 4; T(p, 0, 20 * (1 - inn), 1, k * 11 * f); O(p, inn * (i === 4 ? 1 : f > 0.02 ? 1 : 0)); p.style.zIndex = 10 - Math.abs(k); });
    } };
  };

  // 112 Highlight → extract: highlighter strokes sweep three lines (a glowing scan edge leads each), then the page
  //     dissolves into pixel noise and only the highlighted lines survive, floating on the dark. "The key ideas"
  FX.highlight_extract = (st) => {
    st.style.background = NAVY; const c = canvas(st); const L = [[46, BARS[0]], [74, BARS[1]], [102, BARS[2]]];
    return { seek(u) {
      c.clearRect(0, 0, 400, 250); const dis = smooth((u - 1.7) / 0.6), X = 150, Y = 36, W = 100, H = 132;
      if (dis < 1) { c.fillStyle = '#fbfaf6'; for (let yy = 0; yy < H; yy += 3) for (let xx = 0; xx < W; xx += 3) { if (hash(xx * 131 + yy, 5) < dis * 1.1) continue; c.fillRect(X + xx, Y + yy + dis * (hash(xx, yy) * 16), 3, 3); }
        c.fillStyle = `rgba(40,40,40,${1 - dis})`; c.fillRect(X + 8, Y + 8, 46, 5); for (let k = 0; k < 16; k++) c.fillRect(X + 8, Y + 20 + k * 7, 70 + (k * 17) % 16, 2); }
      L.forEach(([y, col], i) => { const k = smooth((u - 0.4 - i * 0.35) / 0.35), w = 84 * k, lift = smooth((u - 2.0) / 0.5); c.globalAlpha = 0.85; c.fillStyle = col; c.fillRect(X + 8, Y + y - 2 - lift * (i - 1) * 6, w, 5);
        if (k > 0 && k < 1) { c.globalAlpha = 1; c.fillStyle = '#fff'; c.shadowColor = col; c.shadowBlur = 10; c.fillRect(X + 8 + w - 2, Y + y - 4, 3, 9); c.shadowBlur = 0; } });
      c.globalAlpha = 1;
    } };
  };

  // 113 Lines → tracks: the extracted lines are tossed up, land as rounded track pills with play icons, and their
  //     waveforms grow in. Text becoming audio, one continuous object
  FX.lines_to_tracks = (st) => {
    st.style.background = NAVY; const tr = BARS.map((col, i) => { const e = el(st, `${pos}left:100px;top:${80 + i * 34}px;height:24px;border-radius:12px;background:${col};transform-origin:50% 50%;overflow:hidden`); el(e, `${pos}left:6px;top:4px;width:16px;height:16px;border-radius:50%;background:rgba(255,255,255,.85);color:#222;font:700 8px/16px Readex Pro;text-align:center`, '▶'); const w = el(e, `${pos}left:30px;top:5px;width:160px;height:14px;display:flex;align-items:center;gap:1.5px`); const bars = Array.from({ length: 46 }, () => el(w, 'position:relative;width:2px;border-radius:1px;background:rgba(0,0,0,.5)')); return { e, bars }; });
    return { seek(u) {
      tr.forEach(({ e, bars }, i) => { const t0 = 0.3 + i * 0.2, k = P(u, t0, { response: 0.5, damping: 0.62 }), arc = Math.sin(Math.PI * clamp((u - t0) / 0.5)) * -26;
        e.style.width = lerp(90, 200, k) + 'px'; e.style.height = lerp(4, 24, k) + 'px'; T(e, lerp(0, 0, k), arc, 1, (1 - k) * (i - 1) * 12);
        const wk = smooth((u - 1.3 - i * 0.15) / 0.7) * back(u); bars.forEach((b, j) => b.style.height = (1 + 12 * wk * (0.3 + 0.7 * Math.abs(Math.sin(j * 0.9 + i * 2 + u * 7) * hash(j, i)))).toFixed(1) + 'px'); });
    } };
  };

  // 114 Sketch draw (boiling line): a pencil draws a doodle pipeline (page → idea → screen) stroke by stroke; the ink
  //     "boils" (re-drawn wobble 12×/s) and a squiggle underlines the idea. Handmade, human, explained step by step
  FX.sketch_draw = (st) => {
    paper(st); const s = svgEl(st); const D = ['M70 100 L70 150 L108 150 L108 112 L96 100 Z M96 100 L96 112 L108 112 M78 118 L100 118 M78 128 L100 128 M78 138 L96 138', 'M118 126 C 132 112, 148 112, 160 124 M154 118 L160 124 L152 128',
      'M200 98 C 184 98, 176 112, 184 126 C 188 132, 190 136, 190 142 L210 142 C 210 136, 212 132, 216 126 C 224 112, 216 98, 200 98 Z M192 148 L208 148 M194 154 L206 154', 'M232 126 C 246 112, 262 112, 274 124 M268 118 L274 124 L266 128',
      'M284 104 L346 104 L346 146 L284 146 Z M306 154 L324 154 M315 146 L315 154 M308 116 L308 134 L324 125 Z', 'M160 170 q 6 -6 12 0 t 12 0 t 12 0 t 12 0 t 12 0 t 12 0'];
    const paths = D.map((d, i) => sv(s, 'path', { d, fill: i === 2 ? 'rgba(245,181,58,0)' : 'none', stroke: i === 5 ? BARS[2] : INKC, 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', pathLength: 1, 'stroke-dasharray': '1 1' }));
    const pen = el(st, `${pos}width:8px;height:40px;transform-origin:50% 100%`, `<div style="width:8px;height:32px;background:#e9a0c0;border:1.5px solid ${INKC};border-radius:2px"></div><div style="width:0;height:0;border-left:4px solid transparent;border-right:4px solid transparent;border-top:8px solid ${INKC}"></div>`);
    const TT = [0.2, 0.75, 1.05, 1.6, 1.9, 2.5], DUR = [0.5, 0.25, 0.5, 0.25, 0.55, 0.45];
    return { seek(u) {
      let tip = [70, 100]; paths.forEach((p, i) => { const k = smooth((u - TT[i]) / DUR[i]) * back(u); p.style.strokeDashoffset = (1 - k).toFixed(3); if (k > 0 && k < 1) { const L = p.getTotalLength(), pt = p.getPointAtLength(L * k); tip = [pt.x, pt.y]; } else if (k >= 1) { const L = p.getTotalLength(), pt = p.getPointAtLength(L); if (u < 3.0) tip = [pt.x, pt.y]; } p.setAttribute('d', boil(D[i], u, 0.6)); });
      paths[2].setAttribute('fill', `rgba(245,181,58,${(0.9 * smooth((u - 3.0) / 0.3) * back(u)).toFixed(2)})`); T(pen, tip[0] - 4, tip[1] - 40, 1, 30); O(pen, u > 0.1 && u < 3.1 ? 1 : 0);
    } };
  };

  // 115 Style swap: the same diagram re-renders in three styles through circular wipes: pencil sketch on paper → neon on
  //     night → flat colour with Memphis shapes. "Any style you want", proven on one drawing
  FX.style_swap = (st) => {
    const mk = (bg, stroke, fillBulb, glow, extra = '') => { const L = el(st, `${pos}width:400px;height:250px;background:${bg};overflow:hidden`, extra); const s = svgEl(L);
      const g = sv(s, 'g', { fill: 'none', stroke, 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', style: glow ? `filter:drop-shadow(0 0 4px ${stroke})` : '' });
      ['M90 100 L90 150 L128 150 L128 112 L116 100 Z M98 118 L120 118 M98 128 L120 128', 'M138 126 C 152 112, 168 112, 180 124 M174 118 L180 124 L172 128', 'M232 126 C 246 112, 262 112, 274 124 M268 118 L274 124 L266 128', 'M284 104 L336 104 L336 146 L284 146 Z M303 116 L303 134 L319 125 Z'].forEach(d => sv(g, 'path', { d }));
      sv(g, 'path', { d: 'M205 98 C 189 98, 181 112, 189 126 C 193 132, 195 136, 195 142 L215 142 C 215 136, 217 132, 221 126 C 229 112, 221 98, 205 98 Z', fill: fillBulb }); return L; };
    const A = mk(PAPER, INKC, 'none', false), B = mk(NAVY, '#9be8ff', 'rgba(255,90,170,.35)', true), C = mk('#f5b53a', INKC, '#e8318c', false, `<i style="position:absolute;left:-40px;top:150px;width:130px;height:130px;border-radius:50%;background:#3b55d9;display:block"></i><i style="position:absolute;left:150px;top:30px;width:190px;height:190px;border-radius:50%;background:#f7efdc;display:block"></i><i style="position:absolute;right:-20px;top:-30px;width:90px;height:110px;background:#e8318c;transform:rotate(20deg);display:block"></i>`);
    C.querySelector('svg').style.zIndex = 2; const ring = el(st, `${pos}width:10px;height:10px;border-radius:50%;border:4px solid #ff5aa9`);
    return { seek(u) {
      const r1 = 480 * smooth((u - 0.9) / 0.45), r2 = 480 * smooth((u - 2.3) / 0.45); B.style.clipPath = `circle(${r1.toFixed(1)}px at 20px 125px)`; C.style.clipPath = `circle(${r2.toFixed(1)}px at 205px 120px)`; O(B, back(u)); O(C, back(u));
      const rr = u < 2.0 ? r1 : r2, cx = u < 2.0 ? 20 : 205, cy = u < 2.0 ? 125 : 120; ring.style.width = ring.style.height = (2 * rr) + 'px'; T(ring, cx - rr - 4, cy - rr - 4); O(ring, (rr > 2 && rr < 470) ? 1 : 0);
    } };
  };

  // 116 Mosaic → scatter → gather: the finished card pulls back to reveal it is one of hundreds; the wall bursts apart
  //     and the pieces are gathered into a new shape (a play triangle). "One of many → something bigger"
  FX.mosaic_gather = (st) => {
    st.style.background = NAVY; const c = canvas(st), N = 170, hero = { w: 60, h: 36 };
    const tri = i => { const t = i / N, side = Math.floor(t * 3), f = (t * 3) % 1, V = [[150, 70], [262, 125], [150, 180]]; const a = V[side], b = V[(side + 1) % 3]; return [lerp(a[0], b[0], f) + (hash(i, 9) - 0.5) * 20 * (1 - 0.6), lerp(a[1], b[1], f) + (hash(i, 8) - 0.5) * 14]; };
    return { seek(u) {
      c.clearRect(0, 0, 400, 250); const z = lerp(4.5, 1, smooth((u - 0.3) / 0.9)), sc = smooth((u - 1.5) / 0.6), ga = smooth((u - 2.3) / 0.8) * back(u);
      for (let i = 0; i < N; i++) { const col = i % 17, row = Math.floor(i / 17), gx = 200 + (col - 8) * 24 * z, gy = 125 + (row - 5) * 16 * z;
        const a = hash(i, 1) * TAU, sp = 60 + hash(i, 2) * 160, sx = gx + Math.cos(a) * sp * sc, sy = gy + Math.sin(a) * sp * sc, [tx, ty] = tri(i);
        const x = lerp(sx, tx, ga), y = lerp(sy, ty, ga), w = lerp(20 * z, 12, ga), h = lerp(13 * z, 8, ga), rot = (hash(i, 3) - 0.5) * 3 * sc * (1 - ga);
        c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = '#fbfaf6'; c.fillRect(-w / 2, -h / 2, w, h); c.fillStyle = BARS[i % 3]; c.fillRect(-w / 2 + w * 0.12, -h / 2 + h * 0.25, w * 0.3, h * 0.2); c.fillStyle = '#c9c4ba'; c.fillRect(-w / 2 + w * 0.12, h * 0.1, w * 0.7, h * 0.08); c.restore(); }
      c.fillStyle = '#ece6ff'; const hw = lerp(hero.w * z, 40, ga), hh = lerp(hero.h * z, 24, ga); c.fillRect(200 - hw / 2 - 30 * ga, 125 - hh / 2, hw, hh); c.fillStyle = BARS[2]; c.fillRect(200 - hw * 0.1 - 30 * ga, 125 - hh * 0.2, hw * 0.2, hh * 0.4);
      if (ga > 0.6) { c.strokeStyle = `rgba(255,255,255,${((ga - 0.6) / 0.4).toFixed(2)})`; c.lineWidth = 1.5; c.beginPath(); c.moveTo(140, 62); c.lineTo(272, 125); c.lineTo(140, 188); c.closePath(); c.stroke(); }
    } };
  };

  // 117 Black hole: everything spirals into a point; an accretion disk ignites (tilted glowing ring, dark core,
  //     orbiting debris), then implodes into a flash. The end of one scale, before the next
  FX.black_hole = (st) => {
    st.style.background = '#0b0918'; const c = canvas(st);
    return { seek(u) {
      c.clearRect(0, 0, 400, 250); const ig = smooth((u - 0.6) / 0.7) * (1 - smooth((u - 3.3) / 0.35)), cx = 200, cy = 125;
      for (let i = 0; i < 90; i++) { const r0 = 60 + hash(i, 1) * 150, a0 = hash(i, 2) * TAU, k = clamp((u - hash(i, 3) * 0.8) / 2.2), r = r0 * (1 - k), a = a0 + k * 6; if (k >= 1) continue;
        c.fillStyle = BARS[i % 3]; c.globalAlpha = 0.8; c.fillRect(cx + Math.cos(a) * r - 3, cy + Math.sin(a) * r * 0.35 - 2, 6, 4); }
      c.globalAlpha = 1; if (ig > 0) { c.save(); c.translate(cx, cy); c.scale(1, 0.32); const g = c.createRadialGradient(0, 0, 18, 0, 0, 90 * ig); g.addColorStop(0, 'rgba(255,240,210,.95)'); g.addColorStop(0.35, 'rgba(255,150,80,.8)'); g.addColorStop(0.7, 'rgba(180,70,200,.4)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 90 * ig, 0, TAU); c.fill(); c.restore();
        c.strokeStyle = `rgba(255,200,150,${(0.9 * ig).toFixed(2)})`; c.lineWidth = 3; c.beginPath(); c.arc(cx, cy - 2, 26 * ig, Math.PI, TAU); c.stroke(); c.fillStyle = '#000'; c.beginPath(); c.arc(cx, cy, 22 * ig, 0, TAU); c.fill(); }
      const fl = clamp(1 - Math.abs(u - 3.55) / 0.15); if (fl > 0) { c.fillStyle = `rgba(255,255,255,${fl.toFixed(2)})`; c.fillRect(0, 0, 400, 250); }
    } };
  };

  // 118 Rings → hyperspace: a big-bang sunburst on paper collapses to a tiny ring, which blooms into concentric colour
  //     rings rushing at the camera (ink outlines, colour cycling), and breaks into a starfield. Scale as spectacle
  FX.ring_hyperspace = (st) => {
    const c = canvas(st), COL = ['#e8318c', '#f7efdc', '#f5b53a', '#3b55d9', '#2bb3a3', '#8b6cf0'];
    return { seek(u) {
      c.fillStyle = u < 0.7 ? PAPER : '#141032'; c.fillRect(0, 0, 400, 250); const cx = 200, cy = 125;
      if (u < 0.7) { c.strokeStyle = INKC; c.lineWidth = 1.2; for (let i = 0; i < 60; i++) { const a = hash(i, 1) * TAU, r0 = 10 + 30 * smooth(u / 0.5), r1 = r0 + 40 + hash(i, 2) * 200 * smooth(u / 0.6); c.beginPath(); c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); c.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); c.stroke(); } return; }
      const hk = smooth((u - 2.6) / 0.3);
      if (u < 2.9) for (let k = 11; k >= 0; k--) { const d = ((k / 12) + (u - 0.7) * 0.6) % 1, r = 4 * Math.pow(90, d) * smooth((u - 0.7) / 0.4); c.fillStyle = COL[(k + Math.floor((u - 0.7) * 0.6 * 12)) % 6]; c.globalAlpha = 1 - hk; c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.fill(); c.strokeStyle = INKC; c.lineWidth = 2; c.stroke(); }
      c.globalAlpha = 1; if (hk > 0) { c.strokeStyle = 'rgba(230,235,255,.8)'; c.lineWidth = 1; for (let i = 0; i < 120; i++) { const a = hash(i, 4) * TAU, ph = (hash(i, 5) + (u - 2.6) * 1.6) % 1, r0 = 5 + ph * 260, len = 3 + ph * ph * 60; c.globalAlpha = hk * ph; c.beginPath(); c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); c.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len)); c.stroke(); } c.globalAlpha = 1; }
    } };
  };

  // 119 Line → card: a point of light stretches into a horizontal line, the line opens vertically into a card (a video
  //     player with a scrubber), and a pencil draws the illustration inside. Birth of the output
  FX.line_to_card = (st) => {
    st.style.background = '#141032'; const card = el(st, `${pos}left:80px;width:240px;border-radius:8px;background:#fbfaf6;overflow:hidden;box-shadow:0 0 30px rgba(200,210,255,.35)`);
    const s = document.createElementNS(NS, 'svg'); s.setAttribute('width', 240); s.setAttribute('height', 150); s.style.cssText = pos; card.appendChild(s);
    const ill = ['M30 90 L30 60 L60 60 L60 90 Z M36 70 L54 70 M36 78 L50 78', 'M72 76 L96 76 M90 70 L96 76 L90 82', 'M110 55 L160 55 L160 95 L110 95 Z M128 66 L128 84 L142 75 Z', 'M172 76 L190 76 M184 70 L190 76 L184 82', 'M198 95 L198 80 M206 95 L206 68 M214 95 L214 58'].map((d, i) => sv(s, 'path', { d, fill: 'none', stroke: i === 4 ? BARS[1] : INKC, 'stroke-width': i === 4 ? 5 : 2, 'stroke-linecap': 'round', pathLength: 1, 'stroke-dasharray': '1 1' }));
    const scrub = el(card, `${pos}left:20px;width:200px;height:4px;border-radius:2px;background:#ddd8cc`); const head = el(scrub, `${pos}height:4px;border-radius:2px;background:${BARS[2]}`);
    const line = el(st, `${pos}height:2px;background:#fff;box-shadow:0 0 12px #fff,0 0 30px #9fb4ff`);
    return { seek(u) {
      const lw = 240 * smooth((u - 0.3) / 0.4), op = smooth((u - 0.8) / 0.35) * back(u), h = 140 * op; line.style.width = lw + 'px'; T(line, 200 - lw / 2, 125); O(line, (u > 0.2 ? 1 : 0) * (1 - op));
      card.style.height = h + 'px'; T(card, 0, 125 - h / 2); O(card, op > 0.01 ? 1 : 0); T(scrub, 0, h - 16);
      ill.forEach((p, i) => p.style.strokeDashoffset = (1 - smooth((u - 1.3 - i * 0.28) / 0.35) * back(u)).toFixed(3)); head.style.width = (100 * clamp((u - 1.3) / 2.2)) + '%';
    } };
  };

  // 120 Mascot bounce lockup (AAA): a glossy 3D-shaded droplet (subsurface gradient, specular, eyes with catchlights,
  //     a blink) hops onto the brand's three extruded, lit columns: anticipation squat → stretch in the air with a motion
  //     trail → squash and dust on landing, a contact shadow that tracks its height; the middle column recoils under it and
  //     a light bloom + glowing stars close the loop. Studio backdrop, soft light, no outlines
  FX.mascot_bounce = (st) => {
    st.style.background = 'radial-gradient(90% 80% at 50% 30%,#fffdf8 0%,#f3eee4 55%,#e2dacb 100%)';
    el(st, `${pos}top:150px;width:400px;height:100px;background:linear-gradient(180deg,rgba(120,100,70,0) 0%,rgba(120,100,70,.07) 38%,rgba(120,100,70,.12) 100%)`);   // a soft horizon, no hard floor edge
    const bloom = el(st, `${pos}left:110px;top:-10px;width:180px;height:180px;border-radius:50%;background:radial-gradient(closest-side,rgba(255,240,200,.95),rgba(255,240,200,0))`);
    const GROUND = 188;
    // columns = true isometric solids in ONE svg: front, top and side faces are computed from the same geometry each frame,
    // so they can never drift apart (the CSS-skew version separated). Gaps between columns keep every face readable
    const COLS = [['#ffd98c', '#f5b53a', '#c9871a'], ['#7fe6d9', '#1fb5a3', '#0f8176'], ['#c3b2ff', '#8b6cf0', '#5a3fc4']];
    const bs = document.createElementNS(NS, 'svg'); bs.setAttribute('width', 400); bs.setAttribute('height', 250); bs.style.cssText = pos + 'overflow:visible'; st.appendChild(bs);
    const bd = sv(bs, 'defs'); COLS.forEach(([hi, mid, lo], i) => { const g = sv(bd, 'linearGradient', { id: 'mbF' + i, x1: 0, y1: 0, x2: 0, y2: 1 }); [[0, hi], [0.45, mid], [1, lo]].forEach(([o, c]) => sv(g, 'stop', { offset: o, 'stop-color': c }));
      const t = sv(bd, 'linearGradient', { id: 'mbT' + i, x1: 0, y1: 0, x2: 1, y2: 0 }); [[0, hi], [0.6, '#fffaf0'], [1, hi]].forEach(([o, c]) => sv(t, 'stop', { offset: o, 'stop-color': c })); });
    const csh = sv(bd, 'radialGradient', { id: 'mbSh' }); sv(csh, 'stop', { offset: 0, 'stop-color': 'rgba(60,45,25,.38)' }); sv(csh, 'stop', { offset: 1, 'stop-color': 'rgba(60,45,25,0)' });
    const DX = 7, DY = 5, BW = 26, GAP = 5;                                   // depth offset (up-right) and column width
    const bars = COLS.map(([, mid, lo], i) => ({ sh: sv(bs, 'ellipse', { fill: 'url(#mbSh)' }), side: sv(bs, 'path', { fill: lo }), top: sv(bs, 'path', { fill: `url(#mbT${i})` }), front: sv(bs, 'path', { fill: `url(#mbF${i})` }), hl: sv(bs, 'rect', { fill: 'rgba(255,255,255,.35)', rx: 1 }) }));
    const X0 = [200 - 1.5 * BW - GAP, 200 - 0.5 * BW, 200 + 0.5 * BW + GAP];   // left edges of the three fronts
    const solid = (b, x, h) => { const y = GROUND - h, r = 3;
      b.front.setAttribute('d', `M${x},${GROUND} L${x},${y + r} Q${x},${y} ${x + r},${y} L${x + BW - r},${y} Q${x + BW},${y} ${x + BW},${y + r} L${x + BW},${GROUND} Z`);
      b.top.setAttribute('d', `M${x + 1},${y} L${x + DX + 1},${y - DY} L${x + BW + DX},${y - DY} L${x + BW},${y} Z`);
      b.side.setAttribute('d', `M${x + BW},${y} L${x + BW + DX},${y - DY} L${x + BW + DX},${GROUND - DY} L${x + BW},${GROUND} Z`);
      b.hl.setAttribute('x', x + 3); b.hl.setAttribute('y', y + 4); b.hl.setAttribute('width', 2.2); b.hl.setAttribute('height', Math.max(0, h - 10));
      b.sh.setAttribute('cx', x + BW / 2 + 4); b.sh.setAttribute('cy', GROUND + 1); b.sh.setAttribute('rx', BW * 0.85); b.sh.setAttribute('ry', 4); };

    const cshadow = el(st, `${pos}width:40px;height:8px;border-radius:50%;background:radial-gradient(closest-side,rgba(40,30,15,.45),rgba(40,30,15,0))`);
    const trail = Array.from({ length: 4 }, () => el(st, `${pos}width:36px;height:40px`));
    const bodySVG = `<svg viewBox="0 0 44 48" width="36" height="40"><defs><radialGradient id="mbB" cx=".38" cy=".45" r=".72"><stop offset="0" stop-color="#9ff6ea"/><stop offset=".45" stop-color="#2cc2b0"/><stop offset="1" stop-color="#0b6f66"/></radialGradient><radialGradient id="mbS" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><path d="M22 2 C 31 14, 40 23, 40 31 A 18 16 0 0 1 4 31 C 4 23, 13 14, 22 2 Z" fill="url(#mbB)"/><ellipse cx="15" cy="20" rx="5" ry="8" fill="url(#mbS)" transform="rotate(-25 15 20)"/><ellipse cx="13" cy="37" rx="4" ry="2.4" fill="#ff8fb3" opacity=".45"/><ellipse cx="31" cy="37" rx="4" ry="2.4" fill="#ff8fb3" opacity=".45"/><g class="eyes"><ellipse cx="16.5" cy="30" rx="3.1" ry="3.8" fill="#12302d"/><ellipse cx="27.5" cy="30" rx="3.1" ry="3.8" fill="#12302d"/><circle cx="17.6" cy="28.6" r="1.2" fill="#fff"/><circle cx="28.6" cy="28.6" r="1.2" fill="#fff"/></g><path d="M19 36 Q 22 38.5 25 36" fill="none" stroke="#12302d" stroke-width="1.6" stroke-linecap="round"/></svg>`;
    trail.forEach(e => e.innerHTML = bodySVG); const m = el(st, `${pos}width:36px;height:40px;transform-origin:50% 100%`, bodySVG); const eyes = m.querySelector('.eyes');
    const dust = Array.from({ length: 10 }, (_, i) => el(st, `${pos}width:6px;height:6px;border-radius:50%;background:radial-gradient(closest-side,rgba(255,250,240,.95),rgba(235,225,205,0));filter:blur(.6px)`));
    const stars = Array.from({ length: 6 }, (_, i) => el(st, `${pos}width:12px;height:12px`, `<svg viewBox="0 0 24 24" width="12" height="12"><path d="M12 0 C 13 8, 16 11, 24 12 C 16 13, 13 16, 12 24 C 11 16, 8 13, 0 12 C 8 11, 11 8, 12 0 Z" fill="${['#f5b53a', '#1fb5a3', '#8b6cf0'][i % 3]}" style="filter:drop-shadow(0 0 3px rgba(255,255,255,.9))"/></svg>`));
    const HOPS = [[70, 0.25, 0.85], [130, 0.95, 1.45], [200 + DX / 2, 1.55, 2.15]];   // [landing x, takeoff, landing]; the last lands on the middle top face
    const pose = (u, surf = GROUND - 76 - DY / 2) => { let x = 18, y = GROUND, air = 0, vy = 0;
      for (let k = 0; k < HOPS.length; k++) { const [x1, t0, t1] = HOPS[k], x0 = k ? HOPS[k - 1][0] : 18, y0 = GROUND, y1 = k === 2 ? surf : GROUND; if (u < t0) break; const f = clamp((u - t0) / (t1 - t0)), h = k === 2 ? 70 : 42;
        x = lerp(x0, x1, f); y = lerp(y0, y1, f) - Math.sin(Math.PI * f) * h; air = f < 1 ? 1 : 0; vy = Math.cos(Math.PI * f); if (f >= 1) { x = x1; y = y1; } }
      return { x, y, air, vy }; };
    return { seek(u) {
      const barIn = i => P(u, 0.05 + i * 0.07, { response: 0.45, damping: 0.62 }), land = 2.15, rec = u > land ? Math.exp(-(u - land) * 6) * Math.sin((u - land) * 22) : 0, rise = P(u, 2.35, { response: 0.4, damping: 0.6 });
      const H = [0, 1, 2].map(i => ((i === 1 ? 76 : 58) + 10 * rise) * barIn(i) * (i === 1 ? 1 - 0.07 * rec : 1)); bars.forEach((b, i) => { solid(b, X0[i], H[i]); b.sh.setAttribute('opacity', barIn(i)); });
      const SURF = GROUND - H[1] - DY / 2;    // centre of the middle column's top face, this frame
      const p = pose(u, SURF); let sq = 1; HOPS.forEach(([, t0, t1]) => { const pre = t0 - u; if (pre > 0 && pre < 0.12) sq = Math.min(sq, 1 - 0.3 * Math.sin((1 - pre / 0.12) * Math.PI / 2)); const pl = u - t1; if (pl > 0 && pl < 0.22) sq = Math.min(sq, 1 - 0.32 * Math.sin(pl / 0.22 * Math.PI)); });
      if (p.air) sq = 1 + 0.2 * Math.abs(p.vy); const lean = p.air ? -8 * p.vy * 0 + 6 : 0;
      const topY = p.y;
      T(m, p.x - 18, topY - 40, 1, lean); m.style.transform += ` scale(${(1 / Math.sqrt(sq)).toFixed(3)},${sq.toFixed(3)})`; O(m, (u > 0.05 ? 1 : 0) * back(u));
      eyes.style.transform = Math.abs(u - 2.7) < 0.06 || Math.abs(u - 0.6) < 0.05 ? 'scaleY(0.12)' : ''; eyes.style.transformOrigin = '22px 30px';
      trail.forEach((e, i) => { const q = pose(u - (i + 1) * 0.035, SURF); T(e, q.x - 18, q.y - 40); O(e, p.air ? 0.22 - i * 0.05 : 0); e.style.filter = 'blur(1px)'; });
      const base = u > land ? SURF : GROUND, hgt = Math.max(0, base - p.y); T(cshadow, p.x - 20, base - 4, 1 - Math.min(0.6, hgt / 90)); O(cshadow, (0.9 - Math.min(0.7, hgt / 80)) * back(u));
      dust.forEach((d, i) => { const k = [0, 1].find(k => u > HOPS[k][2] && u < HOPS[k][2] + 0.6); /* floor landings only; the column landing gets the stars */ if (k === undefined) { O(d, 0); return; } const q = (u - HOPS[k][2]) / 0.6, dir = i % 2 ? 1 : -1, bx = HOPS[k][0], by = k === 2 ? SURF : GROUND; T(d, bx + dir * (6 + 26 * q * (0.6 + hash(i, 1))), by - 3 - 10 * q * hash(i, 2), 0.6 + 1.6 * q); O(d, (1 - q) * 0.8); });
      const bl = P(u, land + 0.05, { response: 0.5, damping: 0.8 }); O(bloom, bl * 0.9); bloom.style.transform = `scale(${(0.6 + 0.4 * bl).toFixed(3)})`;
      stars.forEach((e, i) => { const a = -Math.PI / 2 + (i - 2.5) * 0.45, q = clamp((u - land - 0.1 - i * 0.04) / 0.8); T(e, 200 + DX / 2 + Math.cos(a) * (26 + 34 * q) - 6, 70 + Math.sin(a) * (18 + 30 * q) - 6, 0.4 + 0.9 * Math.sin(Math.PI * q), q * 180); O(e, q > 0 && q < 1 ? 1 : 0); });
    } };
  };

  FX.LIST.push(
    ['mascot_to_input', 'Mascot → input'], ['dive_into_button', 'Dive into the button'], ['paper_fan', 'Paper fan'], ['highlight_extract', 'Highlight → extract'],
    ['lines_to_tracks', 'Lines → tracks'], ['sketch_draw', 'Sketch draw (line boil)'], ['style_swap', 'Style swap'], ['mosaic_gather', 'Mosaic → scatter → gather'],
    ['black_hole', 'Black hole'], ['ring_hyperspace', 'Rings → hyperspace'], ['line_to_card', 'Line → card'], ['mascot_bounce', 'Mascot bounce lockup'],
  );
})();
