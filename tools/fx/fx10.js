// motion-effects vol. 10: "field study 6". 12 techniques, 6 from each of two pieces (field-study.md §6): a dark cinematic
// "information overload → understanding" explainer, and a lime-green fintech launch with a blob mascot and brush wipes.
// AAA finish (materials, light, depth, life). Original implementations and copy.
(() => {
  const { clamp, lerp, hash } = window.M;
  const FX = window.FX, { S, back, P, chain, el, pos, T, O, cursor, smooth, mono } = FX._h;
  const presence = window.M.presence, TAU = Math.PI * 2, NS = 'http://www.w3.org/2000/svg';
  const sv = (p, tag, a = {}) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); p.appendChild(e); return e; };
  const svgEl = (p, w = 400, h = 250) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('width', w); s.setAttribute('height', h); s.style.cssText = pos + 'overflow:visible'; p.appendChild(s); return s; };
  const canvas = p => { const D = window.FX_DPR || 2, g = document.createElement('canvas'); g.width = 400 * D; g.height = 250 * D; g.style.cssText = pos + 'width:400px;height:250px'; p.appendChild(g); const c = g.getContext('2d'); c.setTransform(D, 0, 0, D, 0, 0); return c; };
  const RF = "font-family:'Readex Pro',sans-serif;", SER = "font-family:'Accent Serif',Georgia,serif;font-style:italic;";
  const NIGHT = 'radial-gradient(90% 90% at 50% 45%,#141a3a 0%,#080b1c 60%,#04050d 100%)', LIME = '#b6f23a', LIMED = '#7cc21b';
  const BARS = ['#56f0a8', '#6aa8ff', '#ff6fae'];
  const logoBars = (p, h = 36, glow = true) => el(p, `display:flex;gap:${h * 0.12}px;align-items:flex-end`, BARS.map((c, i) => `<i style="display:block;width:${h * 0.26}px;height:${h * (i === 1 ? 1 : 0.82)}px;border-radius:${h * 0.08}px;background:linear-gradient(180deg,#fff 0%,${c} 35%,${c});box-shadow:${glow ? `0 0 ${h * 0.4}px ${c}` : 'none'}"></i>`).join(''));

  // 133 Information overload: pages multiply (2 → 8 → 32 → 512 → 12,480, a counter keeps score) and fill a 3D cloud around
  //     the camera, serif labels flash (Books. PDFs. Links.), then everything implodes into one glowing point
  FX.info_overload = (st) => {
    st.style.background = NIGHT; const c = canvas(st), N = 260;
    const cnt = el(st, `${pos}left:16px;top:226px;${mono}font-size:9px;color:rgba(200,210,255,.7)`), lab = el(st, `${pos}width:400px;top:40px;text-align:center;${SER}font-size:28px;color:#fff;text-shadow:0 2px 20px rgba(0,0,0,.8)`);
    const head = el(st, `${pos}width:400px;top:98px;text-align:center;${SER}font-size:22px;line-height:1.25;color:#eef`, 'There is too much<br>to understand.');
    return { seek(u) {
      c.clearRect(0, 0, 400, 250); const vis = Math.floor(Math.pow(2, 1 + clamp((u - 0.2) / 1.6) * 7.1)), imp = smooth((u - 2.6) / 0.7), z0 = u * 0.25;
      const pts = []; for (let i = 0; i < Math.min(N, vis); i++) { const a = hash(i, 1) * TAU, b = (hash(i, 2) - 0.5) * 2.4, r = 60 + hash(i, 3) * 160, z = ((hash(i, 4) + z0) % 1); pts.push({ i, x: Math.cos(a) * r * (1 - imp), y: Math.sin(b) * r * 0.55 * (1 - imp), z, rot: (hash(i, 5) - 0.5) * 1.2 + u * (hash(i, 6) - 0.5) }); }
      pts.sort((a, b) => a.z - b.z).forEach(({ i, x, y, z, rot }) => { const s = 0.35 + 1.4 * z, X = 200 + x * (0.6 + z), Y = 125 + y * (0.6 + z), w = 22 * s, h = 29 * s; c.save(); c.translate(X, Y); c.rotate(rot); c.globalAlpha = (0.25 + 0.75 * z) * (1 - imp * 0.6);
        const g = c.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, i % 5 ? '#f6f2e8' : '#fff6cf'); g.addColorStop(1, '#cfc9bb'); c.fillStyle = g; c.fillRect(-w / 2, -h / 2, w, h); c.fillStyle = 'rgba(40,40,60,.35)'; for (let l = 0; l < 5; l++) c.fillRect(-w / 2 + w * 0.12, -h / 2 + h * (0.2 + l * 0.13), w * (l % 2 ? 0.6 : 0.76), Math.max(0.4, h * 0.03)); c.restore(); });
      c.globalAlpha = 1; if (imp > 0) { const g = c.createRadialGradient(200, 125, 0, 200, 125, 60 * (1 - imp * 0.7)); g.addColorStop(0, `rgba(255,255,255,${imp})`); g.addColorStop(0.2, `rgba(180,200,255,${0.8 * imp})`); g.addColorStop(1, 'rgba(120,140,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 400, 250); }
      cnt.textContent = `${Math.min(12480, Math.round(vis < 512 ? vis : lerp(512, 12480, clamp((u - 1.8) / 0.8)))).toLocaleString('en-US')} pages`; O(cnt, back(u) * (1 - imp));
      const L = ['Books.', 'PDFs.', 'Links.', 'Notes.'], li = Math.floor((u - 0.4) / 0.35); lab.textContent = li >= 0 && li < 4 ? L[li] : ''; O(lab, li >= 0 && li < 4 ? 1 : 0);
      const hp = presence(u, 1.9, 2.9, { rise: 10, blur: 10 }); O(head, hp.o, hp.blur); T(head, 0, hp.y);
    } };
  };

  // 134 Galaxy logo: the point bursts into a spiral galaxy of text-line particles orbiting (differential rotation, depth
  //     tilt), and the brand mark forms at the core with a bloom; the name fades up beneath it
  FX.galaxy_logo = (st) => {
    st.style.background = NIGHT; const c = canvas(st), N = 900;
    const core = el(st, `${pos}left:176px;top:98px;width:48px;height:44px;display:flex;justify-content:center`); logoBars(core, 40); const name = el(st, `${pos}width:400px;top:150px;text-align:center;${RF}font-weight:600;font-size:16px;color:#fff;letter-spacing:-.3px`, 'Distil');
    return { seek(u) {
      c.clearRect(0, 0, 400, 250); const burst = S(u, 0.2, { response: 0.9, damping: 0.85 }) * back(u);
      for (let i = 0; i < N; i++) { const arm = i % 3, r0 = Math.pow(hash(i, 1), 0.7) * 190, a0 = arm * TAU / 3 + r0 * 0.035 + (hash(i, 2) - 0.5) * 0.6, r = r0 * burst, a = a0 + u * (0.9 - r0 / 320), x = Math.cos(a) * r, y = Math.sin(a) * r * 0.36, bright = 1 - r0 / 220;
        c.fillStyle = `rgba(${170 + 80 * bright | 0},${190 + 50 * bright | 0},255,${(0.25 + 0.6 * bright) * burst})`; c.fillRect(200 + x, 125 + y, 1.2 + 3.5 * hash(i, 3) * (1 - r0 / 260), 0.7); }
      const bl = smooth((u - 0.6) / 0.6) * back(u), g = c.createRadialGradient(200, 122, 0, 200, 122, 80); g.addColorStop(0, `rgba(255,255,255,${0.55 * bl})`); g.addColorStop(0.3, `rgba(150,170,255,${0.35 * bl})`); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 400, 250);
      const k = S(u, 0.9, { response: 0.45, damping: 0.6 }) * back(u); core.style.transform = `scale(${(0.3 + 0.7 * k).toFixed(3)})`; O(core, clamp(k * 2)); const np = presence(u, 1.4, 5.0, { rise: 8, blur: 8 }); O(name, np.o, np.blur); T(name, 0, np.y);
    } };
  };

  // 135 Knowledge graph: inputs, a hub and outputs appear as glowing nodes; curved edges draw from left to right with
  //     travelling light; a serif caption names what matters ("a few key concepts")
  FX.knowledge_graph = (st) => {
    st.style.background = NIGHT; const s = svgEl(st), defs = sv(s, 'defs'); const gg = sv(defs, 'linearGradient', { id: 'kgE' }); sv(gg, 'stop', { offset: 0, 'stop-color': '#6aa8ff' }); sv(gg, 'stop', { offset: 1, 'stop-color': '#56f0a8' });
    const NODES = [['Sunlight', 60, 60], ['Water', 60, 110], ['CO₂', 60, 160], ['Chlorophyll', 200, 110], ['Glucose', 335, 80], ['Oxygen', 335, 140]], E = [[0, 3], [1, 3], [2, 3], [3, 4], [3, 5]];
    const edges = E.map(([a, b]) => { const [, x1, y1] = NODES[a], [, x2, y2] = NODES[b], mx = (x1 + x2) / 2; return sv(s, 'path', { d: `M${x1 + 32},${y1} C${mx},${y1} ${mx},${y2} ${x2 - 34},${y2}`, fill: 'none', stroke: 'url(#kgE)', 'stroke-width': 1.3, pathLength: 1, 'stroke-dasharray': '1 1', opacity: .85 }); });
    const pulses = E.map(() => sv(s, 'circle', { r: 2.2, fill: '#fff', style: 'filter:drop-shadow(0 0 4px #9fc2ff) drop-shadow(0 0 8px #56f0a8)' }));
    const nodes = NODES.map(([n, x, y], i) => el(st, `${pos}left:${x - (i === 3 ? 38 : 32)}px;top:${y - 10}px;height:20px;padding:0 9px;border-radius:10px;display:flex;align-items:center;gap:5px;background:rgba(20,26,60,.85);border:1px solid rgba(140,170,255,${i === 3 ? .7 : .35});box-shadow:0 0 ${i === 3 ? 16 : 8}px rgba(100,140,255,${i === 3 ? .5 : .2});${RF}font-size:8px;color:#dfe6ff;white-space:nowrap`, `<i style="width:5px;height:5px;border-radius:50%;background:${['#ffd36b', '#6aa8ff', '#b0b8d0', '#56f0a8', '#ff6fae', '#6af0ff'][i]};display:block"></i>${n}`));
    const title = el(st, `${pos}width:400px;top:18px;text-align:center;${SER}font-size:16px;color:#fff`, 'Photosynthesis'), cap = el(st, `${pos}width:400px;top:210px;text-align:center;${RF}font-size:8px;color:rgba(200,210,255,.7)`, '— a few key concepts —');
    return { seek(u) {
      nodes.forEach((n, i) => { const p = presence(u, 0.2 + (NODES[i][1] - 60) / 400 + i * 0.05, 5.0, { rise: 8, scale: 0.85 }); O(n, p.o, p.blur); n.style.transform = `translateY(${p.y}px) scale(${p.s})`; });
      edges.forEach((e, i) => { e.style.strokeDashoffset = (1 - smooth((u - 0.8 - (i < 3 ? 0 : 0.5) - i * 0.06) / 0.5) * back(u)).toFixed(3); const L = e.getTotalLength(), k = ((u - 1.4 - i * 0.18) / 1.1) % 1, p = e.getPointAtLength(L * Math.max(0, k)); pulses[i].setAttribute('cx', p.x); pulses[i].setAttribute('cy', p.y); pulses[i].setAttribute('opacity', u > 1.4 + i * 0.18 && back(u) > 0.5 ? Math.sin(Math.PI * k) : 0); });
      const tp = presence(u, 0.1, 5.0, { rise: 8 }); O(title, tp.o, tp.blur); O(cap, smooth((u - 1.6) / 0.3) * back(u));
    } };
  };

  // 136 Distil pipeline: sources stack on the left and feed the glowing core; the output card on the right swaps
  //     (explanation → diagram → animation → video) while its label rolls. One input, many forms of understanding
  FX.distill_pipeline = (st) => {
    st.style.background = NIGHT; const s = svgEl(st);
    const srcs = [0, 1, 2].map(i => el(st, `${pos}left:${36 + i * 6}px;top:${86 + i * 12}px;width:52px;height:66px;border-radius:4px;background:linear-gradient(180deg,#f6f2e8,#d8d2c4);box-shadow:0 8px 18px rgba(0,0,0,.4)`, `<div style="margin:7px 6px 4px;height:5px;width:26px;background:${['#2e8b57', '#3b6fd8', '#c0506f'][i]};border-radius:1px"></div>` + [34, 28, 36, 24].map(w => `<div style="margin:3px 6px;height:2px;width:${w}px;background:#9a948a"></div>`).join('')));
    const core = el(st, `${pos}left:176px;top:102px;width:48px;height:44px;display:flex;justify-content:center`); logoBars(core, 40); const halo = el(st, `${pos}left:140px;top:64px;width:120px;height:120px;border-radius:50%;background:radial-gradient(closest-side,rgba(120,150,255,.35),rgba(0,0,0,0))`);
    const w1 = sv(s, 'path', { d: 'M100,125 C130,125 150,122 172,122', fill: 'none', stroke: 'rgba(160,190,255,.6)', 'stroke-width': 1.2, 'stroke-dasharray': '2 3' }), w2 = sv(s, 'path', { d: 'M228,122 C250,122 262,125 282,125', fill: 'none', stroke: 'rgba(160,190,255,.6)', 'stroke-width': 1.2, 'stroke-dasharray': '2 3' });
    const OUT = [['explanations.', '<div style="font:600 7px Readex Pro;color:#222">Why leaves are green</div>' + [60, 70, 52, 66].map(w => `<div style="margin-top:4px;height:3px;width:${w}px;background:#c9c4ba;border-radius:1px"></div>`).join('')], ['diagrams.', '<div style="display:flex;gap:6px;align-items:center;margin-top:10px">' + ['#ffd36b', '#56f0a8', '#6aa8ff'].map(c => `<i style="display:block;width:18px;height:18px;border-radius:5px;background:${c}"></i><i style="display:block;width:8px;height:1.5px;background:#999"></i>`).join('') + '</div>'], ['animations.', '<div style="position:relative;height:40px"><i style="position:absolute;left:30px;top:6px;width:26px;height:26px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff3b0,#ffc83d);box-shadow:0 0 12px #ffc83d;display:block"></i></div>'], ['videos.', '<div style="height:40px;border-radius:4px;background:linear-gradient(135deg,#1c2a55,#3b5bd8);display:flex;align-items:center;justify-content:center;color:#fff;font:700 12px Readex Pro">▶</div>']];
    const card = el(st, `${pos}left:282px;top:92px;width:92px;height:66px;border-radius:6px;background:#fbfaf6;box-shadow:0 10px 24px rgba(0,0,0,.45);padding:7px;box-sizing:border-box;overflow:hidden`);
    const lab = el(st, `${pos}left:280px;top:60px;width:110px;height:22px;overflow:hidden`); const labs = OUT.map(([t]) => el(lab, `${pos}${SER}font-size:15px;color:#fff;white-space:nowrap`, t)); el(st, `${pos}left:282px;top:48px;${RF}font-size:7px;color:rgba(200,210,255,.7)`, 'Get back');
    return { seek(u) {
      srcs.forEach((e, i) => { const p = presence(u, 0.1 + i * 0.08, 5.0, { rise: 16 }); O(e, p.o, p.blur); e.style.transform = `translateY(${p.y}px) rotate(${(i - 1) * 4}deg)`; });
      const ck = S(u, 0.5, { response: 0.4, damping: 0.6 }) * back(u); core.style.transform = `scale(${(0.4 + 0.6 * ck + 0.04 * Math.sin(u * 6)).toFixed(3)})`; O(core, ck); O(halo, ck * (0.6 + 0.4 * Math.sin(u * 3)));
      [w1, w2].forEach(w => { w.style.strokeDashoffset = (-u * 20).toFixed(1); w.setAttribute('opacity', ck); });
      const idx = Math.min(3, Math.max(0, Math.floor((u - 0.9) / 0.8))), html = OUT[idx][1]; if (card._h !== html) { card.innerHTML = html; card._h = html; } const sw = S(u, 0.9 + idx * 0.8, { response: 0.35, damping: 0.7 }); card.style.transform = `translateY(${((1 - sw) * 10).toFixed(1)}px) scale(${(0.94 + 0.06 * sw).toFixed(3)})`; O(card, u > 0.8 ? 1 : 0);
      labs.forEach((l, j) => { const k = j === 0 ? 1 : S(u, 0.9 + j * 0.8, 'snappy'), kn = j < 3 ? S(u, 0.9 + (j + 1) * 0.8, 'snappy') : 0; T(l, 0, (1 - k) * 22 - kn * 22); O(l, (j === 0 ? smooth((u - 0.8) / 0.2) : k) * (1 - kn) * back(u)); });
    } };
  };

  // 137 Text wall → distil: a dense wall of body text scrolls; the key words ignite in colour and lift off the page as
  //     glowing labels while the rest dims into darkness. Distillation, literally
  FX.text_wall = (st) => {
    st.style.background = '#06070f'; const WALL = 'Plants use the energy of sunlight to turn water and carbon dioxide into glucose, releasing oxygen as a by-product. Inside the leaf, chlorophyll captures light, and the reaction happens in the chloroplasts across many steps that textbooks describe in long chapters. ';
    const wall = el(st, `${pos}left:10px;top:-30px;width:380px;${RF}font-size:7.6px;line-height:12px;color:rgba(210,215,235,.55);text-align:justify`, (WALL.repeat(9)).replace(/(sunlight|water|carbon dioxide|glucose|oxygen|chlorophyll)/g, '<span class="k">$1</span>'));
    const K = { sunlight: '#ffd36b', water: '#6aa8ff', 'carbon dioxide': '#b0b8d0', glucose: '#ff6fae', oxygen: '#6af0ff', chlorophyll: '#56f0a8' }, keys = [...wall.querySelectorAll('.k')].filter((_, i) => i % 5 === 2).slice(0, 6);
    const lifts = keys.map((k, i) => { const t = k.textContent; return el(st, `${pos}${RF}font-weight:600;font-size:${11 + (i % 3) * 3}px;color:${K[t]};text-shadow:0 0 12px ${K[t]};white-space:nowrap`, t); });
    const TGT = [[60, 70], [270, 60], [120, 150], [300, 140], [190, 100], [40, 200]];
    return { seek(u) {
      T(wall, 0, -u * 14); const dim = smooth((u - 1.4) / 0.8); wall.style.color = `rgba(210,215,235,${(0.55 - 0.47 * dim).toFixed(3)})`;
      wall.querySelectorAll('.k').forEach(k => { const on = u > 0.7; k.style.color = on ? K[k.textContent] : ''; k.style.textShadow = on ? `0 0 6px ${K[k.textContent]}` : ''; });
      const br = wall.getBoundingClientRect(), sr = st.getBoundingClientRect(), sc = sr.width / 400 || 1;
      lifts.forEach((e, i) => { const r = keys[i].getBoundingClientRect(), x0 = (r.left - sr.left) / sc, y0 = (r.top - sr.top) / sc, k = S(u, 1.3 + i * 0.1, { response: 0.7, damping: 0.8 }) * back(u), [tx, ty] = TGT[i];
        T(e, lerp(x0, tx, k), lerp(y0, ty + 5 * Math.sin(u * 2 + i), k), 1 + 0.25 * k); O(e, u > 1.3 + i * 0.1 ? 1 : 0); keys[i].style.visibility = u > 1.3 + i * 0.1 && back(u) > 0.5 ? 'hidden' : ''; });
    } };
  };

  // 138 Boxed words: a closing line builds word by word, each word dropped into its own tilted, hand-drawn colour box;
  //     the boxes jostle into a stack, then settle. Playful emphasis with a handmade edge
  FX.boxed_words = (st) => {
    st.style.background = '#f7f7fb'; const W = [['Keep', '#9df2b9', '#1f9d55', -6], ['the', '#a9c8ff', '#2f6bd8', 4], ['information.', '#ffb3d1', '#d83b7b', -3]];
    const boxes = W.map(([w, bg, bd, r], i) => { const b = el(st, `${pos}padding:4px 14px 6px;border-radius:9px;background:${bg};border:3px solid ${bd};box-shadow:3px 4px 0 ${bd}55;${RF}font-weight:700;font-size:${i === 2 ? 22 : 28}px;line-height:1.1;color:#111;white-space:nowrap;transform-origin:50% 100%`, w); return { b, r }; });
    const s = svgEl(st), sq = sv(s, 'path', { d: 'M140 214 q 10 -6 20 0 t 20 0 t 20 0 t 20 0 t 20 0 t 20 0', fill: 'none', stroke: '#d83b7b', 'stroke-width': 2.4, 'stroke-linecap': 'round', pathLength: 1, 'stroke-dasharray': '1 1' });
    const X = [120, 150, 140], Y = [40, 92, 146];
    return { seek(u) {
      boxes.forEach(({ b, r }, i) => { const k = S(u, 0.3 + i * 0.35, { response: 0.4, damping: 0.55 }) * back(u), wob = Math.exp(-Math.max(0, u - 0.3 - i * 0.35) * 3) * Math.sin((u - 0.3 - i * 0.35) * 14) * 6; T(b, X[i], Y[i] - (1 - k) * 80, 0.6 + 0.4 * k, r + wob); O(b, clamp(k * 2)); });
      sq.style.strokeDashoffset = (1 - smooth((u - 1.6) / 0.5) * back(u)).toFixed(3);
    } };
  };

  // 139 Brush reveal: a thick lime paint stroke (organic, bristled edge) sweeps across the frame and the next screen is
  //     revealed inside it, then the stroke widens to full frame. A brand-coloured, handmade wipe
  FX.brush_reveal = (st) => {
    st.style.background = '#f4f7ee'; const A = el(st, `${pos}width:400px;height:250px`, `<div style="position:absolute;left:0;top:96px;width:400px;text-align:center;${RF}font-weight:700;font-size:26px;letter-spacing:-.6px;color:#15210a">Every money move,<br><span style="color:${LIMED}">in view.</span></div>`);
    const B = el(st, `${pos}width:400px;height:250px;background:linear-gradient(180deg,#fbfcf8,#eef3e6)`, `<div style="position:absolute;left:40px;top:34px;width:320px;height:180px;border-radius:12px;background:#fff;box-shadow:0 14px 34px rgba(40,60,10,.16);padding:14px;box-sizing:border-box"><div style="font:600 11px Readex Pro;color:#15210a">Good morning, Ethan</div><div style="display:flex;gap:10px;margin-top:12px">${[['Pending', '128'], ['Avg. time', '14s'], ['Flagged', '3']].map(([a, b]) => `<div style="flex:1;border-radius:8px;background:#f5f8ef;padding:8px"><div style="font:500 7px Readex Pro;color:#667">${a}</div><div style="font:700 18px Readex Pro;color:#15210a">${b}</div></div>`).join('')}</div>${[0, 1, 2].map(i => `<div style="display:flex;gap:8px;align-items:center;margin-top:9px"><i style="width:14px;height:14px;border-radius:50%;background:${['#b6f23a', '#ffd36b', '#9ad7ff'][i]};display:block"></i><div style="height:4px;flex:1;border-radius:2px;background:#eef1e8"></div><div style="font:600 8px Readex Pro;color:#15210a">$${[12500, 4200, 860][i].toLocaleString('en-US')}</div></div>`).join('')}</div>`);
    const s = svgEl(st), d = sv(s, 'defs'), cp = sv(d, 'clipPath', { id: 'brC' }), cpP = sv(cp, 'path', {}); B.style.clipPath = 'url(#brC)';
    const paint = sv(s, 'path', { fill: LIME, opacity: 1 }); const f = sv(d, 'filter', { id: 'brF' }); sv(f, 'feTurbulence', { type: 'fractalNoise', baseFrequency: 0.9, numOctaves: 1, seed: 4, result: 'n' }); sv(f, 'feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale: 6 }); paint.setAttribute('filter', 'url(#brF)');
    const stroke = (x, w, h) => { const n = 24, xs = i => -40 + i * (x + 40) / n, wv = i => Math.sin(i * 0.9) * 6; let d = `M${xs(0).toFixed(1)},${(125 - h / 2).toFixed(1)}`;
      for (let i = 1; i <= n; i++) d += ` L${xs(i).toFixed(1)},${(125 - h / 2 + wv(i) + (hash(i, 1) - 0.5) * 5).toFixed(1)}`;
      d += ` Q${(x + w).toFixed(1)},125 ${xs(n).toFixed(1)},${(125 + h / 2 + wv(n)).toFixed(1)}`;   // rounded bristle tip
      for (let i = n - 1; i >= 0; i--) d += ` L${xs(i).toFixed(1)},${(125 + h / 2 + wv(i) + (hash(i, 2) - 0.5) * 5).toFixed(1)}`; return d + ' Z'; };
    return { seek(u) {
      const sw = smooth((u - 0.6) / 0.6), grow = smooth((u - 1.3) / 0.5), x = lerp(-40, 440, sw), h = lerp(90, 320, grow);
      paint.setAttribute('d', stroke(x, 36, h)); cpP.setAttribute('d', stroke(x - 26, 20, h - 26 * (1 - grow)));
      paint.setAttribute('opacity', (u > 0.6 ? 1 - smooth((u - 1.6) / 0.3) : 0) * back(u)); O(B, u > 0.6 ? 1 : 0); if (back(u) < 1) O(B, back(u) > 0.5 ? 1 : 0);
      A.style.transform = `translateX(${(-30 * sw).toFixed(1)}px)`; O(A, 1 - smooth((u - 1.2) / 0.3) * back(u));
    } };
  };

  // 140 PIN approve: a phone asks for a PIN; keys are pressed (key flash), the dots fill one by one, then the screen
  //     turns into a big green check inside a ring with a pulse. Secure approval, felt
  FX.pin_approve = (st) => {
    st.style.background = 'radial-gradient(90% 90% at 50% 40%,#e9f7cf,#cfe99a)'; const ph = el(st, `${pos}left:148px;top:14px;width:104px;height:222px;border-radius:20px;background:#fff;border:5px solid #1a1f14;box-shadow:0 18px 40px rgba(40,60,10,.35);overflow:hidden;box-sizing:border-box`);
    el(ph, `${pos}left:30px;top:6px;width:34px;height:8px;border-radius:5px;background:#1a1f14`); el(ph, `${pos}width:94px;top:26px;text-align:center;${RF}font-weight:600;font-size:8px;color:#333`, 'Enter your PIN');
    const dots = [0, 1, 2, 3].map(i => el(ph, `${pos}left:${22 + i * 14}px;top:44px;width:8px;height:8px;border-radius:50%;border:1.5px solid #1a1f14;box-sizing:border-box`));
    const keys = [1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map((k, i) => el(ph, `${pos}left:${8 + (i % 3) * 27}px;top:${66 + Math.floor(i / 3) * 34}px;width:24px;height:24px;border-radius:50%;display:flex;align-items:center;justify-content:center;${RF}font-weight:600;font-size:11px;color:#1a1f14;background:${k === '' ? 'transparent' : '#f1f4ec'}`, String(k)));
    const done = el(ph, `${pos}width:94px;height:212px;background:linear-gradient(180deg,#f6ffe6,#e6f8c4);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px`, `<div class="ring" style="width:52px;height:52px;border-radius:50%;background:${LIME};display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 0 rgba(182,242,58,.6)"><svg width="26" height="26" viewBox="0 0 24 24"><path class="ck" d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#15210a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" pathLength="1" stroke-dasharray="1 1"/></svg></div><div style="font:700 10px Readex Pro;color:#15210a">Approved</div>`);
    const PIN = [4, 7, 1, 9], TT = [0.5, 0.8, 1.1, 1.4], cur = cursor(st);
    return { seek(u) {
      const n = TT.filter(t => u >= t).length; dots.forEach((d, i) => d.style.background = i < n ? '#1a1f14' : 'transparent');
      keys.forEach(k => { const ki = TT.findIndex((t, j) => String(PIN[j]) === k.textContent && u >= t && u < t + 0.15); k.style.background = ki >= 0 ? LIME : (k.textContent === '' ? 'transparent' : '#f1f4ec'); k.style.transform = `scale(${ki >= 0 ? 0.9 : 1})`; });
      const dk = smooth((u - 1.7) / 0.25) * back(u); O(done, dk); const ck = done.querySelector('.ck'); ck.style.strokeDashoffset = (1 - smooth((u - 1.85) / 0.3)).toFixed(3); const pr = clamp((u - 2.0) / 0.8); done.querySelector('.ring').style.boxShadow = `0 0 0 ${(18 * pr).toFixed(1)}px rgba(182,242,58,${(0.6 * (1 - pr)).toFixed(2)})`;
      const ti = Math.min(3, Math.max(0, TT.filter(t => u >= t - 0.25).length - 1)), key = keys.find(k => k.textContent === String(PIN[ti])), kx = 148 + parseFloat(key.style.left) + 18, ky = 14 + parseFloat(key.style.top) + 16; cur(kx, ky, TT.some(t => u >= t && u < t + 0.12));
    } };
  };

  // 141 Pill floor: a dark stage whose floor is a field of rounded pill tiles in steep perspective; a spotlight sweeps,
  //     and glowing lime pill-words rise out of the floor to float: the claim on a physical, lit set
  FX.pill_floor = (st) => {
    st.style.background = '#0d120a'; const floor = el(st, `${pos}left:-120px;top:70px;width:640px;height:320px;transform:perspective(420px) rotateX(58deg);transform-origin:50% 0%`);
    for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) el(floor, `${pos}left:${c * 72 + (r % 2) * 36}px;top:${r * 36}px;width:62px;height:26px;border-radius:13px;background:linear-gradient(180deg,#3a4a1c,#1e2810);box-shadow:inset 0 1px 0 rgba(200,255,120,.2)`);
    const spot = el(st, `${pos}width:400px;height:250px;pointer-events:none;mix-blend-mode:screen`);
    const W = [['No more', 120, 100], ['solo', 222, 100], ['sign-offs.', 168, 132]];
    const pills = W.map(([t, x, y]) => el(st, `${pos}left:${x}px;top:${y}px;padding:5px 14px;border-radius:14px;background:linear-gradient(180deg,#d6ff7a,${LIME} 50%,${LIMED});box-shadow:0 0 22px rgba(182,242,58,.55),0 10px 20px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.6);${RF}font-weight:700;font-size:14px;color:#15210a;white-space:nowrap`, t));
    return { seek(u) {
      floor.style.backgroundPosition = ''; [...floor.children].forEach((c, i) => c.style.transform = `translateY(${(-(u * 18) % 36).toFixed(1)}px)`);
      const sx = 200 + 120 * Math.sin(u * 0.9); spot.style.background = `radial-gradient(160px 120px at ${sx.toFixed(0)}px 150px,rgba(200,255,120,.22),rgba(0,0,0,0) 70%),radial-gradient(120% 100% at 50% 0%,rgba(0,0,0,0) 40%,rgba(0,0,0,.6))`;
      pills.forEach((p, i) => { const k = S(u, 0.5 + i * 0.3, { response: 0.45, damping: 0.6 }) * back(u); p.style.transform = `translateY(${((1 - k) * 60 + 4 * Math.sin(u * 2 + i)).toFixed(1)}px) scale(${(0.7 + 0.3 * k).toFixed(3)})`; O(p, clamp(k * 2)); });
    } };
  };

  // 142 Queue clear: a list of approval rows gets checked off in a rapid cascade (check pops, row slides out, the counter
  //     falls to 0), then an "All caught up" state with a ring and confetti
  FX.queue_clear = (st) => {
    st.style.background = 'linear-gradient(180deg,#f7faf0,#eaf2da)'; const card = el(st, `${pos}left:70px;top:22px;width:260px;height:206px;border-radius:14px;background:#fff;box-shadow:0 16px 36px rgba(40,60,10,.18);overflow:hidden`);
    const head = el(card, `${pos}left:14px;top:12px;${RF}font-weight:700;font-size:12px;color:#15210a`, 'Approvals'), cnt = el(card, `${pos}left:84px;top:12px;padding:1px 7px;border-radius:8px;background:${LIME};${RF}font-weight:700;font-size:9px;color:#15210a`);
    const ROW = [['Payroll — March', '$42,300'], ['Vendor: Northwind', '$8,120'], ['Refund #2291', '$640'], ['New card limit', '$5,000'], ['Contractor invoice', '$2,750'], ['Travel — Lisbon', '$1,380']];
    const rows = ROW.map(([a, b], i) => el(card, `${pos}left:10px;top:${36 + i * 27}px;width:240px;height:23px;border-radius:7px;background:#f6f8f1;display:flex;align-items:center;gap:8px;padding:0 8px;box-sizing:border-box;${RF}font-size:8.5px;color:#26301a`, `<span class="ck" style="width:13px;height:13px;border-radius:50%;border:1.5px solid #9fb38a;display:flex;align-items:center;justify-content:center;font-size:8px;color:#15210a;flex:none"></span><span style="flex:1">${a}</span><b>${b}</b>`));
    const done = el(card, `${pos}width:260px;height:206px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px`, `<div style="width:54px;height:54px;border-radius:50%;background:${LIME};display:flex;align-items:center;justify-content:center;font:700 26px Readex Pro;color:#15210a;box-shadow:0 0 0 8px rgba(182,242,58,.25)">✓</div><div style="font:700 14px Readex Pro;color:#15210a">All caught up</div>`);
    const conf = Array.from({ length: 24 }, (_, i) => el(st, `${pos}width:${4 + hash(i, 1) * 4}px;height:${3 + hash(i, 2) * 5}px;border-radius:1px;background:${[LIME, '#15210a', '#ffd36b', '#9ad7ff'][i % 4]}`));
    return { seek(u) {
      let left = ROW.length; rows.forEach((r, i) => { const t0 = 0.5 + i * 0.22, k = S(u, t0, { response: 0.3, damping: 0.6 }), out = S(u, t0 + 0.2, { response: 0.35, damping: 0.9 }) * back(u); const c = r.querySelector('.ck'); c.textContent = u > t0 ? '✓' : ''; c.style.background = u > t0 ? LIME : ''; c.style.borderColor = u > t0 ? LIME : '#9fb38a'; c.style.transform = `scale(${(1 + 0.4 * k * Math.exp(-(u - t0) * 8) * (u > t0 ? 1 : 0)).toFixed(3)})`;
        T(r, out * 280, 0); O(r, 1 - out); if (u > t0 + 0.2) left--; });
      cnt.textContent = Math.max(0, left); const dk = presence(u, 0.5 + ROW.length * 0.22 + 0.3, 5.0, { rise: 10, scale: 0.8 }); O(done, dk.o, dk.blur); done.style.transform = `scale(${dk.s})`;
      const ct = u - (0.5 + ROW.length * 0.22 + 0.3); conf.forEach((c, i) => { if (ct < 0 || ct > 1.6) { O(c, 0); return; } const a = -Math.PI / 2 + (hash(i, 3) - 0.5) * 2.4, v = 90 + hash(i, 4) * 110; T(c, 200 + Math.cos(a) * v * ct, 88 + Math.sin(a) * v * ct * 0.8 + 90 * ct * ct, 1, ct * 600 * (hash(i, 5) - 0.5)); O(c, (1 - smooth((ct - 1.1) / 0.5)) * back(u)); });
    } };
  };

  // 143 Circled word: a headline builds with a bounce; a hand-drawn loop (boiling line) circles the key word, which
  //     turns lime and the following line lands with a tick. Editorial emphasis, handmade
  FX.circled_word = (st) => {
    st.style.background = '#f5f7f1'; const l1 = el(st, `${pos}width:400px;top:82px;text-align:center;${RF}font-weight:700;font-size:28px;letter-spacing:-.8px;color:#15210a`, ['Every', '<span class="key">risky</span>', 'move,'].map(w => `<span class="w" style="display:inline-block">${w}</span>`).join(' '));
    const l2 = el(st, `${pos}width:400px;top:124px;text-align:center;${RF}font-weight:700;font-size:28px;letter-spacing:-.8px;color:${LIMED}`, 'signed twice.'); const s = svgEl(st);
    const D0 = 'M232 96 C 236 80, 196 76, 170 80 C 146 84, 138 98, 150 110 C 166 124, 226 122, 238 104 C 244 94, 232 84, 214 83';
    s.style.transform = 'translate(10px,0)'; const loop = sv(s, 'path', { d: D0, fill: 'none', stroke: LIMED, 'stroke-width': 3, 'stroke-linecap': 'round', pathLength: 1, 'stroke-dasharray': '1 1' }); const key = l1.querySelector('.key');
    return { seek(u) {
      l1.querySelectorAll('.w').forEach((w, i) => { const k = S(u, 0.2 + i * 0.14, { response: 0.35, damping: 0.55 }) * back(u); w.style.transform = `translateY(${((1 - k) * 30).toFixed(1)}px) rotate(${((1 - k) * (i - 1) * 12).toFixed(1)}deg)`; w.style.opacity = clamp(k * 2); });
      const lk = smooth((u - 0.9) / 0.45) * back(u); loop.style.strokeDashoffset = (1 - lk).toFixed(3); const fk = Math.floor(u * 12); let j = 0; loop.setAttribute('d', D0.replace(/-?\d+(\.\d+)?/g, n => (+n + (hash(j++, fk) - 0.5) * 1.4).toFixed(1)));
      key.style.color = u > 1.3 ? LIMED : ''; const p2 = presence(u, 1.5, 5.0, { rise: 16, blur: 8 }); O(l2, p2.o, p2.blur); T(l2, 0, p2.y);
    } };
  };

  // 144 Blob helper: a squishy glossy lime blob carries a UI card on its head into frame, squats (anticipation), jumps
  //     and snaps the card into its dashed slot (spring + shadow), lands with a squash and dust, blinks, and hops away.
  //     A mascot that does the work, with the card always resting ON it (never overlapping)
  FX.blob_helper = (st) => {
    st.style.background = 'radial-gradient(90% 90% at 50% 30%,#fbfdf6,#e7eed9)'; const GY = 224, SX = 120, SY = 30;
    el(st, `${pos}top:${GY}px;width:400px;height:26px;background:linear-gradient(180deg,rgba(60,80,20,.08),rgba(60,80,20,0))`);
    const slot = el(st, `${pos}left:${SX}px;top:${SY}px;width:160px;height:84px;border-radius:12px;border:2px dashed rgba(90,120,40,.45);box-sizing:border-box`);
    const shadow = el(st, `${pos}left:${SX}px;top:${SY + 92}px;width:160px;height:12px;border-radius:50%;background:radial-gradient(closest-side,rgba(40,60,10,.22),rgba(40,60,10,0))`);
    const card = el(st, `${pos}width:160px;height:84px;border-radius:12px;background:#fff;box-shadow:0 12px 30px rgba(40,60,10,.2);padding:12px;box-sizing:border-box`, `<div style="font:600 9px Readex Pro;color:#15210a">Request a change</div><div style="margin-top:8px;font:700 18px Readex Pro;color:#15210a">$12,500.00</div><div style="margin-top:8px;height:18px;border-radius:9px;background:${LIME};display:flex;align-items:center;justify-content:center;font:700 8px Readex Pro;color:#15210a">Submit request</div>`);
    const bsh = el(st, `${pos}width:50px;height:8px;border-radius:50%;background:radial-gradient(closest-side,rgba(40,60,10,.35),rgba(40,60,10,0))`);
    const blob = el(st, `${pos}width:54px;height:46px;transform-origin:50% 100%`, `<svg viewBox="0 0 54 46" width="54" height="46"><defs><radialGradient id="bhG" cx=".38" cy=".35" r=".75"><stop offset="0" stop-color="#eaffb0"/><stop offset=".5" stop-color="#b6f23a"/><stop offset="1" stop-color="#6aa914"/></radialGradient></defs><path d="M6 40 C 2 22, 12 4, 27 4 C 42 4, 52 22, 48 40 C 40 46, 14 46, 6 40 Z" fill="url(#bhG)"/><ellipse cx="18" cy="14" rx="6" ry="4" fill="#fff" opacity=".7" transform="rotate(-20 18 14)"/><g class="eyes"><ellipse cx="21" cy="24" rx="2.6" ry="3.4" fill="#15210a"/><ellipse cx="33" cy="24" rx="2.6" ry="3.4" fill="#15210a"/><circle cx="22" cy="23" r=".9" fill="#fff"/><circle cx="34" cy="23" r=".9" fill="#fff"/></g><path class="mouth" d="M22 30 Q 27 35 32 30" fill="none" stroke="#15210a" stroke-width="1.6" stroke-linecap="round"/></svg>`);
    const dust = Array.from({ length: 8 }, () => el(st, `${pos}width:7px;height:7px;border-radius:50%;background:radial-gradient(closest-side,rgba(255,255,255,.95),rgba(220,230,200,0))`));
    return { seek(u) {
      const walk = smooth((u - 0.1) / 0.7), cx = lerp(-80, 200, walk);                          // blob centre x while walking in
      const squat = u > 0.85 && u < 1.05 ? Math.sin((u - 0.85) / 0.2 * Math.PI) : 0, jf = clamp((u - 1.05) / 0.55), air = jf > 0 && jf < 1;
      const jumpH = Math.sin(Math.PI * jf) * 70, landed = u > 1.6, lt = u - 1.6;
      const snap = S(u, 1.32, { response: 0.35, damping: 0.62 }) * back(u), carried = u < 1.32 || back(u) < 0.5;
      const exit = smooth((u - 2.4) / 0.8) * back(u), hop = landed && u < 2.4 ? Math.abs(Math.sin((u - 1.9) * 9)) * 10 * (u > 1.9 ? 1 : 0) : exit > 0 ? Math.abs(Math.sin(u * 10)) * 14 : 0;
      let sq = 1 + 0.04 * Math.sin(u * 14) * (1 - walk) * 0 + (walk < 1 ? 0.05 * Math.abs(Math.sin(u * 12)) : 0); if (squat) sq = 1 - 0.25 * squat; if (air) sq = 1 + 0.18 * Math.cos(Math.PI * jf); if (landed && lt < 0.22) sq = 1 - 0.3 * Math.sin(lt / 0.22 * Math.PI);
      const bx = cx + exit * 260, bottom = GY - (air ? jumpH : 0) - hop, bh = 46 * sq, top = bottom - bh;
      blob.style.transform = `translate(${(bx - 27).toFixed(1)}px,${(bottom - 46).toFixed(1)}px) scale(${(1 / Math.sqrt(sq)).toFixed(3)},${sq.toFixed(3)})`; O(blob, back(u));
      bsh.style.transform = `translate(${(bx - 25).toFixed(1)}px,${GY - 4}px) scale(${(1 - Math.min(0.6, (GY - bottom) / 100)).toFixed(3)})`; O(bsh, back(u));
      // the card rides on the blob's head until the snap, then springs into the slot
      const onHead = [bx - 80, top - 84 + 3], inSlot = [SX, SY]; const kx = carried ? 0 : snap, cxp = lerp(onHead[0], inSlot[0], kx), cyp = lerp(onHead[1], inSlot[1], kx);
      card.style.transform = `translate(${cxp.toFixed(1)}px,${cyp.toFixed(1)}px) rotate(${(carried ? 3 * Math.sin(u * 7) : (1 - snap) * -4).toFixed(2)}deg)`; O(card, back(u) > 0.5 || u < 1 ? 1 : 0);
      O(slot, (1 - snap) * back(u)); O(shadow, snap * back(u));
      dust.forEach((d, i) => { const q = clamp((u - 1.6) / 0.5); if (q <= 0 || q >= 1) { O(d, 0); return; } const dir = i % 2 ? 1 : -1; T(d, bx + dir * (8 + 30 * q * (0.6 + hash(i, 1))), GY - 4 - 10 * q * hash(i, 2), 0.6 + 1.6 * q); O(d, (1 - q) * 0.9); });
      blob.querySelector('.mouth').setAttribute('d', squat > 0.3 ? 'M23 32 L31 32' : 'M22 30 Q 27 35 32 30'); const ey = blob.querySelector('.eyes'); ey.style.transform = Math.abs(u - 2.05) < 0.05 ? 'scaleY(.15)' : ''; ey.style.transformOrigin = '27px 24px';
    } };
  };

  FX.LIST.push(
    ['info_overload', 'Information overload'], ['galaxy_logo', 'Galaxy logo'], ['knowledge_graph', 'Knowledge graph'], ['distill_pipeline', 'Distil pipeline'],
    ['text_wall', 'Text wall → distil'], ['boxed_words', 'Boxed words'], ['brush_reveal', 'Brush reveal'], ['pin_approve', 'PIN approve'],
    ['pill_floor', 'Pill floor'], ['queue_clear', 'Queue clear'], ['circled_word', 'Circled word'], ['blob_helper', 'Blob helper'],
  );
})();
