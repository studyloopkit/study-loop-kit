// motion-effects vol. 7: "field study 3, part 2". 12 more techniques from the same 5 pieces (field-study.md §3), this time
// from the four non-Arabic films: a UI that renders its own launch film, a Mac presentation-tool film and a halftone-mascot
// fintech film. Original implementations, original copy and invented brands (Loop, Kiln, Lumen, Tally).
(() => {
  const { clamp, lerp, hash } = window.M;
  const FX = window.FX, { S, back, P, chain, el, pos, T, O, cursor, smooth, mono } = FX._h;
  const presence = window.M.presence, TAU = Math.PI * 2, NS = 'http://www.w3.org/2000/svg';
  const sv = (p, tag, a = {}) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); p.appendChild(e); return e; };
  const svgEl = p => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('width', 400); s.setAttribute('height', 250); s.style.cssText = pos + 'overflow:visible'; p.appendChild(s); return s; };
  const canvas = p => { const g = document.createElement('canvas'); const D = window.FX_DPR || 2; g.width = 400 * D; g.height = 250 * D; g.style.cssText = pos + 'width:400px;height:250px'; p.appendChild(g); const c = g.getContext('2d'); c.setTransform(D, 0, 0, D, 0, 0); return c; };
  const RED = '#ef4a2b', CREAM = '#f5f2eb', INK = '#161616', FONT = "font-family:'Readex Pro',sans-serif;";
  const typeIn = (e, txt, u, t0, dur) => { e.textContent = txt.slice(0, Math.floor(clamp((u - t0) / dur) * txt.length)); };
  // halftone shading: dots on a grid, radius from a brightness function b(x, y) in 0..1 (1 = paper, 0 = full ink)
  const halftone = (c, x0, y0, w, h, step, b, col) => { c.fillStyle = col; for (let y = y0; y < y0 + h; y += step) for (let x = x0 + ((y / step) % 2) * step / 2; x < x0 + w; x += step) { const v = b(x, y); if (v < 0) continue; const r = (1 - v) * step * 0.62; if (r > 0.25) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); } } };

  // 97 Render status: the product makes the film inside its own UI. A prompt is typed and sent; the reply card steps
  //    through "Designing… → Adding sound… → Rendering…" with a progress line, then a preview pane slides in with the result
  FX.render_status = (st) => {
    st.style.background = CREAM;
    const chat = el(st, `${pos}width:230px;height:220px`);
    const msg = el(chat, `${pos}left:20px;top:22px;width:200px;padding:7px 10px;border-radius:8px;background:#e9e4da;${FONT}font-size:9px;color:#333;box-sizing:border-box`, 'Make a launch film for Loop');
    const rep = el(chat, `${pos}left:20px;top:58px;width:200px;height:48px;border-radius:9px;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.06);box-sizing:border-box;padding:9px 10px`);
    const who = el(rep, `${FONT}font-size:7px;color:#999`, '▦ Kiln'), stat = el(rep, `${FONT}font-size:10px;color:#222;margin-top:4px`); const bar = el(rep, `position:absolute;left:10px;right:10px;bottom:8px;height:2px;background:#eee;border-radius:1px;overflow:hidden`); const fill = el(bar, `${pos}height:2px;background:${RED}`);
    const box = el(chat, `${pos}left:20px;top:170px;width:200px;height:36px;border-radius:9px;background:#fff;border:1px solid #e4dfd6;box-sizing:border-box`); const inp = el(box, `${pos}left:10px;top:11px;${FONT}font-size:9px;color:#333`); const snd = el(box, `${pos}left:176px;top:9px;width:16px;height:16px;border-radius:5px;background:${RED}`);
    const pane = el(st, `${pos}left:236px;top:14px;width:150px;height:222px;border-radius:10px;background:#fff;box-shadow:0 8px 24px rgba(0,0,0,.08);overflow:hidden`);
    el(pane, `${pos}left:10px;top:8px;${FONT}font-size:7px;color:#999`, '▦ Your launch film'); const fr = el(pane, `${pos}left:10px;top:28px;width:130px;height:180px;border-radius:6px;background:${RED};display:flex;align-items:center;justify-content:center;${FONT}font-weight:700;font-size:18px;color:#fff`, 'Loop');
    const cur = cursor(st), PR = 'Make a launch film for Loop';
    return { seek(u) {
      typeIn(inp, PR, u, 0.2, 0.7); O(inp, u < 1.05 ? 1 : 0); snd.style.transform = `scale(${Math.abs(u - 1.0) < 0.07 ? 0.85 : 1})`;
      const mp = presence(u, 1.05, 5.0, { rise: 8 }); O(msg, mp.o, mp.blur); T(msg, 0, mp.y); const rp = presence(u, 1.25, 5.0, { rise: 8 }); O(rep, rp.o, rp.blur); T(rep, 0, rp.y);
      const steps = [[1.25, 'Designing your launch film…'], [2.05, 'Adding sound…'], [2.75, 'Rendering…'], [3.5, '✓ Ready']], si = steps.filter(([t]) => u >= t).length - 1; stat.textContent = si >= 0 ? steps[si][1] : '';
      fill.style.width = (100 * clamp((u - 1.25) / 2.25)) + '%'; fill.style.background = u > 3.5 ? '#12b76a' : RED;
      const pk = P(u, 2.7, { response: 0.55, damping: 0.85 }); T(pane, (1 - pk) * 180, 0); O(pane, pk); const fk = S(u, 3.4, { response: 0.4, damping: 0.6 }); fr.style.transform = `scale(${(0.6 + 0.4 * fk).toFixed(3)})`; O(fr, fk);
      cur(lerp(330, 202, smooth((u - 0.2) / 0.6)), lerp(240, 186, smooth((u - 0.2) / 0.6)), Math.abs(u - 1.0) < 0.07);
    } };
  };

  // 98 List roller: a vertical wheel of phrases scrolls one row per beat; the focus row is dark with its key word in the
  //    accent, neighbours fade and shrink with distance, and a small chip beside the focus row shows the matching app
  FX.list_roller = (st) => {
    st.style.background = CREAM; const ROWS = [['Sync your', 'calendar'], ['Send', 'invoices'], ['Track', 'habits'], ['Plan', 'trips'], ['Share', 'notes'], ['Book', 'meetings'], ['Automate', 'reports']];
    const wrap = el(st, `${pos}width:400px;height:250px;overflow:hidden`), rows = ROWS.map(([a, b]) => el(wrap, `${pos}width:260px;text-align:right;${FONT}font-size:17px;white-space:nowrap`, `${a} <span class="k">${b}</span>`));
    const chip = el(st, `${pos}left:280px;top:113px;padding:3px 9px;border-radius:7px;background:${RED};color:#fff;${FONT}font-size:9px;font-weight:600`);
    const APPS = ['Cal', 'Pay', 'Fit', 'Map', 'Doc', 'Meet', 'Sheets'];
    return { seek(u) {
      let f = 0; [0.6, 1.2, 1.8, 2.4, 3.0, 3.6].forEach(t => f += P(u, t, { response: 0.4, damping: 0.8 }));
      rows.forEach((r, i) => { const d = i - f, a = Math.abs(d); T(r, 0, 112 + d * 30, 1 - Math.min(0.25, a * 0.1)); O(r, Math.max(0, 1 - a * 0.33)); r.style.color = a < 0.5 ? INK : '#9a958c'; r.querySelector('.k').style.color = a < 0.5 ? RED : ''; });
      const fi = Math.round(f); chip.textContent = '● ' + APPS[fi]; const ck = 1 - Math.min(1, Math.abs(f - fi) * 3); O(chip, ck); T(chip, 0, (1 - ck) * 6);
    } };
  };

  // 99 Card → logo ring: a red statement card ("And many more") shrinks into one tile among app-logo tiles; the tiles
  //    then swing out onto a rotating ring around the last word. "Works with everything", told as one object's journey
  FX.card_logo_ring = (st) => {
    st.style.background = CREAM; const N = 14, cols = ['#1f5bff', '#12b76a', '#ffb020', '#8b5cf6', '#111', '#e83f8e', '#00a3c4'];
    const tiles = Array.from({ length: N }, (_, i) => el(st, `${pos}width:22px;height:22px;border-radius:6px;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.1);display:flex;align-items:center;justify-content:center`, `<i style="width:11px;height:11px;border-radius:${i % 3 ? 3 : 6}px;background:${cols[i % 7]};display:block"></i>`));
    const card = el(st, `${pos}border-radius:10px;background:${RED};color:#fff;${FONT}font-weight:600;display:flex;align-items:center;justify-content:center;white-space:nowrap;overflow:hidden`);
    const word = el(st, `${pos}width:400px;top:108px;text-align:center;${FONT}font-weight:700;font-size:26px;color:${INK}`, 'More');
    return { seek(u) {
      const g = P(u, 0.2, { response: 0.45, damping: 0.8 }), sh = P(u, 1.4, { response: 0.5, damping: 0.85 }), ring = P(u, 2.1, { response: 0.7, damping: 0.8 });
      const cw = lerp(lerp(60, 250, g), 22, sh), chh = lerp(lerp(40, 150, g), 22, sh); card.style.width = cw + 'px'; card.style.height = chh + 'px'; card.style.fontSize = lerp(22, 2, sh) + 'px'; card.textContent = u > 0.8 ? 'And many more' : 'And'; T(card, lerp(200, 290, sh) - cw / 2, lerp(125, 150, sh) - chh / 2); O(card, g * (1 - ring));
      tiles.forEach((e, i) => { const gx = 110 + (i % 7) * 30, gy = 110 + Math.floor(i / 7) * 30, a = i / N * TAU + u * 0.6, rx = 200 + Math.cos(a) * 128 - 11, ry = 122 + Math.sin(a) * 84 - 11;
        const inG = P(u, 1.5 + i * 0.03, { response: 0.4, damping: 0.75 }); T(e, lerp(gx, rx, ring), lerp(gy + 20 * (1 - inG), ry, ring), 0.6 + 0.4 * inG); O(e, inG); });
      const wp = presence(u, 2.35, 5.0, { rise: 10, scale: 0.8 }); O(word, wp.o, wp.blur); T(word, 0, wp.y, wp.s);
    } };
  };

  // 100 Sphere → pill → logo: a soft gradient sphere rolls across and the words appear in its light; it collapses into
  //     a pill that highlights the key word, and the pill morphs into the brand mark (two blobs merging) with the name
  FX.sphere_pill_logo = (st) => {
    st.style.background = CREAM; const sph = el(st, `${pos}width:180px;height:180px;border-radius:50%;background:radial-gradient(circle at 65% 40%,#ef4a2b,rgba(239,74,43,.35) 55%,rgba(239,74,43,0) 72%)`);
    const line = el(st, `${pos}width:400px;top:108px;text-align:center;${FONT}font-weight:700;font-size:24px;color:${INK};white-space:nowrap`, 'What will you <span class="k" style="display:inline-block;padding:0 8px;border-radius:7px">make?</span>');
    const s = svgEl(st), b1 = sv(s, 'circle', { fill: RED }), b2 = sv(s, 'circle', { fill: RED }); const name = el(st, `${pos}left:212px;top:111px;${FONT}font-weight:700;font-size:22px;color:${INK}`);
    return { seek(u) {
      const x = lerp(-120, 110, smooth((u - 0.2) / 0.9)), col = smooth((u - 1.3) / 0.35); sph.style.transform = `translate(${lerp(x, 280, col)}px,${lerp(35, 118, col)}px) scale(${lerp(1, 0.02, col)})`; O(sph, back(u));
      const lk = smooth((u - 0.5) / 0.5); line.style.webkitMaskImage = line.style.maskImage = `linear-gradient(90deg,#000 ${lk * 100}%,transparent ${lk * 100 + 10}%)`;
      const k = line.querySelector('.k'); k.style.background = u > 1.55 ? RED : 'transparent'; k.style.color = u > 1.55 ? '#fff' : INK; O(line, 1 - smooth((u - 2.4) / 0.2));
      const m = S(u, 2.5, { response: 0.5, damping: 0.7 }) * back(u), mg = S(u, 2.9, { response: 0.5, damping: 0.7 }) * back(u);
      [[b1, -1], [b2, 1]].forEach(([b, sgn]) => { b.setAttribute('cx', 185 + sgn * lerp(18, 7, mg)); b.setAttribute('cy', 125 + sgn * lerp(14, 5, mg)); b.setAttribute('r', 13 * m); }); s.style.filter = mg > 0.1 ? 'url(#goo7)' : '';
      if (!s.querySelector('#goo7')) { const d = sv(s, 'defs'), f = sv(d, 'filter', { id: 'goo7' }); sv(f, 'feGaussianBlur', { in: 'SourceGraphic', stdDeviation: 5, result: 'b' }); sv(f, 'feColorMatrix', { in: 'b', values: '1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9' }); }
      typeIn(name, 'Lumen', u, 3.2, 0.4);
    } };
  };

  // 101 Cursor writes: a cursor with a pulsing halo glides across a dark stage and the word appears exactly where it has
  //     passed (reveal locked to the cursor's x, with a soft blurred leading edge). The pointer is the author
  FX.cursor_writes = (st) => {
    st.style.background = 'radial-gradient(circle at 50% 45%,#2a1146,#0c0716 70%)'; const w = el(st, `${pos}width:400px;top:98px;text-align:center;${FONT}font-weight:700;font-size:44px;color:#fff;letter-spacing:-1px`, 'Present');
    const halo = el(st, `${pos}width:34px;height:34px;border-radius:50%;border:2px solid #37d0ff;box-shadow:0 0 18px rgba(55,208,255,.7)`); const ring = el(st, `${pos}width:34px;height:34px;border-radius:50%;border:1.5px solid rgba(55,208,255,.5)`); const cur = cursor(st);
    return { seek(u) {
      const x = chain(u, 150, [[0.2, 118], [0.9, 290]], { response: 0.9, damping: 1 }), y = 120 + 6 * Math.sin(u * 3);
      const rx = x + 4; w.style.webkitMaskImage = w.style.maskImage = u > 0.8 && back(u) > 0.5 ? `linear-gradient(90deg,#000 ${rx - 12}px,rgba(0,0,0,.35) ${rx}px,transparent ${rx + 10}px)` : 'linear-gradient(90deg,transparent,transparent)';
      w.style.filter = ''; T(halo, x - 17, y - 17, 1 + 0.08 * Math.sin(u * 8)); const rp = (u * 1.2) % 1; T(ring, x - 17, y - 17, 1 + rp * 1.6); O(ring, (1 - rp) * 0.8); cur(x - 2, y - 4, false);
    } };
  };

  // 102 Cursor skins: the pointer draws a glowing path while its halo morphs through skins (ring → dashed squircle →
  //     diamond → dot) with a click ripple at each change. Customisation shown by the thing being customised
  FX.cursor_skins = (st) => {
    st.style.background = 'linear-gradient(135deg,#1a1d7a,#3b1b8f 60%,#5b21b6)'; const s = svgEl(st); const trail = sv(s, 'path', { fill: 'none', stroke: 'rgba(255,255,255,.5)', 'stroke-width': 1.5 });
    const t1 = el(st, `${pos}left:24px;top:92px;${FONT}font-weight:700;font-size:24px;line-height:1.05;color:#fff`, 'Make your<br>pointer shine.');
    const skin = el(st, `${pos}width:30px;height:30px;box-sizing:border-box`), rip = el(st, `${pos}width:30px;height:30px;border-radius:50%;border:2px solid #fff`); const cur = cursor(st);
    const SK = [['#37d0ff', '50%', 'solid', 0], ['#ffe14d', '9px', 'dashed', 0], ['#ff4fa3', '4px', 'solid', 45], ['#ff9f43', '50%', 'solid', 0]];
    const path = u => [lerp(200, 360, u) - 40 * Math.sin(u * 5), 210 - 170 * u + 30 * Math.sin(u * 7)];
    return { seek(u) {
      const k = clamp((u - 0.3) / 3.2), pts = []; for (let i = 0; i <= 40; i++) { const [x, y] = path(k * i / 40); pts.push(`${x.toFixed(1)},${y.toFixed(1)}`); } trail.setAttribute('d', 'M' + pts.join('L')); trail.setAttribute('opacity', back(u));
      const [x, y] = path(k), si = Math.min(3, Math.floor(clamp((u - 0.3) / 3.2) * 4)), [c, r, sty, rot] = SK[si];
      skin.style.border = `2.5px ${sty} ${c}`; skin.style.borderRadius = r; skin.style.boxShadow = `0 0 16px ${c}`; T(skin, x - 15, y - 15, 1, rot); cur(x - 2, y - 4, false);
      const ch = [1.1, 1.9, 2.7].find(t => u > t && u < t + 0.5); if (ch) { const p = (u - ch) / 0.5; T(rip, x - 15, y - 15, 1 + 2 * p); O(rip, 1 - p); } else O(rip, 0);
      const tp = presence(u, 0.3, 5.0, { rise: 12 }); O(t1, tp.o, tp.blur); T(t1, 0, tp.y);
    } };
  };

  // 103 Screen wall swap: a tilted 3D wall of screen thumbnails drifts while one word swaps faster and faster
  //     ("Works with X") and lands on the last one. Compatibility at a glance
  FX.screen_wall_swap = (st) => {
    st.style.background = '#140a24'; const tilt = el(st, `${pos}left:-140px;top:-120px;width:680px;height:500px;transform:perspective(700px) rotateX(38deg) rotateZ(-22deg)`), wall = el(tilt, `${pos}width:680px;height:500px`);   // the tilt lives on the parent so the drift can own the child's transform
    const tiles = []; for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) tiles.push(el(wall, `${pos}left:${c * 96}px;top:${r * 70}px;width:88px;height:62px;border-radius:6px;background:linear-gradient(135deg,${['#2b2150', '#3d2a7a', '#7c3aed', '#1f2937', '#a855f7'][(r * 3 + c) % 5]},#0d0a1a);box-shadow:0 6px 14px rgba(0,0,0,.4)`, `<div style="margin:8px;height:6px;width:40px;border-radius:3px;background:rgba(255,255,255,.25)"></div><div style="margin:0 8px;height:4px;width:56px;border-radius:2px;background:rgba(255,255,255,.12)"></div>`));
    const lab = el(st, `${pos}width:400px;top:94px;text-align:center;${FONT}font-size:10px;color:rgba(255,255,255,.8)`, 'Works with'); const w = el(st, `${pos}width:400px;top:108px;text-align:center;${FONT}font-weight:700;font-size:34px;color:#fff;text-shadow:0 4px 24px rgba(0,0,0,.6)`);
    const WORDS = ['Slides', 'Docs', 'Calls', 'Sheets', 'Browsers', 'Code', 'PDFs', 'everything.'], TS = [0.5, 1.1, 1.55, 1.9, 2.15, 2.35, 2.55, 2.85];
    return { seek(u) {
      T(wall, -u * 22, u * 10); O(wall, S(u, 0.1, 'smooth') * back(u));
      const i = Math.max(0, TS.filter(t => u >= t).length - 1), since = u - TS[i]; w.textContent = WORDS[i]; w.style.filter = `blur(${(Math.max(0, 1 - since / 0.08) * 6).toFixed(1)}px)`; O(w, (u > 0.5 ? 1 : 0) * back(u)); O(lab, (u > 0.4 ? 1 : 0) * back(u));
      if (i === WORDS.length - 1) w.style.transform = `scale(${(1 + 0.12 * Math.exp(-since * 5)).toFixed(3)})`; else w.style.transform = '';
    } };
  };

  // 104 Store end card: the app icon lands, the name types on, an award laurel fades in, the store button is clicked
  //     (press + ripple) and the URL settles. A closer that converts
  FX.store_endcard = (st) => {
    st.style.background = 'radial-gradient(circle at 50% 30%,#e9c6ff,#b56bf0 55%,#7a2fc9)';
    const icon = el(st, `${pos}left:120px;top:58px;width:42px;height:42px;border-radius:11px;background:linear-gradient(135deg,#8b5cf6,#5b21b6);box-shadow:0 8px 20px rgba(60,10,120,.35);display:flex;align-items:center;justify-content:center`, '<i style="width:18px;height:13px;border:2.5px solid #fff;border-radius:3px;display:block"></i>');
    const name = el(st, `${pos}left:170px;top:62px;${FONT}font-weight:700;font-size:28px;color:#fff`); const tag = el(st, `${pos}width:400px;top:108px;text-align:center;${FONT}font-size:10px;color:rgba(255,255,255,.85)`, 'Presentations, supercharged.');
    const laurel = el(st, `${pos}width:400px;top:130px;text-align:center;${FONT}font-size:9px;font-weight:600;color:#fff`, '❦ &nbsp;APP OF THE DAY&nbsp; ❦');
    const btn = el(st, `${pos}left:152px;top:156px;width:96px;height:28px;border-radius:8px;background:#111;color:#fff;${FONT}font-size:10px;font-weight:600;display:flex;align-items:center;justify-content:center;gap:5px`, ' Download');
    const rip = el(st, `${pos}width:30px;height:30px;border-radius:50%;border:2px solid #37d0ff`), url = el(st, `${pos}width:400px;top:196px;text-align:center;${mono}font-size:9px;color:rgba(255,255,255,.8)`, 'lumen.app'); const cur = cursor(st);
    return { seek(u) {
      const ik = P(u, 0.2, { response: 0.4, damping: 0.6 }); T(icon, 0, (1 - ik) * 20, 0.5 + 0.5 * ik); O(icon, ik); typeIn(name, 'Lumen', u * back(u) + (1 - back(u)) * 0, 0.5, 0.4);
      [[tag, 0.9], [laurel, 1.2], [btn, 1.5], [url, 1.9]].forEach(([e, t]) => { const p = presence(u, t, 5.0, { rise: 8 }); O(e, p.o, p.blur); e.style.transform = `translateY(${p.y}px)`; });
      const clk = 2.6; btn.style.transform = `scale(${Math.abs(u - clk) < 0.08 ? 0.94 : 1})`; const rp = clamp((u - clk) / 0.6); T(rip, 185, 155, 0.5 + 1.8 * rp); O(rip, u > clk ? (1 - rp) * back(u) : 0);
      cur(lerp(330, 202, smooth((u - 1.8) / 0.6)), lerp(230, 172, smooth((u - 1.8) / 0.6)), Math.abs(u - clk) < 0.08);
    } };
  };

  // 105 Mascot narrator: a halftone 3D-looking character slides in and "whispers" in a speech bubble; then it shrinks to
  //     a corner avatar while the line builds word by word with a marker highlight. A friendly guide who stays on screen
  FX.mascot_narrator = (st) => {
    st.style.background = '#f3f1ec'; const c = canvas(st); const bub = el(st, `${pos}padding:4px 9px;border-radius:12px;background:#fff;border:1.5px solid ${INK};${FONT}font-size:9px;color:${INK}`);
    const line = el(st, `${pos}left:22px;top:52px;${FONT}font-weight:600;font-size:26px;line-height:1.25;color:${INK}`, ['Got', 'a', '<b>plan?</b>'].map(w => `<span class="w" style="display:inline-block">${w}</span>`).join(' '));
    line.querySelector('b').style.cssText = 'background:#ff8fd8;padding:0 4px;font-weight:600';
    const draw = (cx, cy, s, tilt) => { c.save(); c.translate(cx, cy); c.rotate(tilt); c.scale(s, s);
      const L = [-0.5, -0.6, 0.62]; const shade = (nx, ny) => { const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)); return clamp(0.35 + 0.65 * (nx * L[0] + ny * L[1] + nz * L[2])); };
      c.fillStyle = '#fff'; c.beginPath(); c.ellipse(0, 70, 58, 40, 0, 0, TAU); c.fill(); halftone(c, -58, 34, 116, 70, 4, (x, y) => { const nx = x / 58, ny = (y - 70) / 40; return nx * nx + ny * ny > 1 ? -1 : shade(nx, ny) * 0.9; }, INK);
      c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, 44, 0, TAU); c.fill(); halftone(c, -44, -44, 88, 88, 3.4, (x, y) => { const nx = x / 44, ny = y / 44; return nx * nx + ny * ny > 1 ? -1 : shade(nx, ny); }, INK);
      for (let i = 0; i < 9; i++) { const a = -Math.PI * (0.1 + 0.8 * i / 8), hx = Math.cos(a) * 40, hy = Math.sin(a) * 40 - 4; c.fillStyle = '#fff'; c.beginPath(); c.arc(hx, hy, 13, 0, TAU); c.fill(); halftone(c, hx - 13, hy - 13, 26, 26, 3, (x, y) => { const nx = (x - hx) / 13, ny = (y - hy) / 13; return nx * nx + ny * ny > 1 ? -1 : shade(nx, ny) * 0.5; }, INK); }
      c.fillStyle = INK; [-14, 14].forEach(ex => { c.beginPath(); c.ellipse(ex, 4, 4.5, 6, 0, 0, TAU); c.fill(); }); c.strokeStyle = INK; c.lineWidth = 2.5; c.beginPath(); c.arc(0, 16, 10, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); c.restore(); };
    return { seek(u) {
      c.clearRect(0, 0, 400, 250); const inn = S(u, 0.1, { response: 0.6, damping: 0.75 }), mini = S(u, 1.6, { response: 0.55, damping: 0.85 }) * back(u);
      const x = lerp(lerp(470, 300, inn), 30, mini), y = lerp(135, 212, mini), s = lerp(1, 0.28, mini); draw(x, y, s, 0.08 * Math.sin(u * 2.4) * (1 - mini));
      const bp = presence(u, 0.7, 1.55, { rise: 6 }); O(bub, bp.o); T(bub, 230, 74 + bp.y); typeIn(bub, 'psst… got a minute?', u, 0.75, 0.6);
      line.querySelectorAll('.w').forEach((w, i) => { const p = presence(u, 1.8 + i * 0.25, 5.0, { rise: 12, blur: 8 }); O(w, p.o, p.blur); w.style.transform = `translateY(${p.y}px)`; });
      line.querySelector('b').style.backgroundSize = '';
    } };
  };

  // 106 Currency globe: a halftone globe turns; price tags pinned to points on it pop into view as they rotate to the
  //     front and hide behind the limb, each in another currency. "Sell anywhere, in their money"
  FX.currency_globe = (st) => {
    st.style.background = '#f4ea3a'; const c = canvas(st); const TAGS = [['$12', 0.2, 0.3], ['€11', 1.4, -0.2], ['£10', 2.5, 0.5], ['¥1,800', 3.6, -0.4], ['₹990', 4.7, 0.1], ['R$60', 5.6, 0.45]];
    const tags = TAGS.map(([t]) => el(st, `${pos}padding:2px 7px;border-radius:5px;background:#ff8fd8;border:1.5px solid ${INK};${FONT}font-size:9px;font-weight:700;color:${INK}`, t));
    const line = el(st, `${pos}left:22px;top:60px;${FONT}font-weight:600;font-size:22px;line-height:1.25;color:${INK}`, 'Sell to<br><b style="background:#fff;padding:0 4px;font-weight:600">anyone.</b>');
    return { seek(u) {
      c.clearRect(0, 0, 400, 250); const R = 70, cx = 272, cy = 128, rot = u * 0.9, g = S(u, 0.1, { response: 0.5, damping: 0.7 }) * back(u);
      c.save(); c.translate(cx, cy); c.scale(g, g); c.fillStyle = '#ff8fd8'; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill();
      halftone(c, -R, -R, 2 * R, 2 * R, 4, (x, y) => { const nx = x / R, ny = y / R; if (nx * nx + ny * ny > 1) return -1; const nz = Math.sqrt(1 - nx * nx - ny * ny); return clamp(0.25 + 0.75 * (-0.5 * nx - 0.5 * ny + 0.7 * nz)); }, '#b0126b');
      c.strokeStyle = INK; c.lineWidth = 1.6; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.stroke(); c.lineWidth = 1.1;
      for (let k = 0; k < 6; k++) { const lon = rot + k * Math.PI / 6, sx = Math.cos(lon); c.beginPath(); c.ellipse(0, 0, Math.abs(sx) * R, R, 0, 0, TAU); c.stroke(); }
      [-0.5, 0, 0.5].forEach(la => { c.beginPath(); c.ellipse(0, la * R * 0.95, R * Math.sqrt(1 - la * la), R * 0.12 * Math.sqrt(1 - la * la), 0, 0, TAU); c.stroke(); }); c.restore();
      tags.forEach((e, i) => { const [, lon0, lat] = TAGS[i], lon = lon0 + rot, z = Math.cos(lon) * Math.cos(lat), x = cx + Math.sin(lon) * Math.cos(lat) * R * g, y = cy - Math.sin(lat) * R * g; const k = clamp(z * 3) * (u > 0.6 ? 1 : 0) * back(u);
        T(e, x - 14, y - 8, 0.6 + 0.4 * k); O(e, k); });
      const lp = presence(u, 0.4, 5.0, { rise: 10 }); O(line, lp.o, lp.blur); T(line, 0, lp.y);
    } };
  };

  // 107 Pricing stack: as the line builds ("One-time, monthly, or pay what you want"), a card for each model slides in and
  //     stacks, the monthly one landing with a twist, the last one with a live slider that sets the price
  FX.pricing_stack = (st) => {
    st.style.background = '#ffc21a'; const words = ['One-time,', 'monthly,', 'or <b>pay what you want.</b>'];
    const line = el(st, `${pos}left:22px;top:44px;width:150px;${FONT}font-weight:600;font-size:19px;line-height:1.3;color:${INK}`, words.map(w => `<span class="w" style="display:inline-block">${w}</span>`).join(' '));
    line.querySelector('b').style.cssText = 'background:#ff8fd8;font-weight:600;padding:0 3px';
    const card = (bg, html) => el(st, `${pos}left:196px;width:176px;height:44px;border-radius:5px;background:${bg};border:1.5px solid ${INK};box-shadow:3px 3px 0 ${INK};${FONT}color:${INK};padding:6px 10px;box-sizing:border-box`, html);
    const cs = [card('#fff', '<div style="font-size:7px;opacity:.6">ONE-TIME</div><div style="font-weight:700;font-size:16px">$12</div>'), card('#ff8fd8', '<div style="font-size:7px;opacity:.6">MONTHLY</div><div style="font-weight:700;font-size:16px">$5 <span style="font-size:8px;font-weight:400">/ month</span></div>'),
      card('#fff27a', '<div style="font-size:7px;opacity:.6">PAY WHAT YOU WANT</div><div style="display:flex;align-items:center;gap:8px"><b class="pv" style="font-size:16px;width:34px">$0+</b><i style="flex:1;height:3px;background:#111;border-radius:2px;position:relative;display:block"><i class="kn" style="position:absolute;top:-4px;width:11px;height:11px;border-radius:50%;background:#fff;border:1.5px solid #111;display:block"></i></i></div>')];
    return { seek(u) {
      line.querySelectorAll('.w').forEach((w, i) => { const p = presence(u, 0.3 + i * 0.7, 5.0, { rise: 10, blur: 8 }); O(w, p.o, p.blur); w.style.transform = `translateY(${p.y}px)`; });
      cs.forEach((e, i) => { const k = P(u, 0.35 + i * 0.7, { response: 0.45, damping: i === 1 ? 0.55 : 0.8 }); T(e, (1 - k) * 220, 44 + i * 54, 1, i === 1 ? (1 - k) * 18 : 0); O(e, clamp(k * 2)); });
      const sl = chain(u, 0, [[2.2, 0.25], [2.9, 0.8], [3.5, 0.55]], { response: 0.5, damping: 0.9 }), kn = cs[2].querySelector('.kn'); kn.style.left = (sl * 100) + '%'; cs[2].querySelector('.pv').textContent = u < 2.2 ? '$0+' : '$' + Math.round(sl * 24);
    } };
  };

  // 108 Flood chapters: each claim gets its own full-frame colour panel that slides in over the last with a hard edge,
  //     a mono chapter label ("02 — get paid") and the narrator's avatar in the corner. The cut itself says "next point"
  FX.flood_chapters = (st) => {
    const CH = [['#f3f1ec', '01 — start', 'Start with<br>an <b>idea.</b>'], ['#fff27a', '02 — get paid', 'Get paid<br>in <b>minutes.</b>'], ['#ff8fd8', '03 — grow', 'Grow a<br><b>following.</b>'], ['#9aa8ff', '04 — keep it', 'Keep <b>90%</b><br>of every sale.']];
    const panels = CH.map(([bg, lab, txt], i) => { const p = el(st, `${pos}width:400px;height:250px;background:${bg};box-shadow:-6px 0 0 rgba(0,0,0,.12)`); el(p, `${pos}left:22px;top:18px;${mono}font-size:8px;color:rgba(0,0,0,.55)`, lab);
      const t = el(p, `${pos}left:22px;top:70px;${FONT}font-weight:600;font-size:30px;line-height:1.2;color:${INK}`, txt); t.querySelector('b').style.cssText = `background:${i % 2 ? '#fff' : '#ff8fd8'};padding:0 5px;font-weight:600`; return { p, t }; });
    const av = el(st, `${pos}left:20px;top:196px;width:34px;height:34px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#fff,#bbb 60%,#666);border:2px solid ${INK}`, '<i style="position:absolute;left:9px;top:12px;width:4px;height:5px;border-radius:2px;background:#111"></i><i style="position:absolute;left:18px;top:12px;width:4px;height:5px;border-radius:2px;background:#111"></i>');
    const TS = [0, 1.0, 2.0, 3.0];
    return { seek(u) {
      panels.forEach(({ p, t }, i) => { const k = i === 0 ? 1 : P(u, TS[i], { response: 0.38, damping: 0.95 }); T(p, (1 - k) * 420, 0); const tp = presence(u, TS[i] + 0.15, 5.0, { rise: 16, blur: 8 }); O(t, i === 0 ? presence(u, 0.15, 5.0).o : tp.o, tp.blur); t.style.transform = `translateY(${tp.y}px)`; });
      av.style.transform = `translateY(${(-4 * Math.abs(Math.sin(u * 4))).toFixed(1)}px)`;
    } };
  };

  FX.LIST.push(
    ['render_status', 'Render status'], ['list_roller', 'List roller'], ['card_logo_ring', 'Card → logo ring'], ['sphere_pill_logo', 'Sphere → pill → logo'],
    ['cursor_writes', 'Cursor writes'], ['cursor_skins', 'Cursor skins'], ['screen_wall_swap', 'Screen wall swap'], ['store_endcard', 'Store end card'],
    ['mascot_narrator', 'Mascot narrator'], ['currency_globe', 'Currency globe'], ['pricing_stack', 'Pricing stack'], ['flood_chapters', 'Flood chapters'],
  );
})();
