"""The demo film's soundtrack for one language: a calm music bed, a few sound effects, the voice, mixed and measured.

    python3 demo/mix.py <lang>          (FFMPEG=/path/to/ffmpeg; numpy)

In demo/.work/<lang>/: music.wav (tools/music.py), sfx.json + sfx.wav (tools/sfx_pro.py), mix.wav (master, -16 LUFS,
true peak <= -1.5 dBTP) and mix.json (the numbers: voice LUFS, speech over the music under it, SFX under the music,
master LUFS / TP, cues per second). The cues come from the film's own data (film-data.js), only on real moments.
"""
import json
import os
import re
import subprocess
import sys
import wave

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.dirname(HERE)
lang = sys.argv[1]
D = os.path.join(HERE, ".work", lang)
FF = os.environ.get("FFMPEG", "ffmpeg")
SR = 48000
data = json.loads(open(os.path.join(D, "film-data.js")).read().split("=", 1)[1].rstrip().rstrip(";"))
END, CU, LN = data["end"], data["cues"], {l["id"]: l for l in data["lines"]}
S = lambda i: LN["l%d" % i]["t"]
B = [0, S(2) - 0.3, S(3) - 0.25, S(4) - 0.1, S(5) - 0.3, S(6) - 0.3, S(7) - 0.3, S(8) - 0.3, S(9) - 0.3, END]


def rd(p):
    with wave.open(p) as w:
        ch, sr = w.getnchannels(), w.getframerate()
        x = np.frombuffer(w.readframes(w.getnframes()), "<i2").reshape(-1, ch) / 32768.0
    assert sr == SR, p
    return x if ch == 2 else np.repeat(x, 2, 1)


def wr(p, x):
    with wave.open(p, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())


def lufs(p):
    e = subprocess.run([FF, "-nostdin", "-hide_banner", "-i", p, "-af", "ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True).stderr
    I = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", e)[-1])
    tp = re.findall(r"Peak:\s+(-?[\d.]+|-inf) dBFS", e)
    return I, (float(tp[-1]) if tp and tp[-1] != "-inf" else None)


def fit(x, n):
    return np.pad(x, ((0, max(0, n - len(x))), (0, 0)))[:n]


n = int(round(END * SR))
# 1. music: soft lo-fi bed, 94 bpm, D major, two quiet intro bars (same for every language; only its length differs)
bpm, bar = 94, 4 * 60 / 94
bars = int(np.ceil(END / bar)) + 1
subprocess.run([sys.executable, os.path.join(KIT, "tools/music.py"), "--style", "lofi", "--bpm", str(bpm), "--bars", str(bars), "--key", "D",
                "--scale", "major", "--seed", "11", "--arrange", "II" + "A" * (bars - 2), "--out", os.path.join(D, "music.wav"),
                "--grid", os.path.join(D, "grid.js")], check=True, capture_output=True)
music = fit(rd(os.path.join(D, "music.wav")), n)

# 2. sfx: only real moments (scene moves, the shutter, sending, the 23, round 2, the end card); sparse and soft
cues = [
    {"t": CU["loop@l1"] + 1.2, "sfx": "shimmer", "dur": 1.2, "gain": 0.5},
    {"t": B[1] + 0.25, "sfx": "swish", "gain": 0.45, "dir": -1 if lang == "ar" else 1},
    {"t": CU["photo@l2"] + 0.05, "sfx": "shutter", "gain": 0.7},
    {"t": B[2] + 0.3, "sfx": "whoosh", "dur": 0.5, "gain": 0.4},
    {"t": CU["n23@l4"] - 0.1, "sfx": "soft_hit", "gain": 0.55},
    {"t": B[4] + 0.3, "sfx": "swish", "gain": 0.4, "dir": -1 if lang == "ar" else 1},
    {"t": CU["photo@l5"] + 0.05, "sfx": "shutter", "gain": 0.7},
    {"t": CU["send@l5"] + 0.4, "sfx": "swipe", "gain": 0.5, "dir": -1 if lang == "ar" else 1},
    {"t": CU["mistake@l6"] - 0.1, "sfx": "whoosh", "dur": 0.5, "gain": 0.35},
    {"t": CU["mastered@l7"] + 0.1, "sfx": "ping", "gain": 0.35},
    {"t": CU["round@l7"], "sfx": "pop", "gain": 0.45},
    {"t": S(9) + 0.35, "sfx": "soft_hit", "gain": 0.5},
    {"t": S(9) + 0.9, "sfx": "shimmer", "dur": 1.4, "gain": 0.45},
]
json.dump(cues, open(os.path.join(D, "sfx.json"), "w"), indent=1)

voice = fit(rd(os.path.join(D, "voice", "voice.wav")), n)
vI, _ = lufs(os.path.join(D, "voice", "voice.wav"))
# voice to -16 LUFS integrated (each line is already loudnorm'ed; this only corrects the whole)
voice *= 10 ** ((-16 - vI) / 20)

# music level: the bed at -25.5 LUFS before ducking, the SFX ~11 dB under the music
wr(os.path.join(D, "_m.wav"), music); mI, _ = lufs(os.path.join(D, "_m.wav"))
music *= 10 ** ((-25.5 - mI) / 20)
# each cue on its own, levelled against the music under it: its loudest 400 ms window 11 dB under the music's
# momentary level there (not the whole layer's integrated loudness, which the long shimmers dominate)
WIN = int(0.4 * SR)
rms_db = lambda x: 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-12)


def loudest(x):
    m = x.mean(1) ** 2
    c = np.concatenate([[0], np.cumsum(m)])
    if len(m) <= WIN:
        return 10 * np.log10(m.mean() + 1e-12)
    w = (c[WIN:] - c[:-WIN]) / WIN
    return 10 * np.log10(w.max() + 1e-12)


music_floor = rms_db(music[int(3 * SR):-int(3 * SR)].mean(1)) - 6
sfx = np.zeros((n, 2))
levels = []
for i, c in enumerate(cues):
    one = dict(c, t=1.5)
    jf, wf = os.path.join(D, "_c.json"), os.path.join(D, "_c.wav")
    json.dump([one], open(jf, "w"))
    subprocess.run([sys.executable, os.path.join(KIT, "tools/sfx_pro.py"), jf, "--dur", f"{1.5 + c.get('dur', 0.6) + 2.5:.3f}", "--out", wf], check=True, capture_output=True)
    x = rd(wf)
    a, b = int(max(0, c["t"] - 0.2) * SR), int(min(END, c["t"] + 0.2) * SR)
    ref = max(rms_db(music[a:b].mean(1)), music_floor)
    g = 10 ** ((ref - 11 - loudest(x)) / 20)
    o = int(round((c["t"] - 1.5) * SR))
    lo, hi = max(0, o), min(n, o + len(x))
    if hi > lo:
        sfx[lo:hi] += g * x[lo - o:hi - o]
    levels.append({"t": round(c["t"], 2), "sfx": c["sfx"], "under_music_db": round(float(loudest(g * x) - ref), 1)})
for f in ("_c.json", "_c.wav"):
    os.remove(os.path.join(D, f))
wr(os.path.join(D, "sfx.wav"), sfx)

# 3. ducking driven by the voice (attack 60 ms, release 600 ms), 6 dB under speech
hop = 240
e = np.sqrt((voice[: n // hop * hop, 0].reshape(-1, hop) ** 2).mean(1))
on = (e > 0.01).astype(float)
g = np.zeros_like(on); s_ = 0.0
at, rl = 1 - np.exp(-hop / (0.06 * SR)), 1 - np.exp(-hop / (0.6 * SR))
for i, x in enumerate(on):
    s_ += (x - s_) * (at if x > s_ else rl); g[i] = s_
duck = np.repeat(10 ** (-6 * g / 20), hop); duck = np.pad(duck, (0, n - len(duck)), "edge")[:n]
bed = (music + sfx) * duck[:, None]
# fades: music in over 1.2 s, out over the last 3 s
fi, fo = int(1.2 * SR), int(3.0 * SR)
bed[:fi] *= np.linspace(0, 1, fi)[:, None]
bed[-fo:] *= (np.linspace(1, 0, fo) ** 1.5)[:, None]
mix = voice + bed

# 4. measures: speech vs the music under it (RMS during speech, 400 ms windows)
talk = np.repeat(on, hop)[:n] > 0
talk = np.pad(talk, (0, n - len(talk)))[:n]
rms = lambda x: 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-12)
sp_db = rms(voice[talk, 0]) - rms(((music + sfx) * duck[:, None])[talk, 0])
sfx_under = rms(sfx[:, 0][np.abs(sfx[:, 0]) > 1e-4]) - rms(music[:, 0]) if np.any(np.abs(sfx[:, 0]) > 1e-4) else None
wr(os.path.join(D, "_mix.wav"), mix)
# 5. master: two-pass loudnorm to -16 LUFS, TP -1.5
m = subprocess.run([FF, "-nostdin", "-hide_banner", "-i", os.path.join(D, "_mix.wav"), "-af", "loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"],
                   capture_output=True, text=True).stderr
j = json.loads(re.findall(r"\{[^{}]*\"input_i\"[^{}]*\}", m)[-1])
flt = (f"loudnorm=I=-16:TP=-1.5:LRA=11:measured_I={j['input_i']}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}:"
       f"measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true")
subprocess.run([FF, "-nostdin", "-v", "error", "-y", "-i", os.path.join(D, "_mix.wav"), "-af", flt, "-ar", "48000", "-ac", "2", os.path.join(D, "mix.wav")], check=True)
I, TP = lufs(os.path.join(D, "mix.wav"))
vI2, _ = lufs(os.path.join(D, "voice", "voice.wav"))
for f in ("_m.wav", "_mix.wav"):
    os.remove(os.path.join(D, f))
rep = {"lang": lang, "dur": END, "voice_lufs_raw": vI2, "voice_lufs_in_mix": -16.0, "speech_over_music_db": round(float(sp_db), 1),
       "sfx_under_music_db": round(float(sfx_under), 1) if sfx_under is not None else None, "sfx_cues": len(cues), "sfx_cue_levels": levels,
       "sfx_cues_per_s": round(len(cues) / END, 3), "master_lufs": I, "master_true_peak_dbtp": TP}
json.dump(rep, open(os.path.join(D, "mix.json"), "w"), indent=1)
print(json.dumps(rep))
