// motion-effects vol. 4: "showreel field study". 12 techniques learned from 11 more code-made pieces (several made from
// the same one-line "showreel" prompt). See references/field-study.md §2. Original implementations and content.
(() => {
  const { springAt, clamp, lerp, hash } = window.M;
  const FX = window.FX, C = FX.C, { S, back, P, chain, el, pos, T, O, smooth, mono } = FX._h;
  const presence = window.M.presence, TAU = Math.PI * 2, NS = 'http://www.w3.org/2000/svg', K = window.FX_DPR || 2;
  const canvas = (p, w = 400, h = 250) => { const c = el(p, `${pos}width:${w}px;height:${h}px`, '', 'canvas'); c.width = w * K; c.height = h * K; const g = c.getContext('2d'); g.scale(K, K); return g; };
  const serif = "'Accent Serif', Georgia, serif", hand = "'Bradley Hand', 'Comic Sans MS', cursive";

  // 61 Annotated bounce: a principle demo. Onion-skin ghosts trail the ball, squash on impact, and hand-drawn arrows
  //    label what is happening ("slow in, slow out", "squash!"): motion that explains itself
  FX.annotated_bounce = (st) => {
    st.style.background = '#f2f1ee'; const g = canvas(st);
    const n1 = el(st, `${pos}font:600 15px ${hand};color:#2e6bff`, 'slow in, slow out'), n2 = el(st, `${pos}font:600 15px ${hand};color:#e5484d`, 'squash!');
    const ball = t => { const T0 = 1.6, k = (t % T0) / T0; const x = 60 + (t / 4.8) * 280; const y = 200 - 150 * Math.abs(Math.cos(Math.PI * k)) ** 1.1 * Math.exp(-t * 0.08); return [x, y]; };
    return { seek(u) {
      g.clearRect(0, 0, 400, 250); g.strokeStyle = '#23262e'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(30, 212); g.lineTo(370, 212); g.stroke();
      const t = Math.min(u, 4.8) * back(u) + (u > 5.9 ? 0 : 0);
      for (let k = 14; k >= 1; k--) { const tt = t - k * 0.05; if (tt < 0) continue; const [x, y] = ball(tt); g.strokeStyle = `rgba(46,107,255,${(0.5 - k * 0.03).toFixed(2)})`; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y - 11, 11, 0, TAU); g.stroke(); }
      const [x, y] = ball(t), impact = 1 - clamp((212 - 11 - y) / 12), sq = 1 + 0.45 * impact, sy = 1 / sq;
      g.fillStyle = '#2e6bff'; g.beginPath(); g.ellipse(x, 212 - 11 * sy, 11 * sq, 11 * sy, 0, 0, TAU); g.fill();
      // ticks on the timeline
      g.fillStyle = '#9aa0a9'; for (let i = 0; i <= 8; i++) { g.fillRect(40 + i * 40, 236, 1, i % 2 ? 4 : 7); } g.fillStyle = '#23262e'; g.fillRect(40 + (u / 6) * 320, 230, 1.5, 12);
      const a1 = presence(u, 0.6, 5.0, { rise: 6 }), a2 = presence(u, 1.55, 5.0, { rise: 6 }); O(n1, a1.o, a1.blur); T(n1, 110, 44 + a1.y); O(n2, a2.o, a2.blur); T(n2, 170, 222 + a2.y);
      g.strokeStyle = `rgba(46,107,255,${a1.o})`; g.lineWidth = 1.3; g.beginPath(); g.moveTo(150, 62); g.quadraticCurveTo(160, 74, 150, 84); g.stroke(); g.beginPath(); g.moveTo(146, 79); g.lineTo(150, 85); g.lineTo(155, 80); g.stroke();
      g.strokeStyle = `rgba(229,72,77,${a2.o})`; g.beginPath(); g.moveTo(172, 224); g.quadraticCurveTo(160, 222, 158, 214); g.stroke();
    } };
  };

  // 62 Spark open: the showreel cold-open formula. A spark falls, bursts into coloured radial lines, rings shock out,
  //    then everything settles into orbiting arcs around a dot with a mono title (black frame → identity in ~1.2 s)
  FX.spark_open = (st) => {
    st.style.background = '#08080b'; const g = canvas(st); const col = ['#ff4d3d', '#2f6bff', '#c6f432', '#ffffff', '#ffb03a'];
    const title = el(st, `${pos}left:0;width:400px;text-align:center;top:206px;${mono}font-size:10px;color:rgba(255,255,255,.75);letter-spacing:3px`, 'MOTION · DESIGN · REEL · 2026');
    const L = Array.from({ length: 70 }, (_, i) => ({ a: hash(i, 1) * TAU, v: 60 + hash(i, 2) * 160, len: 6 + hash(i, 3) * 26, c: col[i % 5] }));
    return { seek(u) {
      g.fillStyle = '#08080b'; g.fillRect(0, 0, 400, 250); const cx = 200, cy = 118, b = back(u);
      const fall = smooth(u / 0.45), sy = lerp(-10, cy, fall); if (u < 0.5) { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(cx, sy, 2.5, 2.5 + 10 * (1 - fall) * fall * 4, 0, 0, TAU); g.fill(); }
      const t = u - 0.45; if (t > 0 && b > 0.01) {
        L.forEach(l => { const r0 = l.v * Math.min(t, 0.5) * 1.6, fade = 1 - clamp((t - 0.25) / 0.5); if (fade <= 0) return; g.strokeStyle = l.c; g.globalAlpha = fade * b; g.lineWidth = 1.6; g.beginPath(); g.moveTo(cx + Math.cos(l.a) * r0, cy + Math.sin(l.a) * r0); g.lineTo(cx + Math.cos(l.a) * (r0 + l.len), cy + Math.sin(l.a) * (r0 + l.len)); g.stroke(); });
        [0, 1, 2].forEach(k => { const r = 30 + (t - k * 0.08) * 330, o = 1 - clamp((t - k * 0.08) / 0.9); if (r < 0 || o <= 0) return; g.strokeStyle = col[k]; g.globalAlpha = o * b; g.lineWidth = 4 - k; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke(); });
        const s = smooth((t - 0.5) / 0.5) * b; [26, 36, 46].forEach((r, k) => { for (let j = 0; j < 3; j++) { const a0 = u * (k % 2 ? -1.6 : 1.2) + j * TAU / 3 + k; g.strokeStyle = col[(k + j) % 5]; g.globalAlpha = s; g.lineWidth = 2.4; g.beginPath(); g.arc(cx, cy, r, a0, a0 + 0.9); g.stroke(); } });
        g.globalAlpha = 1; g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, 4 + 2 * (1 - clamp(t / 0.2)), 0, TAU); g.fill(); }
      g.globalAlpha = 1; const tp = presence(u, 1.2, 5.0, { rise: 6 }); O(title, tp.o, tp.blur);
    } };
  };

  // 63 Step wipe: the outgoing scene leaves in a staircase of horizontal bands, each band a little later than the one
  //    above; the next scene is revealed behind (a graphic, beat-countable transition)
  FX.step_wipe = (st) => {
    const A = el(st, `${pos}width:400px;height:250px;background:#f3efe8`), B = el(st, `${pos}width:400px;height:250px;background:#0d0f14`);
    el(A, `${pos}left:28px;top:60px;font:800 64px Readex Pro;color:#111;letter-spacing:-2px`, '+312%'); el(A, `${pos}left:30px;top:138px;${mono}font-size:11px;color:#777`, 'ENGAGEMENT · Q3');
    [30, 44, 38, 60, 52, 74, 90].forEach((h, i) => el(A, `${pos}left:${250 + i * 18}px;top:${190 - h}px;width:12px;height:${h}px;background:${i === 6 ? '#ff4d1f' : '#111'}`));
    el(B, `${pos}left:0;width:400px;text-align:center;top:96px;font:800 50px Readex Pro;color:#fff;letter-spacing:-1.5px`, 'NEXT SCENE');
    const N = 10, bands = Array.from({ length: N }, (_, i) => { const b = el(st, `${pos}left:0;top:${i * 25}px;width:400px;height:25.5px;overflow:hidden`); const inner = A.cloneNode(true); inner.style.top = -i * 25 + 'px'; b.appendChild(inner); return b; });
    A.style.display = 'none';
    return { seek(u) {
      bands.forEach((b, i) => { const k = smooth((u - 1.2 - i * 0.045) / 0.35) * back(u), k2 = smooth((u - 3.2 - (N - 1 - i) * 0.045) / 0.35); const x = -420 * k + 420 * (1 - k2) * (k2 > 0 ? 1 : 0) * 0; T(b, u < 3.2 ? -420 * k : 420 * (1 - k2), 0); });
    } };
  };

  // 64 Flow lines: thousands of short streaks drift through a curl-like flow field, then condense into a ring of points
  //    (generative chaos resolving into order, a data or AI "thinking → answer" beat)
  FX.flow_lines = (st) => {
    st.style.background = '#07080b'; const g = canvas(st), N = 900;
    const P0 = Array.from({ length: N }, (_, i) => ({ x: hash(i, 1) * 400, y: hash(i, 2) * 250, c: i % 9 === 0 ? '#ff5a3d' : i % 13 === 0 ? '#6b8cff' : '#e8e4dc', ta: hash(i, 3) * TAU, tr: 70 + (i % 3) * 7 + hash(i, 4) * 4 }));
    const fld = (x, y, t) => Math.sin(x * 0.018 + t * 0.9) * 1.6 + Math.cos(y * 0.022 - t * 0.7) * 1.4 + Math.sin((x + y) * 0.01 + t * 0.4);
    return { seek(u) {
      g.fillStyle = '#07080b'; g.fillRect(0, 0, 400, 250); const k = smooth((u - 2.4) / 1.4) * back(u);
      P0.forEach((p, i) => { let x = p.x, y = p.y; const steps = 6; for (let s = 0; s < steps; s++) { const a = fld(x, y, u); x += Math.cos(a) * u * 6; y += Math.sin(a) * u * 6; } x = ((x % 400) + 400) % 400; y = ((y % 250) + 250) % 250;
        const a = fld(x, y, u), tx = 200 + Math.cos(p.ta + u * 0.3) * p.tr, ty = 125 + Math.sin(p.ta + u * 0.3) * p.tr * 0.92, X = lerp(x, tx, k), Y = lerp(y, ty, k), len = lerp(9, 1.2, k);
        g.strokeStyle = p.c; g.globalAlpha = 0.75; g.lineWidth = 1; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(a) * len, Y + Math.sin(a) * len); g.stroke(); });
      g.globalAlpha = 1;
    } };
  };

  // 65 Bauhaus tiles: a grid of geometric tiles (quarter circles, rings, triangles, dots) flips cell by cell in a
  //    diagonal wave, re-rolling each tile's shape and colour: a pattern that keeps breathing
  FX.bauhaus_tiles = (st) => {
    const g = canvas(st), cs = 25, cols = 16, rows = 10, pal = ['#ff4d3d', '#2f4bff', '#f4f1ea', '#111', '#c6f432'];
    const tile = (x, y, kind, c1, c2, rot) => { g.save(); g.translate(x + cs / 2, y + cs / 2); g.rotate(rot * Math.PI / 2); g.fillStyle = c1; g.fillRect(-cs / 2, -cs / 2, cs, cs); g.fillStyle = c2; g.strokeStyle = c2; g.lineWidth = 3.2; g.beginPath();
      if (kind === 0) { g.moveTo(-cs / 2, -cs / 2); g.arc(-cs / 2, -cs / 2, cs, 0, Math.PI / 2); g.fill(); } else if (kind === 1) { g.arc(0, 0, cs * 0.3, 0, TAU); g.stroke(); } else if (kind === 2) { g.moveTo(-cs / 2, cs / 2); g.lineTo(cs / 2, cs / 2); g.lineTo(-cs / 2, -cs / 2); g.fill(); } else if (kind === 3) { g.arc(0, 0, cs * 0.18, 0, TAU); g.fill(); } else { g.arc(0, cs / 2, cs / 2, Math.PI, TAU); g.fill(); }
      g.restore(); };
    return { seek(u) {
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const d = (c + r) / (cols + rows), ph = u / 1.5 - d * 1.2, gen = Math.floor(ph), f = ph - gen, id = r * cols + c;
        const h = s => Math.floor(hash(id, gen * 7 + s) * 1000); const kind = h(1) % 5, c1 = pal[h(2) % 5], c2 = pal[(h(2) + 1 + h(3) % 4) % 5], rot = h(4) % 4;
        const flip = f < 0.18 ? Math.abs(Math.cos(Math.PI * f / 0.18)) : 1; g.save(); g.translate(c * cs + cs / 2, 0); g.scale(Math.max(0.02, flip), 1); g.translate(-(c * cs + cs / 2), 0); tile(c * cs, r * cs, kind, c1, c2, rot); g.restore(); }
    } };
  };

  // 66 Iso blocks: an isometric field of columns whose heights ride a travelling wave; tops take accent colours as the
  //    wave crests, and a ball rolls across the surface (the "3D without 3D" look, all canvas)
  FX.iso_blocks = (st) => {
    st.style.background = '#101326'; const g = canvas(st), n = 11, s = 11;
    return { seek(u) {
      g.clearRect(0, 0, 400, 250); const iso = (i, j, h) => [200 + (i - j) * s * 0.95, 70 + (i + j) * s * 0.55 - h];
      let ball = null;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const d = Math.hypot(i - 5, j - 5), hgt = 10 + 22 * (0.5 + 0.5 * Math.sin(d * 0.9 - TAU * u / 1.5)) * smooth(u / 0.8 + 0.001) , crest = hgt > 28;
        const [x, y] = iso(i, j, hgt); const w = s * 0.95, hh = s * 0.55;
        g.fillStyle = crest ? '#c6f432' : '#f1ede6'; g.beginPath(); g.moveTo(x, y - hh); g.lineTo(x + w, y); g.lineTo(x, y + hh); g.lineTo(x - w, y); g.closePath(); g.fill();
        g.fillStyle = '#ff5a3d'; g.beginPath(); g.moveTo(x - w, y); g.lineTo(x, y + hh); g.lineTo(x, y + hh + hgt); g.lineTo(x - w, y + hgt); g.closePath(); g.fill();
        g.fillStyle = '#b8391f'; g.beginPath(); g.moveTo(x + w, y); g.lineTo(x, y + hh); g.lineTo(x, y + hh + hgt); g.lineTo(x + w, y + hgt); g.closePath(); g.fill();
        const bi = (u * 2) % n; if (i === Math.floor(bi) && j === 5) ball = [x, y - 10]; }
      if (ball) { const gr = g.createRadialGradient(ball[0] - 3, ball[1] - 3, 1, ball[0], ball[1], 9); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#8a93a6'); g.fillStyle = gr; g.beginPath(); g.arc(ball[0], ball[1], 8, 0, TAU); g.fill(); }
    } };
  };

  // 67 Text cube: a 3D cube tumbles face to face, each face a capability word (a compact "what we do" list)
  FX.text_cube = (st) => {
    st.style.background = '#0b0b0d'; st.style.perspective = '700px'; const cube = el(st, `${pos}left:140px;top:65px;width:120px;height:120px;transform-style:preserve-3d`);
    const F = [['3D', '#d8694f', '#fff', 'rotateY(0deg)'], ['TYPE', '#f2eee7', '#d8694f', 'rotateY(90deg)'], ['FLUID', '#2f4bff', '#fff', 'rotateY(180deg)'], ['DATA', '#c6f432', '#111', 'rotateY(-90deg)'], ['SOUND', '#111', '#fff', 'rotateX(90deg)'], ['CODE', '#ff4d3d', '#111', 'rotateX(-90deg)']];
    F.forEach(([w, bg, fg, rot]) => el(cube, `${pos}width:120px;height:120px;background:${bg};color:${fg};display:flex;align-items:center;justify-content:center;font:800 26px Readex Pro;letter-spacing:-1px;transform:${rot} translateZ(60px);backface-visibility:hidden;box-shadow:inset 0 0 0 1px rgba(0,0,0,.2)`, w));
    return { seek(u) { const ry = chain(u, -25, [[0.8, -115], [1.9, -205], [3.0, -295], [4.1, -385]], { response: 0.55, damping: 0.72 }), rx = -18 + 8 * Math.sin(TAU * u / 6); cube.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`; } };
  };

  // 68 Pixel digits: a grid of cells lights up to spell giant digits with a ripple from the centre, then dissolves
  //    into drifting particles (a scoreboard or LED counter, as a scene)
  FX.pixel_digits = (st) => {
    st.style.background = '#161616'; const g = canvas(st);
    const F5 = ['1111', '1000', '1110', '0001', '0001', '1001', '0110'], FD = ['0', '0', '0', '0', '0', '0', '1'], F2 = ['0110', '1001', '0001', '0010', '0100', '1000', '1111'];
    const glyphs = [F5, FD.map(r => r.padStart(1)), F5], cells = []; let ox = 0; [[F5, 4], [['0', '0', '0', '0', '0', '0', '1'], 1], [F2, 4]].forEach(([gl, w]) => { gl.forEach((row, r) => row.split('').forEach((b, c) => { if (b === '1') cells.push([ox + c, r]); })); ox += w + 1; });
    const cw = 400 / 26, off = (26 - ox) / 2;
    return { seek(u) {
      g.fillStyle = '#161616'; g.fillRect(0, 0, 400, 250); g.strokeStyle = 'rgba(255,255,255,.05)'; for (let x = 0; x < 400; x += cw) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 250); g.stroke(); } for (let y = 0; y < 250; y += cw) { g.beginPath(); g.moveTo(0, y); g.lineTo(400, y); g.stroke(); }
      const scat = smooth((u - 3.4) / 1.2) * back(u);
      cells.forEach(([c, r], i) => { const x = (off + c) * cw, y = (4 + r) * cw, d = Math.hypot(c - ox / 2, r - 3), on = clamp((u - 0.3 - d * 0.05) / 0.15) * back(u);
        const dx = (hash(i, 1) - 0.5) * 300 * scat, dy = (hash(i, 2) - 0.5) * 200 * scat - 40 * scat, s = lerp(cw - 2, 3, scat);
        g.fillStyle = `rgba(216,105,79,${on.toFixed(3)})`; g.fillRect(x + 1 + dx + (cw - 2 - s) / 2, y + 1 + dy + (cw - 2 - s) / 2, s, s); });
    } };
  };

  // 69 Beat bars: a heavy word sits over a symmetric audio waveform whose bars kick on a 0.5 s beat grid and decay
  //    (visual proof of sync, for "on the beat" moments)
  FX.beat_bars = (st) => {
    st.style.background = '#101012'; const bars = Array.from({ length: 56 }, (_, i) => el(st, `${pos}left:${6 + i * 7}px;width:4px;border-radius:2px;background:#ff4d3d`));
    const w = el(st, `${pos}left:0;width:400px;text-align:center;top:84px;font:900 72px Readex Pro;color:#f4f1ea;letter-spacing:-2px;line-height:1`, 'BEAT.');
    return { seek(u) {
      const beats = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5], kick = beats.reduce((m, b) => Math.max(m, u >= b ? Math.exp(-(u - b) / 0.12) : 0), 0) * back(u);
      bars.forEach((b, i) => { const x = (i - 27.5) / 27.5, env = Math.exp(-x * x * 2.2), h = 6 + (30 + 60 * kick) * env * (0.55 + 0.45 * Math.abs(Math.sin(i * 1.7 + u * 3))); b.style.height = h + 'px'; b.style.top = 125 - h / 2 + 'px'; b.style.opacity = (0.35 + 0.65 * env).toFixed(2); });
      T(w, 0, 0, 1 + 0.06 * kick);
    } };
  };

  // 70 Arabic beats: one Arabic word per beat, hard-cut colour floods (teal / ink / cream), accent word in colour,
  //    flying triangle "arrows" as secondary action: the Arabic kinetic-type reel (RTL, Tajawal Black)
  FX.arabic_beats = (st) => {
    const W = [['صمّم', '#0f1418', '#fff'], ['حرّك', '#22d3c5', '#0f1418'], ['انشر', '#f4f1ea', '#0f1418'], ['تفاعل', '#0f1418', '#22d3c5'], ['كبّر', '#22d3c5', '#0f1418'], ['جمهورك', '#0f1418', '#fff']];
    const bg = el(st, `${pos}width:400px;height:250px`), word = el(st, `${pos}left:0;width:400px;text-align:center;top:70px;font:900 88px Tajawal;line-height:1.1;direction:rtl`);
    const tris = Array.from({ length: 4 }, () => el(st, `${pos}width:0;height:0;border-left:13px solid transparent;border-right:13px solid transparent;border-bottom:24px solid #ff7a3d`));
    return { seek(u) {
      const i = Math.min(W.length - 1, Math.max(0, Math.floor((u - 0.15) / 0.8))), [w, b, f] = W[i], inS = (u - 0.15) - i * 0.8;
      bg.style.background = b; word.textContent = w; word.style.color = f; const k = S(Math.max(0, inS), 0, { response: 0.28, damping: 0.55 }); T(word, 0, (1 - k) * 18, 0.8 + 0.2 * k); O(word, u < 0.15 ? 0 : 1);
      tris.forEach((t, j) => { const ph = ((u * 0.9 + j * 0.27) % 1), x = lerp(-40, 440, ph), y = 40 + j * 52 + Math.sin(ph * 6 + j) * 10; T(t, x, y, 0.6 + 0.4 * (j % 2), 90 + ph * 40); O(t, i % 2 ? 1 : 0.8); });
    } };
  };

  // 71 Riso press: a risograph-print look: paper grain, halftone shading, pink and ink layers slightly mis-registered;
  //    a button is pressed and turns into a check (tactile print texture on top of UI motion)
  FX.riso_press = (st) => {
    st.style.background = '#efe6dc'; const g = canvas(st), pink = '#f0449b', ink = '#3a2c3a';
    const dots = (x0, y0, w, h, col, dens) => { g.fillStyle = col; for (let y = y0; y < y0 + h; y += 3) for (let x = x0 + ((y / 3) % 2) * 1.5; x < x0 + w; x += 3) { g.beginPath(); g.arc(x, y, 0.9 * dens, 0, TAU); g.fill(); } };
    return { seek(u) {
      g.fillStyle = '#efe6dc'; g.fillRect(0, 0, 400, 250); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(80,60,60,${(hash(i, 3) * 0.08).toFixed(3)})`; g.fillRect(hash(i, 1) * 400, hash(i, 2) * 250, 1, 1); }
      const press = u > 0.9 && u < 1.05 ? 1 : 0, ok = smooth((u - 1.2) / 0.35) * back(u), mis = 1.6;
      const bw = lerp(170, 70, ok), bx = 200 - bw / 2, by = 100 + press * 3;
      dots(bx + 4, by + 8, bw, 50, 'rgba(58,44,58,.45)', 1);                         // halftone shadow
      g.fillStyle = pink; g.beginPath(); g.roundRect(bx + mis, by, bw, 50, 25); g.fill();
      g.strokeStyle = ink; g.lineWidth = 1.4; g.beginPath(); g.roundRect(bx - mis * 0.4, by + mis * 0.3, bw, 50, 25); g.stroke();
      if (ok < 0.5) { g.fillStyle = '#fff'; g.font = '600 18px Readex Pro'; g.textAlign = 'center'; g.globalAlpha = 1 - ok * 2; g.fillText('▶ Render', 200, by + 32); g.globalAlpha = 1; }
      else { g.strokeStyle = '#fff'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(186, by + 26); g.lineTo(196, by + 35); g.lineTo(215, by + 16); g.stroke(); }
      g.fillStyle = ink; g.font = '400 17px Readex Pro'; g.textAlign = 'left'; g.fillText('Every frame of this is code.', 26, 40);
      g.font = '500 11px Readex Pro'; g.textAlign = 'center'; g.fillText('your.studio', 200, 214);
    } };
  };

  // 72 Horizon word: the edge of a giant glowing sphere sits at the bottom of frame; each beat cuts to a new palette
  //    and texture while one serif word rides the horizon (a quiet, cinematic brand line)
  FX.horizon_word = (st) => {
    const g = canvas(st), pal = [['#0b0d14', '#ff7a3d', '#3a5bff'], ['#140b12', '#ff3d7a', '#ffd23d'], ['#08130f', '#6bffb0', '#3a8bff'], ['#f3ede4', '#2b5b3f', '#e07b3d']];
    const words = ['There is', 'more to', 'discover'], wd = el(st, `${pos}left:0;width:400px;text-align:center;top:92px;font:400 30px ${serif};color:#fff;letter-spacing:.5px`);
    return { seek(u) {
      const i = Math.floor(u / 1.5) % 4, [bg, a, b] = pal[i], R = 520, cy = 125 + R - 10 + 20 * (1 - smooth((u % 1.5) / 0.6));
      g.fillStyle = bg; g.fillRect(0, 0, 400, 250);
      const gr = g.createRadialGradient(200, cy, R - 40, 200, cy, R + 60); gr.addColorStop(0, b); gr.addColorStop(0.1, a); gr.addColorStop(0.16, 'rgba(255,255,255,.9)'); gr.addColorStop(0.24, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(200, cy, R + 60, 0, TAU); g.fill();
      g.fillStyle = bg === '#f3ede4' ? '#1d2a22' : '#000'; g.beginPath(); g.arc(200, cy, R - 12, 0, TAU); g.fill();
      g.save(); g.shadowColor = a; g.shadowBlur = 28; g.strokeStyle = a; g.lineWidth = 5; g.beginPath(); g.arc(200, cy, R - 10, 0, TAU); g.stroke(); g.shadowBlur = 10; g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.6; g.beginPath(); g.arc(200, cy, R - 11, 0, TAU); g.stroke(); g.restore();
      for (let k = 0; k < 120; k++) { g.fillStyle = `rgba(255,255,255,${(hash(k, i) * 0.5).toFixed(2)})`; g.fillRect(hash(k, i + 9) * 400, hash(k, i + 19) * 200, 1, 1); }
      wd.textContent = words[Math.min(2, Math.floor(u / 1.5))] || words[2]; wd.style.color = bg === '#f3ede4' ? '#1d2a22' : '#fff'; const k = smooth((u % 1.5) / 0.4); O(wd, u > 4.5 ? 1 - smooth((u - 5.2) / 0.5) : k); T(wd, 0, (1 - k) * 8);
    } };
  };

  FX.LIST.push(
    ['annotated_bounce', 'Annotated bounce'], ['spark_open', 'Spark cold-open'], ['step_wipe', 'Step wipe'], ['flow_lines', 'Flow lines → ring'],
    ['bauhaus_tiles', 'Bauhaus tiles'], ['iso_blocks', 'Iso blocks'], ['text_cube', 'Text cube'], ['pixel_digits', 'Pixel digits'],
    ['beat_bars', 'Beat bars'], ['arabic_beats', 'Arabic beats'], ['riso_press', 'Riso press'], ['horizon_word', 'Horizon word'],
  );
})();
