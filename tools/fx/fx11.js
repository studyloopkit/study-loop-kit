// motion-effects vol. 11: "field study 7". 10 techniques from one studio launch reel (field-study.md §7): elements that
// turn into other elements (orb → line → cards, word → icon, pill → icon, number → sentence, phone → home screen).
// AAA finish. Original implementations and copy.
(() => {
  const { clamp, lerp, hash } = window.M;
  const FX = window.FX, { S, back, P, chain, el, pos, T, O, cursor, smooth, mono } = FX._h;
  const presence = window.M.presence, TAU = Math.PI * 2, NS = 'http://www.w3.org/2000/svg';
  const sv = (p, tag, a = {}) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); p.appendChild(e); return e; };
  const svgEl = (p, w = 400, h = 250) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('width', w); s.setAttribute('height', h); s.style.cssText = pos + 'overflow:visible'; p.appendChild(s); return s; };
  const canvas = p => { const D = window.FX_DPR || 2, g = document.createElement('canvas'); g.width = 400 * D; g.height = 250 * D; g.style.cssText = pos + 'width:400px;height:250px'; p.appendChild(g); const c = g.getContext('2d'); c.setTransform(D, 0, 0, D, 0, 0); return c; };
  const RF = "font-family:'Readex Pro',sans-serif;", CREAM = '#f6f3ee', RED = '#f24a24', VIO = '#7b5cff';
  const ic = (d, s = 22, c = '#fff', w = 2) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const I = { mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>', shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/>', case: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>', bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.6 1 2.5h6c0-.9.2-1.7 1-2.5A6 6 0 0 0 12 3z"/>', arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>' };

  // 145 Orb → path → cards: a glossy gradient orb with an arrow launches a line; the line draws a smooth curve across the
  //     frame (the camera tracks its head) and plugs into floating cards that pop as it reaches them. A journey as one stroke
  FX.orb_path = (st) => {
    st.style.background = `radial-gradient(90% 90% at 40% 30%,#fbf9ff,#efeaf6)`; const cam = el(st, `${pos}width:400px;height:250px;transform-origin:0 0`);
    const s = svgEl(cam, 800, 250), d = sv(s, 'defs'), g = sv(d, 'linearGradient', { id: 'opG' }); sv(g, 'stop', { offset: 0, 'stop-color': '#c39bff' }); sv(g, 'stop', { offset: 1, 'stop-color': '#7ab8ff' });
    const path = sv(s, 'path', { d: 'M86 125 C 180 60, 230 60, 300 110 S 430 200, 520 150 S 660 60, 740 110', fill: 'none', stroke: 'url(#opG)', 'stroke-width': 3, 'stroke-linecap': 'round', pathLength: 1, 'stroke-dasharray': '1 1' });
    const head = sv(s, 'circle', { r: 4, fill: '#fff', style: 'filter:drop-shadow(0 0 6px #b48cff) drop-shadow(0 0 12px #7ab8ff)' });
    const orb = el(cam, `${pos}left:50px;top:89px;width:72px;height:72px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff 0%,#e3d1ff 25%,#b48cff 60%,#7b5cff 100%);box-shadow:0 16px 36px rgba(123,92,255,.35),inset -6px -8px 14px rgba(80,40,200,.25);display:flex;align-items:center;justify-content:center`, ic(I.arrow, 26, '#fff', 2.6));
    const CARDS = [[300, 110, 'Brief', '#ffd6e7'], [520, 150, 'Design', '#dff4ff'], [740, 110, 'Launch', '#e9ffe0']];
    const cards = CARDS.map(([x, y, t, c]) => el(cam, `${pos}left:${x - 44}px;top:${y - 64}px;width:88px;height:52px;border-radius:10px;background:#fff;box-shadow:0 12px 28px rgba(80,60,140,.18);padding:8px;box-sizing:border-box`, `<div style="height:22px;border-radius:6px;background:${c}"></div><div style="margin-top:6px;${RF}font-weight:600;font-size:8px;color:#2a2440">${t}</div>`));
    return { seek(u) {
      const ok = S(u, 0.1, { response: 0.4, damping: 0.6 }) * back(u), press = Math.abs(u - 0.55) < 0.08; orb.style.transform = `scale(${(ok * (press ? 0.9 : 1)).toFixed(3)})`;
      const k = smooth((u - 0.6) / 2.4) * back(u), L = path.getTotalLength(); path.style.strokeDashoffset = (1 - k).toFixed(4); const p = path.getPointAtLength(L * k); head.setAttribute('cx', p.x); head.setAttribute('cy', p.y); head.setAttribute('opacity', k > 0.001 && k < 0.999 ? 1 : 0);
      const camX = clamp(p.x - 200, 0, 400) * (k > 0 ? 1 : 0); cam.style.transform = `translateX(${(-camX).toFixed(1)}px)`;
      cards.forEach((c, i) => { const reach = [0.3, 0.62, 0.98][i], q = S(u, 0.6 + reach * 2.4 - 0.05, { response: 0.35, damping: 0.6 }) * back(u); c.style.transform = `translateY(${((1 - q) * 14).toFixed(1)}px) scale(${(0.7 + 0.3 * q).toFixed(3)})`; O(c, clamp(q * 2)); });
    } };
  };

  // 146 Word → icon: a sentence types, and its verb physically becomes its icon: "speak" shrinks into a mic that starts
  //     listening (live waveform bars), then the sentence moves on. The UI's own vocabulary replaces the word
  FX.word_to_icon = (st) => {
    st.style.background = '#fbfbfd'; const row = el(st, `${pos}left:0;top:98px;width:400px;height:50px;display:flex;justify-content:center;align-items:center;gap:10px;${RF}font-weight:500;font-size:34px;color:#1b1b22;letter-spacing:-1px`);
    const a = el(row, 'white-space:nowrap', 'You just'), wordBox = el(row, 'position:relative;height:44px;display:flex;align-items:center'), w = el(wordBox, 'white-space:nowrap', 'speak.');
    const mic = el(wordBox, `${pos}left:0;top:0;width:44px;height:44px;border-radius:50%;background:linear-gradient(180deg,#8e75ff,#5b3fe0);box-shadow:0 8px 20px rgba(91,63,224,.35);display:flex;align-items:center;justify-content:center`, ic(I.mic, 22, '#fff', 2.2));
    const bars = el(wordBox, `${pos}left:52px;top:4px;height:36px;display:flex;align-items:center;gap:3px`); const B = Array.from({ length: 12 }, () => el(bars, 'width:4px;border-radius:2px;background:linear-gradient(180deg,#b6a4ff,#6b4cf0)'));
    return { seek(u) {
      const typ = 'You just'.slice(0, Math.floor(clamp((u - 0.1) / 0.4) * 8)); a.textContent = typ || ' '; const wp = presence(u, 0.55, 1.4, { rise: 8, blur: 8 }); O(w, wp.o, wp.blur);
      const mk = S(u, 1.35, { response: 0.4, damping: 0.62 }) * back(u); mic.style.transform = `scale(${mk.toFixed(3)}) rotate(${((1 - mk) * -40).toFixed(1)}deg)`; O(mic, clamp(mk * 2));
      wordBox.style.width = lerp(w.offsetWidth || 110, 44 + 12 * 7, clamp(mk)) + 'px'; const listen = smooth((u - 1.6) / 0.3) * back(u);
      B.forEach((b, i) => { b.style.height = (4 + 28 * listen * Math.abs(Math.sin(u * 9 + i * 0.8)) * (0.4 + 0.6 * hash(i, 1))).toFixed(1) + 'px'; }); O(bars, listen);
    } };
  };

  // 147 Pill cloud: a feature statement assembles as a cluster: rounded icon tiles pop, a white pill word, then a bold
  //     accent pill, then smaller spec pills fly in and interlock (SOC2, SSO, private deployments). Many proofs, one shape
  FX.pill_cloud = (st) => {
    st.style.background = CREAM; const A = [
      [108, 76, 46, 46, `background:linear-gradient(180deg,#ff9d86,${RED});border-radius:12px`, ic(I.shield, 22)], [160, 76, 46, 46, `background:linear-gradient(180deg,#ff9d86,${RED});border-radius:12px`, ic(I.case, 22)],
      [214, 80, 0, 38, 'background:#fff;border-radius:19px;padding:0 18px;color:#e2401c;font-weight:600;font-size:16px;box-shadow:0 8px 20px rgba(180,80,40,.12)', 'Secure'],
      [108, 132, 0, 38, `background:linear-gradient(180deg,#ff6b45,${RED});border-radius:10px;padding:0 16px;color:#fff;font-weight:600;font-size:15px;box-shadow:0 10px 24px rgba(242,74,36,.35)`, 'with enterprise controls'],
      [108, 178, 0, 26, 'background:#26262b;border-radius:13px;padding:0 12px;color:#fff;font-size:9px', 'Private deployments'], [210, 178, 0, 26, 'background:#ffd0c2;border-radius:13px;padding:0 12px;color:#b3321a;font-size:9px;font-weight:600', 'SOC 2'],
      [262, 178, 0, 26, `background:${RED};border-radius:13px;padding:0 12px;color:#fff;font-size:9px`, 'Advanced security'], [108, 212, 0, 22, 'background:#fff;border-radius:11px;padding:0 10px;color:#e2401c;font-size:9px;font-weight:600', 'SSO']];
    const els = A.map(([x, y, w, h, css, html]) => el(st, `${pos}left:${x}px;top:${y}px;${w ? `width:${w}px;` : ''}height:${h}px;display:flex;align-items:center;justify-content:center;white-space:nowrap;${RF}${css}`, html));
    let laid = false; const lay = () => { laid = true; let rx = {}; els.forEach((e, i) => { const y = A[i][1], x0 = rx[y] ?? A[i][0]; e.style.left = x0 + 'px'; rx[y] = x0 + e.offsetWidth + 6; }); };  // interlock: same-row pills butt up with a 6 px gap
    return { seek(u) { if (!laid) lay(); els.forEach((e, i) => { const k = S(u, 0.25 + i * 0.16, { response: 0.36, damping: 0.6 }) * back(u), dx = (hash(i, 1) - 0.5) * 120 * (1 - k), dy = (1 - k) * 40; e.style.transform = `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) scale(${(0.5 + 0.5 * k).toFixed(3)}) rotate(${((1 - k) * (hash(i, 2) - 0.5) * 30).toFixed(1)}deg)`; O(e, clamp(k * 2)); }); } };
  };

  // 148 Cursor glider: a live price chart draws on a dark trading screen and a glowing paper-plane cursor rides the
  //     line's head, leaving a light trail; the price tag follows it. The pointer as a character
  FX.cursor_glider = (st) => {
    st.style.background = 'radial-gradient(90% 90% at 50% 40%,#171a2a,#07080f)'; const c = canvas(st);
    const pts = Array.from({ length: 140 }, (_, i) => { const x = i / 139; return 190 - 90 * x - 26 * Math.sin(x * 9) * (1 - x * 0.4) - 12 * (hash(i, 7) - 0.5); });
    const plane = el(st, `${pos}width:26px;height:26px`, `<svg viewBox="0 0 24 24" width="26" height="26"><defs><linearGradient id="cgP" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e6dcff"/><stop offset="1" stop-color="#8b6cff"/></linearGradient></defs><path d="M3 11 21 3l-8 18-2.5-7.5z" fill="url(#cgP)" style="filter:drop-shadow(0 0 6px #9d80ff)"/></svg>`);
    const tag = el(st, `${pos}padding:2px 6px;border-radius:4px;background:#3cdc8a;${mono}font-size:8px;font-weight:700;color:#06210f`);
    return { seek(u) {
      c.clearRect(0, 0, 400, 250); c.strokeStyle = 'rgba(255,255,255,.05)'; for (let y = 40; y < 240; y += 30) { c.beginPath(); c.moveTo(20, y); c.lineTo(390, y); c.stroke(); }
      const k = smooth((u - 0.2) / 2.8) * back(u), n = Math.max(2, Math.floor(k * 139) + 1), X = i => 24 + i / 139 * 350;
      const gr = c.createLinearGradient(0, 60, 0, 230); gr.addColorStop(0, 'rgba(60,220,138,.28)'); gr.addColorStop(1, 'rgba(60,220,138,0)'); c.fillStyle = gr; c.beginPath(); c.moveTo(X(0), 230); for (let i = 0; i < n; i++) c.lineTo(X(i), pts[i]); c.lineTo(X(n - 1), 230); c.fill();
      c.strokeStyle = '#3cdc8a'; c.lineWidth = 1.6; c.shadowColor = '#3cdc8a'; c.shadowBlur = 8; c.beginPath(); for (let i = 0; i < n; i++) i ? c.lineTo(X(i), pts[i]) : c.moveTo(X(i), pts[i]); c.stroke(); c.shadowBlur = 0;
      for (let t = 1; t <= 14; t++) { const j = Math.max(0, n - 1 - t * 2); c.fillStyle = `rgba(160,130,255,${(0.5 * (1 - t / 14)).toFixed(2)})`; c.beginPath(); c.arc(X(j), pts[j] - 12, 3 * (1 - t / 14), 0, TAU); c.fill(); }
      const hx = X(n - 1), hy = pts[n - 1]; T(plane, hx - 6, hy - 30, 1, -18 + (pts[Math.max(0, n - 4)] - hy) * 2); O(plane, k > 0.01 ? 1 : 0); tag.textContent = '$' + (41200 + Math.round((190 - hy) * 38)).toLocaleString('en-US'); T(tag, Math.min(340, hx + 12), hy - 8); O(tag, k > 0.05 ? 1 : 0);
    } };
  };

  // 149 Stat morph: a number counts up alone in the dark, then turns into a sentence as its unit words slide in beside it
  //     ("45%" → "70% of carts"), a gradient sweeping through the key word. The statistic as a headline
  FX.stat_morph = (st) => {
    st.style.background = 'radial-gradient(90% 90% at 50% 45%,#1d1633,#08070f)'; const row = el(st, `${pos}width:400px;top:102px;display:flex;justify-content:center;gap:12px;${RF}font-weight:600;font-size:40px;letter-spacing:-1.5px`);
    const num = el(row, 'color:#fff;font-variant-numeric:tabular-nums'), of = el(row, 'color:#8f8aa6;white-space:nowrap', 'of carts'), sub = el(st, `${pos}width:400px;top:156px;text-align:center;${RF}font-size:10px;color:rgba(220,215,240,.6)`, 'recovered in the first week');
    return { seek(u) {
      const v = Math.round(lerp(45, 70, smooth((u - 0.9) / 0.8))); num.textContent = `${Math.round(45 * smooth((u - 0.1) / 0.6))}%`; if (u > 0.9) num.textContent = v + '%'; O(num, smooth((u - 0.05) / 0.2) * back(u));
      const op = presence(u, 1.2, 5.0, { rise: 0, blur: 12 }); O(of, op.o, op.blur); of.style.transform = `translateX(${((1 - op.o) * 30).toFixed(1)}px)`; of.style.maxWidth = (op.o * 160) + 'px'; of.style.overflow = 'hidden';
      const gs = smooth((u - 1.7) / 0.8); of.style.background = `linear-gradient(90deg,#8f8aa6 ${(gs * 100 - 30).toFixed(0)}%,#ff8a5c ${(gs * 100).toFixed(0)}%,#8f8aa6 ${(gs * 100 + 30).toFixed(0)}%)`; of.style.webkitBackgroundClip = of.style.backgroundClip = 'text'; of.style.color = 'transparent';
      const sp = presence(u, 2.2, 5.0, { rise: 8 }); O(sub, sp.o, sp.blur); T(sub, 0, sp.y);
    } };
  };

  // 150 Phone rise → zoom: a phone rises from the bottom of the frame showing an in-app screen; the camera pushes into
  //     the glass until the screen fills the frame, and the app closes to a home screen whose icons pop in a wave
  FX.phone_rise_zoom = (st) => {
    st.style.background = 'radial-gradient(90% 90% at 50% 60%,#1b1733,#07060d)'; const cam = el(st, `${pos}width:400px;height:250px;transform-origin:200px 125px`);
    const ph = el(cam, `${pos}left:152px;top:30px;width:96px;height:196px;border-radius:18px;background:#0c0c10;padding:4px;box-sizing:border-box;box-shadow:0 30px 60px rgba(0,0,0,.6),0 0 0 1.5px #3a3a44 inset`);
    const scr = el(ph, `position:relative;width:88px;height:188px;border-radius:14px;overflow:hidden;background:#fff`);
    const app = el(scr, `${pos}width:88px;height:188px;padding:14px 8px;box-sizing:border-box`, `<div style="${RF}font-weight:700;font-size:9px">Cart</div>` + [0, 1, 2].map(i => `<div style="display:flex;gap:5px;align-items:center;margin-top:8px"><i style="width:18px;height:18px;border-radius:5px;background:${['#ffd36b', '#9ad7ff', '#ffb3c7'][i]};display:block"></i><div style="flex:1;height:3px;background:#eee;border-radius:2px"></div></div>`).join('') + `<div style="position:absolute;left:8px;right:8px;bottom:12px;height:18px;border-radius:9px;background:${VIO};color:#fff;${RF}font-size:7px;display:flex;align-items:center;justify-content:center">Checkout · $142</div>`);
    const home = el(scr, `${pos}width:88px;height:188px;background:linear-gradient(160deg,#f3d9c9,#b7c6ee 55%,#7c8cd8);padding:24px 8px;box-sizing:border-box;display:grid;grid-template-columns:repeat(4,1fr);gap:6px;align-content:start`);
    const icons = Array.from({ length: 16 }, (_, i) => el(home, `width:16px;height:16px;border-radius:5px;background:${['#3cdc8a', '#2f6bff', '#ff5a5f', '#ffb020', '#8b5cf6', '#14b8a6', '#ec4899', '#111'][i % 8]};box-shadow:0 2px 4px rgba(0,0,0,.2)`));
    return { seek(u) {
      const rise = S(u, 0.2, { response: 0.6, damping: 0.8 }) * back(u), z = 1 + 3.2 * smooth((u - 1.3) / 0.9) * (1 - smooth((u - 2.6) / 0.6));
      T(ph, 0, (1 - rise) * 240); cam.style.transform = `scale(${z.toFixed(3)})`; const hk = smooth((u - 2.0) / 0.3); O(home, hk); app.style.transform = `scale(${(1 - 0.15 * hk).toFixed(3)})`;
      icons.forEach((e, i) => { const q = S(u, 2.2 + ((i % 4) + Math.floor(i / 4)) * 0.05, { response: 0.3, damping: 0.55 }); e.style.transform = `scale(${q.toFixed(3)})`; });
    } };
  };

  // 151 Pill blow-up: a sentence ends in a red pill word; the pill grows until it fills the frame and becomes a giant
  //     icon (idea → lightbulb), the rest of the sentence pushed out of frame. The keyword takes over the screen
  FX.pill_blowup = (st) => {
    st.style.background = CREAM; const row = el(st, `${pos}width:400px;top:108px;display:flex;justify-content:center;align-items:center;gap:8px;${RF}font-weight:500;font-size:22px;color:#1b1b22`);
    const t = el(row, 'white-space:nowrap', 'Your team has'), pill = el(row, `height:30px;width:64px;border-radius:15px;background:linear-gradient(180deg,#ff6b45,${RED});color:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 8px 20px rgba(242,74,36,.3)`, 'ideas');
    // the blow-up is a separate blob that starts exactly on the inline pill and grows until it floods the frame
    const blob = el(st, `${pos}border-radius:15px;background:radial-gradient(120% 120% at 50% 35%,#ff7a55,${RED} 70%,#d9361a);box-shadow:0 8px 20px rgba(242,74,36,.3);display:flex;align-items:center;justify-content:center;overflow:hidden`);
    const bulb = el(blob, 'display:flex', `<div style="display:flex;filter:drop-shadow(0 6px 14px rgba(120,20,0,.35))">${ic(I.bulb, 40, '#fff', 1.8)}</div>`), glow = el(blob, `${pos}left:50%;top:50%;width:160px;height:160px;margin:-80px 0 0 -80px;border-radius:50%;background:radial-gradient(circle,rgba(255,236,200,.55),transparent 65%)`);
    blob.appendChild(bulb);
    return { seek(u) {
      const px = row.offsetLeft + pill.offsetLeft + 32, py = row.offsetTop + pill.offsetTop + 15;
      const k = S(u, 1.0, { response: 0.55, damping: 0.82 }) * back(u), q = clamp(k), w = lerp(64, 480, k), h = lerp(30, 330, k), cx = lerp(px, 200, q), cy = lerp(py, 125, q);
      Object.assign(blob.style, { left: (cx - w / 2).toFixed(1) + 'px', top: (cy - h / 2).toFixed(1) + 'px', width: w.toFixed(1) + 'px', height: h.toFixed(1) + 'px', borderRadius: lerp(15, 0, smooth((q - 0.5) / 0.5)) + 'px' });
      O(blob, k > 0.002 ? 1 : 0); O(pill, k > 0.002 ? 0 : 1); O(bulb, smooth((k - 0.35) / 0.4)); bulb.style.transform = `scale(${(0.6 + 1.6 * q).toFixed(3)}) rotate(${((1 - q) * -20).toFixed(1)}deg)`; O(glow, smooth((k - 0.5) / 0.5));
      t.style.transform = `translateX(${(-60 * k).toFixed(1)}px)`; const inp = presence(u, 0.15, 5.0, { rise: 10, blur: 8 }); O(row, inp.o, inp.blur);
    } };
  };

  // 152 AI photo edit: a chat asks the assistant to remove someone from a photo; a scan line passes, the figure breaks
  //     into pixels and dissolves, and the background inpaints behind it; the reply lands. AI editing, shown not told
  FX.ai_photo_edit = (st) => {
    st.style.background = 'linear-gradient(180deg,#fbfaff,#efeefa)'; const c = canvas(st), PX = 150, PY = 44, PW = 110, PH = 140;
    const bubble = el(st, `${pos}left:270px;top:40px;padding:6px 10px;border-radius:12px 12px 2px 12px;background:#e9e6ff;${RF}font-size:8.5px;color:#2a2440;white-space:nowrap`, 'Remove the guy on the left?'), reply = el(st, `${pos}left:40px;top:196px;padding:6px 10px;border-radius:12px 12px 12px 2px;background:#fff;box-shadow:0 6px 14px rgba(60,50,120,.12);${RF}font-size:8.5px;color:#2a2440;white-space:nowrap`, 'Of course. Removing him now ✓');
    const scene = (ctx, removed, scanY) => { const g = ctx.createLinearGradient(0, PY, 0, PY + PH); g.addColorStop(0, '#f7c89b'); g.addColorStop(0.55, '#e39a6a'); g.addColorStop(1, '#8e5a44'); ctx.fillStyle = g; ctx.fillRect(PX, PY, PW, PH);
      ctx.fillStyle = 'rgba(120,70,50,.55)'; for (let i = 0; i < 5; i++) { ctx.fillRect(PX + 6 + i * 22, PY + 50, 14, 40); ctx.beginPath(); ctx.arc(PX + 13 + i * 22, PY + 50, 7, Math.PI, 0); ctx.fill(); }
      const fig = (x, col, skin) => { ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(x, PY + 78, 11, 0, TAU); ctx.fill(); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x - 20, PY + PH); ctx.quadraticCurveTo(x - 18, PY + 96, x, PY + 94); ctx.quadraticCurveTo(x + 18, PY + 96, x + 20, PY + PH); ctx.fill(); ctx.fillStyle = '#2a1a14'; ctx.beginPath(); ctx.arc(x, PY + 72, 11, Math.PI, 0); ctx.fill(); };
      fig(PX + 62, '#2d4a7a', '#e6b08c'); fig(PX + 88, '#c2453a', '#d9a07c'); if (removed < 1) { ctx.save(); ctx.globalAlpha = 1 - removed; fig(PX + 26, '#3c5a2a', '#d0a07a'); ctx.restore(); }
      if (removed > 0 && removed < 1) for (let i = 0; i < 60; i++) { const x = PX + 8 + hash(i, 1) * 38, y = PY + 60 + hash(i, 2) * 80 - removed * 30 * hash(i, 3); ctx.fillStyle = `rgba(255,255,255,${(0.8 * (1 - removed)).toFixed(2)})`; ctx.fillRect(x, y, 2.5, 2.5); }
      if (scanY !== null) { const sg = ctx.createLinearGradient(0, scanY - 10, 0, scanY + 10); sg.addColorStop(0, 'rgba(160,130,255,0)'); sg.addColorStop(0.5, 'rgba(180,160,255,.8)'); sg.addColorStop(1, 'rgba(160,130,255,0)'); ctx.fillStyle = sg; ctx.fillRect(PX, scanY - 10, PW, 20); } };
    return { seek(u) {
      c.clearRect(0, 0, 400, 250); c.save(); c.shadowColor = 'rgba(60,40,120,.25)'; c.shadowBlur = 20; c.shadowOffsetY = 10; c.fillStyle = '#fff'; c.fillRect(PX - 4, PY - 4, PW + 8, PH + 8); c.restore();
      const scan = u > 1.2 && u < 2.0 ? PY + PH * ((u - 1.2) / 0.8) : null, rem = smooth((u - 1.5) / 0.7) * back(u); c.save(); c.beginPath(); c.rect(PX, PY, PW, PH); c.clip(); scene(c, rem, scan); c.restore();
      const bp = presence(u, 0.3, 5.0, { rise: 10 }); O(bubble, bp.o, bp.blur); T(bubble, 0, bp.y); const rp = presence(u, 2.3, 5.0, { rise: 10 }); O(reply, rp.o, rp.blur); T(reply, 0, rp.y);
    } };
  };

  // 153 Publish click: the closing CTA. A small button waits; the cursor arrives, presses (anticipation dip), and the
  //     button blooms (scale + glow + ring pulse) into the confirmed state. The last beat of a launch reel
  FX.publish_click = (st) => {
    st.style.background = CREAM; const btn = el(st, `${pos}left:0;top:0;height:30px;padding:0 20px;border-radius:15px;background:linear-gradient(180deg,#7fa2ff,#3d6bff);color:#fff;${RF}font-weight:600;font-size:12px;display:flex;align-items:center;gap:6px;box-shadow:0 8px 20px rgba(61,107,255,.35);white-space:nowrap`);
    const ring = el(st, `${pos}width:60px;height:60px;border-radius:50%;border:2px solid #7fa2ff`), cur = cursor(st);
    return { seek(u) {
      const clk = 1.3, bl = S(u, clk + 0.05, { response: 0.4, damping: 0.55 }) * back(u), dip = Math.abs(u - clk) < 0.08 ? 0.9 : 1, sc = (1 + 0.9 * bl) * dip, done = u > clk + 0.05 && back(u) > 0.5;
      btn.innerHTML = done ? '✓ Published' : 'Publish'; const w = btn.offsetWidth || 80; T(btn, 200 - w / 2, 110, sc); btn.style.boxShadow = `0 ${8 + 10 * bl}px ${20 + 20 * bl}px rgba(61,107,255,${(0.35 + 0.25 * bl).toFixed(2)})`;
      const rk = clamp((u - clk) / 0.8); T(ring, 170, 95, 0.6 + 3 * rk); O(ring, u > clk ? (1 - rk) * back(u) : 0);
      cur(lerp(320, 205, smooth((u - 0.4) / 0.7)), lerp(220, 128, smooth((u - 0.4) / 0.7)), Math.abs(u - clk) < 0.08);
    } };
  };

  // 154 Grid editor: a dark stage with a glowing red perspective grid floor; a tilted code editor floats above it,
  //     scrolling a diff (added lines glow green), with a soft reflection. Engineering, shot like a product hero
  FX.grid_editor = (st) => {
    st.style.background = '#08070a'; const floor = el(st, `${pos}left:-200px;top:120px;width:800px;height:260px;transform:perspective(300px) rotateX(62deg);transform-origin:50% 0;background-image:linear-gradient(rgba(255,70,40,.45) 1px,transparent 1px),linear-gradient(90deg,rgba(255,70,40,.45) 1px,transparent 1px);background-size:40px 40px;-webkit-mask-image:linear-gradient(180deg,#000,transparent 85%);mask-image:linear-gradient(180deg,#000,transparent 85%)`);
    const glow = el(st, `${pos}left:0;top:110px;width:400px;height:40px;background:radial-gradient(50% 100% at 50% 50%,rgba(255,80,40,.35),transparent)`);
    const ed = el(st, `${pos}left:90px;top:40px;width:220px;height:140px;border-radius:8px;background:rgba(18,18,24,.95);box-shadow:0 30px 60px rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.08);transform:perspective(700px) rotateX(10deg) rotateY(-14deg);overflow:hidden`);
    el(ed, `${pos}left:0;top:0;width:220px;height:16px;background:#1e1e26`, `<div style="position:absolute;left:8px;top:5px;display:flex;gap:4px">${['#ff5f57', '#febc2e', '#28c840'].map(c => `<i style="width:6px;height:6px;border-radius:50%;background:${c};display:block"></i>`).join('')}</div><div style="position:absolute;left:44px;top:3px;${mono}font-size:7px;color:#8a8a99">deploy.config.ts</div>`);
    const code = el(ed, `${pos}left:0;top:18px;width:220px;${mono}font-size:7px;line-height:11px`);
    const LINES = Array.from({ length: 40 }, (_, i) => { const kind = hash(i, 3) > 0.78 ? 'add' : hash(i, 4) > 0.9 ? 'del' : 'ctx'; const w = 40 + hash(i, 5) * 120; return `<div style="padding-left:24px;position:relative;background:${kind === 'add' ? 'rgba(60,220,138,.12)' : kind === 'del' ? 'rgba(255,90,90,.12)' : 'transparent'}"><span style="position:absolute;left:6px;color:#55556a">${i + 1}</span><span style="display:inline-block;height:3px;width:${w.toFixed(0)}px;border-radius:2px;vertical-align:middle;background:${kind === 'add' ? '#3cdc8a' : kind === 'del' ? '#ff6b6b' : ['#8f9bff', '#c792ea', '#8a8a99'][i % 3]}"></span></div>`; }).join(''); code.innerHTML = LINES;
    return { seek(u) {
      floor.style.backgroundPosition = `0 ${(u * 30) % 40}px`; const k = S(u, 0.1, { response: 0.6, damping: 0.8 }) * back(u); ed.style.transform = `perspective(700px) rotateX(${(10 + 8 * (1 - k)).toFixed(1)}deg) rotateY(${(-14 + 4 * Math.sin(u * 0.8)).toFixed(1)}deg) translateY(${((1 - k) * 30).toFixed(1)}px)`; O(ed, k);
      T(code, 0, -((u * 22) % 220)); O(glow, 0.7 + 0.3 * Math.sin(u * 2));
    } };
  };

  FX.LIST.push(
    ['orb_path', 'Orb → path → cards'], ['word_to_icon', 'Word → icon'], ['pill_cloud', 'Pill cloud'], ['cursor_glider', 'Cursor glider'], ['stat_morph', 'Stat morph'],
    ['phone_rise_zoom', 'Phone rise → zoom'], ['pill_blowup', 'Pill blow-up'], ['ai_photo_edit', 'AI photo edit'], ['publish_click', 'Publish click'], ['grid_editor', 'Grid editor'],
  );
})();
