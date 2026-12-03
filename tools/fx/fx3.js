// motion-effects vol. 3: "field study". 12 techniques learned by frame-stepping 8 viral code-made motion pieces
// (see references/field-study.md). Original implementations and content; same contract: FX[id](stage) -> { seek(u) }.
(() => {
  const { springAt, clamp, lerp, hash, presence } = window.M;
  const FX = window.FX, C = FX.C, { S, back, P, chain, el, pos, T, O, cursor, scene, card, smooth, mono } = FX._h;
  const TAU = Math.PI * 2, NS = 'http://www.w3.org/2000/svg';
  const serif = "'Accent Serif', Georgia, serif";
  const vel = (f, u, dt = 0.02) => Math.abs(f(u) - f(u - dt)) / dt;          // numeric speed of any chain, for motion blur

  // 49 Morph chain: ONE black shape travels through 8 UI states in a single unbroken shot (no cuts);
  //    it blurs with its own speed while morphing, and each state's content crossfades in with blur
  FX.morph_chain = (st) => {
    st.style.background = '#ecebe9';
    // [t, w, h, r, bg]
    const K = [[0, 132, 42, 21, '#000'], [0.35, 44, 44, 22, '#000'], [0.95, 44, 44, 22, '#000'], [1.35, 210, 46, 23, '#000'], [2.15, 250, 38, 19, '#000'], [2.95, 76, 40, 20, '#c9c7c3'], [3.55, 236, 40, 20, '#fff'], [4.25, 230, 118, 18, '#fff']];
    const sp = { response: 0.42, damping: 0.8 };
    const W = u => chain(u, K[0][1], K.slice(1).map(k => [k[0], k[1]]), sp), H = u => chain(u, K[0][2], K.slice(1).map(k => [k[0], k[2]]), sp), R = u => chain(u, K[0][3], K.slice(1).map(k => [k[0], k[3]]), sp);
    const sh = el(st, `${pos}overflow:hidden;box-shadow:0 12px 30px rgba(0,0,0,.18)`);
    const lay = (html, css = '') => el(sh, `${pos}inset:0;width:100%;height:100%;display:flex;align-items:center;justify-content:center;${css}`, html);
    const L = [
      lay('<span style="font:600 15px Readex Pro;color:#fff">Generate</span>'),
      lay('<svg width="22" height="22" viewBox="0 0 22 22"><circle cx="11" cy="11" r="8" fill="none" stroke="#fff" stroke-width="2.4" stroke-dasharray="30 60" stroke-linecap="round" class="sp"/></svg>'),
      lay('<svg width="20" height="20" viewBox="0 0 20 20"><path d="M4 10.5l4 4 8-9" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'),
      lay(`<div style="position:absolute;left:8px;top:7px;width:32px;height:32px;border-radius:8px;background:linear-gradient(135deg,#ffb36b,#e8495f 55%,#6a4cff)"></div><div class="bars" style="position:absolute;right:16px;top:15px;height:16px;width:30px"></div>`),
      lay(`<span style="position:absolute;left:14px;top:9px;font:600 14px Readex Pro;color:#fff">🔈</span><div style="position:absolute;left:42px;right:16px;top:17px;height:5px;border-radius:3px;background:#444"></div><div class="vf" style="position:absolute;left:42px;top:17px;height:5px;border-radius:3px;background:#fff"></div>`),
      lay('<div class="knob" style="position:absolute;top:4px;width:32px;height:32px;border-radius:50%;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.25)"></div>'),
      lay(`<div class="seg" style="position:absolute;top:4px;height:32px;width:74px;border-radius:16px;background:#000"></div>` + ['Day', 'Week', 'Month'].map((d, i) => `<span class="sl" style="position:absolute;top:10px;left:${14 + i * 76}px;width:60px;text-align:center;font:600 13px Readex Pro">${d}</span>`).join('')),
      lay(`<div style="position:absolute;left:16px;top:14px;font:500 12px Readex Pro;color:#9a9a9a">total views</div><div class="num" style="position:absolute;left:16px;top:32px;font:700 30px Readex Pro;color:#000;letter-spacing:-1px"></div><svg style="position:absolute;left:12px;top:76px" width="206" height="34"><path d="M2 30 C 40 28, 60 20, 90 22 S 150 8, 204 4" fill="none" stroke="#000" stroke-width="2" pathLength="1" stroke-dasharray="1 1" class="ln"/></svg>`),
    ];
    const bars = Array.from({ length: 5 }, (_, i) => el(L[3].querySelector('.bars'), `${pos}left:${i * 6}px;width:3px;border-radius:2px;background:#fff`));
    const cur = cursor(st);
    return { seek(u) {
      const w = W(u), h = H(u), r = Math.min(R(u), h / 2, w / 2), v = vel(W, u) + vel(H, u);
      Object.assign(sh.style, { width: w + 'px', height: h + 'px', borderRadius: r + 'px', filter: v > 60 ? `blur(${Math.min(3, (v - 60) / 160).toFixed(2)}px)` : '' });
      let bg = K[0][4]; K.forEach(k => { if (u >= k[0] - 0.05) bg = k[4]; }); if (u > 5.1) bg = '#000'; sh.style.background = bg; T(sh, 200 - w / 2, 125 - h / 2);
      const wins = [[-9, 0.3], [0.35, 0.9], [0.95, 1.3], [1.35, 2.1], [2.15, 2.9], [2.95, 3.5], [3.55, 4.2], [4.25, 5.1]];
      L.forEach((e, i) => { const [a, b] = wins[i]; let p = presence(u, a + 0.12, b, { enter: 0.16, exit: 0.1, blur: 7, rise: 0 }); if (i === 0) { const q = presence(u, 5.35, 99, { enter: 0.2 }); p = { o: Math.max(u < 0.3 ? 1 : p.o, q.o), blur: u < 0.3 ? 0 : Math.min(p.blur, q.blur) }; } O(e, p.o, p.blur); });
      L[1].querySelector('.sp').setAttribute('transform', `rotate(${(u * 720) % 360} 11 11)`);
      bars.forEach((b, i) => { const hh = 4 + 11 * Math.abs(Math.sin(TAU * u / 0.5 + i * 1.1)); b.style.height = hh + 'px'; b.style.top = (16 - hh) / 2 + 'px'; });
      L[4].querySelector('.vf').style.width = (lerp(40, 180, smooth((u - 2.35) / 0.5))) + 'px';
      L[5].querySelector('.knob').style.left = (u < 3.2 ? 4 : lerp(4, 40, S(u, 3.2, 'snappy'))) + 'px'; if (u > 3.2) sh.style.background = u < 3.55 ? `rgb(${lerp(201, 47, S(u, 3.2))},${lerp(199, 163, S(u, 3.2))},${lerp(195, 107, S(u, 3.2))})` : sh.style.background;
      const sg = lerp(0, 1, S(u, 3.85, { response: 0.35, damping: 0.75 })); L[6].querySelector('.seg').style.left = (4 + sg * 78) + 'px'; L[6].querySelectorAll('.sl').forEach((s, i) => { s.style.color = Math.round(sg) === i ? '#fff' : '#8a8a8a'; });
      L[7].querySelector('.num').textContent = Math.round(84320 * (1 - Math.pow(1 - clamp((u - 4.4) / 0.6), 3))).toLocaleString('en-US'); L[7].querySelector('.ln').style.strokeDashoffset = (1 - smooth((u - 4.45) / 0.6)).toFixed(3);
      const tgt = [[0.3, 230, 142], [1.8, 330, 142], [2.4, 320, 128], [3.15, 214, 135], [3.8, 250, 132], [4.6, 300, 200]]; let cx = 290, cy = 200; tgt.forEach(([t, x, y]) => { const k = S(u, t - 0.25, 'smooth'); cx = lerp(cx, x, k); cy = lerp(cy, y, k); });
      cur(lerp(290, cx, back(u)), lerp(200, cy, back(u)), [0.3, 3.2, 3.85].some(t => Math.abs(u - t) < 0.07));
    } };
  };

  // 50 Caret wipe: a giant word is "typed" by a gradient block whose right edge is the caret; letters behind it
  //    carry motion blur that fades with distance (the whole screen is the text field)
  FX.caret_wipe = (st) => {
    st.style.background = '#fff'; const word = 'Crispy.';
    const L = word.split('').map(ch => el(st, `${pos}top:60px;font:700 108px Readex Pro;color:#111;line-height:1;letter-spacing:-3px`, ch));
    const block = el(st, `${pos}top:52px;height:124px;background:linear-gradient(90deg,rgba(120,130,255,0),rgba(120,130,255,.75))`); const caret = el(st, `${pos}top:48px;width:7px;height:132px;background:#3a4dff`);
    let X = null;
    return { seek(u) {
      if (!X) { const g = document.createElement('canvas').getContext('2d'); g.font = '700 108px Readex Pro'; let x = 0; X = word.split('').map(ch => { const p = x; x += g.measureText(ch).width - 3; return p; }); X.total = x; }
      const pan = Math.max(0, X.total - 330) , prog = smooth((u - 0.3) / 2.2) * back(u), cx = 30 + prog * (X.total + 10), off = -pan * smooth((u - 1.0) / 1.6) * back(u);
      L.forEach((e, i) => { const x = 30 + X[i] + off, behind = cx - (30 + X[i] + 30); const on = behind > -30 ? 1 : 0; O(e, on, on ? clamp(4 - behind / 30) * 1.2 : 0); T(e, x, 0); });
      const bw = 130; T(block, cx + off - bw, 0); block.style.width = bw + 'px'; O(block, prog > 0.01 && prog < 0.99 ? 1 : 0); T(caret, cx + off, 0); O(caret, Math.floor(u * 2.4) % 2 || (prog > 0.01 && prog < 0.99) ? 1 : 0.1);
    } };
  };

  // 51 Defocus slide: the outgoing slide pushes past camera (scale up, drift, depth-of-field blur) while the next
  //    arrives from the side and racks into focus; cards keep their own depth
  FX.defocus_slide = (st) => {
    st.style.background = '#0d0e11';
    const slides = [
      `<div style="font:800 46px Readex Pro;color:#fff;line-height:1">JUST</div><div style="font:italic 400 46px ${serif};color:#ff5a36;line-height:1.05">receipts.</div>`,
      `<div style="width:230px;padding:14px 16px;border-radius:14px;background:#fff;color:#111;font:500 13px Readex Pro;line-height:1.4"><b style="font-weight:700">@studio</b> <span style="color:#999">· 2h</span><br>shipped the whole launch film from one prompt. every frame is code.<div style="margin-top:8px;color:#999;font-size:11px">♥ 2,104 &nbsp; ↻ 311</div></div>`,
      `<div style="font:800 64px Readex Pro;color:#fff;letter-spacing:-2px;line-height:1">5,833</div><div style="font:500 13px JetBrains Mono;color:#ff5a36;margin-top:6px">FRAMES · ZERO KEYFRAMES</div>`,
    ].map(h => el(st, `${pos}left:0;top:0;width:400px;height:250px;display:flex;flex-direction:column;justify-content:center;padding-left:44px;box-sizing:border-box`, h));
    const vign = el(st, `${pos}width:400px;height:250px;background:radial-gradient(ellipse at 50% 50%,rgba(0,0,0,0) 55%,rgba(0,0,0,.6));pointer-events:none`);
    return { seek(u) {
      const cuts = [1.6, 3.4], f = chain(u, 0, cuts.map((t, k) => [t, k + 1]), { response: 0.55, damping: 0.9 });
      slides.forEach((e, i) => { const d = i - f;   // d<0: gone past camera, d>0: waiting on the right
        const x = d > 0 ? 260 * d : 70 * d, s = d > 0 ? 0.92 + 0.08 * (1 - clamp(d)) : 1 + 0.35 * clamp(-d), bl = 14 * clamp(Math.abs(d)); T(e, x, 0, s, d < 0 ? d * 3 : 0); O(e, 1 - clamp(Math.abs(d) * 1.1), bl); });
    } };
  };

  // 52 Line -> face: a character boots up: a hairline opens into a glowing blob, hardens into a screen, eyes blink on,
  //    a smile draws, a terminal line types hello (anticipation + staged reveal of a mascot; original character)
  FX.line_to_face = (st) => {
    st.style.background = '#101114'; const scr = el(st, `${pos}overflow:hidden`); const inner = el(scr, `${pos}background:#101318`);
    const eyes = [0, 1].map(() => el(st, `${pos}width:12px;height:18px;border-radius:6px;background:#f4efe6;box-shadow:0 0 12px rgba(255,240,220,.6)`));
    const s = document.createElementNS(NS, 'svg'); s.setAttribute('width', 400); s.setAttribute('height', 250); s.style.cssText = pos; st.appendChild(s);
    const smile = document.createElementNS(NS, 'path'); smile.setAttribute('d', 'M183 150 Q 200 164 217 150'); smile.setAttribute('fill', 'none'); smile.setAttribute('stroke', '#f4efe6'); smile.setAttribute('stroke-width', 4); smile.setAttribute('stroke-linecap', 'round'); smile.setAttribute('pathLength', 1); smile.setAttribute('stroke-dasharray', '1 1'); s.appendChild(smile);
    const term = el(st, `${pos}left:0;width:400px;text-align:center;top:212px;${mono}font-size:12px;color:#e7835c`);
    return { seek(u) {
      const a = smooth((u - 0.1) / 0.25), b = S(u, 0.38, { response: 0.35, damping: 0.72 }) * back(u), c = S(u, 0.62, { response: 0.4, damping: 0.8 }) * back(u);
      const w = lerp(4, 110, a) + (150 - 110) * b + 0, h = lerp(2, 2, a) + 30 * b + 70 * c, r = lerp(1, 12, b) + 22 * c;
      Object.assign(scr.style, { width: w + 'px', height: h + 'px', borderRadius: r + 'px', background: c > 0.5 ? '#f3efe7' : `rgb(${lerp(231, 243, c)},${lerp(131, 239, c)},${lerp(92, 231, c)})`, boxShadow: b > 0.05 && c < 0.6 ? `0 0 ${40 * b * (1 - c)}px rgba(231,131,92,.7)` : '0 18px 40px rgba(0,0,0,.5)', filter: b > 0.05 && c < 0.5 ? `blur(${(3 * (1 - c)).toFixed(2)}px)` : '' });
      T(scr, 200 - w / 2, 110 - h / 2); const ib = 12 * c; Object.assign(inner.style, { left: ib + 'px', top: ib + 'px', width: Math.max(0, w - 2 * ib) + 'px', height: Math.max(0, h - 2 * ib) + 'px', borderRadius: Math.max(0, r - 8) + 'px', opacity: c.toFixed(3) });
      const blink = t => Math.abs(u - t) < 0.07 ? 0.1 : 1; const e1 = P(u, 0.95, { response: 0.3, damping: 0.6 }), e2 = P(u, 1.08, { response: 0.3, damping: 0.6 });
      [[180, e1], [220, e2]].forEach(([x, k], i) => { T(eyes[i], x - 6, 101, 1); eyes[i].style.transform += ` scaleY(${(k * blink(2.3) * blink(3.7)).toFixed(3)})`; O(eyes[i], k > 0.02 ? 1 : 0); });
      smile.style.strokeDashoffset = (1 - smooth((u - 1.25) / 0.35) * back(u)).toFixed(3); smile.setAttribute('transform', 'translate(0,-12)');
      const msg = "> hello, i'm your agent"; const n = Math.floor(clamp((u - 1.5) / 1.1) * msg.length * back(u)); term.textContent = msg.slice(0, n) + (Math.floor(u * 2.5) % 2 ? '_' : ' ');
    } };
  };

  // 53 Dot -> orbit: the submit button's dot detaches, arcs up, the world darkens, and the dot becomes a planet with
  //    rings of orbiting labels (context zoom from a UI action into a concept)
  FX.dot_orbit = (st) => {
    st.style.background = '#f5f6f9'; const bg = el(st, `${pos}width:400px;height:250px;background:#0f1733`);
    const ui = el(st, `${pos}left:0;top:0;width:400px;height:250px`); el(ui, `${pos}left:0;width:400px;text-align:center;top:44px;font:700 22px Readex Pro;color:#111;letter-spacing:-.5px`, 'Where to next?');
    const fld = card(ui, 'left:60px;top:92px;width:280px;height:42px;border-radius:21px;display:flex;align-items:center;padding-left:16px;box-sizing:border-box;font:500 14px Readex Pro;color:#111'); fld.textContent = '📍 Lisbon, Portugal';
    const dot = el(st, `${pos}border-radius:50%;background:radial-gradient(circle at 35% 30%,#8fb0ff,#2f5bff 60%,#1a2fa8)`);
    const rings = [[70, 'LISBON · TOKYO · CAIRO · LIMA · OSLO · DUBAI · '], [104, 'ROUTES · VISAS · HOTELS · FLIGHTS · TICKETS · ']].map(([r, t]) => { const g = el(st, `${pos}left:0;top:0;width:400px;height:250px`); const ch = t.split('').map((c, i, a) => el(g, `${pos}${mono}font-size:9px;color:rgba(200,215,255,.85);width:8px;text-align:center`, c)); return { g, ch, r }; });
    const sats = [0, 1, 2].map(i => el(st, `${pos}width:6px;height:6px;border-radius:50%;background:${['#fff', '#ffb45c', '#8fb0ff'][i]};box-shadow:0 0 8px currentColor`));
    return { seek(u) {
      const lift = smooth((u - 0.8) / 0.5) * back(u), dark = smooth((u - 1.0) / 0.4) * back(u), grow = S(u, 1.2, { response: 0.6, damping: 0.75 }) * back(u);
      O(bg, dark); O(ui, 1 - dark * 1.2, 6 * dark);
      const x0 = 318, y0 = 113, x = lerp(x0, 200, lift), y = lerp(y0, 125, lift) - Math.sin(lift * Math.PI) * 60, r = lerp(10, 34, grow);
      Object.assign(dot.style, { width: r * 2 + 'px', height: r * 2 + 'px', boxShadow: `0 0 ${60 * grow}px rgba(70,110,255,${(0.8 * grow).toFixed(2)})` }); T(dot, x - r, y - r);
      rings.forEach(({ ch, r: R }, k) => { const ap = smooth((u - 1.5 - k * 0.2) / 0.5) * (1 - smooth((u - 3.8) / 0.6)) * back(u); ch.forEach((c, i) => { const a = i / ch.length * TAU + (k ? -1 : 1) * u * 0.45; T(c, 200 + Math.cos(a) * R - 4, 125 + Math.sin(a) * R * 0.92 - 6, 1, a * 180 / Math.PI + 90); O(c, ap); }); });
      sats.forEach((s2, i) => { const a = u * (1.2 + i * 0.4) + i * 2, R = 50 + i * 26; T(s2, 200 + Math.cos(a) * R - 3, 125 + Math.sin(a) * R * 0.9 - 3); O(s2, smooth((u - 1.7) / 0.5) * back(u)); });
    } };
  };

  // 54 Selection carry: an editor selection box grabs one word; everything else blurs away along guide lines and the
  //    word is carried to centre stage, handles and all (turns a UI moment into the next title)
  FX.selection_carry = (st) => {
    st.style.background = '#0b0b0d';
    const l1 = el(st, `${pos}left:0;width:400px;text-align:center;top:70px;font:600 19px Readex Pro;color:#6d6f75`, 'Your agent drafts the deck.');
    const l2 = el(st, `${pos}left:0;width:400px;text-align:center;top:98px;font:600 19px Readex Pro;color:#fff;white-space:pre`, 'You get the last        .');
    const w = el(st, `${pos}font:600 19px Readex Pro;color:#fff;white-space:nowrap;transform-origin:50% 50%`, 'word<span style="color:#ff4d3d">.</span>');
    const box = el(st, `${pos}border:1px dashed rgba(255,255,255,.55)`); const hs = [0, 1, 2, 3].map(() => el(st, `${pos}width:5px;height:5px;background:#fff;border-radius:1px`));
    const gh = el(st, `${pos}left:0;width:400px;height:1px;background:rgba(70,200,140,.5)`), gv = el(st, `${pos}top:0;width:1px;height:250px;background:rgba(70,200,140,.5)`);
    return { seek(u) {
      const pick = S(u, 0.7, 'snappy') * back(u), carry = S(u, 1.4, { response: 0.6, damping: 0.85 }) * back(u), zoom = S(u, 2.2, { response: 0.5, damping: 0.7 }) * back(u);
      const wx = lerp(229, 200, carry), wy = lerp(107, 125, carry), sc = 1 + 1.6 * zoom; T(w, wx - 23, wy - 12, sc);
      const bw = (48 + 10) * sc + 14 * zoom, bh = 26 * sc + 10 * zoom; T(box, wx - bw / 2, wy - bh / 2); box.style.width = bw + 'px'; box.style.height = bh + 'px'; O(box, pick);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sy], i) => { T(hs[i], wx + sx * bw / 2 - 2.5, wy + sy * bh / 2 - 2.5); O(hs[i], pick); });
      [l1, l2].forEach((e, i) => { O(e, 1 - carry, 8 * carry); T(e, (i ? -1 : 1) * 30 * carry, 0); });
      O(gh, carry * (1 - zoom * 0.8)); O(gv, carry * (1 - zoom * 0.8)); T(gh, 0, wy); T(gv, wx, 0);
    } };
  };

  // 55 Build → slash exit: a full-bleed stat card builds its spec chips one by one, then two black strokes slash an X
  //    across the frame and a hard cut kills it (a confident exit instead of a fade)
  FX.slash_exit = (st) => {
    st.style.background = '#ff4f1f';
    el(st, `${pos}left:22px;top:44px;font:900 112px Readex Pro;color:#111;line-height:.8;letter-spacing:-6px`, '120');
    el(st, `${pos}left:240px;top:38px;font:800 40px Readex Pro;color:#111`, 'FPS'); el(st, `${pos}left:240px;top:86px;font:800 28px Readex Pro;color:transparent;-webkit-text-stroke:1.3px #111`, 'RENDER');
    const spec = el(st, `${pos}left:240px;top:130px;${mono}font-size:10px;color:#111`);
    const chips = ['4K', '60 FPS', 'HDR', 'CODE'].map((t, i) => el(st, `${pos}left:${240 + i * 34}px;top:152px;width:28px;height:16px;border:1.3px solid #111;${mono}font-size:7.5px;font-weight:700;display:flex;align-items:center;justify-content:center`, t));
    const s = document.createElementNS(NS, 'svg'); s.setAttribute('width', 400); s.setAttribute('height', 250); s.style.cssText = pos; st.appendChild(s);
    const ln = [['M-10 -10 L410 260'], ['M410 -10 L-10 260']].map(([d]) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('stroke', '#111'); p.setAttribute('stroke-width', 3); p.setAttribute('pathLength', 1); p.setAttribute('stroke-dasharray', '1 1'); s.appendChild(p); return p; });
    const kill = el(st, `${pos}width:400px;height:250px;background:#0b0b0b`);
    return { seek(u) {
      const t = 'x 4 · 3090 · 24 GB each', n = Math.floor(clamp((u - 0.3) / 0.9) * t.length * back(u)); spec.textContent = t.slice(0, n);
      chips.forEach((c, i) => { const on = u > 1.2 + i * 0.22 && back(u) > 0.5; c.style.background = on ? '#111' : 'transparent'; c.style.color = on ? '#ff4f1f' : '#111'; });
      ln.forEach((p, i) => { p.style.strokeDashoffset = (1 - clamp((u - 2.8 - i * 0.14) / 0.22) * back(u)).toFixed(3); });
      O(kill, u > 3.35 && u < 4.1 ? 1 : 0);
    } };
  };

  // 56 Punch cuts: stat cards hard-cut on the beat grid (0.5 s); every cut lands with a 2-frame RGB split + jitter,
  //    colour flips black/orange/white; the last card resolves into a hockey-stick bar
  FX.punch_cuts = (st) => {
    const F = [['1.27M', 'views on one post', '#ff4f1f', '#111'], ['ONE TAKE.', 'no after effects', '#111', '#fff'], ['67h', 'model time', '#f3efe8', '#111'], ['×8.1', 'in 10 weeks', '#111', '#ff4f1f']];
    const cards = F.map(([a, b, bg, fg]) => { const c = el(st, `${pos}width:400px;height:250px;background:${bg};overflow:hidden`); const big = el(c, `${pos}left:26px;top:58px;font:900 78px Readex Pro;color:${fg};letter-spacing:-3px;line-height:1`, a); el(c, `${pos}left:28px;top:150px;${mono}font-size:12px;color:${fg};opacity:.8`, b); const r = el(c, `${pos}left:26px;top:58px;font:900 78px Readex Pro;color:#00e5ff;letter-spacing:-3px;line-height:1;mix-blend-mode:screen;opacity:0`, a); return { c, big, r }; });
    const chart = el(st, `${pos}width:400px;height:250px;background:#111`); const bars = [4, 6, 9, 15, 34, 70, 100].map((h, i) => el(chart, `${pos}left:${40 + i * 48}px;width:30px;bottom:30px;background:${i === 6 ? '#ff4f1f' : '#e9e4de'}`));
    return { seek(u) {
      const slot = Math.floor((u - 0.2) / 0.5), inSlot = (u - 0.2) - slot * 0.5, active = u < 0.2 ? -1 : slot < 4 ? slot : 4;
      cards.forEach(({ c, big, r }, i) => { const on = active === i; c.style.display = on ? '' : 'none'; if (!on) return; const g = inSlot < 0.07 ? 1 : 0; T(big, g * (hash(i, Math.floor(u * 60)) * 10 - 5), 0, 1 + 0.06 * (1 - smooth(inSlot / 0.25))); O(r, g * 0.9); T(r, g * 6, g * -2); });
      chart.style.display = active === 4 ? '' : 'none'; bars.forEach((b, i) => { b.style.height = [4, 6, 9, 15, 34, 70, 100][i] * 1.8 * S(u, 2.25 + i * 0.05, { response: 0.4, damping: 0.7 }) * back(u) + 'px'; });
      if (active === -1) chart.style.display = '';
    } };
  };

  // 57 HUD frame: the broadcast chrome these pieces wrap around content: corner brackets draw in, meta labels type,
  //    a REC dot pulses, timecode runs, a progress scrubber crawls (makes any scene feel like a produced film)
  FX.hud_frame = (st) => {
    st.style.background = '#121316'; const s = document.createElementNS(NS, 'svg'); s.setAttribute('width', 400); s.setAttribute('height', 250); s.style.cssText = pos; st.appendChild(s);
    const br = [[14, 14, 1, 1], [386, 14, -1, 1], [14, 236, 1, -1], [386, 236, -1, -1]].map(([x, y, sx, sy]) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', `M${x} ${y + 16 * sy} L${x} ${y} L${x + 16 * sx} ${y}`); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'rgba(255,255,255,.7)'); p.setAttribute('stroke-width', 1.4); p.setAttribute('pathLength', 1); p.setAttribute('stroke-dasharray', '1 1'); s.appendChild(p); return p; });
    const tl = el(st, `${pos}left:24px;top:22px;${mono}font-size:9px;color:rgba(255,255,255,.55);letter-spacing:1px`), tr = el(st, `${pos}left:296px;top:22px;${mono}font-size:9px;color:rgba(255,255,255,.7)`);
    const rec = el(st, `${pos}left:284px;top:23px;width:7px;height:7px;border-radius:50%;background:#ff3b30`);
    const ttl = el(st, `${pos}left:0;width:400px;text-align:center;top:92px;font:800 40px Readex Pro;color:#fff;letter-spacing:-1px`, 'FRAME 07');
    const sub = el(st, `${pos}left:0;width:400px;text-align:center;top:142px;${mono}font-size:10px;color:#ff6a3d;letter-spacing:2px`, 'EVERY FRAME IS CODE');
    const ticks = Array.from({ length: 40 }, (_, i) => el(st, `${pos}left:${80 + i * 6}px;top:222px;width:1px;height:${i % 5 ? 4 : 8}px;background:rgba(255,255,255,.35)`)); const head = el(st, `${pos}top:216px;width:2px;height:14px;background:#ff6a3d`);
    return { seek(u) {
      br.forEach((p, i) => { p.style.strokeDashoffset = (1 - smooth((u - 0.1 - i * 0.06) / 0.35) * back(u)).toFixed(3); });
      const L = 'LOCAL · AI · BENCH_07', n = Math.floor(clamp((u - 0.5) / 0.6) * L.length * back(u)); tl.textContent = L.slice(0, n);
      const f = Math.floor(u * 30), tc = `00:00:${String(Math.floor(u)).padStart(2, '0')}:${String(f % 30).padStart(2, '0')}`; tr.textContent = back(u) > 0.5 ? tc : ''; O(rec, (Math.floor(u * 2) % 2 ? 0.25 : 1) * back(u));
      const tp = presence(u, 0.8, 5.0, { rise: 14 }); O(ttl, tp.o, tp.blur); T(ttl, 0, tp.y); const sp = presence(u, 1.1, 5.0, { rise: 8 }); O(sub, sp.o, sp.blur);
      ticks.forEach((t, i) => O(t, clamp((u - 0.4 - i * 0.012) / 0.2) * back(u))); T(head, 80 + 234 * clamp(u / 5), 0); O(head, back(u));
    } };
  };

  // 58 Serif accent: the editorial pairing all of these pieces share: a heavy grotesk line, then an italic serif accent
  //    word in the brand colour with a hand-drawn underline swash (contrast of voice inside one sentence)
  FX.serif_accent = (st) => {
    st.style.background = '#f1eee7'; const mk = (html, top) => el(st, `${pos}left:30px;top:${top}px;font:800 36px Readex Pro;color:#15241c;letter-spacing:-1.4px;line-height:1;white-space:nowrap`, html);
    const lines = [mk('AI coworkers', 44), mk(`for your <span class="acc" style="font:italic 400 40px ${serif};color:#c9602f;letter-spacing:0">work.</span>`, 90), mk('on your computer.', 136)];
    const s = document.createElementNS(NS, 'svg'); s.setAttribute('width', 400); s.setAttribute('height', 250); s.style.cssText = pos; st.appendChild(s);
    const sw = document.createElementNS(NS, 'path'); sw.setAttribute('d', 'M178 128 C 205 122, 240 121, 268 125'); sw.setAttribute('fill', 'none'); sw.setAttribute('stroke', '#c9602f'); sw.setAttribute('stroke-width', 3); sw.setAttribute('stroke-linecap', 'round'); sw.setAttribute('pathLength', 1); sw.setAttribute('stroke-dasharray', '1 1'); s.appendChild(sw);
    const meta = el(st, `${pos}left:30px;top:196px;${mono}font-size:10px;color:#7a7d76;letter-spacing:1.5px`, 'LOCAL-FIRST · 01 / 05');
    return { seek(u) {
      lines.forEach((e, i) => { const p = presence(u, 0.3 + i * 0.45, 5.0, { rise: 22, enter: 0.26, blur: 10 }); O(e, p.o, p.blur); T(e, 0, p.y); });
      const acc = lines[1].querySelector('.acc'); acc.style.display = 'inline-block'; const k = P(u, 0.95, { response: 0.45, damping: 0.6 }); acc.style.transform = `translateY(${(1 - k) * 10}px) rotate(${(1 - k) * -6}deg)`;
      sw.style.strokeDashoffset = (1 - smooth((u - 1.3) / 0.45) * back(u)).toFixed(3); const m = presence(u, 1.9, 5.0); O(meta, m.o, m.blur);
    } };
  };

  // 59 Curved wall: a concave cylinder of portrait cards (a "wall of results"); the camera dollies in, the wall turns,
  //    and one card pulls out of the wall toward camera to become the hero
  FX.curved_wall = (st) => {
    st.style.background = '#0e0e10'; st.style.perspective = '520px'; const w = el(st, `${pos}left:200px;top:125px;width:0;height:0;transform-style:preserve-3d`);
    const cols = 13, rows = 2, R = 260, cards = [];
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) { const h1 = hash(c * 3 + r, 1), e = el(w, `${pos}left:-19px;top:-26px;width:38px;height:52px;border-radius:5px;background:linear-gradient(160deg,hsl(${20 + h1 * 40},${40 + h1 * 30}%,${55 + h1 * 15}%),hsl(${200 + h1 * 60},30%,${25 + h1 * 15}%))`); cards.push({ e, c, r }); }
    const hero = cards[6 * rows];
    return { seek(u) {
      const turn = chain(u, -18, [[0.3, 0], [2.6, 8]], { response: 1.2, damping: 1 }), dolly = chain(u, -120, [[0.3, 20]], { response: 1.1, damping: 1 }), pull = P(u, 2.2, { response: 0.6, damping: 0.8 });
      w.style.transform = `translateZ(${dolly.toFixed(1)}px) rotateY(${turn.toFixed(2)}deg)`;
      cards.forEach(({ e, c, r }) => { const a = (c - (cols - 1) / 2) * 11; const isH = e === hero.e; const z = -R + (isH ? 170 * pull : 0), y = (r - 0.5) * 58 * (isH ? 1 - pull : 1);
        e.style.transform = `rotateY(${(a * (isH ? 1 - pull : 1)).toFixed(2)}deg) translateZ(${z.toFixed(1)}px) translateY(${y.toFixed(1)}px) scale(${(isH ? 1 + 1.3 * pull : 1).toFixed(3)})`; e.style.opacity = (isH ? 1 : 1 - 0.55 * pull).toFixed(3); e.style.zIndex = isH ? 9 : 1; });
    } };
  };

  // 60 Theme panels: five vertical colour panels deal in with stagger (each an "Aa" specimen), then the chosen one
  //    expands to fill the frame while the others collapse (a palette or theme picker as a scene transition)
  FX.theme_panels = (st) => {
    const T0 = [['#2b3139', 'GRAPHITE'], ['#1f5a44', 'FOREST'], ['#1f4f86', 'OCEAN'], ['#5a3a7a', 'PLUM'], ['#9b4d22', 'CLAY']];
    const pn = T0.map(([c, n]) => { const e = el(st, `${pos}top:0;height:250px;background:${c};overflow:hidden`); el(e, `${pos}left:10px;top:14px;font:italic 400 30px ${serif};color:rgba(255,255,255,.85)`, 'Aa'); el(e, `${pos}left:10px;top:52px;${mono}font-size:8px;color:rgba(255,255,255,.5);letter-spacing:1px`, n); return e; });
    const title = el(st, `${pos}left:28px;top:150px;font:800 30px Readex Pro;color:#fff;letter-spacing:-1px`, 'Pick your mood.');
    return { seek(u) {
      const pick = 2, ex = S(u, 2.4, { response: 0.6, damping: 0.85 }) * back(u);
      pn.forEach((e, i) => { const d = P(u, 0.2 + i * 0.1, { response: 0.45, damping: 0.8 }); const w0 = 80, x0 = i * 80, W = i === pick ? lerp(w0, 400, ex) : lerp(w0, 0, ex), X = i < pick ? lerp(x0, 0, ex) : i === pick ? lerp(x0, 0, ex) : lerp(x0, 400, ex);
        e.style.width = W + 'px'; T(e, X, (1 - d) * 250); e.style.zIndex = i === pick ? 2 : 1; });
      const tp = presence(u, 2.9, 5.0, { rise: 16 }); O(title, tp.o, tp.blur); T(title, 0, tp.y); title.style.zIndex = 3;
    } };
  };

  FX.LIST.push(
    ['morph_chain', 'Morph chain (one shot)'], ['caret_wipe', 'Caret wipe'], ['defocus_slide', 'Defocus slide'], ['line_to_face', 'Line → face'],
    ['dot_orbit', 'Dot → orbit'], ['selection_carry', 'Selection carry'], ['slash_exit', 'Build → slash exit'], ['punch_cuts', 'Punch cuts'],
    ['hud_frame', 'HUD frame'], ['serif_accent', 'Serif accent'], ['curved_wall', 'Curved wall'], ['theme_panels', 'Theme panels'],
  );
})();
