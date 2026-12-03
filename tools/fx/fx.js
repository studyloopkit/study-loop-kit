// motion-effects: 24 deterministic motion-design recipes. Every effect is FX[id](stage, opts) -> { seek(u) },
// u = seconds into its 6 s loop (0 and 6 look identical). Pure functions of u: no timers, no CSS transitions.
// Needs lib/motion.js (window.M). Stage = a 400x250 box (position:relative; overflow:hidden).
(() => {
  const { springAt, clamp, lerp, hash, presence } = window.M;
  const LOOP = 6;
  const C = { bg: '#efebe6', card: '#f7f5f2', white: '#ffffff', ink: '#23262e', mute: '#8b909a', line: '#e6e1db', or: '#df7b51', orL: '#f5cdb8', bl: '#a9cff0', blD: '#4f8fd6', dark: '#1f2228', dark2: '#2c3039', green: '#2fa36b' };
  const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const S = (u, t0, s = 'smooth') => (u < t0 ? 0 : springAt(u - t0, 0, 0, 1, s));          // spring 0 -> 1 from t0
  const back = u => 1 - smooth((u - 5.1) / 0.8);                                             // everything returns home for the loop
  const P = (u, t0, s) => S(u, t0, s) * back(u);
  // piecewise spring chain: v0 then retarget at each [t, v]; the whole offset fades home with back()
  const chain = (u, v0, keys, s = 'smooth') => { let v = 0, prev = v0; for (const [t, val] of keys) { v += (val - prev) * S(u, t, s); prev = val; } return v0 + v * back(u); };
  const el = (p, css = '', html = '', tag = 'div') => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (html) e.innerHTML = html; p.appendChild(e); return e; };
  const pos = 'position:absolute;left:0;top:0;';
  const T = (e, x, y, s = 1, r = 0, extra = '') => { e.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) rotate(${r.toFixed(2)}deg) scale(${(+s).toFixed(4)})${extra}`; };
  const O = (e, o, blur = 0) => { e.style.opacity = clamp(o).toFixed(3); e.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : ''; };
  const fmt = n => Math.round(n).toLocaleString('en-US');
  const cursorSVG = '<svg width="22" height="22" viewBox="0 0 40 40"><path d="M7 4v28l7.6-7 4.9 10.8 4.7-2.1-4.9-10.6 10.4-.7z" fill="#fff" stroke="#1f2228" stroke-width="2.4" stroke-linejoin="round"/></svg>';
  const cursor = p => { const c = el(p, pos + 'z-index:20;width:22px;height:22px', cursorSVG); return (x, y, down) => T(c, x, y, down ? 0.85 : 1); };
  const orb = (p, x, y, r, ring = true) => {                     // the orange planet from the brief
    const g = el(p, `${pos}width:${r * 2}px;height:${r * 2}px`);
    el(g, `position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle at 34% 30%,#f7b08c,${C.or} 55%,#b8532c)`);
    if (ring) el(g, `position:absolute;left:${-r * 0.45}px;top:${r * 0.62}px;width:${r * 2.9}px;height:${r * 0.75}px;border:1.6px solid rgba(255,255,255,.75);border-radius:50%;transform:rotate(-14deg)`);
    T(g, x - r, y - r); return g;
  };
  const scene = (p, w, h) => {                                  // sky blobs + orb + dark ground: the recurring illustration
    const s = el(p, `position:relative;width:${w}px;height:${h}px;overflow:hidden;background:#e9e4de`);
    el(s, `position:absolute;left:${w * 0.02}px;top:${h * 0.08}px;width:${w * 0.45}px;height:${h * 0.55}px;border-radius:50%;background:${C.bl};opacity:.8`);
    el(s, `position:absolute;left:${w * 0.55}px;top:${-h * 0.1}px;width:${w * 0.5}px;height:${h * 0.5}px;border-radius:50%;background:#d4e6f6`);
    el(s, `position:absolute;left:0;right:0;bottom:0;height:${h * 0.22}px;background:${C.ink}`);
    orb(s, w * 0.58, h * 0.52, Math.min(w, h) * 0.26); return s;
  };
  const card = (p, css = '') => el(p, `${pos}background:${C.white};border-radius:14px;box-shadow:0 10px 30px rgba(35,38,46,.10),0 1px 0 rgba(35,38,46,.04);${css}`);
  const bar = (p, w, c = C.line, h = 7) => el(p, `height:${h}px;width:${w}px;border-radius:4px;background:${c}`);
  const mono = 'font-family:"JetBrains Mono",monospace;';

  const FX = {};

  // 01 Button -> player: one shape morphs from a pill into a player card (shared element), content swaps inside
  FX.button_player = (st) => {
    st.style.background = C.dark;
    el(st, `${pos}${mono}font-size:12px;color:#8fb8e8;transform:translate(318px,16px)`, 'shape morph');
    const sh = el(st, `${pos}overflow:hidden`); const pill = el(sh, `${pos}width:100%;height:100%;display:flex;align-items:center;gap:8px;padding-left:16px;color:#aeb4c0;font:600 14px Readex Pro`, '▶&nbsp; Preview');
    const pl = el(sh, `${pos}width:340px;height:190px`);
    const th = el(pl, `${pos}left:12px;top:12px;width:316px;height:104px;border-radius:12px;overflow:hidden`); scene(th, 316, 104);
    const pause = el(pl, `${pos}left:36px;top:44px;width:40px;height:40px;border-radius:50%;background:${C.ink};color:#fff;display:flex;align-items:center;justify-content:center;font:700 14px Readex Pro`, '❚❚');
    el(pl, `${pos}left:16px;top:128px;font:600 15px Readex Pro;color:${C.ink}`, 'Spring launch'); const tm = el(pl, `${pos}left:220px;top:130px;${mono}font-size:12px;color:${C.mute}`);
    el(pl, `${pos}left:16px;top:160px;width:308px;height:5px;border-radius:3px;background:${C.line}`); const fill = el(pl, `${pos}left:16px;top:160px;height:5px;border-radius:3px;background:${C.or}`); const knob = el(pl, `${pos}top:153px;width:18px;height:18px;border-radius:50%;background:#fff;border:3px solid ${C.or};box-sizing:border-box`);
    const cur = cursor(st);
    return { seek(u) {
      const k = P(u, 1.0, { response: 0.5, damping: 0.78 });
      const x = lerp(20, 30, k), y = lerp(18, 50, k), w = lerp(122, 340, k), h = lerp(40, 190, k), r = lerp(20, 18, k);
      Object.assign(sh.style, { width: w + 'px', height: h + 'px', borderRadius: r + 'px', background: `rgb(${lerp(58, 255, k)},${lerp(61, 255, k)},${lerp(69, 255, k)})` }); T(sh, x, y);
      O(pill, 1 - k * 3); const c = presence(u, 1.35, 5.1, { rise: 8 }); O(pl, c.o, c.blur); T(pl, 0, c.y);
      const prog = clamp((u - 1.6) / 3.2) * back(u); fill.style.width = 308 * (0.2 + 0.5 * prog) + 'px'; knob.style.left = 16 + 308 * (0.2 + 0.5 * prog) - 9 + 'px';
      const sec = Math.floor(8 + 21 * (0.2 + 0.5 * prog) * 2); tm.textContent = `0:${String(Math.min(sec, 42)).padStart(2, '0')} / 0:42`;
      O(pause, c.o * (u > 3.2 && u < 3.7 ? 0.4 : 1));
      cur(chain(u, 250, [[0.2, 70], [4.2, 170]]), chain(u, 190, [[0.2, 34], [4.2, 150]]), Math.abs(u - 0.9) < 0.08);
    } };
  };

  // 02 Search -> results: typed query, results stagger in with springs, the best match gets focus
  FX.search_results = (st) => {
    st.style.background = C.card;
    const bx = card(st, 'left:20px;top:16px;width:360px;height:44px;border-radius:22px;display:flex;align-items:center;gap:10px;padding:0 16px;box-sizing:border-box');
    bx.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24"><circle cx="10" cy="10" r="6.5" fill="none" stroke="#23262e" stroke-width="2.4"/><path d="M15 15l5 5" stroke="#23262e" stroke-width="2.4" stroke-linecap="round"/></svg>';
    const q = el(bx, `font:500 16px Readex Pro;color:${C.ink};white-space:nowrap`); const caret = el(bx, `width:2px;height:20px;background:${C.or};margin-left:-8px`);
    const R = [['Spring launch email', 'Email · 48% opens', C.or], ['Spring reel cut', 'Reel · 21k views', C.bl], ['Spring landing page', 'Page · 6.2% signups', C.ink]];
    const rows = R.map(([a, b, c], i) => { const r = card(st, `left:20px;top:${74 + i * 58}px;width:360px;height:50px;border-radius:12px;display:flex;align-items:center;gap:12px;padding:0 12px;box-sizing:border-box`);
      el(r, `width:30px;height:30px;border-radius:8px;background:${c}`); el(r, '', `<div style="font:600 14px Readex Pro;color:${C.ink}">${a}</div><div style="font:400 11.5px Readex Pro;color:${C.mute}">${b}</div>`); return r; });
    const text = 'spring campaign';
    return { seek(u) {
      const n = Math.round(clamp((u - 0.35) / 1.2) * text.length * back(u)); q.textContent = text.slice(0, n); O(caret, Math.floor(u * 2.2) % 2 ? 0.15 : 1);
      rows.forEach((r, i) => { const p = presence(u, 1.7 + i * 0.07, 5.1 - i * 0.04, { rise: 16, enter: 0.26 }); O(r, p.o, p.blur); const f = P(u, 3.0, 'snappy') * (i === 0);
        T(r, 0, p.y, p.s * (1 + 0.025 * f)); r.style.boxShadow = f > 0.02 ? `0 0 0 ${2 * f}px ${C.or}, 0 14px 30px rgba(223,123,81,${0.25 * f})` : ''; });
    } };
  };

  // 03 Card -> workspace: a small brief card grows into the workspace (shared element); the origin stays as a ghost
  FX.card_workspace = (st) => {
    st.style.background = C.card;
    const ghost = el(st, `${pos}left:24px;top:168px;width:112px;height:66px;border:1.6px dashed #c9c3bb;border-radius:12px;box-sizing:border-box`);
    el(ghost, `${pos}${mono}font-size:11px;color:${C.mute};transform:translate(10px,10px)`, 'Q3 brief');
    const side = el(st, `${pos}left:20px;top:22px;width:40px;height:150px`); const dots = [0, 1, 2, 3].map(i => { const d = el(side, `${pos}left:6px;top:${10 + i * 28}px;width:8px;height:8px;border-radius:50%;background:${i === 1 ? C.or : '#c9c3bb'}`); el(side, `${pos}left:20px;top:${11 + i * 28}px;width:16px;height:5px;border-radius:3px;background:${i === 1 ? C.or : '#d8d2ca'}`); return d; });
    el(st, `${pos}${mono}font-size:11px;color:${C.mute};transform:translate(320px,14px)`, 'Q3 brief');
    const w = card(st, 'overflow:hidden'); const hd = el(w, `${pos}left:14px;top:12px;font:600 15px Readex Pro;color:${C.ink};white-space:nowrap`, 'Launch plan'); const ln = el(w, `${pos}left:14px;top:36px;width:170px;height:6px;border-radius:3px;background:${C.line}`);
    const img = el(w, `${pos}left:14px;top:52px;width:250px;height:92px;border-radius:10px;overflow:hidden`); scene(img, 250, 92);
    const chips = ['Draft', '3 edits'].map((c, i) => el(st, `${pos}padding:5px 10px;border-radius:8px;background:${i ? C.line : '#d8e8f7'};font:600 12px Readex Pro;color:${C.ink}`, c));
    return { seek(u) {
      const k = P(u, 0.9, { response: 0.55, damping: 0.82 });
      const x = lerp(24, 92, k), y = lerp(168, 30, k), W = lerp(112, 280, k), H = lerp(66, 170, k);
      T(w, x, y); w.style.width = W + 'px'; w.style.height = H + 'px'; O(hd, 1); hd.style.fontSize = lerp(12, 15, k) + 'px'; O(img, smooth((k - 0.4) / 0.6)); O(ln, k);
      O(ghost, 0.35 + 0.65 * k); O(side, smooth((u - 1.3) / 0.4) * back(u));
      chips.forEach((c, i) => { const p = presence(u, 1.6 + i * 0.1, 5.1, { rise: 10 }); O(c, p.o, p.blur); T(c, 104 + i * 62, 212 + p.y, p.s); });
    } };
  };

  // 04 Tabs -> panels: a liquid indicator (leading edge fast, trailing edge soft) and a blurred content swap
  FX.tabs_panels = (st) => {
    st.style.background = C.card;
    const tabs = ['Reels', 'Posts', 'Email'], X = [22, 110, 198], Wd = [80, 80, 80];
    const bar0 = el(st, `${pos}left:16px;top:14px;width:270px;height:40px;border-radius:20px;border:1.4px dashed #d3cdc5`);
    const ind = el(st, `${pos}top:18px;height:32px;border-radius:16px;background:${C.ink}`);
    const lbl = tabs.map((t, i) => el(st, `${pos}top:25px;left:${X[i]}px;width:${Wd[i]}px;text-align:center;font:600 14px Readex Pro`, t));
    const pan = card(st, 'left:16px;top:66px;width:368px;height:170px');
    const DATA = { Reels: [['Launch teaser', '8.4k', C.or], ['Behind the scenes', '5.1k', C.bl], ['Tutorial #3', '2.2k', C.ink]], Posts: [['AI stack carousel', '2.1k', C.or], ['Prompt pack post', '1.4k', C.bl], ['Weekly recap', '980', C.ink]], Email: [['Spring launch', '48%', C.or], ['Win-back', '31%', C.bl], ['Newsletter #12', '27%', C.ink]] };
    const panes = tabs.map(t => { const g = el(pan, `${pos}width:100%;height:100%`); el(g, `${pos}left:16px;top:14px;font:600 15px Readex Pro;color:${C.ink}`, `${t} this week`); el(g, `${pos}left:320px;top:12px;padding:2px 7px;border-radius:7px;background:#fbe3d8;color:${C.or};font:600 12px Readex Pro`, '12');
      DATA[t].forEach(([a, n, c], i) => { el(g, `${pos}left:16px;top:${48 + i * 38}px;width:26px;height:26px;border-radius:7px;background:${c}`); el(g, `${pos}left:52px;top:${50 + i * 38}px;font:600 13.5px Readex Pro;color:${C.ink}`, a); el(g, `${pos}left:52px;top:${68 + i * 38}px;width:${90 - i * 14}px;height:4px;border-radius:2px;background:${C.line}`); el(g, `${pos}left:318px;top:${52 + i * 38}px;${mono}font-size:12px;color:${C.mute}`, n); }); return g; });
    const keys = [[1.0, 1], [2.6, 2], [4.0, 1]];
    const edge = (u, lead) => { let v = 0, prev = 0; for (const [t, k] of keys) { const fwd = k > prev; v += (k - prev) * S(u, t + (fwd === lead ? 0 : 0.06), fwd === lead ? 'snappy' : 'soft'); prev = k; } return v * back(u); };
    return { seek(u) {
      const a = edge(u, true), b = edge(u, false), l = Math.min(a, b), r = Math.max(a, b);
      T(ind, lerp(X[0], X[1], clamp(l)) + (l > 1 ? (l - 1) * (X[2] - X[1]) : 0) - 6, 0); ind.style.width = (Wd[0] + 12 + (r - l) * 88) + 'px';
      const idx = u < 1.0 || u > 5.3 ? 0 : u < 2.6 ? 1 : u < 4.0 ? 2 : 1;
      lbl.forEach((e, i) => { e.style.color = i === idx ? '#fff' : C.mute; });
      const sw = [[0, 1.0], [1.0, 2.6], [2.6, 4.0], [4.0, 5.3], [5.3, 99]];
      panes.forEach((g, i) => { let o = 0, bl = 0; sw.forEach(([a0, b0], k) => { const ti = [0, 1, 2, 1, 0][k]; if (ti !== i) return; const p = presence(u, a0 - (k ? 0 : 1), b0, { enter: 0.18, exit: 0.1, blur: 8, rise: 8 }); if (p.o > o) { o = p.o; bl = p.blur; } }); O(g, o, bl); });
    } };
  };

  // 05 Chart morph: every point springs to the next dataset with a stagger; the badge rides the peak
  FX.chart_morph = (st) => {
    st.style.background = C.card;
    el(st, `${pos}left:18px;top:14px;font:600 15px Readex Pro;color:${C.ink}`, 'Weekly reach'); el(st, `${pos}left:318px;top:16px;font:400 11px Readex Pro;color:${C.mute}`, 'illustrative');
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'); svg.setAttribute('width', 400); svg.setAttribute('height', 250); svg.style.cssText = pos; st.appendChild(svg);
    const mk = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); svg.appendChild(e); return e; };
    const days = ['M', 'T', 'W', 'T', 'F', 'S'], xs = days.map((_, i) => 40 + i * 64);
    const bars = xs.map(x => mk('rect', { x: x - 14, width: 28, rx: 5, fill: '#dbe9f6' }));
    days.forEach((d, i) => { const t = mk('text', { x: xs[i], y: 236, 'text-anchor': 'middle', fill: C.mute, 'font-size': 12, 'font-family': 'Readex Pro' }); t.textContent = d; });
    const area = mk('path', { fill: 'rgba(79,143,214,.10)' }), line = mk('path', { fill: 'none', stroke: C.ink, 'stroke-width': 2.6, 'stroke-linejoin': 'round' });
    const dots = xs.map(() => mk('circle', { r: 5.5, fill: '#fff', stroke: C.ink, 'stroke-width': 2.4 }));
    const badge = el(st, `${pos}padding:3px 8px;border-radius:7px;background:${C.ink};color:#fff;${mono}font-size:12px;font-weight:700`);
    const D = [[40, 62, 50, 70, 58, 80], [64, 48, 72, 56, 86, 74], [52, 70, 60, 88, 66, 92]];
    return { seek(u) {
      const ys = xs.map((_, i) => { let v = D[0][i]; [[1.1, 1], [2.9, 2]].forEach(([t, k]) => { v += (D[k][i] - D[k - 1][i]) * S(u, t + i * 0.045, { response: 0.5, damping: 0.72 }); }); return D[0][i] + (v - D[0][i]) * back(u); });
      const py = v => 210 - v * 1.7, P2 = xs.map((x, i) => [x, py(ys[i])]);
      let d = `M${P2[0][0]},${P2[0][1]}`; for (let i = 1; i < P2.length; i++) { const [x0, y0] = P2[i - 1], [x1, y1] = P2[i], cx = (x0 + x1) / 2; d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`; }
      line.setAttribute('d', d); area.setAttribute('d', d + ` L${xs[5]},212 L${xs[0]},212 Z`);
      dots.forEach((c, i) => { c.setAttribute('cx', P2[i][0]); c.setAttribute('cy', P2[i][1]); }); bars.forEach((b, i) => { const h = ys[i] * 1.2; b.setAttribute('y', 212 - h); b.setAttribute('height', h); });
      let mi = 0; ys.forEach((v, i) => { if (v > ys[mi]) mi = i; }); badge.textContent = Math.round(ys[mi]); T(badge, P2[mi][0] - 16, P2[mi][1] - 36);
    } };
  };

  // 06 Dashboard zoom: focus brackets pick a card, the camera zooms into it, the KPI counts and its sparkline draws
  FX.dashboard_zoom = (st) => {
    st.style.background = C.card;
    const cam = el(st, `${pos}width:400px;height:250px;transform-origin:0 0`);
    el(cam, `${pos}left:30px;top:16px;width:120px;height:8px;border-radius:4px;background:#d8d2ca`); el(cam, `${pos}left:360px;top:14px;width:12px;height:12px;border-radius:50%;background:#d8d2ca`);
    [[30, 36], [150, 36], [270, 36]].forEach(([x, y]) => { const c = card(cam, `left:${x}px;top:${y}px;width:104px;height:44px;border-radius:9px`); el(c, `${pos}left:10px;top:12px;width:60px;height:6px;border-radius:3px;background:#d8d2ca`); el(c, `${pos}left:10px;top:26px;width:40px;height:6px;border-radius:3px;background:${C.line}`); });
    const kpi = card(cam, 'left:40px;top:96px;width:320px;height:136px;border-radius:12px');
    el(kpi, `${pos}left:18px;top:14px;font:500 14px Readex Pro;color:${C.mute}`, 'Signups'); const chip = el(kpi, `${pos}left:258px;top:12px;padding:2px 7px;border-radius:7px;background:#fbe3d8;color:${C.or};font:600 12px Readex Pro`, '+18%');
    const num = el(kpi, `${pos}left:18px;top:34px;font:600 38px Readex Pro;color:${C.ink};letter-spacing:-1px`);
    const NS = 'http://www.w3.org/2000/svg', sv = document.createElementNS(NS, 'svg'); sv.setAttribute('width', 300); sv.setAttribute('height', 50); sv.style.cssText = pos + 'left:14px;top:82px'; kpi.appendChild(sv);
    const sp = document.createElementNS(NS, 'path'); sp.setAttribute('d', 'M4 38 C 40 40, 70 30, 100 32 S 150 44, 180 30 S 240 12, 290 8'); sp.setAttribute('fill', 'none'); sp.setAttribute('stroke', C.blD); sp.setAttribute('stroke-width', 3); sp.setAttribute('stroke-linecap', 'round'); sp.setAttribute('pathLength', 1); sp.setAttribute('stroke-dasharray', '1 1'); sv.appendChild(sp);
    const dot = el(kpi, `${pos}width:10px;height:10px;border-radius:50%;background:${C.blD}`);
    const br = [0, 1, 2, 3].map(i => el(st, `${pos}width:16px;height:16px;border-color:${C.or};border-style:solid;border-width:${i < 2 ? 3 : 0}px ${i % 2 ? 3 : 0}px ${i < 2 ? 0 : 3}px ${i % 2 ? 0 : 3}px`));
    return { seek(u) {
      const f = P(u, 0.5, 'snappy'), z = P(u, 1.25, { response: 0.7, damping: 1 }), s = 1 + 0.2 * z;
      cam.style.transform = `translate(${lerp(0, -40 * s + 40 - 8, z)}px,${lerp(0, -96 * s + 70, z)}px) scale(${s})`;
      [[40, 96], [344, 96], [40, 216], [344, 216]].forEach(([x, y], i) => { const k = 1 - f; T(br[i], x + (i % 2 ? 12 : -12) * k - 2, y + (i < 2 ? -12 : 12) * k - 2); O(br[i], f * (1 - z)); });
      const c = 12480 * (1 - Math.pow(1 - clamp((u - 1.6) / 1.4), 3)) * back(u); num.textContent = fmt(c); O(chip, P(u, 2.9, 'snappy')); T(chip, 0, 0, 0.6 + 0.4 * P(u, 2.9, { response: 0.4, damping: 0.55 }));
      const d = clamp((u - 1.7) / 1.5) * back(u); sp.style.strokeDashoffset = (1 - d).toFixed(4); const pt = sp.getPointAtLength(sp.getTotalLength() * d); T(dot, pt.x + 14 - 5, pt.y + 82 - 5); O(dot, d > 0.02 ? 1 : 0);
    } };
  };

  // 07 Spring stack: the top card is thrown off, the deck springs forward, the new top card gets a check
  FX.spring_stack = (st) => {
    st.style.background = C.card;
    const NS = 'http://www.w3.org/2000/svg'; const cb = card(st, 'left:318px;top:12px;width:66px;height:40px;border-radius:9px');
    cb.innerHTML = '<svg width="66" height="40"><path d="M8 30 C 20 30, 22 6, 32 10 S 44 26, 58 16" fill="none" stroke="#df7b51" stroke-width="2.4"/><circle cx="58" cy="16" r="3" fill="#23262e"/></svg>';
    const cards = [0, 1, 2].map(i => { const c = card(st, 'width:150px;height:170px;border-radius:14px;overflow:hidden;border:1px solid #ece7e1'); const im = el(c, `${pos}left:8px;top:8px;width:134px;height:88px;border-radius:9px;overflow:hidden`); scene(im, 134, 88);
      el(c, `${pos}left:12px;top:104px;font:600 15px Readex Pro;color:${C.ink}`, ['Summer kit', 'Autumn set', 'Winter drop'][i]); el(c, `${pos}left:12px;top:128px;font:500 13px Readex Pro;color:${C.mute}`, ['£24', '£31', '£18'][i]); return c; });
    const chk = el(st, `${pos}width:30px;height:30px;border-radius:50%;background:${C.ink};color:#fff;display:flex;align-items:center;justify-content:center;font:700 15px Readex Pro;z-index:9`, '✓');
    const slot = k => ({ x: 128 + k * 14, y: 40 + k * -8, r: [-2, -8, 7][k], s: 1 - k * 0.05, z: 10 - k });
    return { seek(u) {
      const t1 = S(u, 1.2, { response: 0.5, damping: 0.62 }) * back(u), fly = clamp((u - 1.0) / 0.5) * back(u);
      cards.forEach((c, i) => { let x, y, r, s, z;
        if (i === 0) { const a = slot(0); x = a.x + 260 * smooth(fly); y = a.y - 90 * smooth(fly); r = a.r + 28 * fly; s = a.s; z = 11; O(c, 1 - smooth((fly - 0.6) / 0.4)); }
        else { const a = slot(i), b = slot(i - 1); x = lerp(a.x, b.x, t1); y = lerp(a.y, b.y, t1); r = lerp(a.r, b.r, t1); s = lerp(a.s, b.s, t1); z = a.z; O(c, 1); }
        T(c, x, y, s, r); c.style.zIndex = z; });
      const cp = P(u, 1.9, { response: 0.4, damping: 0.5 }); const b = slot(0); T(chk, b.x + 108, b.y + 124, cp); O(chk, cp > 0.02 ? 1 : 0);
    } };
  };

  // 08 Magnetic dock: icons magnify with a gaussian falloff around the cursor and push neighbours aside; tooltip follows
  FX.magnetic_dock = (st) => {
    st.style.background = C.dark;
    const NS = 'http://www.w3.org/2000/svg'; const sv = document.createElementNS(NS, 'svg'); sv.setAttribute('width', 400); sv.setAttribute('height', 250); sv.style.cssText = pos; st.appendChild(sv);
    const pth = document.createElementNS(NS, 'path'); pth.setAttribute('fill', 'none'); pth.setAttribute('stroke', 'rgba(255,255,255,.35)'); pth.setAttribute('stroke-dasharray', '3 5'); pth.setAttribute('stroke-width', 1.6); sv.appendChild(pth);
    const dock = el(st, `${pos}left:30px;top:170px;width:340px;height:52px;border-radius:26px;background:${C.dark2}`);
    const cols = ['#e8e8ea', C.blD, C.or, '#f2f2f4', C.ink, C.bl, '#e8e8ea'], glyph = ['◯', '▢', '▶', '▮▮', '≡', '◉', '△'];
    const ic = cols.map((c, i) => el(st, `${pos}width:30px;height:30px;border-radius:9px;background:${c};color:${i === 4 ? '#fff' : C.ink};display:flex;align-items:center;justify-content:center;font:700 13px Readex Pro;transform-origin:50% 100%`, glyph[i]));
    const tip = el(st, `${pos}padding:5px 12px;border-radius:9px;background:#fff;color:${C.ink};font:600 14px Readex Pro;white-space:nowrap`, 'Focus');
    const cur = cursor(st);
    return { seek(u) {
      const cx = chain(u, 40, [[0.4, 150], [1.6, 262], [3.4, 320], [4.4, 262]], 'soft'); let x = 48; const sz = ic.map((_, i) => 30 * (1 + 0.75 * Math.exp(-Math.pow((48 + i * 44 + 15 - cx) / 46, 2))));
      const total = sz.reduce((a, b) => a + b, 0) + 14 * 6; x = 200 - total / 2;
      ic.forEach((e, i) => { const s = sz[i] / 30; T(e, x + (sz[i] - 30) / 2, 181 - (sz[i] - 30), s); x += sz[i] + 14; });
      const hov = 5, hx = 200 - total / 2 + sz.slice(0, hov).reduce((a, b) => a + b, 0) + 14 * hov + sz[hov] / 2;
      const tp = presence(u, 1.9, 4.9, { rise: 6 }); O(tip, tp.o, tp.blur); T(tip, hx - 32, 181 - sz[hov] - 44 + tp.y);
      pth.setAttribute('d', `M20 120 C 90 120, 110 110, 150 90 S 230 30, 270 40 S 330 120, 390 120`); pth.style.strokeDashoffset = (-u * 12).toFixed(1);
      cur(cx - 6, 196, Math.abs(u - 2.2) < 0.08);
    } };
  };

  // 09 Masked type: letters rise through a baseline mask; the fill is an image, not a colour
  FX.masked_type = (st) => {
    st.style.background = C.card;
    el(st, `${pos}left:20px;top:14px;${mono}font-size:12px;color:${C.mute};letter-spacing:2px`, 'ISSUE 05'); el(st, `${pos}left:330px;top:14px;font:500 12px Readex Pro;color:${C.mute}`, 'Autumn');
    const mask = el(st, `${pos}left:0;top:44px;width:400px;height:96px;overflow:hidden;display:flex;justify-content:center`);
    const L = 'OPUS'.split('').map((ch, i) => el(mask, `display:inline-block;font:700 88px Readex Pro;line-height:96px;background:linear-gradient(180deg,${C.bl} 0 38%,#e9e4de 38% 55%,${C.or} 55% 78%,${C.ink} 78%);-webkit-background-clip:text;background-clip:text;color:transparent;letter-spacing:-2px`, ch));
    const sub = el(st, `${pos}width:400px;text-align:center;top:150px;font:600 30px Readex Pro;color:${C.ink}`, 'in motion');
    const rule = el(st, `${pos}left:100px;top:192px;height:2px;background:${C.ink}`); const cap = el(st, `${pos}width:400px;text-align:center;top:204px;font:400 12px Readex Pro;color:${C.mute}`, 'rising through the mask');
    return { seek(u) {
      L.forEach((e, i) => { const k = P(u, 0.4 + i * 0.09, { response: 0.55, damping: 0.8 }); T(e, 0, 100 * (1 - k)); });
      const sp = presence(u, 1.1, 5.0, { rise: 16 }); O(sub, sp.o, sp.blur); T(sub, 0, sp.y); rule.style.width = 200 * smooth((u - 1.4) / 0.6) * back(u) + 'px'; const cp = presence(u, 1.8, 5.0); O(cap, cp.o, cp.blur);
    } };
  };

  // 10 Elastic type: grab one letter and pull; it stretches with rubber-band resistance and snaps back with overshoot
  FX.elastic_type = (st) => {
    st.style.background = C.dark;
    const ax = el(st, `${pos}left:236px;top:16px;${mono}font-size:12px;color:#8fb8e8`);
    const word = 'STRETCH', xs = [36, 84, 132, 178, 222, 270, 318];
    const L = word.split('').map((ch, i) => el(st, `${pos}top:0;font:700 52px Readex Pro;color:${i === 3 ? C.or : '#fff'};transform-origin:50% 100%;line-height:1`, ch));
    el(st, `${pos}left:24px;top:162px;width:352px;height:1.5px;background:#555b66`); el(st, `${pos}left:24px;top:168px;${mono}font-size:11px;color:#7d8491`, 'baseline');
    el(st, `${pos}width:400px;text-align:center;top:186px;font:700 24px Readex Pro;color:#4a505b;letter-spacing:2px`, 'STRETCH'); el(st, `${pos}width:400px;text-align:center;top:216px;${mono}font-size:11px;color:#6b717c`, 'at rest');
    const knob = el(st, `${pos}width:14px;height:14px;border-radius:50%;border:2px solid #fff;box-sizing:border-box`); const cur = cursor(st);
    const pull = u => { const a = 1.0, r = 2.6; if (u < a) return 0; const raw = clamp((u - a) / 1.2) * 70; const rub = 70 * (1 - 1 / (raw / 70 * 0.9 + 1)) * 1.6; if (u < r) return rub; const v0 = 0; return springAt(u - r, 70 * (1 - 1 / (0.9 + 1)) * 1.6, v0, 0, { response: 0.45, damping: 0.35 }) * back(u); };
    return { seek(u) {
      const p = pull(u); L.forEach((e, i) => { const k = Math.exp(-Math.pow((i - 3) / 1.1, 2)); const sy = 1 + (p / 52) * k; T(e, xs[i], 110 - 52 * 0.2, 1, 0, ` scale(${(1 - 0.18 * (sy - 1)).toFixed(3)},${sy.toFixed(3)})`); });
      ax.textContent = `wdth ${Math.round(62 - p * 0.3)} wght ${Math.round(700 + p * 2)}`;
      const gy = 110 - 52 * 0.2 - p - 6; T(knob, xs[3] + 8, gy - 4); O(knob, u > 0.9 && u < 2.7 ? 1 : 0); cur(xs[3] + 16, gy, u > 1.0 && u < 2.6);
    } };
  };

  // 11 Text -> layout: the headline flies from a centred title into an editorial layout; image and quote assemble around it
  FX.text_layout = (st) => {
    st.style.background = C.card;
    const top = el(st, `${pos}left:16px;top:12px;width:368px;height:26px;border:1.4px dashed #d3cdc5;border-radius:8px;box-sizing:border-box;font:400 12px Readex Pro;color:${C.mute};padding:5px 10px`, 'Design that moves people');
    const kick = el(st, `${pos}${mono}font-size:12px;color:${C.or};letter-spacing:2px;font-weight:700`);
    const h = el(st, `${pos}font:700 22px Readex Pro;color:${C.ink};line-height:1.15;white-space:nowrap;transform-origin:0 0`, 'Design that<br>moves people');
    const im = el(st, `${pos}width:118px;height:112px;border-radius:12px;overflow:hidden`); scene(im, 118, 112);
    const ls = [0, 1, 2].map(i => el(st, `${pos}left:20px;top:${140 + i * 12}px;height:5px;border-radius:3px;background:${C.line}`));
    const q = card(st, `left:24px;top:186px;width:352px;height:42px;border-radius:12px;display:flex;align-items:center;justify-content:center;font:600 13.5px Readex Pro;color:${C.ink}`); q.textContent = '“Motion explains the change.”';
    return { seek(u) {
      const k = P(u, 0.8, { response: 0.6, damping: 0.85 });
      T(h, lerp(92, 20, k), lerp(96, 76, k), lerp(1.45, 1, k));
      const kt = 'FIELD NOTES', n = Math.round(clamp((u - 1.3) / 0.6) * kt.length * back(u)); kick.textContent = kt.slice(0, n); T(kick, 20, 54);
      const ip = P(u, 1.2, { response: 0.5, damping: 0.75 }); T(im, lerp(420, 262, ip), 50); O(im, 1);
      ls.forEach((e, i) => { e.style.width = [210, 180, 140][i] * smooth((u - 1.6 - i * 0.1) / 0.5) * back(u) + 'px'; });
      const qp = presence(u, 2.3, 5.0, { rise: 18 }); O(q, qp.o, qp.blur); T(q, 0, qp.y, qp.s); O(top, 0.5 + 0.5 * k);
    } };
  };

  // 12 Image reveal: a clip mask opens from a line; the image inside settles from 1.25x (parallax zoom-out)
  FX.image_reveal = (st) => {
    st.style.background = C.card;
    const fr = el(st, `${pos}left:14px;top:12px;width:372px;height:226px;border-radius:14px;overflow:hidden`); const inner = el(fr, `${pos}width:372px;height:226px;transform-origin:50% 50%`); scene(inner, 372, 226);
    const tag = el(st, `${pos}left:26px;top:24px;padding:5px 11px;border-radius:9px;background:#fff;font:600 13px Readex Pro;color:${C.ink}`, 'New drop');
    return { seek(u) {
      const a = P(u, 0.3, { response: 0.45, damping: 1 }), b = P(u, 0.75, { response: 0.6, damping: 0.95 });
      const ih = 50 * (1 - a * 0.985), iw = 50 * (1 - b); fr.style.clipPath = `inset(${ih.toFixed(2)}% ${iw.toFixed(2)}% ${ih.toFixed(2)}% ${iw.toFixed(2)}% round 14px)`;
      inner.style.transform = `scale(${(1.25 - 0.25 * P(u, 0.75, 'slow')).toFixed(4)})`; const tp = P(u, 1.6, { response: 0.4, damping: 0.55 }); T(tag, 0, 0, tp); O(tag, tp > 0.02 ? 1 : 0);
    } };
  };

  // 13 Perspective shift: flat overlapping screens rotate into 3D and fan out in depth (parallax by z)
  FX.perspective_shift = (st) => {
    st.style.background = C.card; st.style.perspective = '900px';
    const world = el(st, `${pos}width:400px;height:250px;transform-style:preserve-3d`);
    const scr = [0, 1, 2].map(i => { const c = card(world, 'width:210px;height:130px;border-radius:12px;padding:12px;box-sizing:border-box;backface-visibility:hidden');
      el(c, '', `<div style="display:flex;gap:8px;align-items:center"><div style="width:22px;height:22px;border-radius:6px;background:${[C.ink, C.or, C.bl][i]}"></div><div style="width:90px;height:7px;border-radius:4px;background:#d8d2ca"></div></div>`);
      [150, 120, 170, 90].forEach((w, k) => el(c, `margin-top:10px;height:6px;width:${w}px;border-radius:3px;background:${k === 2 && i === 0 ? C.or : C.line}`)); return c; });
    const ind = el(st, `${pos}left:336px;top:40px;width:4px;height:60px;border-radius:2px;background:${C.blD}`);
    return { seek(u) {
      const k = P(u, 0.8, { response: 0.8, damping: 0.9 });
      scr.forEach((c, i) => { const z = (2 - i) * 70 * k - 60 * k, x = 94 + (i - 1) * 40 * (1 - k) + (i - 1) * -26 * k, y = 58 + (i - 1) * 22 * (1 - k) + (i - 1) * 10 * k;
        c.style.transform = `translate3d(${x}px,${y}px,${z}px) rotateY(${(-34 * k).toFixed(2)}deg) rotateX(${(22 * k).toFixed(2)}deg) rotateZ(${(-4 * k).toFixed(2)}deg)`; c.style.zIndex = 3 - i; });
      T(ind, 0, 60 * smooth((u - 1.5) / 2) * back(u)); O(ind, k);
    } };
  };

  // 14 Glass focus: a glass lens slides row to row; the focused row is crisp and lifted, the rest blur back
  FX.glass_focus = (st) => {
    st.style.background = C.card;
    const pn = card(st, 'left:20px;top:10px;width:360px;height:230px;border-radius:14px');
    el(pn, `${pos}left:16px;top:14px;font:600 15px Readex Pro;color:${C.ink}`, 'Campaign report'); el(pn, `${pos}left:334px;top:18px;width:9px;height:9px;border-radius:50%;background:${C.or}`);
    const R = [['Open rate', '48%'], ['Click rate', '6.2%'], ['Replies', '31'], ['Unsubscribes', '0.3%'], ['Revenue', '£4.2k']];
    const rows = R.map(([a, b], i) => { const r = el(pn, `${pos}left:16px;top:${48 + i * 35}px;width:328px;height:30px;display:flex;justify-content:space-between;align-items:center;font:500 14px Readex Pro;color:${C.ink};padding:0 12px;box-sizing:border-box`); r.innerHTML = `<span>${a}</span><span style="font-weight:700">${b}</span>`; return r; });
    const lens = el(pn, `${pos}left:10px;width:340px;height:34px;border-radius:17px;border:1.5px solid rgba(79,143,214,.55);background:rgba(169,207,240,.14);box-shadow:inset 0 1px 0 rgba(255,255,255,.9),0 8px 18px rgba(79,143,214,.18)`);
    return { seek(u) {
      const f = chain(u, 2, [[1.0, 0], [2.2, 4], [3.4, 2]], { response: 0.5, damping: 0.78 });
      T(lens, 0, 46 + f * 35); rows.forEach((r, i) => { const d = Math.abs(i - f), c = clamp(1 - d); O(r, 0.35 + 0.65 * c, 2.6 * (1 - c)); T(r, 0, 0, 1 + 0.04 * c); });
    } };
  };

  // 15 Flowing paths: a node graph draws itself; pulses travel the edges and light the target when they arrive
  FX.flowing_paths = (st) => {
    st.style.background = C.dark;
    const NS = 'http://www.w3.org/2000/svg', sv = document.createElementNS(NS, 'svg'); sv.setAttribute('width', 400); sv.setAttribute('height', 250); sv.style.cssText = pos; st.appendChild(sv);
    const N = { Brief: [58, 125], Email: [200, 42], Reel: [200, 125], Post: [200, 208], Report: [338, 125] };
    const E = [['Brief', 'Email'], ['Brief', 'Reel'], ['Brief', 'Post'], ['Email', 'Report'], ['Reel', 'Report'], ['Post', 'Report']];
    const paths = E.map(([a, b]) => { const [x0, y0] = N[a], [x1, y1] = N[b], mx = (x0 + x1) / 2; const p = document.createElementNS(NS, 'path'); p.setAttribute('d', `M${x0},${y0} C${mx},${y0} ${mx},${y1} ${x1},${y1}`); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'rgba(169,207,240,.55)'); p.setAttribute('stroke-width', 1.8); p.setAttribute('pathLength', 1); p.setAttribute('stroke-dasharray', '1 1'); sv.appendChild(p); return p; });
    const pulses = E.map(() => { const c = document.createElementNS(NS, 'circle'); c.setAttribute('r', 3.6); c.setAttribute('fill', '#fff'); sv.appendChild(c); return c; });
    const nodes = Object.entries(N).map(([k, [x, y]]) => { const n = el(st, `${pos}padding:6px 13px;border-radius:16px;background:#fff;font:600 14px Readex Pro;color:${C.ink};display:flex;align-items:center;gap:7px;white-space:nowrap`, `<i style="width:7px;height:7px;border-radius:50%;background:${k === 'Brief' || k === 'Report' ? C.or : C.blD};display:block"></i>${k}`); return { n, x, y, k }; });
    return { seek(u) {
      nodes.forEach(({ n, x, y, k }, i) => { const p = P(u, 0.2 + (x - 58) / 280 * 0.9, { response: 0.4, damping: 0.6 }); const w = n.offsetWidth || 70; T(n, x - w / 2, y - 15, p); O(n, p > 0.02 ? 1 : 0);
        if (k === 'Report') n.style.boxShadow = `0 0 ${24 * clamp(Math.sin(Math.max(0, u - 2.3) * 3.2) ** 2) * back(u)}px rgba(223,123,81,.9)`; });
      paths.forEach((p, i) => { const t0 = 0.5 + (i < 3 ? 0 : 0.5) + (i % 3) * 0.08; p.style.strokeDashoffset = (1 - smooth((u - t0) / 0.6) * back(u)).toFixed(4); });
      pulses.forEach((c, i) => { const ph = ((u - 1.6 - (i < 3 ? 0 : 0.7) - (i % 3) * 0.12) % 1.4 + 1.4) % 1.4 / 1.4; const on = u > 1.6 + (i < 3 ? 0 : 0.7) && u < 5.1; const L = paths[i].getTotalLength(); const pt = paths[i].getPointAtLength(L * ph);
        c.setAttribute('cx', pt.x); c.setAttribute('cy', pt.y); c.setAttribute('opacity', on ? (Math.sin(ph * Math.PI)).toFixed(3) : 0); });
    } };
  };

  // 16 Particle logo: scattered dots assemble into a mark (outer ring + inner cross), with stagger by distance, then breathe
  FX.particle_logo = (st) => {
    st.style.background = C.card;
    el(st, `${pos}left:18px;top:14px;${mono}font-size:12px;color:${C.mute}`, 'Mark 01'); const as = el(st, `${pos}left:300px;top:218px;font:400 12px Readex Pro;color:${C.mute}`, 'assembled');
    const T0 = []; for (let i = 0; i < 44; i++) { const a = i / 44 * Math.PI * 2; T0.push([Math.cos(a) * 62, Math.sin(a) * 62, C.ink]); const b = (i + 0.5) / 44 * Math.PI * 2; if (i % 2) T0.push([Math.cos(b) * 52, Math.sin(b) * 52, C.ink]); }
    for (let x = -3; x <= 3; x++) for (let y = -3; y <= 3; y++) if (Math.abs(x) + Math.abs(y) <= 4 && (x === 0 || y === 0 || Math.abs(x) + Math.abs(y) <= 2)) T0.push([x * 9, y * 9, C.or]);
    const dots = T0.map(([x, y, c], i) => ({ e: el(st, `${pos}width:7px;height:7px;border-radius:50%;background:${c}`), x, y, sx: (hash(i, 1) - 0.5) * 380, sy: (hash(i, 2) - 0.5) * 230, d: Math.hypot(x, y) }));
    return { seek(u) {
      const br = 1 + 0.03 * Math.sin(u * 3) * S(u, 2.2);
      dots.forEach((p, i) => { const k = P(u, 0.4 + (1 - p.d / 62) * 0.5 + hash(i, 3) * 0.2, { response: 0.7, damping: 0.72 }); T(p.e, 200 + lerp(p.sx, p.x * br, k) - 3.5, 125 + lerp(p.sy, p.y * br, k) - 3.5, 0.6 + 0.4 * k); O(p.e, 0.35 + 0.65 * k); });
      const a = presence(u, 2.1, 5.0); O(as, a.o, a.blur);
    } };
  };

  // ------------------------------------------------------------------------------------------ explored beyond the brief
  // 17 Odometer: each digit is a vertical strip; low digits spin through more numbers than high ones (Stripe-style)
  FX.odometer = (st) => {
    st.style.background = C.card;
    el(st, `${pos}left:22px;top:30px;font:500 15px Readex Pro;color:${C.mute}`, 'Revenue this month'); const chip = el(st, `${pos}left:22px;top:170px;padding:4px 10px;border-radius:8px;background:#dff2e8;color:${C.green};font:600 13px Readex Pro`, '▲ 12.4%');
    const V = [48209, 53774, 61350], digits = 5, cw = 38;
    el(st, `${pos}left:22px;top:62px;font:600 64px Readex Pro;color:${C.ink};line-height:84px`, '$');
    const cols = Array.from({ length: digits }, (_, i) => { const w = el(st, `${pos}left:${64 + i * cw + (i >= 2 ? 16 : 0)}px;top:62px;width:${cw}px;height:84px;overflow:hidden;-webkit-mask-image:linear-gradient(transparent,#000 22%,#000 78%,transparent);mask-image:linear-gradient(transparent,#000 22%,#000 78%,transparent)`); const s = el(w, `${pos}width:${cw}px;font:600 64px Readex Pro;color:${C.ink};line-height:84px;text-align:center`, Array.from({ length: 40 }, (_, k) => k % 10).join('<br>')); return s; });
    el(st, `${pos}left:${64 + 2 * cw + 2}px;top:62px;font:600 64px Readex Pro;color:${C.ink};line-height:84px`, ',');
    return { seek(u) {
      const k1 = S(u, 1.0, { response: 0.9, damping: 0.85 }), k2 = S(u, 3.0, { response: 0.9, damping: 0.85 }), b = back(u);
      const val = V[0] + ((V[1] - V[0]) * k1 + (V[2] - V[1]) * k2) * b;
      // a digit only rolls while the digit below it wraps 9 -> 0 (mechanical carry); the units digit rolls continuously
      cols.forEach((s, i) => { const p = Math.pow(10, digits - 1 - i); let pos;
        if (p === 1) pos = val; else { const base = Math.floor(val / p), rem = val - base * p; pos = base + clamp(rem - (p - 1)); }
        T(s, 0, -(((pos % 10) + 10) * 84)); });
      const cp = P(u, 1.6, { response: 0.4, damping: 0.55 }); T(chip, 0, 0, 0.7 + 0.3 * cp); O(chip, cp);
    } };
  };

  // 18 Scramble / decode: characters cycle through glyphs and lock left to right (tech reveal)
  FX.scramble = (st) => {
    st.style.background = C.dark;
    const G = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&@$*+=<>/\\';
    const lines = [['ACCESS GRANTED', 28, '#fff', 0.5], ['prince.services', 20, '#8fb8e8', 1.3], ['build 2026.09 · ok', 14, C.or, 2.0]];
    const E = lines.map(([s, fs, c], i) => el(st, `${pos}left:28px;top:${50 + i * 52}px;${mono}font-size:${fs}px;color:${c};font-weight:700;white-space:pre`));
    const barBg = el(st, `${pos}left:28px;top:212px;width:344px;height:4px;border-radius:2px;background:#353a45`), bar = el(st, `${pos}left:28px;top:212px;height:4px;border-radius:2px;background:${C.or}`);
    return { seek(u) {
      lines.forEach(([s, , , t0], li) => { const b = back(u); let out = ''; for (let i = 0; i < s.length; i++) { const lock = t0 + i * 0.045; if (s[i] === ' ') { out += ' '; continue; }
          if (u < t0 - 0.2 || b < 0.02) { out += ' '; continue; } out += u > lock && b > 0.5 ? s[i] : G[Math.floor(hash(i * 97 + li, Math.floor(u * 24)) * G.length)]; } E[li].textContent = out; });
      bar.style.width = 344 * smooth((u - 0.4) / 2.4) * back(u) + 'px';
    } };
  };

  // 19 Payment success: button -> spinner -> check morph, then a confetti burst (ballistic, seeded)
  FX.success_confetti = (st) => {
    st.style.background = C.card;
    const btn = el(st, `${pos}display:flex;align-items:center;justify-content:center;color:#fff;font:600 16px Readex Pro;overflow:hidden`); const lab = el(btn, '', 'Pay £24');
    const NS = 'http://www.w3.org/2000/svg', sv = document.createElementNS(NS, 'svg'); sv.setAttribute('width', 400); sv.setAttribute('height', 250); sv.style.cssText = pos; st.appendChild(sv);
    const ring = document.createElementNS(NS, 'circle'); ring.setAttribute('cx', 200); ring.setAttribute('cy', 118); ring.setAttribute('r', 20); ring.setAttribute('fill', 'none'); ring.setAttribute('stroke', '#fff'); ring.setAttribute('stroke-width', 3.5); ring.setAttribute('stroke-dasharray', '40 200'); ring.setAttribute('stroke-linecap', 'round'); sv.appendChild(ring);
    const ck = document.createElementNS(NS, 'path'); ck.setAttribute('d', 'M188 119 L197 128 L214 109'); ck.setAttribute('fill', 'none'); ck.setAttribute('stroke', '#fff'); ck.setAttribute('stroke-width', 4.5); ck.setAttribute('stroke-linecap', 'round'); ck.setAttribute('stroke-linejoin', 'round'); ck.setAttribute('pathLength', 1); ck.setAttribute('stroke-dasharray', '1 1'); sv.appendChild(ck);
    const msg = el(st, `${pos}width:400px;text-align:center;top:172px;font:600 17px Readex Pro;color:${C.ink}`, 'Payment complete');
    const cf = Array.from({ length: 46 }, (_, i) => ({ e: el(st, `${pos}width:${6 + hash(i, 1) * 5}px;height:${4 + hash(i, 2) * 6}px;border-radius:${i % 3 ? 2 : 6}px;background:${[C.or, C.bl, C.ink, '#f3c14b', C.green][i % 5]}`), a: -Math.PI / 2 + (hash(i, 3) - 0.5) * 2.4, v: 180 + hash(i, 4) * 220, sp: (hash(i, 5) - 0.5) * 900 }));
    const cur = cursor(st);
    return { seek(u) {
      const m = P(u, 0.95, { response: 0.4, damping: 0.85 }), ok = P(u, 1.8, { response: 0.45, damping: 0.6 });
      const W = lerp(170, 56, m), H = 56; Object.assign(btn.style, { width: W + 'px', height: H + 'px', borderRadius: '28px', background: ok > 0.02 ? `rgb(${lerp(35, 47, ok)},${lerp(38, 163, ok)},${lerp(46, 107, ok)})` : C.ink }); T(btn, 200 - W / 2, 90, 1 + 0.08 * Math.sin(Math.PI * clamp((u - 1.8) / 0.35)));
      O(lab, 1 - m * 3); const spin = u > 1.1 && u < 1.85 ? 1 : 0; ring.setAttribute('opacity', spin * back(u)); ring.setAttribute('transform', `rotate(${(u * 520) % 360} 200 118)`);
      ck.style.strokeDashoffset = (1 - smooth((u - 1.85) / 0.3) * back(u)).toFixed(4); ck.setAttribute('opacity', u > 1.85 ? 1 : 0);
      const mp = presence(u, 2.0, 5.0, { rise: 10 }); O(msg, mp.o, mp.blur); T(msg, 0, mp.y);
      cf.forEach(p => { const t = u - 1.9; if (t < 0 || u > 5.2) { O(p.e, 0); return; } const x = 200 + Math.cos(p.a) * p.v * t, y = 118 + Math.sin(p.a) * p.v * t + 260 * t * t; T(p.e, x, y, 1, p.sp * t); O(p.e, 1 - smooth((t - 1.8) / 0.8)); });
      cur(chain(u, 330, [[0.2, 214]]), chain(u, 220, [[0.2, 122]]), Math.abs(u - 0.85) < 0.08);
    } };
  };

  // 20 Flip card: a 3D flip with spring overshoot reveals the back face (stats); perspective + backface culling
  FX.flip_card = (st) => {
    st.style.background = C.card; st.style.perspective = '800px';
    const c = el(st, `${pos}left:110px;top:22px;width:180px;height:206px;transform-style:preserve-3d`);
    const f = card(c, 'width:180px;height:206px;backface-visibility:hidden;overflow:hidden;border-radius:16px'); const im = el(f, `${pos}left:10px;top:10px;width:160px;height:120px;border-radius:11px;overflow:hidden`); scene(im, 160, 120);
    el(f, `${pos}left:14px;top:142px;font:600 16px Readex Pro;color:${C.ink}`, 'Summer kit'); el(f, `${pos}left:14px;top:166px;font:500 13px Readex Pro;color:${C.mute}`, 'Tap to flip');
    const b = el(c, `${pos}width:180px;height:206px;border-radius:16px;background:${C.ink};backface-visibility:hidden;transform:rotateY(180deg);color:#fff;padding:18px;box-sizing:border-box`);
    b.innerHTML = `<div style="font:600 15px Readex Pro">Summer kit</div><div style="font:500 12px Readex Pro;color:#9aa1ad;margin-top:4px">this week</div>` + [['Views', '21.4k'], ['Saves', '1.9k'], ['Orders', '312']].map(([a, v]) => `<div style="display:flex;justify-content:space-between;margin-top:16px;font:500 14px Readex Pro"><span style="color:#9aa1ad">${a}</span><b>${v}</b></div>`).join('');
    return { seek(u) { const k = P(u, 1.1, { response: 0.6, damping: 0.62 }); c.style.transform = `rotateY(${(180 * k).toFixed(2)}deg) translateZ(0)`; } };
  };

  // 21 Gooey blob menu: one blob splits into four with metaball stretching (SVG goo filter), labels follow
  FX.gooey_menu = (st) => {
    st.style.background = C.card;
    const NS = 'http://www.w3.org/2000/svg', sv = document.createElementNS(NS, 'svg'); sv.setAttribute('width', 400); sv.setAttribute('height', 250); sv.style.cssText = pos; st.appendChild(sv);
    sv.innerHTML = '<defs><filter id="goo"><feGaussianBlur in="SourceGraphic" stdDeviation="9"/><feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9"/></filter></defs>';
    const g = document.createElementNS(NS, 'g'); g.setAttribute('filter', 'url(#goo)'); sv.appendChild(g);
    const mkc = (r, c) => { const e = document.createElementNS(NS, 'circle'); e.setAttribute('r', r); e.setAttribute('fill', c); g.appendChild(e); return e; };
    const main = mkc(34, C.or), kids = [0, 1, 2, 3].map(() => mkc(22, C.or));
    const plus = el(st, `${pos}width:40px;height:40px;display:flex;align-items:center;justify-content:center;color:#fff;font:400 36px Readex Pro;line-height:1`, '+');
    const icons = ['✎', '◷', '♥', '↗'].map(s => el(st, `${pos}width:30px;height:30px;display:flex;align-items:center;justify-content:center;color:#fff;font:600 16px Readex Pro`, s));
    const tgt = [[-110, -18], [-44, -72], [44, -72], [110, -18]];
    return { seek(u) {
      const k = P(u, 1.0, { response: 0.7, damping: 0.62 });
      main.setAttribute('cx', 200); main.setAttribute('cy', 160); main.setAttribute('r', 34 - 4 * k);
      kids.forEach((c, i) => { const ki = P(u, 1.0 + i * 0.07, { response: 0.7, damping: 0.62 }); const x = 200 + tgt[i][0] * ki, y = 160 + tgt[i][1] * ki; c.setAttribute('cx', x); c.setAttribute('cy', y); T(icons[i], x - 15, y - 15, clamp(ki * 1.2)); O(icons[i], smooth((ki - 0.6) / 0.4)); });
      T(plus, 180, 140, 1, 135 * k);
    } };
  };

  // 22 Answer stream: skeleton, then an AI answer streams word by word; citation chips pop in as the text reaches them
  FX.answer_stream = (st) => {
    st.style.background = C.card;
    const qb = el(st, `${pos}left:180px;top:14px;padding:8px 14px;border-radius:14px 14px 4px 14px;background:${C.ink};color:#fff;font:500 13.5px Readex Pro;white-space:nowrap`, 'What drove signups this week?');
    const box = card(st, 'left:18px;top:56px;width:364px;height:180px;border-radius:14px;padding:14px 16px;box-sizing:border-box;font:400 14px/1.55 Readex Pro;color:' + C.ink);
    const sk = [300, 250, 280].map((w, i) => el(box, `${pos}left:16px;top:${18 + i * 22}px;width:${w}px;height:10px;border-radius:5px;background:linear-gradient(90deg,#eee9e3,#f7f4f0,#eee9e3);background-size:200% 100%`));
    const txt = el(box, ''); const W = 'The spring reel drove most new signups, lifting reach 21% [1] while the launch email kept a 48% open rate [2] across the week.'.split(' ');
    return { seek(u) {
      const s0 = 1.0, n = Math.floor(clamp((u - s0) / 2.6) * W.length * (back(u) > 0.5 ? 1 : 0));
      sk.forEach((e, i) => { O(e, u < s0 ? 1 : 1 - smooth((u - s0) / 0.2)); e.style.backgroundPosition = `${-((u * 120) % 200)}% 0`; });
      txt.innerHTML = W.slice(0, n).map(w => /\[\d\]/.test(w) ? `<span style="display:inline-block;padding:0 6px;border-radius:6px;background:#fbe3d8;color:${C.or};font:600 11px Readex Pro;vertical-align:2px">${w.replace(/[\[\]]/g, '')}</span>` : w).join(' ') + (n && n < W.length ? ` <span style="display:inline-block;width:8px;height:15px;background:${C.or};vertical-align:-2px"></span>` : '');
      const qp = presence(u, 0.2, 5.1, { rise: 8 }); O(qb, qp.o, qp.blur); T(qb, 0, qp.y); O(box, clamp(u / 0.3) * (1 - smooth((u - 5.2) / 0.5)) + (u > 5.7 ? 1 : 0));
    } };
  };

  // 23 Progress ring: the arc springs to its value with the counter locked to it; a tick lands on completion of the goal
  FX.progress_ring = (st) => {
    st.style.background = C.card;
    const NS = 'http://www.w3.org/2000/svg', sv = document.createElementNS(NS, 'svg'); sv.setAttribute('width', 400); sv.setAttribute('height', 250); sv.style.cssText = pos; st.appendChild(sv);
    const arc = (r, c, w) => { const bg = document.createElementNS(NS, 'circle'); bg.setAttribute('cx', 130); bg.setAttribute('cy', 125); bg.setAttribute('r', r); bg.setAttribute('fill', 'none'); bg.setAttribute('stroke', '#e8e3dd'); bg.setAttribute('stroke-width', w); sv.appendChild(bg);
      const a = document.createElementNS(NS, 'circle'); a.setAttribute('cx', 130); a.setAttribute('cy', 125); a.setAttribute('r', r); a.setAttribute('fill', 'none'); a.setAttribute('stroke', c); a.setAttribute('stroke-width', w); a.setAttribute('stroke-linecap', 'round'); a.setAttribute('pathLength', 100); a.setAttribute('stroke-dasharray', '0 100'); a.setAttribute('transform', 'rotate(-90 130 125)'); sv.appendChild(a); return a; };
    const A = arc(78, C.or, 16), B = arc(54, C.blD, 12);
    const pc = el(st, `${pos}width:120px;left:70px;top:106px;text-align:center;font:700 30px Readex Pro;color:${C.ink}`);
    el(st, `${pos}left:236px;top:78px;font:600 16px Readex Pro;color:${C.ink}`, 'Weekly goal'); const l1 = el(st, `${pos}left:236px;top:108px;font:500 13px Readex Pro;color:${C.or}`); const l2 = el(st, `${pos}left:236px;top:132px;font:500 13px Readex Pro;color:${C.blD}`);
    const tick = el(st, `${pos}left:236px;top:160px;padding:5px 11px;border-radius:9px;background:#dff2e8;color:${C.green};font:600 13px Readex Pro`, '✓ Goal reached');
    return { seek(u) {
      const a = 100 * P(u, 0.6, { response: 0.9, damping: 0.8 }), b = 76 * P(u, 0.9, { response: 0.9, damping: 0.8 });
      A.setAttribute('stroke-dasharray', `${Math.max(0, a).toFixed(2)} 100`); B.setAttribute('stroke-dasharray', `${Math.max(0, b).toFixed(2)} 100`);
      pc.textContent = Math.round(Math.min(100, a)) + '%'; l1.textContent = `Posts  ${Math.round(Math.min(100, a) / 100 * 12)}/12`; l2.textContent = `Reels  ${Math.round(b / 100 * 12)}/12`;
      const tp = P(u, 1.9, { response: 0.4, damping: 0.55 }); T(tick, 0, 0, 0.7 + 0.3 * tp); O(tick, tp);
    } };
  };

  // 24 Radial fan-out: the FAB rotates into a close icon while action chips fan out along an arc with stagger
  FX.radial_fan = (st) => {
    st.style.background = C.card;
    const acts = [['Post', C.or], ['Reel', C.blD], ['Story', C.ink], ['Email', '#b07ad6'], ['Ad', C.green]];
    const chips = acts.map(([a, c]) => el(st, `${pos}padding:7px 13px;border-radius:16px;background:#fff;box-shadow:0 8px 20px rgba(35,38,46,.12);font:600 13px Readex Pro;color:${C.ink};display:flex;gap:7px;align-items:center;white-space:nowrap`, `<i style="width:9px;height:9px;border-radius:50%;background:${c};display:block"></i>${a}`));
    const fab = el(st, `${pos}width:58px;height:58px;border-radius:50%;background:${C.ink};color:#fff;display:flex;align-items:center;justify-content:center;font:300 36px Readex Pro;box-shadow:0 12px 26px rgba(35,38,46,.3)`, '+');
    const cur = cursor(st);
    return { seek(u) {
      const k = P(u, 0.9, { response: 0.45, damping: 0.7 }); T(fab, 171, 176, 1 - 0.06 * (Math.abs(u - 0.8) < 0.08), 135 * k);
      chips.forEach((c, i) => { const ki = P(u, 0.9 + i * 0.05, { response: 0.5, damping: 0.62 }), a = Math.PI * (1 - i / 4), R = 118 * ki; const w = c.offsetWidth || 70; T(c, 200 + Math.cos(a) * R - w / 2, 205 - Math.sin(a) * R * 0.95 - 17, 0.5 + 0.5 * clamp(ki)); O(c, smooth(ki * 1.6)); });
      cur(chain(u, 320, [[0.2, 212], [2.4, 110]]), chain(u, 240, [[0.2, 212], [2.4, 110]]), Math.abs(u - 0.85) < 0.08 || Math.abs(u - 2.9) < 0.08);
    } };
  };

  FX.LIST = [
    ['button_player', 'Button → player'], ['search_results', 'Search → results'], ['card_workspace', 'Card → workspace'], ['tabs_panels', 'Tabs → panels'],
    ['chart_morph', 'Chart morph'], ['dashboard_zoom', 'Dashboard zoom'], ['spring_stack', 'Spring stack'], ['magnetic_dock', 'Magnetic dock'],
    ['masked_type', 'Masked type'], ['elastic_type', 'Elastic type'], ['text_layout', 'Text → layout'], ['image_reveal', 'Image reveal'],
    ['perspective_shift', 'Perspective shift'], ['glass_focus', 'Glass focus'], ['flowing_paths', 'Flowing paths'], ['particle_logo', 'Particle logo'],
    ['odometer', 'Odometer'], ['scramble', 'Scramble decode'], ['success_confetti', 'Success → confetti'], ['flip_card', 'Flip card'],
    ['gooey_menu', 'Gooey menu'], ['answer_stream', 'Answer stream'], ['progress_ring', 'Progress ring'], ['radial_fan', 'Radial fan-out'],
  ];
  FX.LOOP = LOOP; FX.C = C;
  FX._h = { S, back, P, chain, el, pos, T, O, cursor, orb, scene, card, smooth, mono, fmt, bar, LOOP };   // shared with lib/fx2.js
  window.FX = FX;
})();
