// motion-effects vol. 2: 24 more creative recipes (25–48), from research into Codrops, Paper Shaders, Awwwards 2026,
// data-viz animation and app signature motion. Same contract as fx.js: FX[id](stage) -> { seek(u) }, u in [0,6), loops.
// Canvas effects redraw fully each seek (pure functions of u); noise comes from seeded hash/sin, never Math.random.
(() => {
  const { springAt, clamp, lerp, hash, presence } = window.M;
  const FX = window.FX, C = FX.C, { S, back, P, chain, el, pos, T, O, cursor, scene, card, smooth, mono } = FX._h;
  const TAU = Math.PI * 2, NS = 'http://www.w3.org/2000/svg';
  const svgEl = (p, w = 400, h = 250) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('width', w); s.setAttribute('height', h); s.style.cssText = pos; p.appendChild(s); return s; };
  const sv = (p, tag, a = {}) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); p.appendChild(e); return e; };
  const K = window.FX_DPR || 2;                                                            // canvas supersampling (crisp in ?solo close-ups)
  const canvas = (p, w = 400, h = 250) => { const c = el(p, `${pos}width:${w}px;height:${h}px`, '', 'canvas'); c.width = w * K; c.height = h * K; const g = c.getContext('2d'); g.scale(K, K); return g; };
  const drawScene = (g, w, h, t = 0) => {                                 // the brief's illustration, in canvas
    g.fillStyle = '#e9e4de'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(169,207,240,.85)'; g.beginPath(); g.ellipse(w * 0.24, h * 0.36, w * 0.22, h * 0.28, 0, 0, TAU); g.fill();
    g.fillStyle = '#d4e6f6'; g.beginPath(); g.ellipse(w * 0.8, h * 0.12, w * 0.25, h * 0.25, 0, 0, TAU); g.fill();
    g.fillStyle = C.ink; g.fillRect(0, h * 0.78, w, h * 0.22);
    const r = Math.min(w, h) * 0.27, cx = w * 0.6, cy = h * 0.5, gr = g.createRadialGradient(cx - r * 0.3, cy - r * 0.4, r * 0.1, cx, cy, r);
    gr.addColorStop(0, '#f7b08c'); gr.addColorStop(0.55, C.or); gr.addColorStop(1, '#b8532c'); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(cx, cy + r * 0.12, r * 1.45, r * 0.36, -0.25, 0, TAU); g.stroke();
  };
  const offScene = (w, h) => { const c = document.createElement('canvas'); c.width = w * K; c.height = h * K; const g = c.getContext('2d'); g.scale(K, K); drawScene(g, w, h); return c; };
  const wave = (u, per) => Math.sin(TAU * u / per);                     // per must divide 6 for a seamless loop

  // ============================================================================ TYPE
  // 25 Wave text: every character rides a travelling sine; a mirrored second row runs out of phase (dual wave)
  FX.wave_text = (st) => {
    st.style.background = C.card; const word = 'MOTIONMOTION';
    const rows = [0, 1].map(r => word.split('').map((ch, i) => el(st, `${pos}font:700 38px Readex Pro;color:${C.ink};line-height:1`, ch)));
    const cap = el(st, `${pos}left:20px;top:214px;${mono}font-size:12px;color:${C.mute}`, 'dual wave · phase 0.5 rad / char'); let X = null;
    return { seek(u) {
      if (!X) { const g = document.createElement('canvas').getContext('2d'); g.font = '700 38px Readex Pro'; let x = 0; X = word.split('').map(ch => { const p = x; x += g.measureText(ch).width + 2; return p; }); const off = (400 - x) / 2; X = X.map(v => v + off); }
      const a = P(u, 0.3, 'slow');
      rows.forEach((row, r) => row.forEach((e, i) => { const ph = TAU * u / 1.5 - i * 0.5 + r * Math.PI, y = 26 * Math.sin(ph) * a, s = 1 + 0.18 * Math.max(0, Math.sin(ph)) * a;
        T(e, X[i], (r ? 128 : 52) + y, s); const k = (Math.sin(ph) + 1) / 2 * a; e.style.color = r ? `rgba(35,38,46,${(0.18 + 0.4 * k).toFixed(3)})` : `rgb(${lerp(35, 223, k)},${lerp(38, 123, k)},${lerp(46, 81, k)})`; }));
    } };
  };

  // 26 Text on a path: the curve draws itself, then the sentence travels onto it (SVG textPath startOffset)
  FX.text_path = (st) => {
    st.style.background = C.card; const s = svgEl(st);
    const path = sv(s, 'path', { id: 'tp' + Math.floor(Math.random() * 0) + 'x', d: 'M 10 190 C 90 190, 110 60, 200 70 S 310 200, 390 90', fill: 'none', stroke: '#d9d2c9', 'stroke-width': 1.5, pathLength: 1, 'stroke-dasharray': '1 1' });
    const id = 'tpath' + (FX._tp = (FX._tp || 0) + 1); path.setAttribute('id', id);
    const tx = sv(s, 'text', { 'font-family': 'Readex Pro', 'font-size': 20, 'font-weight': 600, fill: C.ink, 'letter-spacing': 1 });
    const tp = sv(tx, 'textPath', { href: '#' + id }); tp.textContent = 'motion follows the path  ●  motion follows the path';
    const dot = sv(s, 'circle', { r: 5, fill: C.or });
    return { seek(u) {
      const d = smooth((u - 0.2) / 0.9) * back(u); path.style.strokeDashoffset = (1 - d).toFixed(4);
      const L = path.getTotalLength(), off = lerp(100, -38, smooth((u - 0.9) / 4.0)) * (u < 5.2 ? 1 : 0) + (u >= 5.2 ? 100 : 0); tp.setAttribute('startOffset', off.toFixed(2) + '%');
      O(tx, u < 5.2 ? 1 : 0); const pt = path.getPointAtLength(L * d); dot.setAttribute('cx', pt.x); dot.setAttribute('cy', pt.y); dot.setAttribute('opacity', d > 0.01 && d < 0.999 ? 1 : 0);
    } };
  };

  // 27 Split-flap board: every cell flips through the alphabet (squashing half-cards) and locks left to right
  FX.split_flap = (st) => {
    st.style.background = C.dark; const A = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:·';
    const lines = [['PRINCE SRV', 0.3], ['LAUNCH 09:30', 0.6], ['GATE A12 · ON', 0.9]], cells = [];
    lines.forEach(([txt, t0], r) => txt.padEnd(13).split('').forEach((ch, i) => { const c = el(st, `${pos}left:${16 + i * 28.6}px;top:${40 + r * 58}px;width:25px;height:44px;border-radius:4px;background:#2d313a;overflow:hidden`);
      const tx = el(c, `${pos}width:25px;height:44px;display:flex;align-items:center;justify-content:center;${mono}font-size:22px;font-weight:700;color:#f3efe8`); el(c, `${pos}top:21.5px;width:25px;height:1.2px;background:#16181d`);
      const sh = el(c, `${pos}width:25px;height:22px;background:linear-gradient(#0000,#0004)`); cells.push({ tx, sh, ch, lock: t0 + i * 0.07, k: A.indexOf(ch) < 0 ? 0 : A.indexOf(ch), r, i }); }));
    return { seek(u) {
      cells.forEach(c => { const b = back(u); let idx, fr = 0;
        if (b < 0.5 || u < c.lock - 0.8) idx = 0; else if (u >= c.lock) idx = c.k; else { const f = (u - (c.lock - 0.8)) / 0.8 * (c.k + A.length * 0.6); idx = Math.floor(f) % A.length; fr = f % 1; }
        c.tx.textContent = A[idx]; const sq = Math.abs(Math.cos(Math.PI * fr)); c.tx.style.transform = `scaleY(${(0.25 + 0.75 * sq).toFixed(3)})`; O(c.sh, fr > 0 ? 1 - sq : 0); });
    } };
  };

  // 28 Stroke -> fill: outlined letters draw themselves, flood with colour, then a highlight sweeps across
  FX.stroke_fill = (st) => {
    st.style.background = C.card; const s = svgEl(st);
    const defs = sv(s, 'defs'); const gid = 'sf' + (FX._sf = (FX._sf || 0) + 1); const lg = sv(defs, 'linearGradient', { id: gid, x1: 0, x2: 1 }); const stops = [[0, C.or], [0.45, C.or], [0.5, '#ffd9c4'], [0.55, C.or], [1, C.or]].map(([o, c]) => sv(lg, 'stop', { offset: o, 'stop-color': c }));
    const tx = sv(s, 'text', { x: 200, y: 150, 'text-anchor': 'middle', 'font-family': 'Readex Pro', 'font-size': 96, 'font-weight': 700, fill: `url(#${gid})`, 'fill-opacity': 0, stroke: C.ink, 'stroke-width': 1.6, 'stroke-dasharray': '900', 'stroke-dashoffset': '900' }); tx.textContent = 'Stroke';
    const cap = el(st, `${pos}left:0;width:400px;text-align:center;top:190px;${mono}font-size:12px;color:${C.mute}`, 'draw → fill → shine');
    return { seek(u) {
      tx.setAttribute('stroke-dashoffset', (900 * (1 - smooth((u - 0.2) / 1.5) * back(u))).toFixed(1)); tx.setAttribute('fill-opacity', (smooth((u - 1.5) / 0.5) * back(u)).toFixed(3));
      const sw = smooth((u - 2.3) / 1.2); lg.setAttribute('gradientTransform', `translate(${lerp(-0.6, 0.6, sw)},0)`); tx.setAttribute('stroke-width', (1.6 * (1 - 0.7 * smooth((u - 1.8) / 0.5))).toFixed(2));
    } };
  };

  // 29 Extruded 3D type: 14 stacked slices give real depth; the word swings on a spring and catches light
  FX.extrude_type = (st) => {
    st.style.background = C.card; st.style.perspective = '700px';
    const w = el(st, `${pos}left:0;top:0;width:400px;height:250px;transform-style:preserve-3d`);
    const N = 14, sl = Array.from({ length: N }, (_, i) => el(w, `${pos}width:400px;top:70px;text-align:center;font:700 88px Readex Pro;line-height:1;letter-spacing:-2px;color:${i === 0 ? C.or : `rgb(${lerp(170, 90, i / N)},${lerp(80, 50, i / N)},${lerp(50, 30, i / N)})`}`, 'DEPTH'));
    return { seek(u) {
      const ry = chain(u, -38, [[0.4, 28], [2.2, -20], [3.6, 12]], { response: 0.8, damping: 0.6 }), rx = chain(u, 18, [[0.4, -8], [2.2, 10]], { response: 0.9, damping: 0.7 });
      w.style.transform = `translateZ(-40px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      sl.forEach((e, i) => { e.style.transform = `translateZ(${(-i * 2.2).toFixed(1)}px)`; });
      sl[0].style.color = `hsl(${lerp(18, 24, (ry + 38) / 76).toFixed(1)},${70}%,${lerp(52, 62, (ry + 38) / 76).toFixed(1)}%)`;
    } };
  };

  // 30 Word rotator: the key word rolls through a mask while its pill resizes to fit each word (width on a spring)
  FX.word_rotator = (st) => {
    st.style.background = C.card;
    const pre = el(st, `${pos}left:30px;top:86px;font:600 34px Readex Pro;color:${C.ink};white-space:nowrap`, 'Built for');
    const pill = el(st, `${pos}top:78px;height:54px;border-radius:14px;overflow:hidden`); const W = [['teams', C.or], ['speed', C.blD], ['you', C.ink]];
    const words = W.map(([w]) => el(pill, `${pos}left:14px;font:700 34px Readex Pro;color:#fff;white-space:nowrap;line-height:54px`, w));
    const sub = el(st, `${pos}left:30px;top:156px;font:400 15px Readex Pro;color:${C.mute}`, 'one word changes; the sentence holds its ground');
    let widths = null;
    return { seek(u) {
      if (!widths) { const g = document.createElement('canvas').getContext('2d'); g.font = '700 34px Readex Pro'; widths = W.map(([w]) => g.measureText(w).width + 28); }
      const f = chain(u, 0, [[1.4, 1], [2.9, 2]], { response: 0.5, damping: 0.8 }), px = 30 + pre.offsetWidth + 12;
      const wd = f <= 1 ? lerp(widths[0], widths[1], f) : lerp(widths[1], widths[2], f - 1); pill.style.width = wd + 'px'; T(pill, px, 0);
      const col = i => { const a = W[Math.min(2, Math.floor(f))][1]; return a; }; pill.style.background = f < 0.5 ? W[0][1] : f < 1.5 ? W[1][1] : W[2][1];
      words.forEach((e, i) => { T(e, 0, (i - f) * 54); O(e, 1 - clamp(Math.abs(i - f)) * 0.6); });
    } };
  };

  // ============================================================================ TEXTURE / SHADER LOOK (canvas)
  // 31 Halftone morph: a dot screen whose dot size is a morphing signed-distance field (circle -> ring -> heart)
  FX.halftone_morph = (st) => {
    st.style.background = C.card; const g = canvas(st);
    const sdf = (x, y, m) => { const r = Math.hypot(x, y); const circle = r - 70, ring = Math.abs(r - 62) - 16;
      const hx = x / 70, hy = -y / 70 + 0.3, heart = (hx * hx + hy * hy - 1) ** 3 - hx * hx * hy ** 3; const hs = Math.sign(heart) * Math.abs(heart) ** (1 / 3) * 60;
      return m < 1 ? lerp(circle, ring, m) : lerp(ring, hs, m - 1); };
    return { seek(u) {
      g.clearRect(0, 0, 400, 250); const m = chain(u, 0, [[1.0, 1], [2.8, 2]], { response: 0.8, damping: 0.9 });
      for (let y = 6; y < 250; y += 10) for (let x = 6; x < 400; x += 10) { const d = sdf(x - 200, y - 125, m), rip = 0.5 + 0.5 * Math.sin(Math.hypot(x - 200, y - 125) * 0.06 - TAU * u / 1.5);
        const rad = clamp(0.5 - d / 36) * 4.6 + 0.6 * rip * clamp(1 - Math.abs(d) / 60); if (rad < 0.3) continue;
        g.fillStyle = d < 0 ? C.or : C.ink; g.globalAlpha = d < 0 ? 1 : 0.55; g.beginPath(); g.arc(x, y, rad, 0, TAU); g.fill(); }
      g.globalAlpha = 1;
    } };
  };

  // 32 ASCII reveal: an image resolves out of character noise in a diagonal sweep, then the real pixels bleed through
  FX.ascii_reveal = (st) => {
    st.style.background = C.dark; const g = canvas(st), src = offScene(400, 250), sg = src.getContext('2d'); const img = sg.getImageData(0, 0, 400 * K, 250 * K).data;
    const ramp = ' .·:-=+*%#@', cw = 7, ch = 11, cols = Math.floor(400 / cw), rows = Math.floor(250 / ch);
    const lum = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const i = ((r * ch + 5) * K * 400 * K + (c * cw + 3) * K) * 4; lum.push([(img[i] * 0.3 + img[i + 1] * 0.59 + img[i + 2] * 0.11) / 255, img[i], img[i + 1], img[i + 2]]); }
    return { seek(u) {
      g.fillStyle = C.dark; g.fillRect(0, 0, 400, 250); g.font = `700 ${ch}px JetBrains Mono`; g.textBaseline = 'top';
      const sweep = lerp(-0.3, 1.3, smooth((u - 0.3) / 2.2)) * back(u), photo = smooth((u - 2.7) / 0.9) * back(u);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const [L, R, G, B] = lum[r * cols + c], diag = (c / cols) * 0.7 + (r / rows) * 0.3, lock = clamp((sweep - diag) / 0.12);
        const ch2 = lock >= 1 ? ramp[Math.round((1 - L) * (ramp.length - 1))] : ramp[Math.floor(hash(r * 131 + c, Math.floor(u * 20)) * ramp.length)];
        g.fillStyle = lock >= 1 ? `rgb(${Math.min(255, R * 1.15)},${Math.min(255, G * 1.15)},${Math.min(255, B * 1.15)})` : `rgba(143,184,232,${(0.35 + 0.55 * lock).toFixed(2)})`; g.fillText(ch2, c * cw, r * ch); }
      if (photo > 0) { g.globalAlpha = photo; g.drawImage(src, 0, 0, 400, 250); g.globalAlpha = 1; }
    } };
  };

  // 33 Mesh gradient: soft colour fields drift on Lissajous paths (periods divide the loop), with film grain on top
  FX.mesh_gradient = (st) => {
    const g = canvas(st), grain = el(st, `${pos}width:400px;height:250px;mix-blend-mode:overlay;opacity:.35`, '', 'canvas'); grain.width = 200; grain.height = 125; const gg = grain.getContext('2d'); grain.style.width = '400px'; grain.style.height = '250px';
    const B = [[C.or, 1.5, 0.3], [C.bl, 2, 1.7], ['#c7b8f0', 3, 2.9], ['#f5d9c2', 6, 4.2], [C.blD, 1.5, 5.1]];
    const t1 = el(st, `${pos}left:24px;top:192px;font:700 26px Readex Pro;color:#fff;mix-blend-mode:overlay`, 'Fluid brand field');
    return { seek(u) {
      g.fillStyle = '#efe6dd'; g.fillRect(0, 0, 400, 250); g.filter = 'blur(28px)';
      B.forEach(([c, per, ph], i) => { const a = TAU * u / per + ph, x = 200 + 150 * Math.sin(a + i), y = 125 + 80 * Math.cos(a * (i % 2 ? 1 : 2) / 1 + ph); g.fillStyle = c; g.beginPath(); g.arc(x, y, 90 + 20 * Math.sin(a * 2), 0, TAU); g.fill(); });
      g.filter = 'none'; const im = gg.createImageData(200, 125); const f = Math.floor(u * 24); for (let i = 0; i < 200 * 125; i++) { const v = hash(i, f) * 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; } gg.putImageData(im, 0, 0);
    } };
  };

  // 34 Liquid ripple: two taps send damped rings through the image (per-pixel displacement of a pre-rendered frame)
  FX.liquid_ripple = (st) => {
    const W = 400 * K, H = 250 * K, c = el(st, `${pos}width:400px;height:250px`, '', 'canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const src = offScene(400, 250).getContext('2d').getImageData(0, 0, W, H).data, out = g.createImageData(W, H); const cur = cursor(st);
    const taps = [[1.0, 250, 120], [2.6, 110, 90]];
    return { seek(u) {
      const o = out.data;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let dx = 0, dy = 0;
        for (const [t0, tx, ty] of taps) { const t = u - t0; if (t <= 0 || t > 2.6) continue; const px = x / K - tx, py = y / K - ty, r = Math.hypot(px, py) + 1e-3, front = t * 160;
          const a = 16 * Math.exp(-t * 1.1) * Math.exp(-((r - front) ** 2) / 1800) * Math.sin(r * 0.16 - t * 12); dx += px / r * a; dy += py / r * a; }
        const sx = Math.min(W - 1, Math.max(0, Math.round(x + dx * K))), sy = Math.min(H - 1, Math.max(0, Math.round(y + dy * K))), si = (sy * W + sx) * 4, di = (y * W + x) * 4;
        o[di] = src[si]; o[di + 1] = src[si + 1]; o[di + 2] = src[si + 2]; o[di + 3] = 255; }
      g.putImageData(out, 0, 0);
      cur(chain(u, 330, [[0.3, 250], [2.0, 110]], 'soft'), chain(u, 220, [[0.3, 120], [2.0, 90]], 'soft'), Math.abs(u - 1.0) < 0.08 || Math.abs(u - 2.6) < 0.08);
    } };
  };

  // 35 Fluted glass: a ribbed glass pane slides across; each flute refracts (offsets and stretches) its strip of the image
  FX.fluted_glass = (st) => {
    const g = canvas(st), src = offScene(400, 250);
    const lab = el(st, `${pos}left:18px;top:16px;padding:5px 11px;border-radius:9px;background:rgba(255,255,255,.85);font:600 13px Readex Pro;color:${C.ink}`, 'Fluted glass');
    return { seek(u) {
      g.drawImage(src, 0, 0, 400, 250); const gx = chain(u, -170, [[0.4, 120], [2.6, 230]], { response: 0.9, damping: 0.85 }), gw = 170, fw = 12;
      for (let x = 0; x < gw; x += fw) { const X = gx + x; if (X + fw < 0 || X > 400) continue;
        for (let k = 0; k < fw; k++) { const t = k / fw, off = (t - 0.5) * 16 + Math.sin(t * Math.PI) * 4; g.drawImage(src, (X + k + off) * K, 0, 1 * K, 250 * K, X + k, 0, 1, 250); }
        const lg = g.createLinearGradient(X, 0, X + fw, 0); lg.addColorStop(0, 'rgba(255,255,255,.28)'); lg.addColorStop(0.35, 'rgba(255,255,255,0)'); lg.addColorStop(1, 'rgba(0,0,0,.14)'); g.fillStyle = lg; g.fillRect(X, 0, fw, 250); }
      g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.5; g.strokeRect(gx, 0.75, gw, 248.5);
    } };
  };

  // 36 Scan terrain: a dot-grid landscape in perspective; a scanning beam sweeps back and lights the depth it passes
  FX.scan_terrain = (st) => {
    st.style.background = C.dark; const g = canvas(st); const ht = (x, z) => 26 * Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.06) + 18 * Math.sin(x * 0.02 - z * 0.05 + 2) + 8 * Math.sin(x * 0.11 + z * 0.13);
    const lab = el(st, `${pos}left:18px;top:14px;${mono}font-size:12px;color:#8fb8e8`);
    return { seek(u) {
      g.fillStyle = C.dark; g.fillRect(0, 0, 400, 250); const scan = lerp(-20, 260, smooth((u - 0.3) / 3.8)) * back(u);
      for (let z = 240; z >= 0; z -= 8) { const k = 260 / (z + 120); for (let x = -260; x <= 260; x += 10) { const h = ht(x, z), sx = 200 + x * k, sy = 150 + (60 - h) * k * 0.8 - (z * 0.18);
          if (sx < -4 || sx > 404) continue; const d = z - scan, lit = Math.exp(-(d * d) / 60), past = z < scan ? 1 : 0;
          g.fillStyle = lit > 0.05 ? `rgba(223,123,81,${(0.4 + 0.6 * lit).toFixed(2)})` : past ? `rgba(143,184,232,${(0.25 + 0.35 * k).toFixed(2)})` : 'rgba(120,128,145,.14)';
          g.beginPath(); g.arc(sx, sy, 0.7 + 1.3 * k + 1.5 * lit, 0, TAU); g.fill(); } }
      lab.textContent = `depth scan  ${String(Math.round(clamp(scan / 240) * 100)).padStart(3, ' ')}%`;
    } };
  };

  // ============================================================================ DATA
  // 37 Bar chart race: bars grow over four periods and re-sort; rank position springs (object constancy)
  FX.bar_race = (st) => {
    st.style.background = C.card; const N = ['Reels', 'Posts', 'Stories', 'Email', 'Ads', 'Live'], col = [C.or, C.blD, '#b07ad6', C.ink, C.green, '#f3c14b'];
    const V = [[42, 55, 30, 48, 20, 12], [60, 58, 44, 50, 36, 28], [88, 64, 70, 52, 58, 46], [120, 71, 96, 55, 90, 74]];
    const rows = N.map((n, i) => { const r = el(st, `${pos}left:0;top:0;width:400px;height:30px`); const lb = el(r, `${pos}left:14px;top:6px;width:62px;text-align:right;font:600 13px Readex Pro;color:${C.ink}`, n);
      const b = el(r, `${pos}left:84px;top:4px;height:22px;border-radius:6px;background:${col[i]}`); const v = el(r, `${pos}top:6px;${mono}font-size:12px;font-weight:700;color:${C.ink}`); return { r, b, v }; });
    const wk = el(st, `${pos}left:300px;top:196px;font:700 38px Readex Pro;color:#d8d1c8`);
    return { seek(u) {
      const f = clamp((u - 0.4) / 4.2) * 3 * back(u), k = Math.min(2, Math.floor(f)), a = smooth(f - k);
      const val = N.map((_, i) => lerp(V[k][i], V[k + 1][i], a)); const order = val.map((v, i) => [v, i]).sort((x, y) => y[0] - x[0]).map(x => x[1]);
      rows.forEach((row, i) => { const rank = order.indexOf(i); row.y = row.y ?? rank * 36; row.target = rank * 36; });
      rows.forEach((row, i) => { const rank = order.indexOf(i), y = 18 + rank * 36; T(row.r, 0, y); const w = val[i] * 2.2; row.b.style.width = w + 'px'; row.v.style.left = 90 + w + 'px'; row.v.textContent = Math.round(val[i]) + 'k'; });
      wk.textContent = 'W' + (Math.round(f) + 1);
    } };
  };

  // 38 Dot flow: particles leave a source, travel bezier lanes (Sankey style) and stack into columns
  FX.dot_flow = (st) => {
    st.style.background = C.dark; const g = canvas(st); const bins = [[330, 60, C.or, 'Reels'], [330, 125, C.bl, 'Posts'], [330, 190, '#c7b8f0', 'Email']], n = 120;
    const lab = bins.map(([x, y, c, t]) => el(st, `${pos}left:352px;top:${y - 8}px;font:600 12px Readex Pro;color:${c}`, t));
    el(st, `${pos}left:14px;top:116px;font:600 12px Readex Pro;color:#8d93a0`, 'traffic');
    const P0 = Array.from({ length: n }, (_, i) => ({ b: hash(i, 1) < 0.5 ? 0 : hash(i, 1) < 0.8 ? 1 : 2, t0: 0.3 + (i / n) * 2.6 + hash(i, 2) * 0.1, j: (hash(i, 3) - 0.5) * 14 }));
    const cnt = [0, 0, 0], slot = P0.map(p => cnt[p.b]++);
    return { seek(u) {
      g.fillStyle = C.dark; g.fillRect(0, 0, 400, 250);
      bins.forEach(([x, y, c]) => { g.strokeStyle = c; g.globalAlpha = 0.18; g.lineWidth = 16; g.beginPath(); g.moveTo(60, 125); g.bezierCurveTo(190, 125, 200, y, x - 10, y); g.stroke(); }); g.globalAlpha = 1;
      P0.forEach((p, i) => { const [x1, y1, c] = bins[p.b], t = clamp((u - p.t0) / 1.1) * back(u); if (t <= 0) return; const q = 1 - t;
        const bx = q ** 3 * 60 + 3 * q * q * t * 190 + 3 * q * t * t * 200 + t ** 3 * (x1 - 10), by = q ** 3 * 125 + 3 * q * q * t * 125 + 3 * q * t * t * y1 + t ** 3 * y1 + p.j * Math.sin(Math.PI * t);
        const done = t >= 1, sx = done ? x1 - 16 - (slot[i] % 3) * 6 - Math.floor(slot[i] / 3) * 0 : bx, sy = done ? y1 - 18 + Math.floor(slot[i] / 3) * 0 : by;
        g.fillStyle = c; g.beginPath(); g.arc(done ? x1 - 14 - Math.floor(slot[i] / 6) * 5 : bx, done ? y1 - 12 + (slot[i] % 6) * 5 : by, 2.1, 0, TAU); g.fill(); });
      g.fillStyle = '#fff'; g.beginPath(); g.arc(60, 125, 6 + 1.5 * Math.sin(TAU * u / 0.75), 0, TAU); g.fill();
    } };
  };

  // 39 Flight routes: a dotted map, arcs draw between cities, planes ride the arcs, arrival pings ripple
  FX.flight_routes = (st) => {
    st.style.background = C.card; const g = canvas(st);
    const land = []; for (let y = 10; y < 240; y += 7) for (let x = 8; x < 392; x += 7) { const v = Math.sin(x * 0.028 + 1) * Math.cos(y * 0.041 - 0.4) + 0.6 * Math.sin(x * 0.061 + y * 0.03) + 0.3 * Math.cos(x * 0.11 - y * 0.07); if (v > 0.45) land.push([x, y]); }
    const cities = [[92, 88], [180, 70], [262, 120], [330, 80], [150, 170], [300, 186]], R = [[0, 2], [1, 3], [4, 2], [0, 5], [1, 4], [3, 5]];
    return { seek(u) {
      g.clearRect(0, 0, 400, 250); g.fillStyle = '#d6cfc6'; land.forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 1.6, 0, TAU); g.fill(); });
      R.forEach(([a, b], i) => { const [x0, y0] = cities[a], [x1, y1] = cities[b], mx = (x0 + x1) / 2, my = Math.min(y0, y1) - 50 - i * 4, t0 = 0.4 + i * 0.35, d = smooth((u - t0) / 0.9) * back(u);
        if (d <= 0) return; g.strokeStyle = C.or; g.lineWidth = 1.6; g.setLineDash([4, 4]); g.lineDashOffset = -u * 20; g.beginPath(); for (let k = 0; k <= 40 * d; k++) { const t = k / 40, q = 1 - t, x = q * q * x0 + 2 * q * t * mx + t * t * x1, y = q * q * y0 + 2 * q * t * my + t * t * y1; k ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); g.setLineDash([]);
        const pt = ((u - t0 - 0.9) % 2.2 + 2.2) % 2.2 / 2.2, on = u > t0 + 0.9 && back(u) > 0.9; if (on) { const q = 1 - pt, x = q * q * x0 + 2 * q * pt * mx + pt * pt * x1, y = q * q * y0 + 2 * q * pt * my + pt * pt * y1; g.fillStyle = C.ink; g.beginPath(); g.arc(x, y, 3, 0, TAU); g.fill(); }
        const ping = (u - t0 - 0.9); if (ping > 0 && ping < 1.2) { g.strokeStyle = `rgba(223,123,81,${(1 - ping / 1.2).toFixed(2)})`; g.lineWidth = 2; g.beginPath(); g.arc(x1, y1, 4 + ping * 22, 0, TAU); g.stroke(); } });
      cities.forEach(([x, y], i) => { g.fillStyle = C.ink; g.beginPath(); g.arc(x, y, 4.2, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 1.6, 0, TAU); g.fill(); });
    } };
  };

  // 40 Heatmap wave: a contribution calendar fills in a diagonal wave; each cell pops to its level; the streak counts up
  FX.heatmap_wave = (st) => {
    st.style.background = C.card; const cols = 22, rows = 7, lv = ['#e9e4de', '#f7d2bf', '#efa27f', C.or, '#b8532c'];
    const cells = []; for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) { const e = el(st, `${pos}left:${22 + c * 16.4}px;top:${46 + r * 16.4}px;width:13px;height:13px;border-radius:3px;background:${lv[0]}`); const v = Math.min(4, Math.floor(hash(c * 7 + r, 9) ** 1.4 * 5 + (c / cols) * 1.2)); cells.push({ e, c, r, v }); }
    el(st, `${pos}left:22px;top:16px;font:600 15px Readex Pro;color:${C.ink}`, 'Posting streak'); const n = el(st, `${pos}left:22px;top:170px;font:700 34px Readex Pro;color:${C.ink}`); el(st, `${pos}left:108px;top:184px;font:500 13px Readex Pro;color:${C.mute}`, 'days in a row');
    return { seek(u) {
      let lit = 0; cells.forEach(({ e, c, r, v }) => { const t0 = 0.3 + (c + r * 0.6) * 0.075, k = P(u, t0, { response: 0.35, damping: 0.6 }); const on = k > 0.5; if (on && v) lit++; e.style.background = lv[on ? v : 0]; T(e, 0, 0, on ? 0.7 + 0.3 * k : 1); });
      n.textContent = Math.round(lit * 0.62);
    } };
  };

  // 41 Streamgraph: four flowing layers stacked around a centre line morph smoothly; a scrub line reads the values
  FX.streamgraph = (st) => {
    st.style.background = C.card; const g = canvas(st); const col = [C.or, '#f3b89c', C.bl, C.blD];
    const tip = el(st, `${pos}padding:5px 9px;border-radius:8px;background:${C.ink};color:#fff;${mono}font-size:11px;white-space:nowrap`);
    const f = (i, x, u) => 14 + 12 * Math.sin(x * 0.018 + i * 1.7 + TAU * u / 6) + 8 * Math.sin(x * 0.041 - i + TAU * u / 3) + 6;
    return { seek(u) {
      g.clearRect(0, 0, 400, 250); const grow = smooth((u - 0.2) / 1.2) * back(u), X = []; for (let x = 0; x <= 400; x += 8) X.push(x);
      const vals = X.map(x => [0, 1, 2, 3].map(i => f(i, x, u) * grow)), tot = vals.map(v => v.reduce((a, b) => a + b, 0));
      for (let i = 0; i < 4; i++) { g.fillStyle = col[i]; g.beginPath(); X.forEach((x, k) => { const base = 125 - tot[k] / 2 + vals[k].slice(0, i).reduce((a, b) => a + b, 0); k ? g.lineTo(x, base) : g.moveTo(x, base); });
        for (let k = X.length - 1; k >= 0; k--) { const top = 125 - tot[k] / 2 + vals[k].slice(0, i + 1).reduce((a, b) => a + b, 0); g.lineTo(X[k], top); } g.closePath(); g.fill(); }
      const sx = chain(u, 80, [[1.6, 250], [3.4, 170]], 'smooth'), k = Math.round(sx / 8); g.strokeStyle = C.ink; g.lineWidth = 1.2; g.beginPath(); g.moveTo(sx, 20); g.lineTo(sx, 230); g.stroke();
      tip.textContent = vals[k] ? `reach ${Math.round(tot[k] * 1.3)}k` : ''; T(tip, Math.min(300, sx + 8), 24); O(tip, grow);
    } };
  };

  // ============================================================================ UI / BRAND
  // 42 Dynamic Island: one black shape morphs through states with anticipation (dip) and overshoot; content crossfades
  FX.dynamic_island = (st) => {
    st.style.background = '#dcd6ce'; const ph = el(st, `${pos}left:80px;top:-40px;width:240px;height:330px;border-radius:40px;background:#f7f5f2;box-shadow:0 20px 40px rgba(35,38,46,.18)`);
    const isl = el(st, `${pos}background:#000;overflow:hidden`);
    const S0 = [[88, 28, 14], [226, 64, 30], [150, 28, 14], [226, 120, 32], [88, 28, 14]], ts = [0.8, 2.2, 3.4, 4.8];
    const call = el(isl, `${pos}width:226px;height:64px`, `<div style="position:absolute;left:12px;top:12px;width:40px;height:40px;border-radius:50%;background:${C.or}"></div><div style="position:absolute;left:62px;top:14px;font:600 13px Readex Pro;color:#fff">Prince Server</div><div style="position:absolute;left:62px;top:33px;font:400 11px Readex Pro;color:#9aa0a9">incoming call</div><div style="position:absolute;left:150px;top:14px;width:30px;height:30px;border-radius:50%;background:#e5484d"></div><div style="position:absolute;left:186px;top:14px;width:30px;height:30px;border-radius:50%;background:#2fa36b"></div>`);
    const tim = el(isl, `${pos}width:150px;height:28px`, `<div style="position:absolute;left:12px;top:9px;width:10px;height:10px;border-radius:50%;background:${C.or}"></div><div class="tt" style="position:absolute;right:14px;top:6px;font:600 12px JetBrains Mono;color:${C.or}"></div>`);
    const mus = el(isl, `${pos}width:226px;height:120px`, `<div style="position:absolute;left:14px;top:14px;width:44px;height:44px;border-radius:10px;background:linear-gradient(135deg,${C.bl},${C.or})"></div><div style="position:absolute;left:68px;top:18px;font:600 13px Readex Pro;color:#fff">Launch Mix</div><div style="position:absolute;left:68px;top:37px;font:400 11px Readex Pro;color:#9aa0a9">Clean First Drop</div><div class="wv" style="position:absolute;left:14px;top:76px;width:198px;height:24px"></div>`);
    const bars = Array.from({ length: 28 }, (_, i) => el(mus.querySelector('.wv'), `${pos}left:${i * 7}px;width:4px;border-radius:2px;background:#fff`));
    return { seek(u) {
      let w = S0[0][0], h = S0[0][1], r = S0[0][2], cur = 0; ts.forEach((t, k) => { const s = S(u, t, { response: 0.5, damping: 0.68 }); const dip = u > t - 0.12 && u < t ? 0.94 : 1;
        w += (S0[k + 1][0] - S0[k][0]) * s; h += (S0[k + 1][1] - S0[k][1]) * s; r += (S0[k + 1][2] - S0[k][2]) * s; if (u >= t) cur = k + 1; if (dip < 1) { w *= dip; } });
      isl.style.width = w + 'px'; isl.style.height = h + 'px'; isl.style.borderRadius = r + 'px'; T(isl, 200 - w / 2, 12);
      const win = (a, b) => presence(u, a + 0.12, b, { enter: 0.18, exit: 0.1, blur: 6, rise: 0 });
      [[call, 0.8, 2.2], [tim, 2.2, 3.4], [mus, 3.4, 4.8]].forEach(([e, a, b]) => { const p = win(a, b); O(e, p.o, p.blur); T(e, (w - parseFloat(e.style.width)) / 2, 0, 0.9 + 0.1 * p.o); });
      tim.querySelector('.tt').textContent = `0:${String(Math.floor(Math.max(0, u - 2.2) * 4) + 12).padStart(2, '0')}`;
      bars.forEach((b, i) => { const hh = 4 + 18 * Math.abs(Math.sin(i * 1.3 + TAU * u / 0.5) * Math.sin(i * 0.4 + TAU * u / 1.5)); b.style.height = hh + 'px'; b.style.top = (24 - hh) / 2 + 'px'; });
    } };
  };

  // 43 Morphing dropdown: one background panel travels and resizes between menus; content slides in the travel direction
  FX.morph_dropdown = (st) => {
    st.style.background = C.card; const M = [['Products', 34, 250, 120], ['Solutions', 132, 200, 150], ['Pricing', 238, 170, 96]];
    const nav = M.map(([n, x]) => el(st, `${pos}left:${x}px;top:20px;font:600 14px Readex Pro;color:${C.ink}`, n));
    const panel = card(st, 'overflow:hidden;border-radius:12px'); const caret = el(st, `${pos}width:12px;height:12px;background:#fff;transform-origin:50% 50%`);
    const CT = [['Analytics', 'Scheduler', 'Inbox', 'API'], ['Agencies', 'Creators', 'E-commerce'], ['Free', 'Pro · $12']];
    const cont = CT.map((items, k) => { const g = el(panel, `${pos}width:${M[k][2]}px;padding:14px;box-sizing:border-box`); items.forEach((t, i) => el(g, `display:flex;gap:9px;align-items:center;margin-bottom:${k === 1 ? 14 : 9}px;font:500 13px Readex Pro;color:${C.ink}`, `<i style="width:16px;height:16px;border-radius:5px;background:${[C.or, C.bl, C.ink, '#c7b8f0'][i]};display:block"></i>${t}`)); return g; });
    const cur = cursor(st);
    return { seek(u) {
      const f = chain(u, 0, [[1.8, 1], [3.2, 2]], { response: 0.45, damping: 0.8 }), op = P(u, 0.5, 'snappy');
      const I = (a) => f <= 1 ? lerp(M[0][a], M[1][a], f) : lerp(M[1][a], M[2][a], f - 1);
      const x = I(1) - 20, w = I(2), h = I(3); T(panel, x, 56 + 8 * (1 - op), 0.96 + 0.04 * op); panel.style.width = w + 'px'; panel.style.height = h + 'px'; O(panel, op); T(caret, I(1) + 20, 50 + 8 * (1 - op), 1, 45); O(caret, op);
      cont.forEach((c, k) => { const d = f - k; T(c, -d * 60, 0); O(c, 1 - clamp(Math.abs(d) * 1.6)); });
      nav.forEach((n, k) => { n.style.color = Math.round(f) === k && op > 0.5 ? C.or : C.ink; }); cur(I(1) + 26, 30, false);
    } };
  };

  // 44 Error wiggle + toast stack: a wrong input shakes (damped sine, red), then toasts stack with depth and one swipes away
  FX.toast_stack = (st) => {
    st.style.background = C.card; const inp = card(st, `left:40px;top:26px;width:320px;height:46px;border-radius:12px;display:flex;align-items:center;padding:0 14px;box-sizing:border-box;font:500 14px Readex Pro;color:${C.ink}`); inp.textContent = 'promo code: SPRNG24';
    const err = el(st, `${pos}left:44px;top:78px;font:500 12px Readex Pro;color:#e5484d`, 'Code not found, try SPRING24');
    const TT = [['✓ Code applied', C.green], ['Cart updated · 3 items', C.ink], ['Free delivery unlocked', C.or]];
    const toasts = TT.map(([t, c]) => { const e = card(st, `left:70px;width:260px;height:42px;border-radius:12px;display:flex;align-items:center;gap:10px;padding:0 14px;box-sizing:border-box;font:600 13px Readex Pro;color:${C.ink}`); e.innerHTML = `<i style="width:10px;height:10px;border-radius:50%;background:${c};display:block"></i>${t}`; return e; });
    return { seek(u) {
      const t = u - 0.6, sh = t > 0 && t < 0.7 ? 12 * Math.exp(-t * 6) * Math.sin(t * 46) : 0; T(inp, sh, 0); const red = t > 0 && u < 1.9 ? 1 : 0; inp.style.boxShadow = red ? '0 0 0 2px #e5484d' : '0 10px 30px rgba(35,38,46,.10)'; O(err, red * back(u));
      if (u > 1.9) inp.textContent = 'promo code: SPRING24'; else inp.textContent = 'promo code: SPRNG24';
      const arr = [2.0, 2.7, 3.4]; toasts.forEach((e, i) => { const ki = P(u, arr[i], { response: 0.45, damping: 0.72 }); const above = arr.filter((a, j) => j > i && u > a).length;
        const y = 196 - above * 12 + (1 - ki) * 60, s = Math.pow(0.93, above), sw = i === 2 ? S(u, 4.3, 'snappy') : 0; T(e, sw * 320, y, s); O(e, ki * (1 - sw) * (above > 2 ? 0 : 1)); e.style.zIndex = 10 + i; });
    } };
  };

  // 45 Drag to reorder: an item lifts (scale + shadow), follows the cursor; siblings spring out of the way; it drops into place
  FX.drag_reorder = (st) => {
    st.style.background = C.card; const L = ['Brief', 'Script', 'Shoot', 'Launch post', 'Report'];
    const it = L.map((t, i) => { const e = card(st, `left:60px;width:280px;height:34px;border-radius:10px;display:flex;align-items:center;gap:10px;padding:0 12px;box-sizing:border-box;font:600 13.5px Readex Pro;color:${C.ink}`); e.innerHTML = `<span style="color:#b9b2a8;letter-spacing:-2px">⋮⋮</span>${t}${i === 3 ? `<i style="margin-left:auto;width:9px;height:9px;border-radius:50%;background:${C.or};display:block"></i>` : ''}`; return e; });
    const cur = cursor(st), grab = 0.8, drop = 2.4, slot = i => 26 + i * 42;
    const dragY = u => lerp(slot(3), slot(0), smooth((u - grab - 0.1) / (drop - grab - 0.1)));
    const cross = [0, 1, 2].map(i => { for (let t = grab; t < drop; t += 0.005) if (dragY(t) < slot(i) + 17) return t; return drop; });   // when the card passes each sibling
    return { seek(u) {
      const lift = P(u, grab, 'snappy') * (1 - S(u, drop, { response: 0.35, damping: 0.7 })), b = back(u);
      it.forEach((e, i) => { if (i === 3) { const y = u < drop ? dragY(u) : slot(0); T(e, 0, lerp(slot(3), y, b), 1 + 0.04 * lift); e.style.boxShadow = `0 ${4 + 16 * lift}px ${14 + 20 * lift}px rgba(35,38,46,${(0.1 + 0.14 * lift).toFixed(2)})`; e.style.zIndex = 9; return; }
        const k = i < 3 ? S(u, cross[i], { response: 0.3, damping: 0.8 }) * b : 0; T(e, 0, slot(i) + 42 * k); e.style.zIndex = 1; });
      const cy = u < grab ? lerp(210, slot(3) + 16, smooth(u / grab)) : (u < drop ? dragY(u) : slot(0)) + 16; cur(300, lerp(210, cy, b > 0.99 || u < 5 ? 1 : b), lift > 0.5);
    } };
  };

  // 46 Cover ring: cards on a 3D ring rotate step by step; the front card faces you, others recede with depth fog
  FX.cover_ring = (st) => {
    st.style.background = C.card; st.style.perspective = '800px'; const ring = el(st, `${pos}left:170px;top:70px;width:60px;height:80px;transform-style:preserve-3d`);
    const N = 8, R = 150, col = [C.or, C.bl, C.ink, '#c7b8f0', C.green, '#f3c14b', C.blD, '#f5cdb8'];
    const cards = Array.from({ length: N }, (_, i) => { const c = el(ring, `${pos}width:84px;height:110px;left:-12px;top:-15px;border-radius:12px;background:${col[i]};box-shadow:0 10px 24px rgba(35,38,46,.2);backface-visibility:hidden;display:flex;align-items:flex-end;padding:9px;box-sizing:border-box;font:600 12px Readex Pro;color:${i === 2 ? '#fff' : C.ink}`, `Drop ${String(i + 1).padStart(2, '0')}`); return c; });
    return { seek(u) {
      const f = chain(u, 0, [[0.8, 1], [1.9, 2], [3.0, 3], [4.1, 4]], { response: 0.55, damping: 0.72 });
      cards.forEach((c, i) => { const a = (i - f) / N * 360, rad = a * Math.PI / 180, dz = Math.cos(rad); c.style.transform = `rotateY(${a.toFixed(2)}deg) translateZ(${R}px) scale(${(0.9 + 0.12 * Math.max(0, dz)).toFixed(3)})`; c.style.filter = `brightness(${(0.75 + 0.25 * (dz + 1) / 2).toFixed(3)})`; c.style.opacity = (0.35 + 0.65 * (dz + 1) / 2).toFixed(3); });
      ring.style.transform = `translateZ(-${R}px) rotateX(-8deg)`;
    } };
  };

  // 47 Velocity marquee: two bands scroll in opposite directions; speed bursts skew the type in proportion to velocity
  FX.velocity_marquee = (st) => {
    st.style.background = C.ink; const words = 'MOTION · SOUND · TYPE · DATA · ', bands = [0, 1].map(b => { const w = el(st, `${pos}left:0;top:${b ? 138 : 50}px;white-space:nowrap;font:700 ${b ? 34 : 50}px Readex Pro;color:${b ? C.or : '#f3efe8'};line-height:1`); w.textContent = words.repeat(8); return w; });
    let span = 0;
    return { seek(u) {
      if (!span) { const g = document.createElement('canvas').getContext('2d'); g.font = '700 50px Readex Pro'; span = g.measureText(words).width; }
      const base = u / 6, burst = (t0) => (u > t0 ? 1 - Math.exp(-(u - t0) * 2.2) : 0) - (u > t0 + 1 ? 1 - Math.exp(-(u - t0 - 1) * 2.2) : 0);
      const pos1 = (base * 2 + 0.35 * (burst(1.2) + burst(3.4))) % 1, vel = Math.exp(-((u - 1.5) ** 2) / 0.12) + Math.exp(-((u - 3.7) ** 2) / 0.12);
      bands.forEach((b, i) => { const sp = i ? span * 34 / 50 : span, x = i ? -(1 - pos1) * sp : -pos1 * sp; b.style.transform = `translateX(${x.toFixed(1)}px) skewX(${((i ? 1 : -1) * 14 * vel).toFixed(2)}deg)`; });
    } };
  };

  // 48 Logo draw: a mark draws its outline, floods with colour on a spring, then a light sweep passes across it
  FX.logo_draw = (st) => {
    st.style.background = C.card; const s = svgEl(st); const gid = 'ld' + (FX._ld = (FX._ld || 0) + 1);
    const defs = sv(s, 'defs'); const lg = sv(defs, 'linearGradient', { id: gid, x1: 0, x2: 1, y1: 0, y2: 0.3 }); [[0, C.or], [0.42, C.or], [0.5, '#ffe2d1'], [0.58, C.or], [1, '#b8532c']].forEach(([o, c]) => sv(lg, 'stop', { offset: o, 'stop-color': c }));
    const d = 'M170 190 L170 70 L222 70 C 262 70, 270 128, 222 130 L 186 130 M 204 130 L 240 190', mark = sv(s, 'path', { d, fill: 'none', stroke: C.ink, 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', pathLength: 1, 'stroke-dasharray': '1 1' });
    const fill = sv(s, 'path', { d: 'M160 196 L160 64 L222 64 C 276 64, 282 136, 226 138 L 250 196 L 226 196 L 204 144 L 184 144 L 184 196 Z M184 86 L184 122 L 220 122 C 246 122, 244 86, 220 86 Z', fill: `url(#${gid})`, 'fill-rule': 'evenodd' });
    const circ = sv(s, 'circle', { cx: 205, cy: 130, r: 96, fill: 'none', stroke: '#d9d2c9', 'stroke-width': 1.5, pathLength: 1, 'stroke-dasharray': '1 1' });
    const wm = el(st, `${pos}left:0;width:400px;text-align:center;top:212px;font:600 15px Readex Pro;color:${C.ink};letter-spacing:4px`, 'PRINCE');
    return { seek(u) {
      circ.style.strokeDashoffset = (1 - smooth((u - 0.2) / 1.0) * back(u)).toFixed(4); mark.style.strokeDashoffset = (1 - smooth((u - 0.5) / 1.1) * back(u)).toFixed(4);
      const fk = P(u, 1.6, { response: 0.5, damping: 0.6 }); fill.setAttribute('opacity', clamp(fk).toFixed(3)); fill.setAttribute('transform', `translate(205 130) scale(${(0.85 + 0.15 * fk).toFixed(4)}) translate(-205 -130)`); O(mark, 1 - smooth((u - 1.9) / 0.4) * back(u));
      lg.setAttribute('gradientTransform', `translate(${lerp(-0.7, 0.7, smooth((u - 2.6) / 1.1))},0)`); const wp = presence(u, 2.2, 5.0, { rise: 8 }); O(wm, wp.o, wp.blur); T(wm, 0, wp.y);
    } };
  };

  FX.LIST.push(
    ['wave_text', 'Wave text'], ['text_path', 'Text on a path'], ['split_flap', 'Split-flap board'], ['stroke_fill', 'Stroke → fill'],
    ['extrude_type', 'Extruded 3D type'], ['word_rotator', 'Word rotator'], ['halftone_morph', 'Halftone morph'], ['ascii_reveal', 'ASCII reveal'],
    ['mesh_gradient', 'Mesh gradient'], ['liquid_ripple', 'Liquid ripple'], ['fluted_glass', 'Fluted glass'], ['scan_terrain', 'Scan terrain'],
    ['bar_race', 'Bar chart race'], ['dot_flow', 'Dot flow'], ['flight_routes', 'Flight routes'], ['heatmap_wave', 'Heatmap wave'],
    ['streamgraph', 'Streamgraph'], ['dynamic_island', 'Dynamic Island'], ['morph_dropdown', 'Morphing dropdown'], ['toast_stack', 'Error → toasts'],
    ['drag_reorder', 'Drag reorder'], ['cover_ring', 'Cover ring'], ['velocity_marquee', 'Velocity marquee'], ['logo_draw', 'Logo draw'],
  );
})();
