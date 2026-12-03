#!/usr/bin/env node
// Gemini TTS narration pipeline for timed explainer videos.
//   script.json --tts--> voice/req-<id>.wav --qa--> voice/qa-<id>.json --align--> voice/align-<id>.json
//   --build--> voice/<line>.wav, voice/voice.wav, timing.json, env.json, cues.js
//
// usage: node gemini_tts.mjs <tts|qa|align|build|all|voices|check> [--dir PROJECT] [--env PATH/.env] [--only a,b] [--force] [--dry-run]
//   --dir      folder holding script.json (default: cwd). Outputs go next to it.
//   --env      .env with GEMINI_API_KEY or GEMINI_API_KEY_1, _2, ... (default: nearest .env walking up from --dir)
//   --only     request ids to (re)process          --force   regenerate even if the file exists
//   --dry-run  print what would be sent, call nothing (costs no quota)
// Keys are read from the environment / .env and never printed.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2), cmd = argv[0] || 'all', opt = k => { const i = argv.indexOf('--' + k); return i < 0 ? null : (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true); };
const DIR = path.resolve(opt('dir') || '.'), DRY = !!opt('dry-run'), FORCE = !!opt('force'), ONLY = opt('only') ? String(opt('only')).split(',') : null;
const P = (...a) => path.join(DIR, ...a);
const sleep = s => new Promise(r => setTimeout(r, s * 1000));

// ---------------------------------------------------------------- ffmpeg: $FFMPEG, ffmpeg-static, standard OS paths, or PATH
function findFfmpeg() {
  if (process.env.FFMPEG && existsSync(process.env.FFMPEG)) return process.env.FFMPEG;
  for (const base of [DIR, process.cwd(), __dirname, path.resolve(__dirname, '..')]) {
    try { const f = createRequire(path.join(base, 'x.js'))('ffmpeg-static'); if (f && existsSync(f)) return f; } catch {}
    for (const rel of ['bin/ffmpeg', '../bin/ffmpeg']) {
      const b = path.join(base, rel);
      if (existsSync(b)) return b;
    }
  }
  for (const p of ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/usr/bin/ffmpeg']) {
    if (existsSync(p)) return p;
  }
  return 'ffmpeg';
}
const FF = findFfmpeg();
const ff = args => execFileSync(FF, ['-nostdin', '-v', 'error', '-y', ...args]);
const ffErr = args => { const r = spawnSync(FF, ['-nostdin', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 }); return String(r.stderr || '') + String(r.stdout || ''); };

// ---------------------------------------------------------------- keys: env first, then .env files (numbered keys rotate on daily quota)
function loadKeys() {
  let envFile = opt('env');
  if (!envFile) {
    let d = DIR;
    for (let i = 0; i < 6 && !envFile; i++, d = path.dirname(d)) {
      if (existsSync(path.join(d, '.env'))) envFile = path.join(d, '.env');
    }
    if (!envFile && existsSync(path.resolve(__dirname, '../.env'))) envFile = path.resolve(__dirname, '../.env');
  }
  const E = {
    ...(envFile && existsSync(envFile)
      ? Object.fromEntries(readFileSync(envFile, 'utf8').split('\n').filter(l => /^\s*[A-Z0-9_]+\s*=/.test(l)).map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim().replace(/^['"]|['"]$/g, '')]))
      : {}),
    ...process.env,
  };
  const keys = Object.keys(E).filter(k => /^GEMINI_API_KEY_\d+$/.test(k)).sort((a, b) => +a.split('_').pop() - +b.split('_').pop()).map(k => E[k]);
  if (E.GEMINI_API_KEY && !keys.includes(E.GEMINI_API_KEY)) keys.unshift(E.GEMINI_API_KEY);
  FALLBACK = E.GEMINI_TTS_FALLBACK_KEY || '';
  return keys.filter(Boolean);
}
let KEYS = [], genai = null, keyIx = 0, FALLBACK = '', fbOn = false;
async function client(fb = false) {
  if (!genai) {
    let mod = null;
    for (const base of [DIR, process.cwd(), __dirname, path.resolve(__dirname, '..')]) {
      try { mod = createRequire(path.join(base, 'x.js'))('@google/genai'); break; } catch {}
    }
    if (!mod) mod = await import('@google/genai');
    genai = mod.GoogleGenAI;
  }
  return new genai({ apiKey: fb ? FALLBACK : KEYS[keyIx] });
}

async function call(fn, label, { fallback = false } = {}) {
  let transient = 0;
  for (;;) {
    const fb = fallback && fbOn;
    try { return await fn(await client(fb)); }
    catch (e) {
      const m = String(e?.message || e);
      if (/PerDay|per day|daily/i.test(m) || (/RESOURCE_EXHAUSTED|quota/i.test(m) && !/PerMinute|per minute/i.test(m))) {
        if (!fb && keyIx < KEYS.length - 1) { keyIx++; console.error(`  ${label}: daily quota used on this key, switching to key #${keyIx + 1}`); continue; }
        if (!fb && fallback && FALLBACK) { fbOn = true; console.error(`  ${label}: every free key is out, using GEMINI_TTS_FALLBACK_KEY (paid)`); continue; }
        throw new Error(`${label}: daily quota used up on every key (free tier: ~10 TTS requests/day per model per project). Try another model (TTS_MODEL) or wait for the reset (midnight Pacific).`);
      }
      if (/429|PerMinute|per minute|RESOURCE_EXHAUSTED/i.test(m)) {
        const w = +(/retry in ([\d.]+)s/i.exec(m)?.[1] || /"retryDelay":"(\d+)s"/.exec(m)?.[1] || 30);
        if (++transient > 3) throw e;
        console.error(`  ${label}: per-minute limit, waiting ${Math.ceil(w)} s`); await sleep(w + 2); continue;
      }
      if (/\b(500|503)\b|UNAVAILABLE|INTERNAL|overloaded|high demand/i.test(m)) {
        if (++transient > 4) throw e;
        console.error(`  ${label}: server busy, retry ${transient}/4 in ${10 * transient} s`); await sleep(10 * transient); continue;
      }
      throw e;
    }
  }
}

// ---------------------------------------------------------------- script.json
const SCRIPT = P('script.json');
function loadScript() {
  if (!existsSync(SCRIPT)) throw new Error(`no script.json in ${DIR}`);
  const S = JSON.parse(readFileSync(SCRIPT, 'utf8'));
  S.model ||= process.env.TTS_MODEL || 'gemini-2.5-flash-preview-tts';
  S.qaModels ||= ['gemini-2.5-flash', 'gemini-2.5-pro'];
  S.alignModels ||= ['gemini-2.5-flash', 'gemini-2.5-pro'];
  S.gap ??= 0.35; S.sceneGap ??= 0.7; S.lead ??= 0.6; S.tail ??= 3;
  for (const R of S.requests) {
    R.speakers ||= [...new Set(R.lines.map(l => l.who))];
    if (R.speakers.length > 2) throw new Error(`request ${R.id}: at most 2 speakers per request (Gemini multi-speaker limit); split it`);
    for (const l of R.lines) if (!S.voices[l.who]) throw new Error(`line ${l.id}: unknown speaker ${l.who}`);
  }
  const ids = S.requests.flatMap(R => R.lines.map(l => l.id));
  const dup = ids.find((x, i) => ids.indexOf(x) !== i);
  if (dup) throw new Error('duplicate line id ' + dup);
  return S;
}
const wanted = R => !ONLY || ONLY.includes(R.id);
mkdirSync(P('voice'), { recursive: true });

// ---------------------------------------------------------------- wav helpers
function wavWrap(pcm, rate = 24000) {
  const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}
function saveAudio(part, file) {
  const data = Buffer.from(part.inlineData.data, 'base64'), mime = part.inlineData.mimeType || '';
  writeFileSync(file, data.slice(0, 4).toString() === 'RIFF' ? data : wavWrap(data, +(/rate=(\d+)/.exec(mime)?.[1] || 24000)));
}
const duration = f => { const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(ffErr(['-i', f])); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : 0; };
function silences(f, d = 0.12, noise = -38) {
  const s = ffErr(['-i', f, '-af', `silencedetect=n=${noise}dB:d=${d}`, '-f', 'null', '-']);
  const st = [...s.matchAll(/silence_start: ([\d.]+)/g)].map(m => +m[1]), en = [...s.matchAll(/silence_end: ([\d.]+)/g)].map(m => +m[1]);
  return st.map((a, i) => [a, en[i] ?? a]);
}
function pcm16(f) {
  const tmp = f + '.s16'; ff(['-i', f, '-ac', '1', '-ar', '30000', '-f', 's16le', tmp]);
  const b = readFileSync(tmp); execFileSync('rm', ['-f', tmp]); return b;
}

// ---------------------------------------------------------------- 1. tts
function ttsRequest(S, R) {
  const V = S.voices, notes = w => (V[w].style || '').replace(/[:.\s]*$/, '.');
  if (R.speakers.length === 1) {
    const w = R.speakers[0];
    const text = `## Director's notes\n${notes(w)}${S.direction ? ' ' + S.direction : ''}\n\n## Transcript:\n${R.lines.map(l => l.text).join('\n')}`;
    return { contents: [{ role: 'user', parts: [{ text }] }], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: V[w].voice } } } };
  }
  return {
    contents: [{ role: 'user', parts: R.lines.map(l => ({ text: l.text, speechMetadata: { speaker: l.who, style: notes(l.who) + (l.style ? ' This line: ' + l.style : '') } })) }],
    speechConfig: { multiSpeakerVoiceConfig: { speakerVoiceConfigs: R.speakers.map(s => ({ speaker: s, voiceConfig: { prebuiltVoiceConfig: { voiceName: V[s].voice } } })) } },
  };
}
async function tts(S) {
  let first = true;
  for (const R of S.requests.filter(wanted)) {
    const out = P('voice', `req-${R.id}.wav`); if (existsSync(out) && !FORCE) continue;
    const q = ttsRequest(S, R);
    if (DRY) { console.log(`[dry] ${S.model} request ${R.id} (${R.speakers.join(' + ')}):\n` + JSON.stringify(q.contents[0].parts, null, 1).slice(0, 1200)); continue; }
    if (!first) await sleep(22);
    first = false;
    const r = await call(ai => ai.models.generateContent({ model: S.model, contents: q.contents, config: { temperature: S.temperature ?? 1, responseModalities: ['audio'], speechConfig: q.speechConfig } }), `tts ${R.id}`, { fallback: /3\.8/.test(S.model) });
    const part = r.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
    if (!part) throw new Error(`tts ${R.id}: no audio returned (${r.candidates?.[0]?.finishReason || 'no candidate'}): ` + JSON.stringify(r).slice(0, 300));
    saveAudio(part, out); console.log(`tts ${R.id}: ${duration(out).toFixed(1)} s  (${part.inlineData.mimeType})`);
  }
}

// ---------------------------------------------------------------- 2. qa
async function qa(S) {
  let bad = 0;
  for (const R of S.requests.filter(wanted)) {
    const f = P('voice', `req-${R.id}.wav`), out = P('voice', `qa-${R.id}.json`); if (!existsSync(f)) { console.log(`qa ${R.id}: no audio yet`); continue; }
    if (existsSync(out) && !FORCE) { const j = JSON.parse(readFileSync(out, 'utf8')); report(R, j); bad += j.problems?.length ? 1 : 0; continue; }
    const prompt = `Transcribe this ${S.language || ''} audio verbatim, exactly as spoken (keep wrong or odd words as heard). Then compare it with the intended script and list ONLY real problems: a missing or repeated line, a wrong or mispronounced word, words that were not in the script, or any stage direction / English instruction that was read aloud. Do not report dropped case endings or tanween at pauses, diacritics, punctuation, or normal colloquial smoothing.\nScript lines:\n${R.lines.map((l, i) => `${i}: [${l.who}] ${l.text}`).join('\n')}\nJSON: {"transcript":"...","problems":[{"line":0,"issue":"..."}]}`;
    if (DRY) { console.log(`[dry] qa ${R.id}`); continue; }
    let j = null;
    for (const model of S.qaModels) {
      try {
        const r = await call(ai => ai.models.generateContent({ model, config: { responseMimeType: 'application/json' }, contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'audio/wav', data: readFileSync(f).toString('base64') } }, { text: prompt }] }] }), `qa ${R.id}`);
        j = JSON.parse(r.text); j.model = model; break;
      } catch (e) { console.error(`  qa ${R.id} via ${model}: ${String(e).slice(0, 120)}`); }
    }
    if (!j) { console.log(`qa ${R.id}: could not transcribe`); continue; }
    writeFileSync(out, JSON.stringify(j, null, 1)); report(R, j); bad += j.problems?.length ? 1 : 0;
  }
  function report(R, j) { console.log(`qa ${R.id}: ${j.problems?.length ? 'CHECK' : 'ok'}  ${String(j.transcript).slice(0, 160)}${String(j.transcript).length > 160 ? '…' : ''}`); for (const p of j.problems || []) console.log(`    line ${p.line ?? '?'}: ${p.issue || JSON.stringify(p)}`); }
  if (bad) console.log(`\n${bad} request(s) flagged. Listen before spending quota: many flags are harmless. Fix real ones by editing the line and running  tts --only <id> --force.`);
}

// ---------------------------------------------------------------- 3. align
async function align(S) {
  for (const R of S.requests.filter(wanted)) {
    const f = P('voice', `req-${R.id}.wav`), out = P('voice', `align-${R.id}.json`); if (!existsSync(f) || (existsSync(out) && !FORCE)) continue;
    const total = duration(f), gaps = silences(f);
    let L = null;
    if (R.lines.length === 1) L = [{ n: 0, start: 0, end: total }];
    else if (!DRY) {
      const prompt = `This audio (${total.toFixed(2)} s) is a text-to-speech rendering of these numbered lines, in this exact order:\n${R.lines.map((l, i) => `${i}: [${l.who}] ${l.text}`).join('\n')}\n\nFor EACH line give the precise start and end time in seconds (first sound onset, last sound end; 0.05 s precision). Lines never overlap. JSON {"lines":[{"n":0,"start":0.0,"end":0.0}]}`;
      for (const model of [...S.alignModels, ...S.alignModels]) {
        try {
          const r = await call(ai => ai.models.generateContent({ model, config: { responseMimeType: 'application/json' }, contents: [{ role: 'user', parts: [{ text: prompt }, { inlineData: { mimeType: 'audio/wav', data: readFileSync(f).toString('base64') } }] }] }), `align ${R.id}`);
          const J = JSON.parse(r.text).lines?.sort((a, b) => a.n - b.n);
          if (J?.length === R.lines.length && J.every((x, i, A) => x.end > x.start && x.end <= total + .3 && (i === 0 || x.start >= A[i - 1].end - .15))) { L = J; break; }
          console.error(`  align ${R.id} via ${model}: inconsistent times, retrying`);
        } catch (e) { console.error(`  align ${R.id} via ${model}: ${String(e).slice(0, 120)}`); }
      }
      if (!L) {
        const inner = gaps.filter(([a, b]) => a > .1 && b < total - .1).sort((p, q) => (q[1] - q[0]) - (p[1] - p[0])).slice(0, R.lines.length - 1).sort((p, q) => p[0] - q[0]);
        if (inner.length === R.lines.length - 1) { L = R.lines.map((_, i) => ({ n: i, start: i ? inner[i - 1][1] : 0, end: i < inner.length ? inner[i][0] : total, fallback: true })); console.error(`  align ${R.id}: used pause fallback — check it`); }
      }
    }
    if (DRY) { console.log(`[dry] align ${R.id}: ${R.lines.length} lines, ${gaps.length} pauses`); continue; }
    if (!L) throw new Error(`align ${R.id} failed; split the request or check the audio`);
    for (let i = 0; i < L.length - 1; i++) {
      const guess = (L[i].end + L[i + 1].start) / 2;
      const g = gaps.filter(([a, b]) => b > .05 && a < total - .05).sort((p, q) => Math.abs((p[0] + p[1]) / 2 - guess) - Math.abs((q[0] + q[1]) / 2 - guess))[0];
      if (g && Math.abs((g[0] + g[1]) / 2 - guess) < .9) { L[i].end = g[0]; L[i + 1].start = g[1]; L[i].snapped = true; }
    }
    L[0].start = Math.max(0, L[0].start - .05); L.at(-1).end = Math.min(total, L.at(-1).end + .1);
    writeFileSync(out, JSON.stringify(L, null, 1));
    console.log(`align ${R.id}: ` + L.map(l => `${l.n}:${l.start.toFixed(2)}-${l.end.toFixed(2)}${l.snapped || l.n === L.length - 1 ? '' : '?'}`).join(' '));
    await sleep(3);
  }
}

// ---------------------------------------------------------------- 4. build
function build(S) {
  let t = S.lead; const T = [], inputs = [];
  S.requests.forEach((R, ri) => {
    const A = JSON.parse(readFileSync(P('voice', `align-${R.id}.json`), 'utf8'));
    R.lines.forEach((l, i) => {
      const a = A[i], f = P('voice', `${l.id}.wav`);
      ff(['-ss', Math.max(0, a.start - .03).toFixed(3), '-to', (a.end + .06).toFixed(3), '-i', P('voice', `req-${R.id}.wav`), '-af', 'afade=t=in:d=0.02,areverse,afade=t=in:d=0.04,areverse,loudnorm=I=-16:TP=-2:LRA=9,aresample=48000', '-ac', '1', '-ar', '48000', f]);
      if (l.at != null) t = Math.max(t, +l.at);
      const d = duration(f); T.push({ id: l.id, who: l.who, text: l.text, req: R.id, t: +t.toFixed(3), dur: +d.toFixed(3), ...(l.cue ? { cue: l.cue } : {}) }); inputs.push([f, t]);
      t += d + (l.pause || 0) + (i < R.lines.length - 1 ? S.gap : 0);
    });
    if (ri < S.requests.length - 1) t += S.sceneGap;
  });
  const END = +(t + S.tail).toFixed(2);
  const args = []; inputs.forEach(([f]) => args.push('-i', f));
  const fc = inputs.map(([, st], k) => `[${k}:a]adelay=${Math.round(st * 1000)}:all=1[a${k}]`).join(';') + ';' + inputs.map((_, k) => `[a${k}]`).join('') + `amix=inputs=${inputs.length}:normalize=0:duration=longest,apad=whole_dur=${END},atrim=0:${END}[o]`;
  ff([...args, '-filter_complex', fc, '-map', '[o]', '-ar', '48000', '-ac', '1', P('voice', 'voice.wav')]);
  const ENV = {};
  for (const l of T) {
    const b = pcm16(P('voice', `${l.id}.wav`)), n = b.length / 2, hop = 1000, out = [];
    for (let s = 0; s < n; s += hop) { let e = 0; const m = Math.min(n, s + hop); for (let j = s; j < m; j++) { const v = b.readInt16LE(j * 2) / 32768; e += v * v; } out.push(Math.sqrt(e / (m - s))); }
    const pk = Math.max(...out) || 1; ENV[l.id] = out.map(v => +Math.min(1, v / pk * 1.25).toFixed(2));
  }
  for (const l of T) { const g = silences(P('voice', `${l.id}.wav`), .22).filter(([a, b]) => a > .05 && b < l.dur - .1); l.onsets = [0, ...g.map(([, b]) => +b.toFixed(2))]; }
  writeFileSync(P('timing.json'), JSON.stringify({ end: END, lead: S.lead, lines: T }, null, 1));
  writeFileSync(P('env.json'), JSON.stringify(ENV));
  writeFileSync(P('cues.js'), `// Generated by gemini_tts.mjs build. window.__VOICE = {end, lines:[{id, who, text, t, dur, onsets}], env:{id:[0..1 per 1/30 s]}}\nwindow.__VOICE = ${JSON.stringify({ end: END, lines: T, env: ENV })};\n`);
  console.log(`build: ${T.length} lines, film ${END.toFixed(1)} s -> voice/voice.wav, timing.json, env.json, cues.js`);
}

const VOICES = 'Zephyr bright · Puck upbeat · Charon informative · Kore firm · Fenrir excitable · Leda youthful · Orus firm · Aoede breezy · Callirrhoe easy-going · Autonoe bright · Enceladus breathy · Iapetus clear · Umbriel easy-going · Algieba smooth · Despina smooth · Erinome clear · Algenib gravelly · Rasalgethi informative · Laomedeia upbeat · Achernar soft · Alnilam firm · Schedar even · Gacrux mature · Pulcherrima forward · Achird friendly · Zubenelgenubi casual · Vindemiatrix gentle · Sadachbia lively · Sadaltager knowledgeable · Sulafat warm';
function check(S) {
  console.log(`ffmpeg: ${FF}`);
  console.log(`keys: ${KEYS.length} found${KEYS.length ? '' : ' — set GEMINI_API_KEY or GEMINI_API_KEY_1.. in .env'}`);
  if (S) {
    const n = S.requests.length;
    console.log(`script: ${S.requests.reduce((a, R) => a + R.lines.length, 0)} lines in ${n} requests -> ${n} TTS calls on ${S.model} (+ ${n} qa + up to ${n} align calls on other models)`);
  }
}

(async () => {
  try {
    if (cmd === 'voices') { console.log(VOICES.split(' · ').join('\n')); return; }
    KEYS = loadKeys(); const S = existsSync(SCRIPT) ? loadScript() : null;
    if (cmd === 'check') return check(S);
    if (!S) throw new Error(`no script.json in ${DIR}`);
    if (!KEYS.length && !DRY && cmd !== 'build') throw new Error('no Gemini key: set GEMINI_API_KEY, or GEMINI_API_KEY_1, _2 ... in a .env next to (or above) the project');
    if (['tts', 'all'].includes(cmd)) await tts(S);
    if (['qa', 'all'].includes(cmd)) await qa(S);
    if (['align', 'all'].includes(cmd)) await align(S);
    if (['build', 'all'].includes(cmd) && !DRY) build(S);
    if (!['tts', 'qa', 'align', 'build', 'all'].includes(cmd)) throw new Error('unknown command ' + cmd);
  } catch (e) { console.error('ERROR ' + (e.message || e)); process.exit(1); }
})();
