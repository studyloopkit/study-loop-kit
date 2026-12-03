// motion-effects vol. 9: "field study 5". 12 techniques, 2–3 from each of 5 pieces (field-study.md §5): a Swiss editorial
// kinetic reel, an agent-platform launch film, a portfolio accordion carousel, a motion-principles reel and an Arabic
// vertical promo. Built to the AAA finish rule (materials, light, depth, life). Original implementations and copy.
(() => {
  const { clamp, lerp, hash } = window.M;
  const FX = window.FX, { S, back, P, chain, el, pos, T, O, cursor, smooth, mono } = FX._h;
  const presence = window.M.presence, TAU = Math.PI * 2, NS = 'http://www.w3.org/2000/svg';
  const sv = (p, tag, a = {}) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); p.appendChild(e); return e; };
  const svgEl = (p, w = 400, h = 250) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('width', w); s.setAttribute('height', h); s.style.cssText = pos + 'overflow:visible'; p.appendChild(s); return s; };
  const canvas = p => { const D = window.FX_DPR || 2, g = document.createElement('canvas'); g.width = 400 * D; g.height = 250 * D; g.style.cssText = pos + 'width:400px;height:250px'; p.appendChild(g); const c = g.getContext('2d'); c.setTransform(D, 0, 0, D, 0, 0); return c; };
  const RF = "font-family:'Readex Pro',sans-serif;", AR = "font-family:Tajawal,'Readex Pro',sans-serif;direction:rtl;";
  const RED = '#ff3b1f', PAPER = '#f2f0ec', INK = '#101010';
  const grain = (st, a = .07) => { const g = el(st, `${pos}width:400px;height:250px;pointer-events:none;opacity:${a};mix-blend-mode:overlay;background-image:radial-gradient(#fff .5px,transparent .6px);background-size:3px 3px`); return u => g.style.backgroundPosition = `${(hash(Math.floor(u * 24), 1) * 3).toFixed(1)}px ${(hash(Math.floor(u * 24), 2) * 3).toFixed(1)}px`; };

  // 121 Swiss poster: an editorial kinetic poster. Huge grotesk lines snap in on the beat (masked rise, mixed ink/red),
  //     Swiss meta labels sit in the corners, an arrow drives, then the page flips to red and the index turns .1 → .2
  FX.swiss_poster = (st) => {
    st.style.background = PAPER; const page = el(st, `${pos}width:400px;height:250px`);
    const grid = el(page, `${pos}width:400px;height:250px;background-image:linear-gradient(90deg,rgba(0,0,0,.05) 1px,transparent 1px);background-size:50px 100%`);
    const meta = [['left:14px;top:12px', 'Motion Studio'], ['left:150px;top:12px', 'Index / Brief'], ['right:14px;left:auto;top:12px', '2026'], ['left:14px;top:228px', '01 — Direction'], ['left:150px;top:228px', 'Kinetic Type System']].map(([p2, t]) => el(page, `position:absolute;${p2};${RF}font-weight:500;font-size:7px;letter-spacing:.3px;color:rgba(0,0,0,.55)`, t));
    const L = [['Design', INK, 0.35], ['that', RED, 0.6], ['moves', INK, 0.85], ['people.', RED, 1.1]];
    const lines = L.map(([w, c], i) => { const m = el(page, `${pos}left:22px;top:${28 + i * 47}px;height:52px;overflow:hidden`); const t = el(m, `position:relative;${RF}font-weight:700;font-size:54px;line-height:52px;letter-spacing:-3.2px;color:${c};white-space:nowrap`, w); return { m, t }; });
    const arrow = el(page, `${pos}left:330px;top:108px;${RF}font-weight:300;font-size:46px;color:${INK}`, '→'), idx = el(page, `${pos}left:350px;top:200px;${RF}font-weight:700;font-size:28px;color:${INK}`);
    const flip = el(st, `${pos}width:400px;height:250px;background:${RED};overflow:hidden`);
    el(flip, `${pos}left:22px;top:40px;${RF}font-weight:700;font-size:96px;line-height:.9;letter-spacing:-6px;color:#fff`, 'Two<br>ways.'); const idx2 = el(flip, `${pos}left:350px;top:200px;${RF}font-weight:700;font-size:28px;color:#fff`, '.2');
    el(flip, `${pos}left:14px;top:12px;${RF}font-weight:500;font-size:7px;color:rgba(255,255,255,.8)`, 'Motion Studio'); el(flip, `${pos}left:14px;top:228px;${RF}font-weight:500;font-size:7px;color:rgba(255,255,255,.8)`, '02 — Proof');
    return { seek(u) {
      lines.forEach(({ t }, i) => { const k = S(u, L[i][2], { response: 0.3, damping: 0.72 }) * back(u); t.style.transform = `translateY(${((1 - k) * 56).toFixed(1)}px)`; });
      const ak = S(u, 1.3, { response: 0.35, damping: 0.6 }) * back(u); T(arrow, -40 * (1 - ak) + 6 * Math.sin(u * 6) * ak, 0); O(arrow, ak);
      idx.textContent = '.1'; O(idx, S(u, 0.2, 'snappy') * back(u)); meta.forEach((m2, i) => O(m2, smooth((u - 0.1 - i * 0.05) / 0.2) * back(u)));
      const fk = smooth((u - 2.2) / 0.18) * (1 - smooth((u - 4.4) / 0.2)); flip.style.clipPath = `inset(0 0 0 ${(100 * (1 - fk)).toFixed(1)}%)`; idx2.style.transform = `translateY(${((1 - S(u, 2.4, 'snappy')) * 20).toFixed(1)}px)`;
    } };
  };

  // 122 Letter → object: the red "o" of a word on a Swiss poster drops out of the line; the frame cuts to dark and the
  //     letter becomes a solid extruded glyph (40 depth slices of the real letterform, lit front-to-back) that spins on its
  //     axis; it turns to face us, flattens into a white "o", and rings of dots pulse out around it and rush past the camera
  FX.letter_to_object = (st) => {
    st.style.background = PAPER;
    const poster = el(st, `${pos}width:400px;height:250px;overflow:hidden`);
    el(poster, `${pos}width:400px;height:250px;background-image:linear-gradient(90deg,rgba(0,0,0,.05) 1px,transparent 1px);background-size:50px 100%`);
    [['left:14px;top:12px', 'Motion Studio'], ['left:150px;top:12px', 'Narrative / Heads'], ['right:14px;left:auto;top:12px', '2026'], ['left:14px;top:228px', '03 — Identity']].forEach(([p2, t]) => el(poster, `position:absolute;${p2};${RF}font-weight:500;font-size:7px;color:rgba(0,0,0,.55)`, t));
    const line1 = el(poster, `${pos}left:22px;top:44px;${RF}font-weight:700;font-size:74px;line-height:1;letter-spacing:-4px;color:${RED};white-space:nowrap`, 'M<span class="o" style="display:inline-block">o</span>tion');
    el(poster, `${pos}left:24px;top:132px;${RF}font-weight:700;font-size:40px;line-height:1;letter-spacing:-2px;color:${INK}`, 'in every');
    el(poster, `${pos}left:24px;top:172px;${RF}font-weight:700;font-size:40px;line-height:1;letter-spacing:-2px;color:${INK}`, 'frame.');
    el(poster, `${pos}left:330px;top:52px;${RF}font-weight:300;font-size:46px;color:${INK}`, '→');
    const glyph = line1.querySelector('.o');
    const dark = el(st, `${pos}width:400px;height:250px;background:radial-gradient(75% 75% at 50% 48%,#232326,#0b0b0c)`);
    // rings of dots (behind the letter)
    const s = svgEl(st), R = [34, 58, 86, 120, 160];
    const rings = R.map((r, i) => sv(s, 'circle', { cx: 200, cy: 125, r, fill: 'none', stroke: '#fff', 'stroke-width': 1.6 + (i % 2) * 1.4, 'stroke-linecap': 'round', 'stroke-dasharray': `0 ${(2 * Math.PI * r / (10 + i * 6)).toFixed(2)}`, style: 'filter:drop-shadow(0 0 3px rgba(255,255,255,.7))' }));
    const thin = R.map(r => sv(s, 'circle', { cx: 200, cy: 125, r, fill: 'none', stroke: 'rgba(255,255,255,.12)', 'stroke-width': 0.6 }));
    // the extruded glyph: 40 slices of the letterform, from lit front (red) to shadowed back (deep maroon)
    const stage = el(st, `${pos}left:120px;top:35px;width:160px;height:180px;perspective:460px`), obj = el(stage, `${pos}width:160px;height:180px;transform-style:preserve-3d`);
    const N = 40, slices = Array.from({ length: N }, (_, i) => { const k = i / (N - 1); return el(obj, `${pos}width:160px;height:180px;display:flex;align-items:center;justify-content:center;${RF}font-weight:700;font-size:200px;line-height:1;transform:translateZ(${((N - 1) / 2 - i) * 0.85}px);color:${i === 0 ? RED : `hsl(8,${88 - 20 * k}%,${38 - 22 * k}%)`}`, 'o'); });
    const face = slices[0]; face.style.background = 'linear-gradient(160deg,#ff8a6a 0%,#ff3b1f 40%,#c71f0a 100%)'; face.style.webkitBackgroundClip = face.style.backgroundClip = 'text'; face.style.color = 'transparent';
    const flat = el(st, `${pos}left:0;top:0;width:400px;height:250px;display:flex;align-items:center;justify-content:center;${RF}font-weight:600;font-size:46px;color:#fff`, 'o');
    const cap = el(st, `${pos}width:400px;top:224px;text-align:center;${mono}font-size:7px;letter-spacing:3px;color:rgba(255,255,255,.55)`, 'ONE LETTER · ONE SYSTEM');
    return { seek(u) {
      const drop = S(u, 0.55, { response: 0.4, damping: 0.7 }), cut = u > 0.95 && back(u) > 0.5;
      glyph.style.transform = `translateY(${(drop * 40).toFixed(1)}px) scale(${(1 + 0.5 * drop).toFixed(3)})`; glyph.style.opacity = 1 - smooth((u - 0.8) / 0.15);
      O(poster, cut ? 0 : 1); O(dark, cut ? 1 : 0);
      const spin = S(u, 0.95, { response: 1.1, damping: 0.72 }), ft = S(u, 2.05, { response: 0.45, damping: 0.85 });
      // hand-off: the glyph turns edge-on (90°) and the flat white o flips open from that edge, like a card turning over
      const ry = lerp(-85, 22, spin) + (90 - 22) * smooth(ft / 0.5), rx = lerp(18, 6, spin) * (1 - ft), sc = lerp(0.5, 1, S(u, 0.95, { response: 0.5, damping: 0.8 })) * lerp(1, 0.55, smooth(ft / 0.5));
      obj.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${(ry + 6 * Math.sin(u * 1.6) * (1 - ft)).toFixed(2)}deg) scale(${sc.toFixed(3)})`; O(stage, cut && ft < 0.5 ? 1 : 0);
      const fo = smooth((ft - 0.5) / 0.4); O(flat, cut && ft >= 0.5 ? 1 : 0); flat.style.transform = `scale(${Math.max(0.02, fo).toFixed(3)},1)`;
      rings.forEach((r2, i) => { const k = S(u, 2.2 + i * 0.1, { response: 0.6, damping: 0.85 }), rush = smooth((u - 3.4) / 1.2), sc2 = (0.4 + 0.6 * k) * (1 + rush * (1.6 + i * 0.3)); r2.setAttribute('transform', `translate(200 125) rotate(${((i % 2 ? -1 : 1) * u * (18 + i * 6)).toFixed(1)}) scale(${sc2.toFixed(3)}) translate(-200 -125)`); r2.setAttribute('opacity', (cut ? k * (1 - smooth((rush - 0.6) / 0.4) * (i < 2 ? 0 : 1)) : 0).toFixed(3));
        thin[i].setAttribute('transform', `translate(200 125) scale(${sc2.toFixed(3)}) translate(-200 -125)`); thin[i].setAttribute('opacity', (cut ? k : 0).toFixed(3)); });
      O(cap, cut ? smooth((u - 2.7) / 0.3) : 0);
    } };
  };

  // 123 Numeral repeat: one numeral grows until it crops the frame, cuts to a row of itself racing sideways, then
  //     scatters into a field of sizes and rotations and snaps into the headline. A number used as a pattern
  FX.numeral_repeat = (st) => {
    st.style.background = '#fff'; const big = el(st, `${pos}width:400px;top:0;height:250px;display:flex;align-items:center;justify-content:center;${RF}font-weight:700;font-size:200px;line-height:1;color:${INK};letter-spacing:-8px`, '5');
    const row = el(st, `${pos}top:95px;white-space:nowrap;${RF}font-weight:700;font-size:64px;color:${INK};letter-spacing:-2px`, Array.from({ length: 16 }, () => '5').join('<span style="font-size:10px;letter-spacing:0;color:#999;vertical-align:middle;margin:0 10px">——</span>'));
    const field = Array.from({ length: 34 }, (_, i) => el(st, `${pos}${RF}font-weight:700;font-size:${18 + hash(i, 1) * 46}px;line-height:1;color:${i % 3 ? INK : RED}`, '5'));
    const head = el(st, `${pos}left:0;top:70px;width:400px;text-align:center;${RF}font-weight:700;font-size:44px;line-height:1.02;letter-spacing:-2px;color:${RED}`, 'Global reach<br><span style="color:#101010">5 million</span>');
    return { seek(u) {
      const g = S(u, 0.2, { response: 0.6, damping: 0.85 }); O(big, u < 1.2 ? 1 : 0); big.style.transform = `scale(${(0.08 + 1.5 * g).toFixed(3)})`;
      O(row, u >= 1.2 && u < 2.2 ? 1 : 0); T(row, -((u - 1.2) * 420) % 190, 0);
      const sc = S(u, 2.2, { response: 0.5, damping: 0.7 }), gh = smooth((u - 3.0) / 0.3);
      field.forEach((e, i) => { const x = hash(i, 2) * 420 - 20, y = hash(i, 3) * 270 - 30; T(e, lerp(200, x, sc), lerp(110, y, sc), 1, (hash(i, 4) - 0.5) * 60 * sc); O(e, (u >= 2.2 ? 1 : 0) * (1 - gh) * back(u)); });
      const hp = presence(u, 3.05, 5.0, { rise: 16, blur: 8 }); O(head, hp.o, hp.blur); T(head, 0, hp.y); if (u > 3.0) st.style.background = gh > 0.5 ? PAPER : '#fff';
    } };
  };

  // 124 Agent orchestra: one "commander" card wires to a team of worker cards; the wires draw with a gradient, light
  //     pulses travel them, and each worker's border lights and its progress fills as its pulse arrives. Glass, glow, depth
  FX.agent_orchestra = (st) => {
    st.style.background = 'radial-gradient(90% 90% at 50% 20%,#1d2350 0%,#0d1026 55%,#07081a 100%)';
    const title = el(st, `${pos}width:400px;top:18px;text-align:center;${RF}font-weight:600;font-size:15px;color:#fff;letter-spacing:-.3px`, 'One prompt. <span style="color:#9aa6ff">A whole team.</span>');
    const glass = (x, y, w, h, html) => el(st, `${pos}left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:10px;background:linear-gradient(180deg,rgba(255,255,255,.10),rgba(255,255,255,.04));border:1px solid rgba(255,255,255,.14);box-shadow:0 10px 30px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.12);backdrop-filter:blur(6px);color:#e8eaff;${RF}font-size:8px;padding:8px;box-sizing:border-box`, html);
    const cmd = glass(160, 60, 80, 54, `<div style="display:flex;gap:6px;align-items:center"><i style="width:14px;height:14px;border-radius:4px;background:linear-gradient(135deg,#ff7a59,#ff3b6b);display:block"></i><b style="font-size:9px">Commander</b></div><div style="margin-top:8px;height:4px;border-radius:2px;background:rgba(255,255,255,.12)"></div><div style="margin-top:4px;height:4px;width:60%;border-radius:2px;background:rgba(255,255,255,.12)"></div>`);
    const W = [['Design', '#7c8cff'], ['Build', '#35d0ba'], ['Test', '#ffb547'], ['Ship', '#ff6b9a']], wx = [34, 118, 202, 286];
    const workers = W.map(([n, c], i) => { const e = glass(wx[i], 160, 80, 50, `<div style="display:flex;gap:6px;align-items:center"><i style="width:10px;height:10px;border-radius:50%;background:${c};box-shadow:0 0 8px ${c};display:block"></i><b>${n}</b><span class="ok" style="margin-left:auto;color:${c}">✓</span></div><div style="margin-top:12px;height:4px;border-radius:2px;background:rgba(255,255,255,.1);overflow:hidden"><div class="bar" style="height:4px;width:0;background:${c}"></div></div>`); return { e, c }; });
    const s = svgEl(st), defs = sv(s, 'defs'); const wires = W.map(([, c], i) => { const g = sv(defs, 'linearGradient', { id: 'aoW' + i, x1: 0, y1: 0, x2: 0, y2: 1 }); sv(g, 'stop', { offset: 0, 'stop-color': '#9aa6ff' }); sv(g, 'stop', { offset: 1, 'stop-color': c });
      const x2 = wx[i] + 40; return sv(s, 'path', { d: `M200,114 C200,140 ${x2},134 ${x2},160`, fill: 'none', stroke: `url(#aoW${i})`, 'stroke-width': 1.4, pathLength: 1, 'stroke-dasharray': '1 1', opacity: .8 }); });
    const pulses = W.map(([, c]) => sv(s, 'circle', { r: 2.6, fill: '#fff', style: `filter:drop-shadow(0 0 4px ${c}) drop-shadow(0 0 8px ${c})` }));
    const upd = grain(st, .05);
    return { seek(u) {
      const tp = presence(u, 0.1, 5.0, { rise: 10 }); O(title, tp.o, tp.blur); T(title, 0, tp.y); const ck = presence(u, 0.3, 5.0, { rise: 14, scale: 0.9 }); O(cmd, ck.o, ck.blur); cmd.style.transform = `translateY(${ck.y}px) scale(${ck.s})`;
      workers.forEach(({ e, c }, i) => { const wp = presence(u, 0.5 + i * 0.08, 5.0, { rise: 14 }); O(e, wp.o, wp.blur); e.style.transform = `translateY(${wp.y}px)`; const arr = 1.5 + i * 0.22, on = u > arr && back(u) > 0.5;
        e.style.borderColor = on ? c : 'rgba(255,255,255,.14)'; e.style.boxShadow = on ? `0 10px 30px rgba(0,0,0,.35),0 0 18px ${c}55` : '0 10px 30px rgba(0,0,0,.35)'; e.querySelector('.bar').style.width = (100 * clamp((u - arr) / 1.2)) + '%'; O(e.querySelector('.ok'), smooth((u - arr - 1.2) / 0.2)); });
      wires.forEach((w, i) => { w.style.strokeDashoffset = (1 - smooth((u - 0.8 - i * 0.08) / 0.5) * back(u)).toFixed(3); const L = w.getTotalLength(), k = clamp((u - 1.2 - i * 0.22) / 0.35), p2 = w.getPointAtLength(L * k); pulses[i].setAttribute('cx', p2.x); pulses[i].setAttribute('cy', p2.y); pulses[i].setAttribute('opacity', k > 0 && k < 1 ? 1 : 0); });
      upd(u);
    } };
  };

  // 125 Clock-dial time-lapse: a dial sweeps the night away; the hour hand spins, a digital clock races 00:00 → 08:00,
  //     agents orbit the dial doing their work, and the sky grades from midnight navy to sunrise. "Works while you sleep"
  FX.clock_dial = (st) => {
    const sky = el(st, `${pos}width:400px;height:250px`), s = svgEl(st);
    const ticks = Array.from({ length: 60 }, (_, i) => { const a = i / 60 * TAU; return sv(s, 'line', { x1: 250 + Math.cos(a) * 62, y1: 128 + Math.sin(a) * 62, x2: 250 + Math.cos(a) * (i % 5 ? 58 : 54), y2: 128 + Math.sin(a) * (i % 5 ? 58 : 54), stroke: 'rgba(255,255,255,.45)', 'stroke-width': i % 5 ? 0.6 : 1.3 }); });
    const arc = sv(s, 'circle', { cx: 250, cy: 128, r: 70, fill: 'none', stroke: '#ffb86b', 'stroke-width': 2.4, 'stroke-linecap': 'round', pathLength: 100, 'stroke-dasharray': '0 100', transform: 'rotate(-90 250 128)', style: 'filter:drop-shadow(0 0 6px rgba(255,184,107,.8))' });
    const hand = sv(s, 'line', { x1: 250, y1: 128, x2: 250, y2: 80, stroke: '#fff', 'stroke-width': 2.2, 'stroke-linecap': 'round' }); sv(s, 'circle', { cx: 250, cy: 128, r: 3.5, fill: '#fff' });
    const agents = ['#7c8cff', '#35d0ba', '#ff6b9a'].map(c => sv(s, 'circle', { r: 5, fill: c, style: `filter:drop-shadow(0 0 5px ${c})` }));
    const clock = el(st, `${pos}left:212px;top:112px;width:76px;text-align:center;${mono}font-size:15px;font-weight:700;color:#fff`);
    const t1 = el(st, `${pos}left:24px;top:92px;${RF}font-weight:600;font-size:19px;line-height:1.15;color:#fff`, 'Builds while<br>you sleep.'), t2 = el(st, `${pos}left:24px;top:146px;${RF}font-size:9px;color:rgba(255,255,255,.7)`, 'Ready by morning ☀︎');
    return { seek(u) {
      const k = smooth((u - 0.5) / 2.6), h = 8 * k, H = Math.floor(h), M = Math.floor((h - H) * 60);
      sky.style.background = `linear-gradient(180deg, hsl(${lerp(232, 380, k) % 360},${lerp(45, 70, k)}%,${lerp(12, 46, k)}%), hsl(${lerp(250, 395, k) % 360},${lerp(40, 85, k)}%,${lerp(8, 58, k)}%))`;   // the hue travels via violet and magenta, like a real dawn
      arc.setAttribute('stroke-dasharray', `${(100 * k).toFixed(2)} 100`); const ha = -Math.PI / 2 + h * TAU / 1.5; hand.setAttribute('x2', 250 + Math.cos(ha) * 46); hand.setAttribute('y2', 128 + Math.sin(ha) * 46);
      clock.textContent = `${String(H).padStart(2, '0')}:${String(M).padStart(2, '0')}`; T(clock, 0, 40);
      agents.forEach((a, i) => { const aa = u * (1.3 + i * 0.3) + i * 2.1; a.setAttribute('cx', 250 + Math.cos(aa) * 84); a.setAttribute('cy', 128 + Math.sin(aa) * 84); a.setAttribute('opacity', S(u, 0.3 + i * 0.1) * back(u)); });
      const p1 = presence(u, 0.2, 5.0, { rise: 12 }); O(t1, p1.o, p1.blur); T(t1, 0, p1.y); const p2 = presence(u, 3.0, 5.0, { rise: 8 }); O(t2, p2.o, p2.blur); T(t2, 0, p2.y);
    } };
  };

  // 126 Isometric layer stack: glossy layers of a full-stack app drop onto each other in isometric space (spring,
  //     soft shadow, rim light), labels draw leader lines out to the side, and a sheen passes down the stack
  FX.layer_stack = (st) => {
    st.style.background = 'radial-gradient(90% 90% at 40% 30%,#fbf8f3,#eee7dc)'; const BL = 70, BT = 8, box = el(st, `${pos}left:${BL}px;top:${BT}px;width:200px;height:200px;perspective:700px`);
    const LY = [['Data', '#5a4fcf', '#8b7cff'], ['Logic', '#3d6fe0', '#6fa0ff'], ['Auth', '#2b9fb8', '#5fd6e6'], ['Interface', '#29b98a', '#7ff0c4']];
    const plates = LY.map(([n, a, b], i) => { const p = el(box, `${pos}left:30px;top:40px;width:140px;height:140px;border-radius:18px;background:linear-gradient(135deg,${b},${a});box-shadow:0 1px 0 rgba(255,255,255,.6) inset,0 0 0 1px rgba(255,255,255,.35) inset,6px 10px 22px rgba(40,30,80,.28);transform-origin:50% 50%`); el(p, `${pos}width:140px;height:140px;border-radius:18px;background:linear-gradient(120deg,transparent 30%,rgba(255,255,255,.55) 45%,transparent 60%);background-size:300% 300%`).className = 'sheen'; return p; });
    const s = svgEl(st), labels = LY.map(([n], i) => ({ ln: sv(s, 'path', { fill: 'none', stroke: 'rgba(40,30,80,.4)', 'stroke-width': 0.8, pathLength: 1, 'stroke-dasharray': '1 1' }), t: el(st, `${pos}${RF}font-weight:600;font-size:10px;color:#2a2440`, n) }));
    const title = el(st, `${pos}left:24px;top:18px;${RF}font-weight:700;font-size:20px;line-height:1.1;letter-spacing:-.8px;color:#1b1630`, 'Real full-stack apps.');
    return { seek(u) {
      plates.forEach((p, i) => { const k = P(u, 0.3 + i * 0.25, { response: 0.5, damping: 0.62 }), y = 70 - i * 22 - (1 - k) * 90; p.style.transform = `translateY(${y}px) rotateX(58deg) rotateZ(-45deg)`; O(p, clamp(k * 3));
        p.querySelector('.sheen').style.backgroundPosition = `${(100 - 200 * smooth((u - 2.0 - i * 0.08) / 0.8)).toFixed(0)}% 0`; p.style.zIndex = i; });
      labels.forEach(({ ln, t }, i) => { const y = BT + 132 - i * 22, k = smooth((u - 1.4 - i * 0.18) / 0.35) * back(u); ln.setAttribute('d', `M${BL + 150},${y} L${292},${y - 10} L${304},${y - 10}`); ln.style.strokeDashoffset = (1 - k).toFixed(3); T(t, 308, y - 16); O(t, k); });
      const tp = presence(u, 0.15, 5.0, { rise: 12 }); O(title, tp.o, tp.blur); T(title, 0, tp.y);
    } };
  };

  // 127 Pixel logo assemble: a pixel-font wordmark builds from hundreds of blocks that fly in with an RGB glitch
  //     split and snap to the grid; a shine sweeps and the tagline types. Retro-digital brand energy
  FX.pixel_logo = (st) => {
    st.style.background = 'radial-gradient(80% 80% at 50% 45%,#16183a,#08091a)'; const c = canvas(st);
    const G = { M: ['10001', '11011', '10101', '10001', '10001', '10001', '10001'], O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'], T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'], I: ['111', '010', '010', '010', '010', '010', '111'], N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'] };
    const word = 'MOTION', px = 7, gap = 1; let cells = [], x0 = 0; const widths = word.split('').map(ch => G[ch][0].length); const total = widths.reduce((a, w) => a + (w + 1) * px, 0) - px; x0 = 200 - total / 2;
    word.split('').forEach((ch, li) => { G[ch].forEach((row, r) => row.split('').forEach((b, cI) => { if (b === '1') cells.push({ x: x0 + cI * px, y: 86 + r * px, i: cells.length }); })); x0 += (G[ch][0].length + 1) * px; });
    const tag = el(st, `${pos}width:400px;top:152px;text-align:center;${mono}font-size:9px;letter-spacing:2px;color:rgba(200,210,255,.75)`);
    return { seek(u) {
      c.clearRect(0, 0, 400, 250); const sh = smooth((u - 2.0) / 0.6);
      cells.forEach(({ x, y, i }) => { const t0 = 0.3 + hash(i, 1) * 1.2, k = S(u, t0, { response: 0.35, damping: 0.8 }) * back(u), sx = hash(i, 2) * 440 - 20, sy = hash(i, 3) * 270 - 10, X = lerp(sx, x, k), Y = lerp(sy, y, k), jit = u > t0 && u < t0 + 0.25;
        if (k <= 0.01) return; if (jit) { c.fillStyle = 'rgba(255,40,90,.7)'; c.fillRect(X - 2, Y, px - gap, px - gap); c.fillStyle = 'rgba(40,220,255,.7)'; c.fillRect(X + 2, Y, px - gap, px - gap); }
        const glow = Math.max(0, 1 - Math.abs((x - 200) / 160 - (sh * 2.4 - 1.2)) * 3); c.fillStyle = `rgb(${255},${Math.round(120 + 100 * glow)},${Math.round(90 + 140 * glow)})`; c.shadowColor = '#ff6a4d'; c.shadowBlur = 6 + 10 * glow; c.fillRect(X, Y, px - gap, px - gap); c.shadowBlur = 0; });
      const T0 = 'THE SPACE WHERE IDEAS MOVE'; tag.textContent = T0.slice(0, Math.floor(clamp((u - 2.2) / 0.8) * T0.length * back(u)));
    } };
  };

  // 128 Accordion carousel: a portfolio strip of cards separated by iridescent glass folds (panels rotated in 3D with
  //     a chrome gradient) glides sideways in one continuous camera move, mirrored on a glossy floor
  FX.accordion_carousel = (st) => {
    st.style.background = 'linear-gradient(180deg,#f4f4f6,#e7e8ee)'; const wrap = el(st, `${pos}width:400px;height:250px;perspective:600px`);
    const C = [['Nova', 'linear-gradient(135deg,#ffe9a8,#ff9f6b)'], ['Pulse', 'linear-gradient(135deg,#1b1d3a,#4b3fd1)'], ['Arc', 'repeating-conic-gradient(#3b82f6 0 25%,#eaf2ff 0 50%) 0 0/28px 28px'], ['Tide', 'linear-gradient(135deg,#bff3e6,#2bb3a3)'], ['Mono', 'linear-gradient(135deg,#111,#3a3a3a)'], ['Bloom', 'linear-gradient(135deg,#ffd6ec,#b58cff)'], ['Grid', 'repeating-linear-gradient(90deg,#fff 0 12px,#e8ecf5 12px 13px)']];
    const strip = el(wrap, `${pos}top:60px;height:120px;transform-style:preserve-3d`); const PITCH = 170; const items = [];
    C.forEach(([n, bg], i) => { const x = i * PITCH;
      items.push(el(strip, `${pos}left:${x}px;top:0;width:120px;height:80px;border-radius:6px;background:${bg};box-shadow:0 12px 26px rgba(20,20,40,.18)`, `<div style="position:absolute;left:0;right:0;top:-18px;text-align:center;${RF}font-weight:700;font-size:10px;color:#1a1a22">${n}</div>`));
      const fold = el(strip, `${pos}left:${x + 124}px;top:-6px;width:44px;height:92px;border-radius:4px;background:linear-gradient(90deg,#b9f3ff,#8fa2ff 30%,#e6b8ff 55%,#ffffff 70%,#7fe8ff);box-shadow:0 10px 24px rgba(80,120,255,.25);transform-origin:50% 50%`); fold._i = i; items.push(fold); });
    const floor = el(wrap, `${pos}top:196px;width:400px;height:54px;background:linear-gradient(180deg,rgba(255,255,255,.7),rgba(231,232,238,0))`);
    const mirror = strip.cloneNode(true); mirror.style.top = '232px'; mirror.style.transform = 'scaleY(-1)'; mirror.style.opacity = .18; mirror.style.filter = 'blur(1.5px)'; wrap.insertBefore(mirror, floor);
    const folds = [...strip.children].filter(e => e._i !== undefined), mfolds = [...mirror.children].filter((e, i) => i % 2 === 1);
    return { seek(u) {
      const x = 120 - u * 105; strip.style.transform = `translateX(${x.toFixed(1)}px)`; mirror.style.transform = `translateX(${x.toFixed(1)}px) scaleY(-1)`;
      [...folds, ...mfolds].forEach((f, j) => { const i = j % folds.length, cx = x + i * PITCH + 145, d = (cx - 200) / 200; f.style.transform = `rotateY(${(55 * clamp(d, -1, 1) + 20 * Math.sin(u * 1.5 + i)).toFixed(1)}deg)`; f.style.backgroundPosition = `${(50 + 50 * d).toFixed(0)}% 0`; });
    } };
  };

  // 129 Easing graph: motion that explains itself. Axes draw, a straight line plots "linear = robotic ✗", then an S-curve
  //     plots "ease in-out ✓"; below, a block runs the current curve and leaves spacing ghosts that show the timing
  FX.easing_graph = (st) => {
    st.style.background = '#fbfbfa'; const s = svgEl(st), SER = "font-family:'Accent Serif',Georgia,serif;font-style:italic";
    const ax = sv(s, 'path', { d: 'M60 30 L60 150 L230 150', fill: 'none', stroke: '#222', 'stroke-width': 1.2, pathLength: 1, 'stroke-dasharray': '1 1' });
    const lin = sv(s, 'path', { d: 'M60 150 L230 36', fill: 'none', stroke: '#e5484d', 'stroke-width': 1.8, pathLength: 1, 'stroke-dasharray': '1 1' });
    const ez = sv(s, 'path', { d: 'M60 150 C 130 150, 160 36, 230 36', fill: 'none', stroke: '#2f6bff', 'stroke-width': 2.2, pathLength: 1, 'stroke-dasharray': '1 1' });
    const n1 = el(st, `${pos}left:250px;top:44px;${SER};font-size:14px;color:#e5484d`, 'linear = robotic ✗'), n2 = el(st, `${pos}left:250px;top:84px;${SER};font-size:14px;color:#2f6bff`, 'ease in-out ✓');
    const strike = el(n1, 'position:absolute;left:0;top:9px;height:1.5px;background:#e5484d');
    el(st, `${pos}left:28px;top:36px;${mono}font-size:7px;color:#999;transform:rotate(-90deg);transform-origin:0 0`, ''); el(st, `${pos}left:196px;top:154px;${mono}font-size:7px;color:#999`, 'time'); el(st, `${pos}left:30px;top:26px;${mono}font-size:7px;color:#999`, 'position');
    sv(s, 'line', { x1: 40, y1: 205, x2: 360, y2: 205, stroke: '#ddd', 'stroke-width': 1 }); const ghosts = Array.from({ length: 10 }, () => el(st, `${pos}width:14px;height:14px;border-radius:3px;border:1.2px solid #2f6bff;box-sizing:border-box`)); const blk = el(st, `${pos}width:14px;height:14px;border-radius:3px;background:#111`);
    const dot = sv(s, 'circle', { r: 3, fill: '#111' });
    return { seek(u) {
      ax.style.strokeDashoffset = (1 - smooth((u - 0.1) / 0.4) * back(u)).toFixed(3); lin.style.strokeDashoffset = (1 - smooth((u - 0.5) / 0.5) * back(u)).toFixed(3); ez.style.strokeDashoffset = (1 - smooth((u - 1.7) / 0.6) * back(u)).toFixed(3);
      O(n1, smooth((u - 0.9) / 0.25) * back(u)); O(n2, smooth((u - 2.2) / 0.25) * back(u)); strike.style.width = (104 * smooth((u - 1.5) / 0.25)) + 'px';
      const useEase = u > 1.9, ph = ((u - (useEase ? 2.0 : 0.6)) / 1.3) % 1, f = useEase ? (ph < 0.5 ? 2 * ph * ph : 1 - Math.pow(-2 * ph + 2, 2) / 2) : ph, on = u > 0.6 && back(u) > 0.5;
      T(blk, 40 + 306 * f, 198); O(blk, on ? 1 : 0); ghosts.forEach((g, i) => { const q = i / 9, ff = useEase ? (q < 0.5 ? 2 * q * q : 1 - Math.pow(-2 * q + 2, 2) / 2) : q; T(g, 40 + 306 * ff, 198); O(g, on ? 0.35 : 0); g.style.borderColor = useEase ? '#2f6bff' : '#e5484d'; });
      const path = useEase ? ez : lin, L = path.getTotalLength(), pt = path.getPointAtLength(L * f); dot.setAttribute('cx', pt.x); dot.setAttribute('cy', pt.y); dot.setAttribute('opacity', on ? 1 : 0);
    } };
  };

  // 130 Letter rain: the letters of a word drop from above with spin, land with squash and bounce, and settle in a
  //     stagger; the line above slides in, an underline draws and the accent dot pops. Physical, playful type
  FX.letter_rain = (st) => {
    st.style.background = 'linear-gradient(180deg,#f7f7f5,#ebebe7)'; const W0 = 'MOVE', CW = [62, 56, 52, 50];
    let x = 200 - CW.reduce((a, b) => a + b, 0) / 2; const L = W0.split('').map((ch, i) => { const e = el(st, `${pos}${RF}font-weight:700;font-size:78px;line-height:1;color:#111;transform-origin:50% 100%`, ch); const o = { e, x }; x += CW[i]; return o; });
    const dot = el(st, `${pos}width:13px;height:13px;border-radius:50%;background:#2f6bff;box-shadow:0 0 12px rgba(47,107,255,.6)`), top = el(st, `${pos}left:0;top:66px;width:400px;text-align:center;${RF}font-weight:700;font-size:22px;letter-spacing:-.5px;color:#111`, 'I MAKE THINGS'), ul = el(st, `${pos}left:100px;top:180px;height:3px;border-radius:2px;background:#2f6bff`);
    const shadows = L.map(({ x: lx }) => el(st, `${pos}left:${lx}px;top:176px;width:44px;height:6px;border-radius:50%;background:radial-gradient(closest-side,rgba(0,0,0,.25),rgba(0,0,0,0))`));
    return { seek(u) {
      L.forEach(({ e, x: lx }, i) => { const t0 = 0.3 + i * 0.14, fall = clamp((u - t0) / 0.38), y = -120 + 222 * fall * fall, landed = u > t0 + 0.38, lt = u - t0 - 0.38, bounce = landed ? 18 * Math.exp(-lt * 7) * Math.abs(Math.sin(lt * 14)) : 0, sq = landed ? 1 - 0.18 * Math.exp(-lt * 9) * Math.cos(lt * 22) : 1 + 0.12 * fall;
        const yy = (landed ? 102 - bounce : y) * back(u) + (1 - back(u)) * -120; e.style.transform = `translate(${lx}px,${yy.toFixed(1)}px) rotate(${(landed ? 0 : (1 - fall) * (i % 2 ? 40 : -40)).toFixed(1)}deg) scale(${(1 / Math.sqrt(sq)).toFixed(3)},${sq.toFixed(3)})`; O(e, u > t0 ? 1 : 0);
        O(shadows[i], (u > t0 ? clamp(fall) : 0) * back(u) * (landed ? 1 - bounce / 40 : 0.4)); });
      const tp = presence(u, 1.2, 5.0, { rise: 0, blur: 8 }); O(top, tp.o, tp.blur); T(top, -60 * (1 - tp.o), 0); ul.style.width = (200 * smooth((u - 1.5) / 0.4) * back(u)) + 'px';
      const dk = P(u, 1.7, { response: 0.3, damping: 0.45 }); T(dot, 322, 160, dk); O(dot, clamp(dk * 2));
    } };
  };

  // 131 Floating 3D plus: glossy extruded emerald "+" shapes drift and turn at different depths (near ones large and
  //     defocused, far ones small and sharp); a giant ghost word glows behind an Arabic headline that blurs in word by word
  FX.floating_plus = (st) => {
    st.style.background = 'radial-gradient(90% 90% at 50% 40%,#0f2519,#050b08)';
    const ghost = el(st, `${pos}width:400px;top:30px;text-align:center;${AR}font-weight:900;font-size:120px;color:rgba(120,255,170,.06);filter:blur(1.5px)`, 'الوقت');
    const plusSVG = (id) => `<svg viewBox="0 0 60 60" width="100%" height="100%"><defs><linearGradient id="fpF${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b9ffcf"/><stop offset=".35" stop-color="#39e27f"/><stop offset="1" stop-color="#0f8a45"/></linearGradient></defs><path d="M22 4 H38 A4 4 0 0 1 42 8 V18 H52 A4 4 0 0 1 56 22 V38 A4 4 0 0 1 52 42 H42 V52 A4 4 0 0 1 38 56 H22 A4 4 0 0 1 18 52 V42 H8 A4 4 0 0 1 4 38 V22 A4 4 0 0 1 8 18 H18 V8 A4 4 0 0 1 22 4 Z" transform="translate(3,4)" fill="#07371d"/><path d="M22 4 H38 A4 4 0 0 1 42 8 V18 H52 A4 4 0 0 1 56 22 V38 A4 4 0 0 1 52 42 H42 V52 A4 4 0 0 1 38 56 H22 A4 4 0 0 1 18 52 V42 H8 A4 4 0 0 1 4 38 V22 A4 4 0 0 1 8 18 H18 V8 A4 4 0 0 1 22 4 Z" fill="url(#fpF${id})"/><path d="M22 7 H37 M7 21 H18" stroke="rgba(255,255,255,.7)" stroke-width="1.6" stroke-linecap="round"/></svg>`;
    const PL = [[-20, 150, 92, 0.9], [330, -18, 80, 0.8], [318, 170, 58, 0.45], [40, 8, 34, 0.2], [210, 196, 26, 0.1]].map(([x, y, sz, z], i) => { const e = el(st, `${pos}left:${x}px;top:${y}px;width:${sz}px;height:${sz}px;filter:blur(${(z > 0.6 ? 3 * z : z < 0.25 ? 0.6 : 0).toFixed(1)}px) drop-shadow(0 0 ${8 + 14 * z}px rgba(57,226,127,.35))`, plusSVG(i)); return { e, z, i }; });
    const eyebrow = el(st, `${pos}width:400px;top:86px;text-align:center;${AR}font-weight:700;font-size:10px;color:rgba(170,255,200,.7)`, 'المشكلة •');
    const W = ['ساعات', 'تصميم', 'ومونتاج', 'لكل', 'فيديو'], head = el(st, `${pos}width:400px;top:104px;text-align:center;${AR}font-weight:900;font-size:30px;line-height:1.3;color:#fff`, W.map((w, i) => `<span class="w" style="display:inline-block;${i === 0 ? 'color:#39e27f;text-shadow:0 0 16px rgba(57,226,127,.5)' : ''}">${w}</span>`).join(' '));
    const stars = Array.from({ length: 7 }, (_, i) => el(st, `${pos}left:${hash(i, 1) * 380}px;top:${hash(i, 2) * 230}px;width:6px;height:6px`, '<svg viewBox="0 0 24 24" width="6" height="6"><path d="M12 0 C13 9 15 11 24 12 C15 13 13 15 12 24 C11 15 9 13 0 12 C9 11 11 9 12 0Z" fill="#fff"/></svg>'));
    return { seek(u) {
      PL.forEach(({ e, z, i }) => { const k = S(u, 0.1 + i * 0.06, { response: 0.7, damping: 0.8 }) * back(u); e.style.transform = `translate(${(8 * Math.sin(u * 0.7 + i) * (0.4 + z)).toFixed(1)}px,${(10 * Math.cos(u * 0.6 + i * 2) * (0.4 + z) + (1 - k) * 40).toFixed(1)}px) rotate(${(u * 12 * (i % 2 ? 1 : -1) + i * 20).toFixed(1)}deg) scale(${(0.7 + 0.3 * k).toFixed(3)})`; O(e, k); });
      O(ghost, smooth((u - 0.2) / 0.6) * back(u)); ghost.style.transform = `scale(${(1.08 - 0.08 * smooth(u / 3)).toFixed(3)})`;
      const ep = presence(u, 0.4, 5.0, { rise: 6 }); O(eyebrow, ep.o, ep.blur); head.querySelectorAll('.w').forEach((w, i) => { const p = presence(u, 0.6 + i * 0.12, 5.0, { rise: 10, blur: 12 }); O(w, p.o, p.blur); w.style.transform = `translateY(${p.y}px)`; });
      stars.forEach((e, i) => O(e, (0.3 + 0.7 * Math.abs(Math.sin(u * 2 + i * 1.7))) * back(u)));
    } };
  };

  // 132 Folder absorb: idea chips fly in on arcs (tilting, blurring with speed) and drop into a glossy folder whose front
  //     flap hides them; the folder squashes on each catch and glows. "Every idea, one place"
  FX.folder_absorb = (st) => {
    st.style.background = 'radial-gradient(90% 90% at 50% 30%,#10231a,#050a07)';
    const back2 = el(st, `${pos}left:160px;top:140px;width:80px;height:58px;border-radius:6px;background:linear-gradient(180deg,#1f8f55,#11663b)`, `<i style="position:absolute;left:4px;top:-8px;width:32px;height:12px;border-radius:5px 5px 0 0;background:#1f8f55;display:block"></i>`);
    const CH = ['إطلاق كورس', 'عرض خدمة', 'ترويج', 'قصة عميل', 'منتج جديد', 'درس'];
    const chips = CH.map((t, i) => el(st, `${pos}padding:4px 9px;border-radius:7px;background:linear-gradient(180deg,#2ee07c,#15a656);box-shadow:0 6px 14px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.4);${AR}font-weight:700;font-size:9px;color:#06230f;white-space:nowrap`, t));
    const front = el(st, `${pos}left:156px;top:152px;width:88px;height:50px;border-radius:6px;background:linear-gradient(180deg,rgba(80,230,140,.95),rgba(30,150,85,.95));box-shadow:0 12px 28px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.5);transform-origin:50% 100%`, '<div style="position:absolute;left:34px;top:16px;width:20px;height:16px;border-radius:3px;border:2px solid rgba(6,35,15,.6)"></div>');
    const glow = el(st, `${pos}left:130px;top:110px;width:140px;height:120px;border-radius:50%;background:radial-gradient(closest-side,rgba(57,226,127,.4),rgba(57,226,127,0))`);
    const cap = el(st, `${pos}width:400px;top:214px;text-align:center;${AR}font-weight:900;font-size:17px;color:#fff`, 'فيديو <span style="color:#39e27f">لكل</span> فكرة');
    return { seek(u) {
      const fin = S(u, 0.1, { response: 0.5, damping: 0.75 }) * back(u); O(back2, fin); O(front, fin); let bump = 0;
      chips.forEach((c, i) => { const t0 = 0.5 + i * 0.28, k = clamp((u - t0) / 0.55), sx = 40 + hash(i, 1) * 320, sy = -20 - hash(i, 2) * 20, ex = 200, ey = 150, x = lerp(sx, ex, k), y = lerp(sy, ey, k) - Math.sin(Math.PI * k) * 40;
        const w = c.offsetWidth || 60; T(c, x - w / 2, y, 1 - 0.35 * k, (1 - k) * (hash(i, 3) - 0.5) * 60 + k * 4); c.style.filter = `blur(${(Math.sin(Math.PI * k) * 1.2).toFixed(2)}px)`; O(c, k > 0 && k < 1 ? 1 : 0); const land = u - t0 - 0.55; if (land > 0 && land < 0.3) bump = Math.max(bump, Math.sin(land / 0.3 * Math.PI)); });
      front.style.transform = `scale(${(1 + 0.05 * bump).toFixed(3)},${(1 - 0.08 * bump).toFixed(3)})`; O(glow, (0.3 + 0.7 * bump) * fin);
      const cp = presence(u, 1.2, 5.0, { rise: 10, blur: 8 }); O(cap, cp.o, cp.blur); T(cap, 0, cp.y);
    } };
  };

  FX.LIST.push(
    ['swiss_poster', 'Swiss poster'], ['letter_to_object', 'Letter → object'], ['numeral_repeat', 'Numeral repeat'], ['agent_orchestra', 'Agent orchestra'],
    ['clock_dial', 'Clock-dial time-lapse'], ['layer_stack', 'Isometric layer stack'], ['pixel_logo', 'Pixel logo assemble'], ['accordion_carousel', 'Accordion carousel'],
    ['easing_graph', 'Easing graph'], ['letter_rain', 'Letter rain'], ['floating_plus', 'Floating 3D plus'], ['folder_absorb', 'Folder absorb'],
  );
})();
