#!/usr/bin/env python3
"""Cinematic sound-design layer for ads (numpy only, deterministic, stereo, reverb bus).

  python3 sfx_pro.py cues.json --dur 41.83 --out sfx.wav [--bank out/bank/]   # --bank writes each sound for audition

cues.json = [{"t": 11.87, "sfx": "impact", "gain": 1.0, "pan": 0.0, "dur": 0.6, "dir": 1}, ...]
  t    = time of the sound's HIT (impact peak, whoosh peak, riser end); the sound is aligned so its peak lands on t
  pan  = -1 left … +1 right;  dir = whoosh travel direction (-1 R→L, +1 L→R);  dur = length for whoosh/riser/shimmer

Why: a pro ad soundtrack has a whoosh on every camera move and element entry, low-end impacts on cuts and hits,
risers into the big moments, and shimmer on the logo. Clicks alone sound thin (measured on the Prince Server
reference: 4.2 low impacts/s, a continuous broadband bed of swooshes).
"""
import argparse, json, os, wave
import numpy as np

SR = 48000


def R(seed):
    return np.random.default_rng(seed)


def env_ad(n, a, d):
    t = np.arange(n) / SR
    return np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) / d)


def sweep_bp(x, fc, bw_oct=1.0, hop=256, win=1024):
    """Time-varying band-pass by STFT overlap-add. fc: array of centre freqs per sample."""
    n = len(x); w = np.hanning(win); out = np.zeros(n + win); norm = np.zeros(n + win)
    fr = np.fft.rfftfreq(win, 1 / SR); lf = np.log2(np.maximum(fr, 1))
    for i in range(0, n, hop):
        seg = np.zeros(win); k = min(win, n - i); seg[:k] = x[i:i + k]
        c = fc[min(n - 1, i + win // 2)]
        mask = np.exp(-0.5 * ((lf - np.log2(c)) / (bw_oct / 2)) ** 2)
        y = np.fft.irfft(np.fft.rfft(seg * w) * mask, win) * w
        out[i:i + win] += y; norm[i:i + win] += w * w
    return (out / np.maximum(norm, 1e-6))[:n]


def pink(n, seed):
    X = np.fft.rfft(R(seed).standard_normal(n)); f = np.fft.rfftfreq(n, 1 / SR); X[1:] /= np.sqrt(f[1:]); X[0] = 0
    y = np.fft.irfft(X, n); return y / (np.abs(y).max() + 1e-9)


def hp(x, f0):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X *= 1 / (1 + (f0 / np.maximum(f, 1)) ** 4); return np.fft.irfft(X, len(x))


def lp(x, f0):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X *= 1 / (1 + (f / f0) ** 4); return np.fft.irfft(X, len(x))


def norm(x, peak=0.9):
    return x / (np.abs(x).max() + 1e-9) * peak


# ---------------------------------------------------------------------------- sounds (mono or (n,2)), peak index
def whoosh(dur=0.55, seed=1, dir=1, lo=250, hi=3200):
    n = int(dur * SR); t = np.arange(n) / n
    e = np.sin(np.pi * np.clip(t, 0, 1)) ** 2.2                     # swell in and out, peak mid
    fc = lo * (hi / lo) ** (np.sin(np.pi * t) ** 1.3)               # bright at the peak (doppler feel)
    x = sweep_bp(pink(n, seed), fc, 1.3) * e
    air = hp(R(seed + 9).standard_normal(n), 6000) * e ** 2 * 0.08
    m = norm(x + air); p = 0.85 * dir * (t * 2 - 1)                 # pans across as it passes
    return np.stack([m * np.sqrt((1 - p) / 2), m * np.sqrt((1 + p) / 2)], 1), n // 2


def swish(seed=2, dir=1):          # short fast whoosh for UI entries
    return whoosh(0.28, seed, dir, 600, 5000)


def impact(seed=3, big=1.0):
    n = int(2.2 * SR); t = np.arange(n) / SR
    f = 32 + 110 * np.exp(-t / 0.07)                                   # sub thump pitch drop
    sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (0.55 * big))
    body = lp(R(seed).standard_normal(n), 900) * np.exp(-t / 0.09)
    crack = hp(R(seed + 1).standard_normal(n), 2500) * np.exp(-t / 0.012)
    tail = lp(R(seed + 2).standard_normal(n), 3000) * np.exp(-t / 0.7) * 0.12
    m = norm(1.0 * sub + 0.55 * body + 0.35 * crack + tail)
    return np.stack([m, m], 1), int(0.004 * SR)


def soft_hit(seed=4):
    n = int(0.9 * SR); t = np.arange(n) / SR; f = 60 + 180 * np.exp(-t / 0.04)
    m = norm(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.18) + 0.3 * lp(R(seed).standard_normal(n), 1500) * np.exp(-t / 0.05))
    return np.stack([m, m], 1), int(0.003 * SR)


def riser(dur=1.4, seed=5):
    n = int(dur * SR); t = np.arange(n) / n
    fc = 300 * (9000 / 300) ** (t ** 1.6)
    x = sweep_bp(pink(n, seed), fc, 1.0) * t ** 2.2
    tone = np.sin(2 * np.pi * np.cumsum(180 * (6 ** t)) / SR) * t ** 3 * 0.35
    m = norm(x + tone); w = 0.5 + 0.5 * np.sin(2 * np.pi * np.cumsum(0.5 + 6 * t) / SR * 1)  # widening shimmer
    return np.stack([m * (0.8 + 0.2 * w), m * (1.0 - 0.2 * w)], 1), n - 1


def shimmer(dur=1.2, seed=6, n_part=46):
    n = int(dur * SR); out = np.zeros((n, 2)); r = R(seed)
    for k in range(n_part):
        t0 = int(r.uniform(0, 0.55) * n); f = r.uniform(2600, 9500); d = r.uniform(0.08, 0.35); L = n - t0; t = np.arange(L) / SR
        s = np.sin(2 * np.pi * f * t) * np.exp(-t / d) * r.uniform(0.3, 1); p = r.uniform(-1, 1)
        out[t0:, 0] += s * np.sqrt((1 - p) / 2); out[t0:, 1] += s * np.sqrt((1 + p) / 2)
    return norm(out), int(0.02 * SR)


def blip(seed=7, f=1900):
    n = int(0.09 * SR); t = np.arange(n) / SR
    m = norm(np.sin(2 * np.pi * f * t) * np.exp(-t / 0.018) + 0.4 * np.sin(2 * np.pi * f * 2.01 * t) * np.exp(-t / 0.01))
    return np.stack([m, m], 1), 0


def pop(seed=8):
    r = R(seed); f0 = r.uniform(380, 620); n = int(0.14 * SR); t = np.arange(n) / SR
    f = f0 * (1 + 1.2 * np.exp(-t / 0.012)); m = norm(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.035) + 0.25 * hp(r.standard_normal(n), 3000) * np.exp(-t / 0.004))
    p = r.uniform(-0.6, 0.6); return np.stack([m * np.sqrt((1 - p) / 2), m * np.sqrt((1 + p) / 2)], 1), 0


def pops(count=10, spread=0.6, seed=9):
    n = int((spread + 0.2) * SR); out = np.zeros((n, 2)); r = R(seed)
    for k in range(count):
        s, _ = pop(seed * 31 + k); i = int(r.uniform(0, spread) ** 1.4 * SR); g = r.uniform(0.35, 1)
        out[i:i + len(s)] += s[:n - i] * g
    return norm(out), 0


def bell(seed=10, f=1320, dur=1.2):
    n = int(dur * SR); t = np.arange(n) / SR; I = 2.2 * np.exp(-t / 0.25)
    m = np.sin(2 * np.pi * f * t + I * np.sin(2 * np.pi * f * 3.5 * t)) * np.exp(-t / 0.45)
    return np.stack([m, m], 1) * 0.9, 0


def success(seed=11):
    a, _ = bell(seed, 1318.5, 1.0); b, _ = bell(seed + 1, 1975.5, 1.2); n = len(b) + int(0.09 * SR); out = np.zeros((n, 2))
    out[:len(a)] += a * 0.8; out[int(0.09 * SR):int(0.09 * SR) + len(b)] += b * 0.7; return norm(out), 0


def ping(seed=12):
    a, _ = bell(seed, 1568, 0.6); b, _ = bell(seed, 2093, 0.6); n = len(a) + int(0.08 * SR); out = np.zeros((n, 2))
    out[:len(a)] += a; out[int(0.08 * SR):] += b[:n - int(0.08 * SR)]; return norm(out, 0.7), 0


def coins(count=9, spread=0.7, seed=13):
    n = int((spread + 0.6) * SR); out = np.zeros((n, 2)); r = R(seed)
    for k in range(count):
        i = int(r.uniform(0, spread) * SR); L = int(0.45 * SR); t = np.arange(L) / SR; base = r.uniform(2200, 3600)
        s = sum(np.sin(2 * np.pi * base * m * t) * np.exp(-t / r.uniform(0.08, 0.25)) * g for m, g in ((1, 1), (1.58, .6), (2.43, .45), (3.2, .3)))
        s = s + 0.3 * hp(r.standard_normal(L), 4000) * np.exp(-t / 0.004); p = r.uniform(-0.8, 0.8)
        out[i:i + L, 0] += s * np.sqrt((1 - p) / 2) * r.uniform(.4, 1); out[i:i + L, 1] += s * np.sqrt((1 + p) / 2) * r.uniform(.4, 1)
    return norm(out), 0


def shatter(seed=14, dur=1.0):
    n = int(dur * SR); out = np.zeros((n, 2)); r = R(seed)
    for k in range(140):
        i = int((r.uniform(0, 1) ** 2.2) * 0.7 * SR); L = int(r.uniform(0.02, 0.12) * SR); t = np.arange(L) / SR
        f = r.uniform(2500, 9000); s = np.sin(2 * np.pi * f * t + r.uniform(0, 6)) * np.exp(-t / r.uniform(0.01, 0.05)) + 0.5 * hp(r.standard_normal(L), 3000) * np.exp(-t / 0.006)
        g = np.exp(-i / SR / 0.35) * r.uniform(0.3, 1); p = r.uniform(-1, 1)
        if i + L < n: out[i:i + L, 0] += s * g * np.sqrt((1 - p) / 2); out[i:i + L, 1] += s * g * np.sqrt((1 + p) / 2)
    th, _ = soft_hit(seed + 1); out[:len(th)] += th * 0.5
    return norm(out), 0


def typing(count=12, spread=1.4, seed=15):
    n = int((spread + 0.1) * SR); out = np.zeros((n, 2)); r = R(seed)
    for k in range(count):
        i = int((k + r.uniform(-0.25, 0.25)) / count * spread * SR); i = max(0, i); L = int(0.04 * SR); t = np.arange(L) / SR
        s = hp(r.standard_normal(L), 2200) * np.exp(-t / 0.005) + 0.4 * np.sin(2 * np.pi * r.uniform(700, 1100) * t) * np.exp(-t / 0.008)
        out[i:i + L] += s[:, None] * r.uniform(0.5, 1)
    return norm(out, 0.7), 0


def click(seed=16):
    n = int(0.06 * SR); t = np.arange(n) / SR; r = R(seed)
    m = norm(hp(r.standard_normal(n), 2500) * np.exp(-t / 0.004) + 0.6 * np.sin(2 * np.pi * 1700 * t) * np.exp(-t / 0.01) + 0.5 * np.sin(2 * np.pi * 180 * t) * np.exp(-t / 0.02))
    return np.stack([m, m], 1), 0


def sad(seed=17):
    n = int(0.9 * SR); t = np.arange(n) / SR; f = 520 * (0.72 ** (t / 0.9)) * (1 + 0.012 * np.sin(2 * np.pi * 6 * t))
    m = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.minimum(1, t / 0.03) * np.exp(-t / 0.45) + 0.3 * np.sin(2 * np.pi * np.cumsum(f * 2) / SR) * np.exp(-t / 0.3)
    return np.stack([m, m], 1) * 0.7, int(0.03 * SR)


def freeze(seed=18):         # downward sweep: time stops
    n = int(0.7 * SR); t = np.arange(n) / n; fc = 5000 * (150 / 5000) ** t
    m = norm(sweep_bp(pink(n, seed), fc, 1.2) * (1 - t) ** 1.5)
    return np.stack([m, m], 1), 0


def sub_drop(seed=19, dur=1.6):     # falling sine under a MAJOR hit only
    n = int(dur * SR); t = np.arange(n) / SR; f = 70 * (24 / 70) ** (t / dur)
    m = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.minimum(1, t / 0.006) * np.exp(-t / (dur * 0.45))
    return np.stack([m, m], 1) * 0.95, 0


def braam(seed=20, dur=2.4):        # brassy low blast: drama, stakes (use at most once or twice per film)
    n = int(dur * SR); t = np.arange(n) / SR; r = R(seed); m = np.zeros(n)
    for f0, g in ((55, 1), (110, .7), (27.5, .8), (82.4, .35)):
        f = f0 * (1 + 0.004 * np.sin(2 * np.pi * r.uniform(4, 7) * t)); ph = 2 * np.pi * np.cumsum(f) / SR
        m += g * np.tanh(3 * sum(np.sin(k * ph) / k for k in range(1, 9)))           # saw-ish, driven
    m = lp(m, 1400) * np.minimum(1, t / 0.05) * np.exp(-t / (dur * 0.5))
    return norm(np.stack([m, m], 1)), int(0.05 * SR)


def downlifter(seed=21, dur=1.2):   # release after a hit / scene exit (opposite of riser)
    n = int(dur * SR); t = np.arange(n) / n; fc = 7000 * (200 / 7000) ** (t ** 0.7)
    m = norm(sweep_bp(pink(n, seed), fc, 1.1) * (1 - t) ** 1.8 + 0.3 * np.sin(2 * np.pi * np.cumsum(900 * (0.2 ** t)) / SR) * (1 - t) ** 2)
    return np.stack([m, m * 0.95], 1), 0


def reverse(seed=22, dur=1.0):      # reverse-cymbal "suck-in": ends exactly ON the hit
    n = int(dur * SR); t = np.arange(n) / SR
    c = hp(R(seed).standard_normal(n), 3000) * np.exp(-t / (dur * 0.35)); m = norm(c[::-1])
    return np.stack([m, m], 1), n - 1


def glitch(seed=23, dur=0.35):      # digital stutter: tech/HUD reveals, data, errors
    n = int(dur * SR); out = np.zeros(n); r = R(seed); i = 0
    while i < n:
        L = int(r.uniform(0.008, 0.04) * SR); kind = r.integers(3); t = np.arange(L) / SR
        if kind == 0: s = np.sign(np.sin(2 * np.pi * r.uniform(200, 2400) * t))
        elif kind == 1: s = hp(r.standard_normal(L), 1500)
        else: s = np.round(np.sin(2 * np.pi * r.uniform(80, 600) * t) * 4) / 4
        out[i:i + L] = s[:n - i] * r.uniform(0.3, 1) * (r.random() > 0.2); i += L + int(r.uniform(0, 0.015) * SR)
    m = norm(out, 0.7); return np.stack([m, np.roll(m, 40)], 1), 0


def drone(seed=24, dur=4.0):        # low tension/ambience bed under a whole scene; keep < 1 kHz, leave room for voice
    n = int(dur * SR); t = np.arange(n) / SR; r = R(seed)
    m = sum(np.sin(2 * np.pi * f * t + r.uniform(0, 6)) * (0.6 + 0.4 * np.sin(2 * np.pi * r.uniform(0.05, 0.2) * t)) for f in (55, 82.5, 110, 164.8))
    m = m + 0.4 * lp(pink(n, seed), 600); fade = np.minimum(1, np.minimum(t / 0.8, (dur - t) / 0.8))
    m = norm(m * fade, 0.6); return np.stack([m, np.roll(m, 300)], 1), 0


def error(seed=25):                 # short low-mid buzz with a falling interval: rejection / problem
    n = int(0.32 * SR); t = np.arange(n) / SR; out = np.zeros(n)
    for k, (f, t0) in enumerate(((330, 0), (262, 0.13))):
        i = int(t0 * SR); L = int(0.16 * SR); tt = np.arange(L) / SR
        out[i:i + L] += np.tanh(2 * np.sin(2 * np.pi * f * tt)) * np.exp(-tt / 0.07)
    m = norm(lp(out, 2500), 0.7); return np.stack([m, m], 1), 0


def shutter(seed=26):               # camera snap: screenshots, "captured" moments
    n = int(0.12 * SR); t = np.arange(n) / SR; r = R(seed); out = np.zeros(n)
    for t0 in (0, 0.045):
        i = int(t0 * SR); L = n - i; tt = np.arange(L) / SR
        out[i:] += hp(r.standard_normal(L), 1800) * np.exp(-tt / 0.006) + 0.5 * np.sin(2 * np.pi * 900 * tt) * np.exp(-tt / 0.004)
    m = norm(out); return np.stack([m, m], 1), 0


def swipe(seed=27, dir=1):          # phone swipe / card slide: short, bright, directional
    return whoosh(0.18, seed, dir, 1200, 7000)


SOUNDS = {'sub_drop': sub_drop, 'braam': braam, 'downlifter': downlifter, 'reverse': reverse, 'glitch': glitch, 'drone': drone,
          'error': error, 'shutter': shutter, 'swipe': swipe, 'whoosh': whoosh, 'swish': swish, 'impact': impact, 'soft_hit': soft_hit, 'riser': riser, 'shimmer': shimmer,
          'blip': blip, 'pop': pop, 'pops': pops, 'success': success, 'ping': ping, 'coins': coins, 'shatter': shatter,
          'typing': typing, 'click': click, 'sad': sad, 'freeze': freeze, 'bell': bell}


def make(c, k):
    name = c['sfx']; fn = SOUNDS[name]; kw = {'seed': 100 + k}
    if name in ('whoosh', 'riser', 'shimmer', 'sub_drop', 'braam', 'downlifter', 'reverse', 'glitch', 'drone') and 'dur' in c: kw['dur'] = c['dur']
    if name in ('whoosh', 'swish', 'swipe') and 'dir' in c: kw['dir'] = c['dir']
    if name in ('pops', 'coins', 'typing') and 'count' in c: kw['count'] = c['count']
    if name in ('pops', 'coins', 'typing') and 'spread' in c: kw['spread'] = c['spread']
    return fn(**kw)


def reverb(x, seconds=1.4, seed=77):
    L = int(seconds * SR); t = np.arange(L) / SR; r = R(seed)
    ir = r.standard_normal((L, 2)) * np.exp(-t / (seconds / 4.5))[:, None]; ir[:int(0.012 * SR)] = 0
    F = 1 << int(np.ceil(np.log2(len(x) + L)))
    return np.stack([np.fft.irfft(np.fft.rfft(x[:, c], F) * np.fft.rfft(ir[:, c], F), F)[:len(x)] for c in (0, 1)], 1)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('cues'); ap.add_argument('--dur', type=float, required=True)
    ap.add_argument('--out', default='sfx.wav'); ap.add_argument('--wet', type=float, default=0.22); ap.add_argument('--bank')
    a = ap.parse_args()
    if a.bank:
        os.makedirs(a.bank, exist_ok=True)
        for k, name in enumerate(SOUNDS):
            s, _ = make({'sfx': name}, k); write(os.path.join(a.bank, name + '.wav'), norm(s, 0.8))
        print('bank ->', a.bank); return
    cues = json.load(open(a.cues)); n = int(a.dur * SR); out = np.zeros((n, 2))
    for k, c in enumerate(cues):
        s, pk = make(c, k); s = s * c.get('gain', 1.0); p = c.get('pan', 0.0)
        if p: s = s * np.array([np.sqrt((1 - p) / 2) * 1.414, np.sqrt((1 + p) / 2) * 1.414])
        i = int(round(c['t'] * SR)) - pk; j0 = max(0, -i); i = max(0, i); L = min(len(s) - j0, n - i)
        if L > 0: out[i:i + L] += s[j0:j0 + L]
    wet = reverb(out); mix = out + a.wet * wet / (np.abs(wet).max() + 1e-9) * np.abs(out).max()
    mix = np.tanh(mix / (np.abs(mix).max() + 1e-9) * 1.4) * 0.8          # glue: soft saturation
    write(a.out, mix); print(f'wrote {a.out}  {a.dur:.2f}s  {len(cues)} cues  peak {np.abs(mix).max():.2f}')


def write(path, x):
    with wave.open(path, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())


if __name__ == '__main__':
    main()
