#!/usr/bin/env python3
"""Voice over music (+ already-mixed UI sounds) with ducking, numpy only. Reliable fallback for ffmpeg sidechain graphs.

  python3 duckmix.py --voice voice/voice.wav --bed bed.wav --end 43.91 --out mix.wav [--music-vol 0.75] [--duck-db 9] [--fade 2.5] [--peak-db -4]

The bed is the music with sfx.py cues already in it (sfx.py mix ... --out bed.wav). The voice envelope
(5 ms hop RMS, gate 0.02) drives a gain follower (attack 25 ms, release 500 ms) that lowers the bed by
up to --duck-db where anyone speaks. Then a fade-out, soft knee limiter, and normalisation to --peak-db.
Why it exists: ffmpeg sidechaincompress + amix filter graphs can stall on some builds;
this performs the exact same voice-ducked mix deterministically in a second.
"""
import argparse, wave
import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument('--voice', required=True); ap.add_argument('--bed', required=True); ap.add_argument('--end', type=float, required=True)
ap.add_argument('--out', default='mix.wav'); ap.add_argument('--music-vol', type=float, default=0.75); ap.add_argument('--duck-db', type=float, default=9)
ap.add_argument('--fade', type=float, default=2.5); ap.add_argument('--peak-db', type=float, default=-4)
a = ap.parse_args()


def rd(p):
    w = wave.open(p); ch, sr = w.getnchannels(), w.getframerate()
    x = np.frombuffer(w.readframes(w.getnframes()), '<i2').reshape(-1, ch) / 32768.
    assert sr == 48000, f'{p}: resample to 48 kHz first'
    return x if ch == 2 else np.repeat(x, 2, 1)


sr = 48000; n = int(a.end * sr)
v, m = rd(a.voice), rd(a.bed)
v = np.pad(v, ((0, max(0, n - len(v))), (0, 0)))[:n]; m = np.pad(m, ((0, max(0, n - len(m))), (0, 0)))[:n] * a.music_vol
hop = 240; e = np.sqrt((v[:n // hop * hop, 0].reshape(-1, hop) ** 2).mean(1)); on = (e > 0.02).astype(float)
g = np.zeros_like(on); at, rl, s = 1 - np.exp(-hop / (0.025 * sr)), 1 - np.exp(-hop / (0.5 * sr)), 0.
for i, x in enumerate(on): s += (x - s) * (at if x > s else rl); g[i] = s
duck = np.repeat(10 ** (-a.duck_db * g / 20), hop); duck = np.pad(duck, (0, n - len(duck)), 'edge')[:n]
out = v + m * duck[:, None]
f = int(a.fade * sr); out[-f:] *= np.linspace(1, 0, f)[:, None] ** 1.5
out = np.where(np.abs(out) > 0.8, np.sign(out) * (0.8 + 0.13 * np.tanh((np.abs(out) - 0.8) / 0.13)), out)
out *= 10 ** (a.peak_db / 20) / (np.abs(out).max() + 1e-9)
with wave.open(a.out, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes((np.clip(out, -1, 1) * 32767).astype('<i2').tobytes())
talk = on.repeat(hop)[:n] > 0; db = lambda sel: 20 * np.log10(np.sqrt((out[:len(sel)][sel, 0] ** 2).mean()) + 1e-9) if sel.any() else float('nan')
print(f'{a.out}: {a.end:.2f} s, peak {a.peak_db} dBFS, speech {db(talk):.1f} dB, music-only {db(~talk):.1f} dB')
