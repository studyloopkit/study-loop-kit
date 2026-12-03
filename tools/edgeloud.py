"""Sound right at a cut = a clipped syllable. usage: python3 edgeloud.py <timing.json> <voice dir>  (16-bit wav takes)
Flags takes whose first or last 20 ms is louder than -28 dB relative to the take's 95th-percentile level."""
import json, sys, os, wave, numpy as np
T, V = json.load(open(sys.argv[1])), sys.argv[2]; bad = []
for L in T['lines']:
    w = wave.open(os.path.join(V, f"{L['id']}.wav")); a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(float); n = int(.02 * w.getframerate())
    r = lambda x: np.sqrt(np.mean(x ** 2) + 1e-9); pk = np.percentile([r(a[i:i + n]) for i in range(0, len(a) - n, n)], 95)
    s, e = 20 * np.log10(r(a[:n]) / pk), 20 * np.log10(r(a[-n:]) / pk)
    if max(s, e) > -28: bad.append(L['id']); print(L['id'], 'start %.0f dB' % s, 'end %.0f dB' % e, '|', L['text'][:70])
print(len(T['lines']), 'takes;', len(bad), 'loud at a cut')
