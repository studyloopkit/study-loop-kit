#!/usr/bin/env python3
"""Procedural loop music, numpy only. The model composes it; the grid is exact, and the loop is seamless.

  python3 music.py --style house --bpm 120 --bars 7 --key A --scale minor --seed 3 --out music.wav
  python3 music.py --list

Writes music.wav (48 kHz stereo), grid.js (window.GRID) and grid.json, plus the times of every
drum hit (GRID.hits.kick/snare/hat/open) and chord changes (GRID.chords) so animation can sync to
actual hits and not only to beats.

The loop is exact: every note, reverb tail and delay echo wraps circularly into the buffer, so
bar N flows into bar 1 with no click and no missing tail.

--arrange: one letter per bar (cycled). I = intro (hats, pad), A = full groove, B = break (no kick,
filtered pad), F = fill (full plus a snare roll in the last beat), D = drop (full, open hats).
Default "A". For a loop, keep the first and last bars compatible (e.g. "AAAAAAF" returns into A).
"""
import argparse, json, os, wave
import numpy as np

SR = 48000
NOTE = {n: i for i, n in enumerate(['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'])}
NOTE.update({'Db': 1, 'Eb': 3, 'Gb': 6, 'Ab': 8, 'Bb': 10})
SCALES = {'minor': [0, 2, 3, 5, 7, 8, 10], 'major': [0, 2, 4, 5, 7, 9, 11], 'dorian': [0, 2, 3, 5, 7, 9, 10]}
PROG = {'minor': [0, 5, 2, 6], 'major': [0, 4, 5, 3], 'dorian': [0, 3, 0, 6]}  # i-VI-III-VII, I-V-vi-IV, i-IV

STYLES = {
    # kick pattern (16ths), snare, closed hat, open hat, bass rhythm, swing, pad, pluck, reverb, lowpass (master)
    'house':     dict(kick='x...x...x...x...', snare='....x.......x...', hat='..x...x...x...x.', open='..x...x...x...x.', bass='..x...x...x...x.', swing=0, pad=.5, pluck=.25, verb=.18, lp=None, desc='minimal tech-house, clean UI reels'),
    'techno':    dict(kick='x...x...x...x...', snare='............x...', hat='xxxxxxxxxxxxxxxx', open='..x...x...x...x.', bass='x.xx.xx.x.xx.xx.', swing=0, pad=.3, pluck=.35, verb=.22, lp=None, desc='driving, dark, dense 16ths'),
    'lofi':      dict(kick='x.....x...x.....', snare='....x.......x...', hat='x.x.x.x.x.x.x.x.', open='................', bass='x.....x...x.....', swing=.58, pad=.55, pluck=.0, verb=.25, lp=5200, desc='warm, swung, dusty; calm explainers'),
    'synthwave': dict(kick='x.......x.......', snare='....x.......x...', hat='x.x.x.x.x.x.x.x.', open='................', bass='xxxxxxxxxxxxxxxx', swing=0, pad=.55, pluck=.35, verb=.35, lp=None, desc='80s pulse bass, gated snare, arps'),
    'garage':    dict(kick='x......x..x.....', snare='....x.......x...', hat='..x.x..x..x.x..x', open='......x.......x.', bass='x..x..x...x..x..', swing=.56, pad=.45, pluck=.2, verb=.25, lp=None, desc='2-step shuffle, bouncy but tight'),
    'ambient':   dict(kick='x...............', snare='................', hat='....x.......x...', open='................', bass='x...............', swing=0, pad=.75, pluck=.45, verb=.5, lp=7000, desc='soft pulse on each beat, airy; logo reveals'),
}

rng = np.random.default_rng(0)


def hz(midi): return 440 * 2 ** ((midi - 69) / 12)


def fft_filter(x, lo=None, hi=None):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); g = np.ones_like(f)
    if hi: g *= 1 / np.sqrt(1 + (f / hi) ** 4)
    if lo: g *= 1 / np.sqrt(1 + (lo / np.maximum(f, 1)) ** 4)
    return np.fft.irfft(X * g, len(x))


def env(n, a, d, s=0.0, r=None):
    t = np.arange(n) / SR; e = np.minimum(1, t / max(a, 1e-4)) * (s + (1 - s) * np.exp(-np.maximum(0, t - a) / d))
    if r: tail = int(r * SR); e[-tail:] *= np.linspace(1, 0, min(tail, n))
    return e


def saw(f, n, detune=0.0):
    t = np.arange(n) / SR; ph = (f * (1 + detune)) * t + rng.random(); return 2 * (ph % 1) - 1


def kick(style):
    n = int(.42 * SR); t = np.arange(n) / SR
    f = 44 + 110 * np.exp(-t / .035); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, .001, .22)
    x += .25 * fft_filter(rng.standard_normal(n), lo=2000) * env(n, .0005, .004)
    return np.tanh(1.6 * x) * (.9 if style != 'ambient' else .55)


def snare(style):
    n = int(.3 * SR); nz = fft_filter(rng.standard_normal(n), lo=900, hi=9000)
    if style in ('house', 'techno', 'garage'):  # clap: 3 fast bursts
        e = sum(env(n, .0005, .006) * (np.arange(n) >= int(k * SR)) for k in (0, .011, .022)) + env(n, .001, .06)
        return .45 * nz * e
    body = np.sin(2 * np.pi * 190 * np.arange(n) / SR) * env(n, .001, .05)
    d = .12 if style == 'synthwave' else .07
    return .5 * (nz * env(n, .001, d) + .6 * body)


def hat(open_=False):
    n = int((.22 if open_ else .05) * SR)
    return (.16 if open_ else .12) * fft_filter(rng.standard_normal(n), lo=7000) * env(n, .0005, .06 if open_ else .012)


def bass_note(m, dur, style):
    n = int(dur * SR); f = hz(m)
    if style in ('lofi', 'ambient'): x = np.sin(2 * np.pi * f * np.arange(n) / SR) + .2 * np.sin(4 * np.pi * f * np.arange(n) / SR)
    else: x = fft_filter(saw(f, n) + .5 * np.sign(np.sin(2 * np.pi * f / 2 * np.arange(n) / SR)), hi=420 if style != 'synthwave' else 900)
    return .32 * x * env(n, .004, dur * .6, .5, r=.02)


def pad_chord(ms, dur, style, bright):
    n = int(dur * SR); x = np.zeros(n)
    for m in ms:
        f = hz(m)
        if style == 'lofi':  # e-piano: sine + bell partial + tremolo
            t = np.arange(n) / SR
            x += (np.sin(2 * np.pi * f * t) + .25 * np.sin(2 * np.pi * f * 3.01 * t) * np.exp(-t / .3)) * (1 + .15 * np.sin(2 * np.pi * 4.5 * t))
        else:
            x += sum(saw(f, n, d) for d in (-.006, 0, .007)) / 3
    if style != 'lofi': x = fft_filter(x, hi=bright)
    return .16 * x / len(ms) * 3 * env(n, .08 if style != 'lofi' else .005, dur * (.8 if style != 'lofi' else .5), .6, r=.08)


def pluck(m, style):
    n = int(.35 * SR); t = np.arange(n) / SR; f = hz(m)
    x = np.sign(np.sin(2 * np.pi * f * t)) * .5 + np.sin(2 * np.pi * f * t)
    return .1 * fft_filter(x, hi=2800 if style != 'ambient' else 1800) * env(n, .002, .09 if style != 'ambient' else .25)


def place(buf, x, i0, gain=1.0):
    """Add x at sample i0, wrapping circularly so the loop is seamless."""
    n = len(buf); i0 %= n; k = min(len(x), n - i0); buf[i0:i0 + k] += x[:k] * gain
    rest = x[k:]
    while len(rest): k = min(len(rest), n); buf[:k] += rest[:k] * gain; rest = rest[k:]


def circ_conv(x, ir):
    n = len(x); m = max(n, len(ir)); X = np.fft.rfft(x, m); H = np.fft.rfft(ir, m); y = np.fft.irfft(X * H, m)
    out = y[:n].copy()
    for k in range(n, m, n): seg = y[k:k + n]; out[:len(seg)] += seg
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--style', default='house'); ap.add_argument('--bpm', type=float, default=120)
    ap.add_argument('--bars', type=int, default=7); ap.add_argument('--key', default='A'); ap.add_argument('--scale', default='minor')
    ap.add_argument('--seed', type=int, default=1); ap.add_argument('--arrange', default='A')
    ap.add_argument('--out', default='music.wav'); ap.add_argument('--grid', default='grid.js'); ap.add_argument('--list', action='store_true')
    a = ap.parse_args()
    if a.list:
        for k, v in STYLES.items(): print(f'{k:<10} {v["desc"]}')
        return
    global rng; rng = np.random.default_rng(a.seed)
    S = STYLES[a.style]; P = 60 / a.bpm; bar = 4 * P; n = int(round(a.bars * bar * SR)); s16 = P / 4
    sc = SCALES[a.scale]; root = 45 + NOTE[a.key] if NOTE[a.key] <= 7 else 33 + NOTE[a.key]  # bass octave around A1-G2
    arr = (a.arrange * a.bars)[:a.bars]
    dry, verb, side, bassb = np.zeros(n), np.zeros(n), np.ones(n), np.zeros(n)
    hits = {k: [] for k in ('kick', 'snare', 'hat', 'open')}; chords = []
    K, SN = kick(a.style), snare(a.style); HC, HO = hat(), hat(True)
    deg = lambda d, o=0: root + 12 * o + sc[d % 7] + 12 * (d // 7)
    prog = PROG[a.scale]
    for b in range(a.bars):
        sec = arr[b]; t0 = b * bar; d = prog[-1] if b == a.bars - 1 else prog[b % len(prog)]  # last bar = turnaround chord, resolves into bar 1
        chords.append(round(t0, 4))
        chord = [deg(d, 2), deg(d + 2, 2), deg(d + 4, 2), deg(d + 6, 1)]
        bright = 900 if sec == 'B' else 2600 + 600 * (a.seed % 3)
        if S['pad']: place(verb if a.style == 'ambient' else dry, pad_chord(chord, bar, a.style, bright), int(t0 * SR), S['pad'])
        if S['pad']: place(verb, pad_chord(chord, bar, a.style, bright), int(t0 * SR), S['pad'] * .5)
        for k in range(16):
            sw = (S['swing'] - .5) * 2 * s16 if (S['swing'] and k % 2) else 0
            t = t0 + k * s16 + sw; i = int(round(t * SR))
            kick_on = S['kick'][k] == 'x' and sec != 'B' and not (sec == 'I' and k % 4)
            if kick_on:
                place(dry, K, i); hits['kick'].append(round(t, 4))
                duck = 1 - .55 * env(int(P * .9 * SR), .002, .09)
                idx = (np.arange(len(duck)) + i) % n; side[idx] = np.minimum(side[idx], duck)
            if S['snare'][k] == 'x' and sec != 'I':
                place(dry, SN, i); place(verb, SN, i, .6 if a.style == 'synthwave' else .3); hits['snare'].append(round(t, 4))
            if sec == 'F' and k >= 12: place(dry, SN * (.35 + .12 * (k - 12)), i); hits['snare'].append(round(t, 4))
            if S['hat'][k] == 'x': place(dry, HC * (1 if k % 4 == 2 else .7), i); hits['hat'].append(round(t, 4))
            if (S['open'][k] == 'x' and sec in 'AFD') or (sec == 'D' and k % 4 == 2): place(dry, HO, i); hits['open'].append(round(t, 4))
            if S['bass'][k] == 'x' and sec != 'I':
                m = deg(d, 0) + (12 if a.style == 'synthwave' and k % 2 else 0)
                place(bassb, bass_note(m, s16 * (2 if a.style != 'synthwave' else .9), a.style), i)
            if S['pluck'] and sec != 'I' and k % 2 == 0:
                pat = [0, 2, 4, 2, 6, 4, 2, 4] if a.style != 'ambient' else [0, None, 4, None, 2, None, 6, None]
                q = pat[(k // 2 + b) % len(pat)]
                if q is not None:
                    p = pluck(deg(d + q, 3), a.style); place(dry, p, i, S['pluck']); place(verb, p, int(i + P * .75 * SR), S['pluck'] * .45)
    # sidechain the pad/bass bus to the kick, then reverb (circular: tails wrap into bar 1)
    ir_n = int(2.2 * SR); ir = rng.standard_normal(ir_n) * np.exp(-np.arange(ir_n) / SR / (0.5 + S['verb'] * 2))
    ir = fft_filter(ir, lo=300, hi=6000); ir /= np.sqrt((ir ** 2).sum())
    wet = circ_conv(verb, ir) * (S['verb'] * 2.2)
    mono = dry + bassb * side + wet * side ** .5
    # stereo: hats and plucks slightly wide via a short circular delay on one side
    L, R = mono + .12 * np.roll(wet, int(.011 * SR)), mono + .12 * np.roll(wet, int(.017 * SR))
    st = np.stack([L, R], 1)
    if S['lp']: st = np.stack([fft_filter(st[:, 0], hi=S['lp']), fft_filter(st[:, 1], hi=S['lp'])], 1)
    if a.style == 'lofi':  # vinyl: hiss + sparse crackle
        st += (.004 * fft_filter(rng.standard_normal(n), lo=1500, hi=6000) + .15 * (rng.random(n) > .9997) * rng.standard_normal(n))[:, None]
    st = np.tanh(st * 1.3) / np.tanh(1.3); st *= .89 / np.abs(st).max()
    with wave.open(a.out, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((st * 32767).astype('<i2').tobytes())
    beats = [round(k * P, 5) for k in range(a.bars * 4 + 1)]
    G = dict(bpm=a.bpm, period=round(P, 6), start=0.0, beats=beats, downbeats=beats[::4], bars=a.bars, duration=round(a.bars * bar, 5),
             song=os.path.abspath(a.out), jitter_ms=0.0, style=a.style, key=a.key + ' ' + a.scale, arrange=arr, hits=hits, chords=chords, generated=True)
    base = os.path.splitext(a.grid)[0]
    open(base + '.json', 'w').write(json.dumps(G, indent=1)); open(a.grid, 'w').write('window.GRID = ' + json.dumps(G) + ';\n')
    rms = np.sqrt((st ** 2).mean())
    print(f'{a.style} {a.bpm} BPM {a.key} {a.scale}, {a.bars} bars = {G["duration"]}s, arrange {arr}, rms {20*np.log10(rms):.1f} dBFS -> {a.out}, {a.grid}')
    print('hits:', {k: len(v) for k, v in hits.items()})


if __name__ == '__main__':
    main()
