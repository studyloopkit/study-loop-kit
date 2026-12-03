// motion-effects vol. 6: "field study 3". 12 techniques learned by frame-stepping 5 more code-made pieces (Sept 2026):
// an Arabic kinetic reel, a prompt→product morph, a UI that renders its own launch film, a Mac-app film whose words
// demonstrate themselves, and a halftone-mascot fintech film. See references/field-study.md §3. Original implementations
// and original copy (no phrases, logos or characters from the studied pieces).
(() => {
  const { springAt, clamp, lerp, hash } = window.M;
  const FX = window.FX, { S, back, P, chain, el, pos, T, O, cursor, smooth, mono } = FX._h;
  const presence = window.M.presence, TAU = Math.PI * 2, NS = 'http://www.w3.org/2000/svg';
  const AR = "font-family:Tajawal,'Readex Pro',sans-serif;direction:rtl;";
  const IND = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);          // Arabic-Indic digits (the Arabic pieces use them)
  const svgEl = (p, w = 400, h = 250) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('width', w); s.setAttribute('height', h); s.style.cssText = pos + 'overflow:visible'; p.appendChild(s); return s; };
  const sv = (p, tag, a = {}) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); p.appendChild(e); return e; };
  const G = '#12b76a', GD = '#0b0d0c', MINT = '#a6f0c6';

  // 85 Kashida stretch (AAA): Arabic's own elastic type. The word is lit type (gradient face, 3D extrusion, bloom); it
  //    lengthens with tatweel on a spring while a light streak runs along the stretch; a glowing orbit ring passes behind
  //    and in front of the word; "!" lands with a shockwave and sparks. Materials, light and depth, not flat vectors
  FX.kashida_stretch = (st) => {
    st.style.background = 'radial-gradient(120% 90% at 50% 42%,#113326 0%,#081711 45%,#030806 100%)';
    const glow = el(st, `${pos}left:40px;top:20px;width:320px;height:200px;border-radius:50%;background:radial-gradient(closest-side,rgba(18,183,106,.45),rgba(18,183,106,0))`);
    const s0 = svgEl(st), defs = sv(s0, 'defs');
    const rg = sv(defs, 'linearGradient', { id: 'ksRing', x1: 0, x2: 1, y1: 0, y2: 0 }); [['0', '#0b4d33', 0], ['.55', '#12b76a', .9], ['1', '#d9ffe9', 1]].forEach(([o, c, a]) => sv(rg, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': a }));
    const ringBack = sv(s0, 'path', { fill: 'none', stroke: 'url(#ksRing)', 'stroke-width': 2.2, 'stroke-linecap': 'round', opacity: .55 });
    const TXT = `${pos}width:400px;top:78px;text-align:center;${AR}font-weight:900;font-size:78px;line-height:1;white-space:nowrap`;
    const ext = Array.from({ length: 7 }, (_, i) => el(st, TXT + `;color:${['#0a3f2a', '#0b4730', '#0c5036', '#0d593c', '#0e6242', '#0f6b48', '#10744e'][i]}`));
    const face = el(st, TXT + ';color:transparent;background:linear-gradient(180deg,#e6fff1 0%,#8ff0bf 30%,#16c476 62%,#0a8a52 100%);-webkit-background-clip:text;background-clip:text;filter:drop-shadow(0 0 10px rgba(46,230,140,.45))');
    const sheen = el(st, TXT + ';color:transparent;background:linear-gradient(100deg,transparent 40%,rgba(255,255,255,.85) 50%,transparent 60%);background-size:300% 100%;-webkit-background-clip:text;background-clip:text');
    const streak = el(st, `${pos}height:3px;border-radius:2px;background:linear-gradient(90deg,transparent,#fff,transparent);filter:blur(.4px);box-shadow:0 0 10px #7dffbf`);
    const s1 = svgEl(st), ringFront = sv(s1, 'path', { fill: 'none', stroke: 'url(#ksRing)', 'stroke-width': 2.6, 'stroke-linecap': 'round' });
    const head = sv(s1, 'circle', { r: 3.2, fill: '#eafff3', style: 'filter:drop-shadow(0 0 5px #6dffb6) drop-shadow(0 0 12px #12b76a)' });
    const shock = el(st, `${pos}width:40px;height:40px;border-radius:50%;border:2px solid rgba(180,255,215,.9)`);
    const sparks = Array.from({ length: 14 }, (_, i) => el(st, `${pos}width:${2 + hash(i, 1) * 2.5}px;height:${2 + hash(i, 1) * 2.5}px;border-radius:50%;background:#dfffee;box-shadow:0 0 6px #4dffa6`));
    const eyebrow = el(st, `${pos}width:400px;top:40px;text-align:center`, `<span style="display:inline-flex;align-items:center;gap:8px;${AR}font-weight:700;font-size:12px;letter-spacing:1px;color:rgba(190,255,220,.75)"><i style="width:26px;height:1px;background:rgba(190,255,220,.4);display:block"></i>التعلّم هنا<i style="width:26px;height:1px;background:rgba(190,255,220,.4);display:block"></i></span>`);
    const sub = el(st, `${pos}width:400px;top:190px;text-align:center;${AR}font-weight:700;font-size:14px;color:rgba(220,235,228,.62)`, 'خطوة بخطوة… وبلغتك');
    const grain = el(st, `${pos}width:400px;height:250px;opacity:.08;mix-blend-mode:overlay;background-image:radial-gradient(#fff .5px,transparent .6px);background-size:3px 3px`);
    const ORB = (a0, a1) => { let d = ''; for (let i = 0; i <= 60; i++) { const a = a0 + (a1 - a0) * i / 60, x = 200 + Math.cos(a) * 172, y = 126 + Math.sin(a) * 58; d += (i ? 'L' : 'M') + x.toFixed(1) + ',' + y.toFixed(1); } return d; };
    return { seek(u) {
      const k = P(u, 0.55, { response: 0.9, damping: 0.64 }), n = Math.max(1, Math.round(1 + 8 * k)), bang = u > 1.5 && back(u) > 0.5, word = 'سهـ' + 'ـ'.repeat(n - 1) + 'ل' + (bang ? '!' : '');
      const inK = S(u, 0.15, { response: 0.45, damping: 0.8 }) * back(u), pop = P(u, 1.5, { response: 0.28, damping: 0.42 }), kick = pop * Math.exp(-Math.max(0, u - 1.5) * 5);
      [...ext, face, sheen].forEach((e, i) => { if (e.textContent !== word) e.textContent = word; const dz = i < 7 ? (7 - i) * 0.9 : 0; e.style.transform = `translate(${dz * 0.55}px,${dz}px) scale(${(0.88 + 0.12 * inK + 0.07 * kick).toFixed(3)})`; e.style.opacity = inK; });
      sheen.style.backgroundPosition = `${(120 - 140 * smooth((u - 1.7) / 0.7)).toFixed(1)}% 0`;
      const w = face.firstChild ? 0 : 0, sw = 26 * (n - 1) * 0.5; streak.style.width = (60 + sw) + 'px'; T(streak, 200 - (60 + sw) / 2, 117); O(streak, clamp((k - 0.05) * 3) * (1 - smooth((u - 1.45) / 0.3)) * 0.9);
      const dr = smooth((u - 0.8) / 1.0) * back(u), a0 = -Math.PI * 0.95, a1 = a0 + Math.PI * 2 * dr, sp = u * 0.25;
      // the orbit's front half (lower arc, sin > 0) passes in front of the word, the back half (upper arc) behind it
      const lo = x => Math.max(0, Math.min(Math.PI, x)), A0 = 0.05 + sp, A1 = A0 + Math.PI * 2 * dr;
      ringFront.setAttribute('d', ORB(A0, Math.min(A1, A0 + Math.PI - 0.1))); ringBack.setAttribute('d', A1 > A0 + Math.PI - 0.1 ? ORB(A0 + Math.PI - 0.1, A1) : ''); ringBack.style.opacity = .5;
      const ah = A1; head.setAttribute('cx', 200 + Math.cos(ah) * 172); head.setAttribute('cy', 126 + Math.sin(ah) * 58); head.setAttribute('opacity', dr > 0.01 && dr < 0.995 ? 1 : 0);
      glow.style.opacity = (0.35 + 0.5 * k + 0.4 * kick) * inK; glow.style.transform = `scale(${(0.8 + 0.3 * k).toFixed(3)})`;
      const sk = clamp((u - 1.5) / 0.55); T(shock, 72 - 20, 112 - 20, 0.5 + 5 * sk); O(shock, bang ? (1 - sk) * 0.9 : 0);
      sparks.forEach((e, i) => { const a = hash(i, 2) * TAU, v = 30 + hash(i, 3) * 60, q = clamp((u - 1.5) / 0.8); T(e, 72 + Math.cos(a) * v * q, 112 + Math.sin(a) * v * q + 18 * q * q); O(e, bang ? (1 - q) : 0); });
      const ep = presence(u, 0.25, 5.0, { rise: 8 }); O(eyebrow, ep.o, ep.blur); T(eyebrow, 0, ep.y); const bp = presence(u, 1.9, 5.0, { rise: 8 }); O(sub, bp.o, bp.blur); T(sub, 0, bp.y);
      grain.style.backgroundPosition = `${(hash(Math.floor(u * 24), 1) * 3).toFixed(1)}px ${(hash(Math.floor(u * 24), 2) * 3).toFixed(1)}px`;
    } };
  };

  // 86 Stripe wipe: a two-stage graphic transition. Hairlines race across first (anticipation), then two-tone diagonal
  //    bands flood the frame, then clear to the next scene; the outgoing title leaves with directional motion blur
  FX.stripe_wipe = (st) => {
    const A = el(st, `${pos}width:400px;height:250px;background:${GD}`), B = el(st, `${pos}width:400px;height:250px;background:#f3f1ea`);
    const ta = el(A, `${pos}width:400px;top:92px;text-align:center;${AR}font-weight:900;font-size:44px;color:#fff`, 'الفصل <span style="color:#12b76a">الأول</span>');
    el(B, `${pos}width:400px;top:92px;text-align:center;${AR}font-weight:900;font-size:44px;color:${GD}`, 'الفصل <span style="color:#12b76a">الثاني</span>');
    const L = el(st, `${pos}width:400px;height:250px;overflow:hidden`); const lines = Array.from({ length: 9 }, (_, i) => el(L, `${pos}left:0;top:-80px;width:${i % 3 ? 1 : 2}px;height:420px;background:${i % 2 ? G : '#fff'};transform-origin:50% 50%`));
    const bands = Array.from({ length: 8 }, (_, i) => el(L, `${pos}left:0;top:-120px;width:58px;height:520px;background:${i % 2 ? MINT : G}`));
    return { seek(u) {
      const c = smooth((u - 1.0) / 0.35), r = smooth((u - 1.55) / 0.4), showB = u > 1.45 && back(u) > 0.5; A.style.display = showB ? 'none' : ''; B.style.display = showB ? '' : 'none';
      ta.style.filter = `blur(${(10 * smooth((u - 0.8) / 0.25)).toFixed(1)}px)`; T(ta, -60 * smooth((u - 0.8) / 0.3), 0);
      lines.forEach((l, i) => { const x = lerp(-60, 480, clamp((u - 0.75 - i * 0.025) / 0.3)); T(l, x, 0, 1, 35); O(l, u > 0.75 && u < 1.4 ? 1 : 0); });
      bands.forEach((b, i) => { const x = -90 + i * 58 + 520 * (1 - c) - 560 * r; T(b, x, 0, 1, 35); O(b, u > 0.95 && u < 2.1 ? 1 : 0); });
      if (back(u) < 1) { A.style.display = ''; B.style.display = 'none'; ta.style.filter = ''; T(ta, 0, 0); }
    } };
  };

  // 87 Word wall: a tilted wall of Arabic words; solid foreground rows scroll in alternating directions over a slower
  //    background layer of outlined words (two depths = parallax). Energy, a community, "everyone is talking"
  FX.word_wall = (st) => {
    st.style.background = GD; const PH = ['تعلّم', 'ابنِ', 'شارك', 'اسأل', 'أنجز'], row = k => Array.from({ length: 10 }, (_, i) => PH[(i + k) % PH.length]).join('  ·  ');
    const wall = el(st, `${pos}left:-120px;top:-110px;width:640px;height:470px;transform:rotate(-12deg)`);
    const bg = Array.from({ length: 7 }, (_, r) => el(wall, `${pos}top:${r * 68}px;white-space:nowrap;${AR}font-weight:900;font-size:40px;color:transparent;-webkit-text-stroke:1px rgba(18,183,106,.55)`, row(r + 2)));
    const fg = Array.from({ length: 4 }, (_, r) => el(wall, `${pos}top:${34 + r * 118}px;white-space:nowrap;${AR}font-weight:900;font-size:50px;color:#f4f4ef`, row(r)));
    return { seek(u) {
      const k = S(u, 0.1, { response: 0.6, damping: 1 }) * back(u);
      fg.forEach((e, r) => T(e, (r % 2 ? -1 : 1) * (u * 90) - 200 + (r % 2 ? 0 : -60), 0)); bg.forEach((e, r) => T(e, (r % 2 ? 1 : -1) * (u * 35) - 150, 0));
      O(wall, k); wall.style.transform = `rotate(-12deg) scale(${(1.15 - 0.15 * k).toFixed(3)})`;
    } };
  };

  // 88 Echo morph: one shape morphs circle → squircle → pentagon → triangle → star, trailed by outline echoes that
  //    lag behind (onion skins show the path of change); an accent dot orbits. "Endlessly flexible"
  FX.shape_echo_morph = (st) => {
    st.style.background = GD; const s = svgEl(st), N = 120;
    const poly = (n, rot = 0) => th => { const a = TAU / n, t = ((th - rot) % a + a) % a - a / 2; return Math.cos(Math.PI / n) / Math.cos(t); };
    const SH = [th => 1, th => 1 / Math.pow(Math.pow(Math.abs(Math.cos(th)), 4) + Math.pow(Math.abs(Math.sin(th)), 4), 0.25) * 0.86, poly(5, -Math.PI / 2), poly(3, -Math.PI / 2), th => 0.72 + 0.28 * Math.cos(5 * (th + Math.PI / 2))];
    const R = SH.map(f => Array.from({ length: N }, (_, i) => f(i / N * TAU)));
    const KEYS = [0.5, 1.1, 1.7, 2.3, 2.9];
    const shapeAt = u => { let r = R[0].slice(); KEYS.forEach((t, k) => { if (!k) return; const e = S(u, t, { response: 0.42, damping: 0.72 }) * back(u); r = r.map((v, i) => v + (R[k][i] - R[k - 1][i]) * e); }); return r; };
    const path = (r, rot, sc) => 'M' + r.map((v, i) => { const a = i / N * TAU + rot; return `${(200 + Math.cos(a) * v * 70 * sc).toFixed(1)},${(118 + Math.sin(a) * v * 70 * sc).toFixed(1)}`; }).join('L') + 'Z';
    const echoes = [0.3, 0.2, 0.12].map((lag, i) => ({ lag, p: sv(s, 'path', { fill: 'none', stroke: 'rgba(166,240,198,.5)', 'stroke-width': 1.2 - i * 0.2 }) }));
    const main = sv(s, 'path', { fill: G }); const dot = sv(s, 'circle', { r: 4, fill: '#ffb020' });
    const cap = el(st, `${pos}width:400px;top:206px;text-align:center;${AR}font-weight:700;font-size:17px;color:#fff`, 'شكلٌ واحد… بألف حالة');
    return { seek(u) {
      const rot = u * 0.5, sc = 0.2 + 0.8 * S(u, 0.15, { response: 0.4, damping: 0.7 });
      main.setAttribute('d', path(shapeAt(u), rot, sc)); echoes.forEach(({ lag, p }) => { p.setAttribute('d', path(shapeAt(u - lag), rot - lag * 0.5, sc)); p.setAttribute('opacity', (u > 0.6 ? 1 : 0) * back(u)); });
      const a = u * 2.2; dot.setAttribute('cx', 200 + Math.cos(a) * 96); dot.setAttribute('cy', 118 + Math.sin(a) * 84); dot.setAttribute('opacity', sc > 0.5 ? 1 : 0);
      const cp = presence(u, 0.9, 5.0, { rise: 8 }); O(cap, cp.o, cp.blur); T(cap, 0, cp.y);
    } };
  };

  // 89 Word cube: a 3D cube turns a quarter per beat, one verb per face, over a slowly rotating sunburst;
  //    each face has its own colour. A process in four steps, told as one object
  FX.word_cube = (st) => {
    st.style.background = GD; const rays = el(st, `${pos}left:-100px;top:-175px;width:600px;height:600px;border-radius:50%;background:repeating-conic-gradient(#12291d 0 10deg,#0b0d0c 10deg 20deg)`);
    const stage = el(st, `${pos}left:130px;top:55px;width:140px;height:140px;perspective:520px`); const cube = el(stage, `${pos}width:140px;height:140px;transform-style:preserve-3d`);
    const F = [['فكّر', '#f4f4ef', GD], ['صمّم', G, '#fff'], ['حرّك', MINT, GD], ['انشر', '#1b1f1d', G]];
    F.forEach(([w, bg, fg], i) => el(cube, `${pos}width:140px;height:140px;display:flex;align-items:center;justify-content:center;background:${bg};color:${fg};${AR}font-weight:900;font-size:40px;transform:rotateY(${i * 90}deg) translateZ(70px);backface-visibility:hidden`, w));
    return { seek(u) {
      let a = 0; [1.0, 1.9, 2.8, 3.7].forEach(t => a += 90 * P(u, t, { response: 0.45, damping: 0.62 }));
      const k = P(u, 0.2, { response: 0.5, damping: 0.7 }); cube.style.transform = `translateZ(-70px) rotateX(${(-12 * k).toFixed(2)}deg) rotateY(${(-a).toFixed(2)}deg)`; T(stage, 0, (1 - k) * 40, 0.6 + 0.4 * k); O(stage, k * 1.2);
      rays.style.transform = `rotate(${(u * 12).toFixed(2)}deg)`;
    } };
  };

  // 90 Tunnel zoom: nested rounded squares rush toward the viewer (exponential depth, endless), streak lines fly
  //    outward, and a word punches out of the vanishing point. Speed
  FX.tunnel_zoom = (st) => {
    st.style.background = GD; const DPR = window.FX_DPR || 2, g = document.createElement('canvas'); g.width = 400 * DPR; g.height = 250 * DPR; g.style.cssText = pos + 'width:400px;height:250px'; st.appendChild(g); const c = g.getContext('2d');
    const w = el(st, `${pos}width:400px;top:94px;text-align:center;${AR}font-weight:900;font-size:56px;color:#fff;text-shadow:0 0 30px rgba(18,183,106,.6)`, 'أسرع');
    return { seek(u) {
      c.setTransform(DPR, 0, 0, DPR, 0, 0); c.fillStyle = GD; c.fillRect(0, 0, 400, 250); const on = S(u, 0.1, 'smooth') * back(u), sp = 0.55;
      for (let i = 0; i < 10; i++) { const d = ((i / 10 + u * sp) % 1), s = 0.05 * Math.pow(40, d), a = d < 0.08 ? d / 0.08 : 1 - Math.max(0, (d - 0.85) / 0.15);
        const hw = 60 * s, r = 14 * s; c.save(); c.translate(200, 125); c.rotate(0.35 * d + u * 0.2); c.globalAlpha = a * on; c.strokeStyle = i % 2 ? G : '#dfe7e2'; c.lineWidth = Math.max(0.6, 1.4 * s); c.beginPath(); c.roundRect(-hw, -hw * 0.9, hw * 2, hw * 1.8, r); c.stroke(); c.restore(); }
      for (let i = 0; i < 40; i++) { const a = hash(i, 1) * TAU, ph = (hash(i, 2) + u * 1.4) % 1, r0 = 30 + ph * 260, len = 8 + ph * 40; c.globalAlpha = ph * 0.8 * on; c.strokeStyle = i % 5 ? '#e9e4c8' : '#ffb020'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(200 + Math.cos(a) * r0, 125 + Math.sin(a) * r0); c.lineTo(200 + Math.cos(a) * (r0 + len), 125 + Math.sin(a) * (r0 + len)); c.stroke(); }
      c.globalAlpha = 1; const k = P(u, 1.0, { response: 0.35, damping: 0.8 }); w.style.transform = `scale(${(0.2 + 0.8 * k).toFixed(3)})`; w.style.filter = `blur(${((1 - k) * 12).toFixed(1)}px)`; O(w, k);
    } };
  };

  // 91 Prompt → product: a prompt card on a design canvas (selection handles) fills with typing; the camera pushes in on
  //    Send, the click lands, the card shimmers "generating", then the SAME container morphs into the result and the
  //    camera pulls back to frame it. Shows AI output without ever cutting away from the input
  FX.prompt_to_product = (st) => {
    st.style.background = 'radial-gradient(circle at 30% 20%,#dfe6ff,#b9c6f5 60%,#9fb0ee)'; const grid = el(st, `${pos}width:400px;height:250px;background-image:radial-gradient(rgba(255,255,255,.55) 1px,transparent 1.2px);background-size:12px 12px`);
    const cam = el(st, `${pos}width:400px;height:250px;transform-origin:0 0`);
    const box = el(cam, `${pos}border-radius:12px;background:#fff;box-shadow:0 18px 40px rgba(40,50,110,.25);overflow:hidden`);
    const txt = el(box, `${pos}left:14px;top:12px;right:14px;${AR}font-weight:700;font-size:11px;line-height:1.55;color:#222;text-align:right`);
    const send = el(box, `${pos}width:22px;height:22px;border-radius:7px;background:#111;color:#fff;font:700 12px Readex Pro;display:flex;align-items:center;justify-content:center`, '↑');
    const shim = el(box, `${pos}width:100%;height:100%;background:linear-gradient(100deg,rgba(255,255,255,0) 30%,rgba(160,180,255,.55) 50%,rgba(255,255,255,0) 70%);background-size:300% 100%`);
    const page = el(box, `${pos}width:100%;height:100%;background:linear-gradient(135deg,#2a1d14,#5b3a22)`, `<div style="position:absolute;right:16px;top:14px;${AR}font-weight:900;font-size:10px;color:#f3d9b1">مخبز الحيّ</div><div style="position:absolute;right:16px;top:52px;${AR}font-weight:900;font-size:24px;line-height:1.15;color:#fff;text-align:right">خبزٌ طازج<br>كلَّ صباح</div><div style="position:absolute;right:16px;top:120px;padding:4px 12px;border-radius:12px;background:#f3b44c;${AR}font-weight:700;font-size:10px;color:#2a1d14">اطلب الآن</div><div style="position:absolute;left:20px;top:34px;width:120px;height:120px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#f6c67a,#c07a34 60%,#6e3d18)"></div>`);
    const handles = [0, 1, 2, 3].map(() => el(cam, `${pos}width:6px;height:6px;background:#fff;border:1.5px solid #4f6bff`)); const lab = el(cam, `${pos}padding:1px 5px;background:#4f6bff;color:#fff;border-radius:3px;${mono}font-size:7px`, 'Prompt');
    const cur = cursor(st), P0 = 'صمّم صفحة هبوط لمخبزٍ عصري: عنوانٌ كبير، صورة خبزٍ دافئة، وزرّ «اطلب الآن».';
    return { seek(u) {
      const gen = P(u, 2.3, { response: 0.6, damping: 0.9 }), typed = Math.floor(clamp((u - 0.3) / 1.2) * P0.length * back(u));
      const bw = lerp(170, 210, clamp(typed / P0.length)) + 40 * gen, bh = lerp(34, 78, clamp(typed / P0.length)) + 50 * gen, bx = 200 - bw / 2, by = 125 - bh / 2;
      box.style.width = bw + 'px'; box.style.height = bh + 'px'; T(box, bx, by); txt.textContent = P0.slice(0, typed); O(txt, 1 - smooth((u - 2.3) / 0.2));
      T(send, 8, bh - 30); O(send, 1 - gen); send.style.background = Math.abs(u - 1.85) < 0.08 ? '#4f6bff' : '#111';
      O(shim, u > 1.95 && u < 2.6 ? 1 : 0); shim.style.backgroundPosition = `${(100 - ((u - 1.95) / 0.65) * 200).toFixed(1)}% 0`;
      O(page, smooth((u - 2.45) / 0.3) * back(u)); [[bx - 3, by - 3], [bx + bw - 3, by - 3], [bx - 3, by + bh - 3], [bx + bw - 3, by + bh - 3]].forEach(([x, y], i) => { T(handles[i], x, y); O(handles[i], 1 - gen); }); T(lab, bx, by - 13); O(lab, 1 - gen);
      const z = chain(u, 1, [[1.45, 1.9], [2.05, 1], [3.1, 0.82]], { response: 0.6, damping: 1 }), fx = chain(u, 200, [[1.45, bx + 19], [2.05, 200]], { response: 0.6, damping: 1 }), fy = chain(u, 125, [[1.45, by + bh - 19], [2.05, 125]], { response: 0.6, damping: 1 });
      cam.style.transform = `translate(${(200 - fx * z).toFixed(1)}px,${(125 - fy * z).toFixed(1)}px) scale(${z.toFixed(4)})`;
      const sx = 200 + (bx + 19 - fx) * z, sy = 125 + (by + bh - 19 - fy) * z; cur(lerp(330, sx + 2, smooth((u - 1.1) / 0.5)), lerp(220, sy + 2, smooth((u - 1.1) / 0.5)), Math.abs(u - 1.85) < 0.08);
    } };
  };

  // 92 Self-demonstrating words: each word performs its own meaning: «تمييز» gets a marker sweep, «تدوين» a hand-drawn
  //    loop, «تركيز» is only visible inside a moving spotlight, «تكبير» zooms past the frame. The feature list IS the demo
  FX.self_demo_words = (st) => {
    st.style.background = 'radial-gradient(circle at 50% 40%,#2a1142,#0d0716 70%)'; const s = svgEl(st);
    const W4 = ['تمييز', 'تدوين', 'تركيز', 'تكبير'].map(w => el(st, `${pos}width:400px;top:92px;text-align:center;${AR}font-weight:900;font-size:50px;line-height:1.2;color:#fff`, w));
    const mark = el(st, `${pos}left:118px;top:100px;width:164px;height:56px;border-radius:10px;background:#ffd84d;mix-blend-mode:normal;transform-origin:100% 50%`); st.insertBefore(mark, W4[0]);
    const loop = sv(s, 'path', { d: 'M292 110 C 300 86, 220 80, 180 84 C 120 90, 96 108, 106 136 C 116 162, 250 170, 296 146 C 318 132, 312 112, 286 104', fill: 'none', stroke: '#ff4fa3', 'stroke-width': 4, 'stroke-linecap': 'round', pathLength: 1, 'stroke-dasharray': '1 1' });
    const spot = el(st, `${pos}width:400px;height:250px;pointer-events:none`);
    return { seek(u) {
      const win = [[0.2, 1.3], [1.3, 2.4], [2.4, 3.5], [3.5, 5.0]];
      W4.forEach((e, i) => { const [a, b] = win[i], p = presence(u, a, b, { enter: 0.18, exit: 0.1, blur: 10, rise: 10 }); O(e, p.o, p.blur); if (i !== 3) T(e, 0, p.y); });
      const mk = smooth((u - 0.45) / 0.3) * (1 - smooth((u - 1.2) / 0.1)); mark.style.transform = `scaleX(${mk.toFixed(3)})`; O(mark, mk > 0.01 ? 1 : 0); W4[0].style.color = mk > 0.5 ? '#1a0d24' : '#fff';
      loop.style.strokeDashoffset = (1 - smooth((u - 1.55) / 0.5)).toFixed(3); loop.setAttribute('opacity', u > 1.4 && u < 2.4 ? 1 : 0);
      const sx = lerp(262, 138, smooth((u - 2.45) / 0.85)); W4[2].style.color = '#fff'; W4[2].style.webkitMaskImage = W4[2].style.maskImage = u > 2.4 && u < 3.5 ? `radial-gradient(circle 46px at ${sx}px 30px,#000 70%,transparent 100%)` : '';
      spot.style.background = u > 2.4 && u < 3.5 ? `radial-gradient(circle 60px at ${sx}px 122px,rgba(255,255,255,.10),transparent 70%)` : '';
      const zk = S(u, 3.6, { response: 0.8, damping: 1 }); W4[3].style.transform = `scale(${(1 + 5 * zk * zk).toFixed(3)})`; O(W4[3], presence(u, 3.5, 5.0).o * (1 - smooth((zk - 0.8) / 0.2)));
    } };
  };

  // 93 Keycap combo: 3D keycaps press a shortcut; each press lights the keys in that action's colour and the label
  //    rolls to the action's name. Keyboard-first products: "one keystroke away"
  FX.keycap_combo = (st) => {
    st.style.background = 'radial-gradient(circle at 60% 40%,#2b1450,#0c0716 70%)';
    const key = (x, w, txt) => { const k = el(st, `${pos}left:${x}px;top:78px;width:${w}px;height:60px;border-radius:12px;background:linear-gradient(#34303f,#221f2b);box-shadow:0 7px 0 #14121a,0 10px 18px rgba(0,0,0,.5);color:#e9e6f2;font:600 22px Readex Pro;display:flex;align-items:center;justify-content:center`, txt); return k; };
    const mod = key(130, 64, '⌃'), plus = el(st, `${pos}left:202px;top:96px;color:#8a83a3;font:600 18px Readex Pro`, '+'), K = key(222, 60, '');
    const acts = [['ن', 'تدوين', '#ff4fa3'], ['م', 'تمييز', '#4fb2ff'], ['ر', 'تركيز', '#ffd84d']];
    const lab = el(st, `${pos}left:0;top:160px;width:400px;height:30px;overflow:hidden`); const labs = acts.map(([, n, c]) => el(lab, `${pos}width:400px;text-align:center;${AR}font-weight:900;font-size:22px;color:${c}`, n));
    el(st, `${pos}width:400px;top:30px;text-align:center;${AR}font-weight:700;font-size:15px;color:#b9b2d0`, 'ضغطةٌ واحدة تكفي');
    return { seek(u) {
      const T0 = [0.6, 1.8, 3.0], i = Math.max(0, T0.filter(t => u >= t).length - 1), [ch, , col] = acts[i]; K.textContent = ch;
      const press = T0.some(t => u > t && u < t + 0.14), lit = T0.some(t => u > t && u < t + 0.9) && back(u) > 0.5;
      [mod, K].forEach(k => { k.style.transform = `translateY(${press ? 5 : 0}px)`; k.style.boxShadow = `0 ${press ? 2 : 7}px 0 #14121a,0 10px 18px rgba(0,0,0,.5)${lit ? `,0 0 22px ${col}` : ''}`; k.style.color = lit ? col : '#e9e6f2'; });
      labs.forEach((l, j) => { const k = j === 0 ? 1 : P(u, T0[j], 'snappy'), kn = j + 1 < 3 ? P(u, T0[j + 1], 'snappy') : 0; T(l, 0, (1 - k) * 30 - kn * 30); O(l, (j === 0 ? smooth((u - 0.6) / 0.2) : k) * (1 - kn) * back(u)); });
    } };
  };

  // 94 Stamp slam: a sentence builds word by word with a marker highlight on its punchline; on the last word a stamp
  //    slams onto the document (drops from 2.4×, rotates, the paper jolts, ink specks). Official, done, guaranteed
  FX.stamp_slam = (st) => {
    st.style.background = '#ff8fd8'; const words = ['الفاتورة؟', 'دُفعت', '<b>تلقائيًّا.</b>'];
    const line = el(st, `${pos}right:24px;left:auto;top:70px;width:190px;${AR}font-weight:900;font-size:30px;line-height:1.35;color:#111;text-align:right`, words.map(w => `<span class="w" style="display:inline-block">${w}</span>`).join(' '));
    line.querySelector('b').style.cssText = 'background:#111;color:#ff8fd8;padding:0 6px;border-radius:4px;font-weight:900';
    const doc = el(st, `${pos}left:40px;top:40px;width:130px;height:170px;background:#fff;box-shadow:0 10px 24px rgba(0,0,0,.18)`, `<div style="padding:12px;${AR}font-weight:700;font-size:10px;color:#111;text-align:right">فاتورة #٢٠٤</div>` + [80, 60, 90, 50, 70].map(w => `<div style="margin:6px 12px;height:5px;width:${w}px;border-radius:2px;background:#e6e1e8"></div>`).join('') + `<div style="position:absolute;left:12px;right:12px;bottom:14px;display:flex;justify-content:space-between;${AR}font-weight:900;font-size:11px"><span>٤٥ د.أ</span><span>المجموع</span></div>`);
    const stamp = el(st, `${pos}left:52px;top:92px;padding:6px 12px;border:3px solid #e2264d;border-radius:8px;color:#e2264d;${AR}font-weight:900;font-size:24px;letter-spacing:1px`, 'مدفوع ✓');
    const specks = Array.from({ length: 7 }, (_, i) => el(st, `${pos}width:${3 + hash(i, 1) * 4}px;height:${3 + hash(i, 1) * 4}px;border-radius:50%;background:#e2264d`));
    return { seek(u) {
      line.querySelectorAll('.w').forEach((w, i) => { const p = presence(u, 0.3 + i * 0.45, 5.0, { rise: 12, blur: 8 }); O(w, p.o, p.blur); w.style.transform = `translateY(${p.y}px)`; });
      const hit = 1.75, k = S(u, hit - 0.12, { response: 0.16, damping: 1 }), on = u > hit - 0.12 && back(u) > 0.5; O(stamp, on ? 1 : 0); stamp.style.transform = `rotate(${(-14 + 6 * (1 - k)).toFixed(1)}deg) scale(${(2.4 - 1.4 * k).toFixed(3)})`;
      const j = u > hit ? 5 * Math.exp(-(u - hit) * 14) * Math.sin((u - hit) * 60) : 0; T(doc, j, j * 0.4); specks.forEach((e, i) => { const a = hash(i, 2) * TAU, r = 40 + hash(i, 3) * 26; T(e, 110 + Math.cos(a) * r, 108 + Math.sin(a) * r * 0.6); O(e, u > hit ? 0.9 * back(u) : 0); });
    } };
  };

  // 95 Coin-flip number: «من 0» grows (a big round zero reads best; Western digits as in the Maghreb and most apps), then the zero flips edge-on (3D Y spin with motion blur) and comes around as a
  //    coin, which flips again into the target value. Money as a physical object: zero → first earnings
  FX.coin_flip_number = (st) => {
    st.style.background = '#f4f1ea'; const top = el(st, `${pos}width:400px;top:30px;text-align:center;${AR}font-weight:700;font-size:20px;color:#111`, 'من');
    const fl = el(st, `${pos}left:140px;top:62px;width:120px;height:120px;perspective:500px`); const face = el(fl, `${pos}width:120px;height:120px;display:flex;align-items:center;justify-content:center`);
    const bot = el(st, `${pos}width:400px;top:194px;text-align:center;${AR}font-weight:700;font-size:16px;color:#111`, 'إلى أوّل مئة');
    const ZERO = `<div style="font:900 110px/1 Tajawal;color:transparent;-webkit-text-stroke:5px #e8319a">0</div>`;
    const COIN = `<div style="width:108px;height:108px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#ffd6ef,#ff6fc0 55%,#c81d7e);box-shadow:inset 0 0 0 6px #b0126b;display:flex;align-items:center;justify-content:center;${AR}font-weight:900;font-size:50px;color:#fff">ع</div>`;
    const HUND = `<div style="${AR}font-weight:900;font-size:84px;line-height:1;color:#e8319a;-webkit-text-stroke:2px #111">100</div>`;
    return { seek(u) {
      const g = P(u, 0.3, { response: 0.4, damping: 0.62 }), f1 = S(u, 1.3, { response: 0.5, damping: 0.9 }), f2 = S(u, 2.3, { response: 0.5, damping: 0.9 });
      const ang = (f1 + f2) * 180 * back(u), stage = back(u) < 0.5 ? 0 : (ang < 90 ? 0 : ang < 270 ? 1 : 2); const html = [ZERO, COIN, HUND][stage]; if (face._h !== html) { face.innerHTML = html; face._h = html; }
      const vis = Math.abs(Math.cos(ang * Math.PI / 180)), spin = Math.abs(Math.sin(ang * Math.PI / 180));
      face.style.transform = `scale(${(g * (0.25 + 0.75 * vis)).toFixed(3)},${g.toFixed(3)})`; face.style.filter = `blur(${(spin * 4).toFixed(1)}px)`;
      O(top, presence(u, 0.1, 5.0).o); const bp = presence(u, 2.6, 5.0, { rise: 8 }); O(bot, bp.o, bp.blur); T(bot, 0, bp.y);
    } };
  };

  // 96 Chip collapse → burst: an inline sentence with keyword chips collapses (blur squeeze) into a + button; the click
  //    flips its colour and a counter races up while tool icons fountain out along arcs. "Connects to everything"
  FX.chip_collapse_burst = (st) => {
    st.style.background = '#f5f2eb'; const R0 = '#ef4a2b', B0 = '#1f5bff';
    const sent = el(st, `${pos}width:400px;top:112px;text-align:center;${AR}font-weight:900;font-size:22px;color:#111;white-space:nowrap`, 'اربط <span class="c">أدواتك</span> <span class="c">كلّها</span> بنقرة');
    sent.querySelectorAll('.c').forEach(c => c.style.cssText = `display:inline-block;padding:0 9px;border-radius:9px;background:${R0};color:#fff`);
    const btn = el(st, `${pos}width:56px;height:56px;border-radius:50%;background:${R0};color:#fff;font:400 34px/56px Readex Pro;text-align:center`, '+');
    const cnt = el(st, `${pos}width:400px;top:28px;text-align:center;${AR}font-weight:900;font-size:40px;color:${R0}`);
    const icons = Array.from({ length: 18 }, (_, i) => el(st, `${pos}width:16px;height:16px;border-radius:${i % 3 ? 50 : 22}%;background:${['#ef4a2b', '#1f5bff', '#ffb020', '#12b76a', '#8b5cf6', '#111'][i % 6]}`));
    const cur = cursor(st);
    return { seek(u) {
      const col = smooth((u - 1.0) / 0.3), clk = 1.75, cl = u > clk && back(u) > 0.5; O(sent, 1 - col); sent.style.filter = `blur(${(col * 6).toFixed(1)}px)`; sent.style.transform = `scaleX(${(1 - 0.8 * col).toFixed(3)})`;
      const b = P(u, 1.15, { response: 0.4, damping: 0.6 }), dn = S(u, clk + 0.25, { response: 0.5, damping: 0.85 }) * back(u), bs = (0.3 + 1.2 * b) * (1 - 0.45 * dn) * (Math.abs(u - clk) < 0.07 ? 0.9 : 1);
      T(btn, 172, 97 + 70 * dn, bs); O(btn, b); btn.style.background = cl ? B0 : R0;
      const n = Math.round(lerp(39, 450, smooth((u - clk - 0.2) / 1.6))); cnt.textContent = `${IND(n)} أداة`; O(cnt, smooth((u - clk - 0.1) / 0.2) * back(u)); cnt.style.color = cl ? '#111' : R0;
      icons.forEach((e, i) => { const t0 = clk + 0.25 + i * 0.06, v = clamp((u - t0) / 1.1), a = -Math.PI / 2 + (hash(i, 4) - 0.5) * 2.6, sp = 90 + hash(i, 5) * 60;
        T(e, 192 + Math.cos(a) * sp * v, 195 + Math.sin(a) * sp * v + 140 * v * v - 60 * v, 0.6 + 0.6 * Math.min(1, v * 3)); O(e, v > 0 && v < 1 ? (1 - v * 0.6) * back(u) : 0); });
      cur(lerp(330, 205, smooth((u - 1.2) / 0.45)), lerp(230, 130, smooth((u - 1.2) / 0.45)), Math.abs(u - clk) < 0.08);
    } };
  };

  FX.LIST.push(
    ['kashida_stretch', 'Kashida stretch'], ['stripe_wipe', 'Stripe wipe'], ['word_wall', 'Word wall'], ['shape_echo_morph', 'Echo morph'],
    ['word_cube', 'Word cube'], ['tunnel_zoom', 'Tunnel zoom'], ['prompt_to_product', 'Prompt → product'], ['self_demo_words', 'Self-demonstrating words'],
    ['keycap_combo', 'Keycap combo'], ['stamp_slam', 'Stamp slam'], ['coin_flip_number', 'Coin-flip number'], ['chip_collapse_burst', 'Chip collapse → burst'],
  );
})();
