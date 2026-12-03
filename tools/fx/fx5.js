// motion-effects vol. 5: "launch films". 12 techniques learned from 12 official product-launch videos (2025–26 Product
// Hunt leaders plus the most admired SaaS launch films). See references/launch-study.md. Original implementations and content.
(() => {
  const { springAt, clamp, lerp, hash } = window.M;
  const FX = window.FX, C = FX.C, { S, back, P, chain, el, pos, T, O, cursor, scene, card, smooth, mono } = FX._h;
  const presence = window.M.presence, TAU = Math.PI * 2, NS = 'http://www.w3.org/2000/svg';
  const serif = "'Accent Serif', Georgia, serif";
  const fakeUI = (p, w, h, dark = true) => {                         // a generic app window (sidebar, toolbar, rows) for demos
    const win = el(p, `${pos}width:${w}px;height:${h}px;border-radius:10px;overflow:hidden;background:${dark ? '#17181c' : '#fff'};box-shadow:0 20px 50px rgba(0,0,0,.35)`);
    el(win, `${pos}left:0;top:0;width:${w}px;height:22px;background:${dark ? '#1f2025' : '#f1efec'}`, `<div style="position:absolute;left:8px;top:7px;display:flex;gap:4px">${['#ff5f57', '#febc2e', '#28c840'].map(c => `<i style="width:7px;height:7px;border-radius:50%;background:${c};display:block"></i>`).join('')}</div>`);
    el(win, `${pos}left:0;top:22px;width:${w * 0.22}px;height:${h - 22}px;background:${dark ? '#1b1c21' : '#f7f6f4'}`);
    for (let i = 0; i < 6; i++) el(win, `${pos}left:10px;top:${34 + i * 16}px;width:${w * 0.14}px;height:5px;border-radius:3px;background:${dark ? '#34363d' : '#e2ded8'}`);
    for (let i = 0; i < 7; i++) el(win, `${pos}left:${w * 0.26}px;top:${36 + i * 18}px;width:${w * (0.5 - (i % 3) * 0.08)}px;height:6px;border-radius:3px;background:${dark ? '#2c2e35' : '#ebe7e1'}`);
    return win;
  };

  // 73 Auto-zoom: the camera follows the cursor and pushes in on each click, easing out between actions, with the
  //    surroundings dimmed (the screen-recording launch look: the viewer always knows where to look)
  FX.auto_zoom = (st) => {
    st.style.background = 'linear-gradient(135deg,#ff6a3d,#7b3cff 55%,#1a6bff)'; const cam = el(st, `${pos}width:400px;height:250px;transform-origin:0 0`);
    const win = fakeUI(cam, 340, 210); T(win, 30, 20);
    const btn = el(win, `${pos}left:236px;top:176px;width:84px;height:22px;border-radius:6px;background:#6a5cff;color:#fff;font:600 10px Readex Pro;display:flex;align-items:center;justify-content:center`, 'Share link');
    const tog = el(win, `${pos}left:236px;top:40px;width:84px;height:18px;border-radius:9px;background:#2c2e35`); const knob = el(tog, `${pos}top:2px;width:14px;height:14px;border-radius:50%;background:#fff`);
    const toast = el(win, `${pos}left:110px;top:90px;width:130px;height:40px;border-radius:8px;background:#fff;color:#111;font:600 10px Readex Pro;display:flex;align-items:center;justify-content:center;box-shadow:0 10px 24px rgba(0,0,0,.4)`, '✓ Link copied');
    const cur = cursor(st);
    const keys = [[0.6, 305, 69, 2.2], [2.2, 308, 207, 2.0], [3.6, 200, 130, 1.0]];      // [t, focus x, focus y (stage coords), zoom]
    return { seek(u) {
      const zx = chain(u, 200, keys.map(k => [k[0], k[1]]), { response: 0.7, damping: 1 }), zy = chain(u, 125, keys.map(k => [k[0], k[2]]), { response: 0.7, damping: 1 }), z = chain(u, 1, keys.map(k => [k[0], k[3]]), { response: 0.75, damping: 1 });
      cam.style.transform = `translate(${(200 - zx * z).toFixed(1)}px,${(125 - zy * z).toFixed(1)}px) scale(${z.toFixed(4)})`;
      const on = u > 1.35 && back(u) > 0.5; knob.style.left = (on ? 68 : 2) + 'px'; tog.style.background = on ? '#6a5cff' : '#2c2e35';
      const tp = presence(u, 2.95, 4.6, { rise: 8 }); O(toast, tp.o, tp.blur); T(toast, 0, tp.y, tp.s);
      const cx = chain(u, 150, [[0.3, 305], [1.9, 308]], 'smooth'), cy = chain(u, 150, [[0.3, 69], [1.9, 207]], 'smooth');
      const sx = 200 + (cx - zx) * z, sy = 125 + (cy - zy) * z; cur(sx, sy, Math.abs(u - 1.3) < 0.08 || Math.abs(u - 2.85) < 0.08);
    } };
  };

  // 74 Feature expand: an existing control grows a new option (the pill widens, a second tab slides out of it, the
  //    cursor moves to it): the calmest way to announce "a new mode inside the thing you know"
  FX.feature_expand = (st) => {
    st.style.background = '#f7f4ef'; const pill = el(st, `${pos}height:36px;border-radius:12px;background:#ece8e1;box-shadow:inset 0 0 0 1px rgba(0,0,0,.05)`);
    const a = el(st, `${pos}height:28px;border-radius:9px;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.08);display:flex;align-items:center;justify-content:center;font:500 13px Readex Pro;color:#222`, 'Chat');
    const b = el(st, `${pos}height:28px;display:flex;align-items:center;justify-content:center;font:500 13px Readex Pro;color:#8a8580`, 'Studio');
    const cap = el(st, `${pos}left:0;width:400px;text-align:center;top:52px;font:400 15px ${serif};color:#3a3530`, 'Now available as a preview'); const cur = cursor(st);
    return { seek(u) {
      const g = P(u, 1.0, { response: 0.55, damping: 0.82 }), sel = P(u, 2.6, { response: 0.45, damping: 0.8 });
      const W = lerp(92, 184, g), x = 200 - W / 2; Object.assign(pill.style, { width: W + 'px' }); T(pill, x, 107);
      a.style.width = '84px'; b.style.width = '84px'; T(a, x + 4 + sel * 92, 111); T(b, x + 4 + 92 - sel * 92 + (1 - g) * -40, 111); O(b, smooth((g - 0.4) / 0.6));
      a.textContent = sel > 0.5 ? 'Studio' : 'Chat'; b.textContent = sel > 0.5 ? 'Chat' : 'Studio';
      const cp = presence(u, 0.2, 5.0, { rise: 6 }); O(cap, cp.o, cp.blur);
      cur(chain(u, 230, [[0.4, 218], [2.1, 262]], 'smooth'), chain(u, 170, [[0.4, 134], [2.1, 134]], 'smooth'), Math.abs(u - 2.55) < 0.08);
    } };
  };

  // 75 Cinematic search: a macro shot of a glass search bar (huge type, shallow depth of field, a soft light sweep);
  //    then the camera pulls back to real size and results appear (hero close-up → context)
  FX.cinematic_search = (st) => {
    st.style.background = 'radial-gradient(ellipse at 70% 20%,#3a3a3f,#0b0b0d 70%)'; const rig = el(st, `${pos}width:400px;height:250px;transform-origin:0 0`);
    const bar = el(rig, `${pos}left:40px;top:90px;width:320px;height:52px;border-radius:26px;background:linear-gradient(180deg,rgba(255,255,255,.10),rgba(255,255,255,.03));border:1px solid rgba(255,255,255,.18);box-shadow:inset 0 1px 0 rgba(255,255,255,.2),0 20px 40px rgba(0,0,0,.5)`);
    const q = el(bar, `${pos}left:42px;top:14px;font:500 20px Readex Pro;color:#eee;white-space:nowrap`); el(bar, `${pos}left:14px;top:16px;width:18px;height:18px;border-radius:5px;background:linear-gradient(135deg,#ff6363,#ff9f43)`);
    const res = el(rig, `${pos}left:40px;top:150px;width:320px;height:70px;border-radius:14px;background:rgba(28,28,32,.92);border:1px solid rgba(255,255,255,.08);overflow:hidden`, `<div style="position:absolute;left:14px;top:9px;font:600 10px Readex Pro;color:#8a8a90">Results</div>` + ['Clipboard History', 'Color Picker'].map((t, i) => `<div style="position:absolute;left:10px;top:${24 + i * 22}px;width:300px;height:20px;border-radius:6px;${i ? '' : 'background:rgba(255,255,255,.07);'}font:500 12px Readex Pro;color:#eee;display:flex;align-items:center;padding-left:24px">${t}</div>`).join(''));
    const sweep = el(st, `${pos}width:160px;height:250px;background:linear-gradient(90deg,transparent,rgba(255,255,255,.07),transparent);transform:skewX(-20deg)`);
    return { seek(u) {
      const pull = S(u, 2.3, { response: 0.9, damping: 1 }) * back(u), z = lerp(3.4, 1, pull), fx = lerp(90, 200, pull), fy = lerp(116, 140, pull);
      rig.style.transform = `translate(${(200 - fx * z).toFixed(1)}px,${(125 - fy * z).toFixed(1)}px) scale(${z.toFixed(3)})`; rig.style.filter = pull < 0.95 ? `blur(${(0.6 * (1 - pull)).toFixed(2)}px)` : '';
      const text = 'clipb', n = Math.floor(clamp((u - 0.5) / 1.3) * text.length * back(u)); q.textContent = (n ? text.slice(0, n) : 'Search…') + (Math.floor(u * 2.4) % 2 ? '|' : ' '); q.style.color = n ? '#eee' : '#77777c';
      const rp = presence(u, 2.9, 5.0, { rise: 10 }); O(res, rp.o, rp.blur); T(res, 0, rp.y); T(sweep, lerp(-200, 460, (u % 3) / 3), 0);
    } };
  };

  // 76 Dark tilt UI: the product window lies in steep perspective in near-darkness; a prompt types, the answer streams
  //    in, a soft light slides across; ends on a two-word lockup "Name. Promise." (premium, understated)
  FX.dark_tilt = (st) => {
    st.style.background = '#050506'; st.style.perspective = '600px'; const plane = el(st, `${pos}left:40px;top:10px;width:330px;height:230px;transform-origin:50% 50%;transform-style:preserve-3d`);
    const win = el(plane, `${pos}width:330px;height:230px;border-radius:12px;background:#121316;border:1px solid #23252b`);
    const inp = el(win, `${pos}left:16px;top:176px;width:298px;height:36px;border-radius:9px;background:#191a1e;border:1px solid #2a2c33;${mono}font-size:10px;color:#d6d6da;padding:11px 12px;box-sizing:border-box;white-space:nowrap;overflow:hidden`);
    const ans = el(win, `${pos}left:18px;top:20px;width:290px;font:400 10.5px/1.6 Readex Pro;color:#b8b9c0`);
    const light = el(st, `${pos}width:400px;height:250px;background:radial-gradient(circle at var(--x) 30%,rgba(255,255,255,.10),transparent 45%)`);
    const lock = el(st, `${pos}left:0;width:400px;text-align:center;top:112px;font:600 18px Readex Pro;color:#f2f2f4`, 'Relay. <span style="font-weight:400;color:#9a9aa2">Ask once. It ships.</span>');
    const A = 'Found 13 issues with slow loading. The most relevant are in review. ENG-1139 Sync spinner stalls · ENG-1091 Summary loads late · ENG-1020 Cold start on iOS'.split(' ');
    return { seek(u) {
      const endk = smooth((u - 4.1) / 0.5) * back(u); plane.style.transform = `rotateX(${(48 - 6 * smooth(u / 4)).toFixed(2)}deg) rotateZ(${(-24 + 4 * smooth(u / 4)).toFixed(2)}deg) translateZ(${(-40 + 30 * smooth(u / 4)).toFixed(1)}px)`; O(plane, 1 - endk);
      const q = 'Find issues with slow loading', n = Math.floor(clamp((u - 0.3) / 1.2) * q.length * back(u)); inp.textContent = n ? q.slice(0, n) + (u < 1.6 ? '|' : '') : 'Ask anything…';
      const m = Math.floor(clamp((u - 1.8) / 1.8) * A.length); ans.textContent = A.slice(0, m).join(' '); light.style.setProperty('--x', `${lerp(10, 90, (u % 3) / 3)}%`);
      O(lock, endk);
    } };
  };

  // 77 Canvas build: the frame is a design canvas; selection handles draw shapes that morph, text boxes appear with
  //    spacing guides, and the headline lands inside its own selection box (the tool shows itself building the ad)
  FX.canvas_build = (st) => {
    st.style.background = 'radial-gradient(ellipse at 30% 60%,#0f3bd6,#030614 65%)'; const s = document.createElementNS(NS, 'svg'); s.setAttribute('width', 400); s.setAttribute('height', 250); s.style.cssText = pos; st.appendChild(s);
    const mk = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); s.appendChild(e); return e; };
    const rings = [0, 1, 2, 3, 4].map(i => mk('circle', { cx: 150, cy: 125, r: 14 + i * 9, fill: 'none', stroke: '#fff', 'stroke-width': 1.4 }));
    const shape = mk('rect', { fill: 'url(#cbg)', rx: 10 }); const defs = mk('defs', {}); defs.innerHTML = '<linearGradient id="cbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2d55ff"/><stop offset="1" stop-color="#ff4a2d"/></linearGradient>';
    const sel = mk('rect', { fill: 'none', stroke: '#3aa0ff', 'stroke-width': 1 }); const hs = [0, 1, 2, 3].map(() => mk('rect', { width: 5, height: 5, fill: '#fff', stroke: '#3aa0ff' }));
    const head = el(st, `${pos}left:118px;top:70px;font:800 36px Readex Pro;color:#fff;line-height:1;letter-spacing:-1px;background:#0b3be8;padding:4px 6px;white-space:nowrap`, 'The Open<br>Canvas');
    return { seek(u) {
      const r = P(u, 0.2, 'snappy'); rings.forEach((c, i) => { c.setAttribute('opacity', clamp(r * 1.6 - i * 0.12)); c.setAttribute('r', (14 + i * 9) * r); });
      const m = P(u, 1.0, { response: 0.6, damping: 0.72 }), w = lerp(0, 58, P(u, 0.6, 'snappy')), h = lerp(0, 96, P(u, 0.6, 'snappy')), rx = lerp(6, 29, m), rot = lerp(0, 32, m);
      shape.setAttribute('x', 200 - w / 2); shape.setAttribute('y', 125 - h / 2); shape.setAttribute('width', w); shape.setAttribute('height', h); shape.setAttribute('rx', rx); shape.setAttribute('transform', `rotate(${rot} 200 125) translate(${20 * m} 0)`);
      const lab = u > 2.3 && u < 5.1; const bx = lab ? 112 : 200 - w / 2 - 4, by = lab ? 64 : 125 - h / 2 - 4, bw = lab ? 180 : w + 8, bh = lab ? 86 : h + 8;
      sel.setAttribute('x', bx); sel.setAttribute('y', by); sel.setAttribute('width', bw); sel.setAttribute('height', bh); sel.setAttribute('transform', lab ? '' : `rotate(${rot} 200 125) translate(${20 * m} 0)`); sel.setAttribute('opacity', u > 0.6 ? 1 : 0);
      [[bx, by], [bx + bw, by], [bx, by + bh], [bx + bw, by + bh]].forEach(([x, y], i) => { hs[i].setAttribute('x', x - 2.5); hs[i].setAttribute('y', y - 2.5); hs[i].setAttribute('transform', sel.getAttribute('transform')); hs[i].setAttribute('opacity', u > 0.6 ? 1 : 0); });
      const hp = P(u, 2.3, { response: 0.4, damping: 0.8 }); O(head, clamp(hp * 1.5)); T(head, 0, (1 - hp) * 10); rings.forEach(c => c.setAttribute('transform', lab ? 'translate(-60 60) scale(.7)' : '')); O(st.querySelector('svg'), 1);
      shape.setAttribute('opacity', lab ? 0.25 : 1);
    } };
  };

  // 78 Number fly-through: a giant hairline number states the claim ("100 ms") while a device glides diagonally
  //    through and in front of the numerals (depth between type and product; a speed/scale claim)
  FX.number_device = (st) => {
    st.style.background = '#050507';
    const num = el(st, `${pos}left:0;width:400px;text-align:center;top:34px;font:200 150px Readex Pro;color:#e9e9ee;letter-spacing:-4px;line-height:1`, '100'); const unit = el(st, `${pos}left:330px;top:160px;font:300 14px Readex Pro;color:#9a9aa2`, 'ms');
    const cap = el(st, `${pos}left:40px;top:28px;font:400 12px Readex Pro;color:#9a9aa2`, 'Faster than');
    const ph = el(st, `${pos}width:84px;height:172px;border-radius:16px;background:linear-gradient(160deg,#2b2f3a,#0e1015);border:2px solid #3a3f4c;box-shadow:0 30px 60px rgba(0,0,0,.7);overflow:hidden`, `<div style="position:absolute;inset:6px;border-radius:11px;background:#15171d">${Array.from({ length: 8 }, (_, i) => `<div style="margin:${i ? 8 : 16}px 8px 0;height:5px;border-radius:3px;background:${i % 3 ? '#2b2e37' : '#4a5dff'};width:${60 - (i % 3) * 12}px"></div>`).join('')}</div>`);
    return { seek(u) {
      const t = clamp((u - 0.6) / 3.2) * back(u), x = lerp(-120, 420, t), y = lerp(250, -60, t) + 40 * Math.sin(t * Math.PI);
      T(ph, x - 42, y - 86, 1, lerp(-60, -30, t)); ph.style.zIndex = t > 0.35 && t < 0.62 ? 1 : 3; num.style.zIndex = 2;
      const k = presence(u, 0.2, 5.0, { rise: 10, blur: 12 }); O(num, k.o, k.blur); O(unit, k.o); O(cap, presence(u, 0.5, 5.0).o);
    } };
  };

  // 79 Archive frames: vintage-framed clips (rounded frame, film grain, flicker, a label caption) hard-cut on the beat
  //    between big serif interstitial words: nostalgic, witty, "the history of this idea" (clips drawn in code here)
  FX.archive_frames = (st) => {
    st.style.background = '#000'; const g = el(st, `${pos}left:70px;top:22px;width:260px;height:170px;border-radius:14px;border:2px solid #d8d4cc;overflow:hidden;background:#555`);
    const cv = el(g, `${pos}width:260px;height:170px`, '', 'canvas'); cv.width = 520; cv.height = 340; const c2 = cv.getContext('2d'); c2.scale(2, 2);
    const cap = el(st, `${pos}left:0;width:400px;text-align:center;top:204px;font:400 11px ${serif};color:#d8d4cc`); const v = el(st, `${pos}left:74px;top:204px;font:400 9px ${serif};color:#8a857d`, 'v1.0'); const v2 = el(st, `${pos}left:310px;top:204px;font:400 9px ${serif};color:#8a857d`, 'v1.0');
    const word = el(st, `${pos}left:0;width:400px;text-align:center;top:92px;font:400 50px ${serif};color:#fff`);
    const clips = [['flying bicycle', 0], ['radio helmet', 1], ['steam car', 2]], seq = [['clip', 0], ['word', 'bold ideas'], ['clip', 1], ['word', 'odd ideas'], ['clip', 2], ['word', 'your idea']];
    const draw = (k, t) => { c2.fillStyle = '#9a968e'; c2.fillRect(0, 0, 260, 170); c2.fillStyle = '#6d6962'; c2.fillRect(0, 118, 260, 52);
      c2.fillStyle = '#2a2826'; if (k === 0) { c2.beginPath(); c2.arc(90 + t * 30, 120, 18, 0, TAU); c2.arc(150 + t * 30, 120, 18, 0, TAU); c2.fill(); c2.fillRect(96 + t * 30, 70, 8, 40); c2.beginPath(); c2.arc(100 + t * 30, 62, 9, 0, TAU); c2.fill(); c2.fillRect(70 + t * 30, 86, 110, 5); }
      else if (k === 1) { c2.beginPath(); c2.arc(130, 72, 26, 0, TAU); c2.fill(); c2.fillRect(104, 96, 52, 60); c2.fillStyle = '#c8c4bc'; c2.fillRect(104, 64, 52, 14); c2.strokeStyle = '#2a2826'; c2.lineWidth = 2; c2.beginPath(); c2.moveTo(130, 46); c2.lineTo(130 + 8 * Math.sin(t * 20), 20); c2.stroke(); }
      else { c2.fillRect(60 + t * 50, 90, 120, 30); c2.fillRect(90 + t * 50, 70, 50, 22); c2.beginPath(); c2.arc(84 + t * 50, 122, 12, 0, TAU); c2.arc(158 + t * 50, 122, 12, 0, TAU); c2.fill(); c2.fillStyle = 'rgba(230,230,230,.6)'; c2.beginPath(); c2.arc(70 + t * 50, 60 - t * 20, 10 + t * 10, 0, TAU); c2.fill(); }
      for (let i = 0; i < 700; i++) { c2.fillStyle = `rgba(${hash(i, Math.floor(t * 24)) > 0.5 ? 255 : 0},${hash(i, Math.floor(t * 24)) > 0.5 ? 255 : 0},${hash(i, Math.floor(t * 24)) > 0.5 ? 255 : 0},${(hash(i, Math.floor(t * 24) + 5) * 0.18).toFixed(2)})`; c2.fillRect(hash(i, 3 + Math.floor(t * 24)) * 260, hash(i, 7 + Math.floor(t * 24)) * 170, 1.2, 1.2); }
      c2.fillStyle = `rgba(255,255,255,${(0.05 * hash(9, Math.floor(t * 24))).toFixed(3)})`; c2.fillRect(0, 0, 260, 170); };
    return { seek(u) {
      const i = Math.min(seq.length - 1, Math.floor(u / 0.92)), [kind, val] = seq[i], t = (u % 0.92) / 0.92;
      const isClip = kind === 'clip'; [g, cap, v, v2].forEach(e => O(e, isClip ? 1 : 0)); O(word, isClip ? 0 : 1);
      if (isClip) { draw(val, t); cap.textContent = clips[val][0]; } else word.textContent = val;
    } };
  };

  // 80 Caption pill: a black pill of subtitles sits at the bottom of a demo, one short line per beat of voice, with the
  //    current keyword highlighted (muted autoplay needs readable captions; launch-feed standard)
  FX.caption_pill = (st) => {
    st.style.background = '#f4f2ef'; const win = fakeUI(st, 300, 170, false); T(win, 50, 16);
    const pill = el(st, `${pos}height:26px;border-radius:13px;background:rgba(15,15,18,.88);color:#fff;font:500 12px Readex Pro;display:flex;align-items:center;padding:0 14px;white-space:nowrap`);
    const L = [['Spot a layout you like?', 'layout'], ['Select it and export.', 'export'], ['Check every breakpoint.', 'breakpoint'], ['Ship it tonight.', 'tonight']];
    const cur = cursor(st);
    return { seek(u) {
      const i = Math.min(3, Math.floor(u / 1.35)), [t, kw] = L[i], k = smooth(((u % 1.35) / 0.18)); pill.innerHTML = t.replace(kw, `<span style="background:#5b5bff;border-radius:4px;padding:0 4px;margin:0 1px">${kw}</span>`);
      const w = pill.offsetWidth || 180; T(pill, 200 - w / 2, 204 + (1 - k) * 8); O(pill, k * (u > 5.6 ? 0 : 1));
      cur(chain(u, 300, [[0.4, 180], [1.5, 230], [2.8, 150], [4.1, 250]], 'smooth'), chain(u, 180, [[0.4, 90], [1.5, 120], [2.8, 150], [4.1, 110]], 'smooth'), [1.45, 2.8].some(c => Math.abs(u - c) < 0.08));
    } };
  };

  // 81 Founder PiP: a full-frame "founder" shot shrinks into a corner circle while the product fills the frame; they swap
  //    back for the closing line (the founder-led launch format; the founder here is an abstract placeholder)
  FX.founder_pip = (st) => {
    st.style.background = '#0f1116'; const prod = fakeUI(st, 340, 200, false); T(prod, 30, 25);
    const f = el(st, `${pos}overflow:hidden;background:linear-gradient(160deg,#d8c7b3,#8a7560)`);
    const face = el(f, `${pos}border-radius:50%;background:#e9d6c2;box-shadow:inset -6px -8px 0 rgba(0,0,0,.08)`); const body = el(f, `${pos}border-radius:40% 40% 0 0;background:#2f3a4a`);
    const poster = el(f, `${pos}background:#fff;color:#e34;font:800 9px Readex Pro;padding:4px;line-height:1.05`, 'Build.<br>Ship.<br>Learn.<br>Repeat.');
    const sub = el(st, `${pos}left:0;width:400px;text-align:center;top:224px;font:500 11px Readex Pro;color:#fff;text-shadow:0 1px 3px #000`);
    return { seek(u) {
      const k = S(u, 1.2, { response: 0.6, damping: 0.85 }) * (1 - S(u, 4.2, { response: 0.6, damping: 0.85 })) * back(u);
      const W = lerp(400, 70, k), H = lerp(250, 70, k), X = lerp(0, 18, k), Y = lerp(0, 164, k), R = lerp(0, 35, k);
      Object.assign(f.style, { width: W + 'px', height: H + 'px', borderRadius: R + 'px', boxShadow: k > 0.5 ? '0 0 0 3px #fff' : '' }); T(f, X, Y);
      const s = W / 400; Object.assign(face.style, { width: 70 * s + 'px', height: 80 * s + 'px' }); T(face, W * 0.5 - 35 * s, H * 0.22); Object.assign(body.style, { width: 150 * s + 'px', height: 120 * s + 'px' }); T(body, W * 0.5 - 75 * s, H * 0.22 + 70 * s);
      poster.style.fontSize = Math.max(2, 9 * s) + 'px'; T(poster, W * 0.72, H * 0.12); O(poster, s > 0.4 ? 1 : 0);
      sub.textContent = u < 1.2 ? 'Planning a launch this month?' : u < 4.2 ? 'describe it once, and the plan builds itself.' : 'From brief to live, the same afternoon.'; O(sub, back(u));
    } };
  };

  // 82 Chapter card: a big feature name on a dark gradient between demo segments; a light bloom breathes behind it and
  //    the word resolves from blur with slight tracking (the feature-montage separator)
  FX.chapter_card = (st) => {
    st.style.background = '#060608'; const bloom = el(st, `${pos}left:60px;top:-40px;width:280px;height:280px;border-radius:50%;background:radial-gradient(circle,rgba(210,120,255,.35),rgba(255,120,160,.12) 40%,transparent 70%)`);
    const W = ['AI Commands', 'Cloud Sync', 'Custom Themes'], w = el(st, `${pos}left:0;width:400px;text-align:center;top:100px;font:700 38px Readex Pro;color:#fff;white-space:nowrap`);
    const n = el(st, `${pos}left:0;width:400px;text-align:center;top:84px;${mono}font-size:10px;color:#8a8a92;letter-spacing:3px`);
    return { seek(u) {
      const i = Math.min(2, Math.floor(u / 1.9)), t = u - i * 1.9, p = presence(t, 0.1, 1.55, { enter: 0.3, exit: 0.2, blur: 14, rise: 0, scale: 1.04 });
      w.textContent = W[i]; n.textContent = `0${i + 1} / 03`; O(w, p.o * back(u), p.blur); w.style.letterSpacing = `${lerp(6, -1, p.o).toFixed(2)}px`; O(n, p.o * 0.9 * back(u));
      T(bloom, 20 * Math.sin(u), 10 * Math.cos(u * 0.8), 0.9 + 0.12 * Math.sin(u * 1.7)); O(bloom, 0.7 + 0.3 * p.o);
    } };
  };

  // 83 Agent roster: a team of original mascot agents lines up; each hops in with a name and role, the leader in the
  //    middle scales up, the line lands under the lockup ("your 24/7 team")
  FX.agent_roster = (st) => {
    st.style.background = 'radial-gradient(ellipse at 50% 30%,#1c2340,#070912 70%)'; const cols = ['#9aa5c0', '#c39bd3', '#ffc857', '#7ce0a8', '#7cc6ff'], roles = [['Bea', 'Architect'], ['Emi', 'Product'], ['Max', 'Team lead'], ['Dov', 'Data'], ['Ali', 'Engineer']];
    const bots = cols.map((c, i) => { const b = el(st, `${pos}width:52px;height:60px`); el(b, `${pos}left:6px;top:8px;width:40px;height:44px;border-radius:20px 20px 16px 16px;background:${c};box-shadow:inset -5px -6px 0 rgba(0,0,0,.12)`); el(b, `${pos}left:14px;top:22px;width:24px;height:12px;border-radius:6px;background:#141824`);
      el(b, `${pos}left:18px;top:26px;width:4px;height:4px;border-radius:50%;background:#fff`); el(b, `${pos}left:30px;top:26px;width:4px;height:4px;border-radius:50%;background:#fff`); el(b, `${pos}left:24px;top:0;width:4px;height:9px;background:${c}`);
      const l = el(st, `${pos}width:80px;text-align:center;font:600 10px Readex Pro;color:#fff`, `${roles[i][0]}<br><span style="font-weight:400;color:#9aa0b8">${roles[i][1]}</span>`); return { b, l }; });
    const tl = el(st, `${pos}left:0;width:400px;text-align:center;top:196px;font:400 22px ${serif};color:#e8e4ff`, 'Your 24/7 team');
    return { seek(u) {
      bots.forEach(({ b, l }, i) => { const order = [2, 1, 3, 0, 4].indexOf(i), k = P(u, 0.3 + order * 0.16, { response: 0.45, damping: 0.55 }), x = 40 + i * 72, lead = i === 2, s = lead ? 1.35 : 1, hop = Math.max(0, Math.sin((u - 1.8 - i * 0.1) * 5)) * 6 * (u > 1.8 && u < 2.6 ? 1 : 0);
        T(b, x - 26 * s + 26, 70 + (1 - k) * 80 - hop - (lead ? 14 : 0), s * k); O(b, clamp(k * 2)); T(l, x - 14, 138); O(l, presence(u, 0.6 + order * 0.16, 5.0).o); });
      const tp = presence(u, 1.6, 5.0, { rise: 10 }); O(tl, tp.o, tp.blur); T(tl, 0, tp.y);
    } };
  };

  // 84 Pricing reveal: three plan cards rise with a stagger; the recommended plan lifts, gets a glowing border and a badge;
  //    the price counts up (the launch-film closer that converts)
  FX.pricing_reveal = (st) => {
    st.style.background = 'linear-gradient(180deg,#120a0c,#050506)'; const P0 = [['Free', 0, '#2a2a30'], ['Pro', 8, '#ff5a3d'], ['Team', 12, '#2a2a30']];
    const cards = P0.map(([n, pr, c], i) => { const e = el(st, `${pos}width:108px;height:160px;border-radius:12px;background:#141417;border:1px solid ${i === 1 ? '#ff5a3d' : '#2a2a30'};padding:12px;box-sizing:border-box;color:#fff`);
      el(e, '', `<div style="font:600 12px Readex Pro">${n}</div><div class="p" style="font:700 22px Readex Pro;margin-top:8px"></div><div style="font:400 9px Readex Pro;color:#8a8a92">per month</div>` + [70, 60, 76, 50].map(w => `<div style="margin-top:9px;height:4px;width:${w}px;border-radius:2px;background:#2a2a30"></div>`).join('') + `<div style="position:absolute;left:12px;right:12px;bottom:12px;height:20px;border-radius:6px;background:${i === 1 ? '#ff5a3d' : '#2a2a30'};font:600 9px Readex Pro;display:flex;align-items:center;justify-content:center">${i === 1 ? 'Upgrade' : 'Select'}</div>`);
      const badge = i === 1 ? el(e, `${pos}left:62px;top:-9px;padding:2px 7px;border-radius:8px;background:#ff5a3d;font:700 8px Readex Pro`, 'POPULAR') : null; return { e, pr, badge }; });
    return { seek(u) {
      cards.forEach(({ e, pr, badge }, i) => { const k = P(u, 0.3 + i * 0.1, { response: 0.5, damping: 0.8 }), lift = i === 1 ? P(u, 1.4, { response: 0.4, damping: 0.6 }) : 0;
        T(e, 38 + i * 116, 50 + (1 - k) * 60 - 12 * lift, 1 + 0.05 * lift); O(e, k); e.style.boxShadow = i === 1 ? `0 0 ${30 * lift}px rgba(255,90,61,${(0.45 * lift).toFixed(2)})` : ''; e.style.zIndex = i === 1 ? 2 : 1;
        e.querySelector('.p').textContent = '$' + Math.round(pr * clamp((u - 0.6 - i * 0.1) / 0.6)); if (badge) { O(badge, lift); T(badge, 0, (1 - lift) * 6); } });
    } };
  };

  FX.LIST.push(
    ['auto_zoom', 'Auto-zoom to action'], ['feature_expand', 'Feature expand'], ['cinematic_search', 'Cinematic search'], ['dark_tilt', 'Dark tilt UI'],
    ['canvas_build', 'Canvas build'], ['number_device', 'Number fly-through'], ['archive_frames', 'Archive frames'], ['caption_pill', 'Caption pill'],
    ['founder_pip', 'Founder PiP'], ['chapter_card', 'Chapter card'], ['agent_roster', 'Agent roster'], ['pricing_reveal', 'Pricing reveal'],
  );
})();
