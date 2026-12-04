"""Study Loop Kit - the film's quiet sound effects (decision "sfx"; film/README.md). Python 3.9 stdlib only.
Twin of app/core/filmsfx.js: the same cues and the same samples (tests/test_filmsfx.py, tests/fixtures/filmsfx/).

    cues(beats, durations, plans, effects, lesson)  [{t, sound, gain, beat, group?}]  seconds of the film; gain in dB
                                            vs REF; none on a hushed beat (a Qur'an item, a recitation, the adhan)
    hushed(beat, lesson)                    a beat no sound plays under
    synth(name)                             [sample -1..1] at RATE (whoosh, click, chime, shimmer, pop)
    mix_into(samples, rate, cues, voice_db) the cues added to a mono int16 narration (array 'h'), in place
    voice_level(samples, rate)              the narration's usual loudness: the median 50 ms RMS of its voiced
                                            windows, in dBFS (None when it is all silence)

Levels: every sound is normalised so its loudest 50 ms sit at REF (-20 dBFS); a cue's gain holds LEVEL (-11 dB) and
the sound's own offset, so in the mix it sits 11 dB (a click 18 dB) under the narration's measured level; with no
narration the level REF is assumed. Sparse: at most DENSITY cues a second in any 10 s, none closer than GAP s
(a countdown's clicks count as one cue). `slk.py video --mix` uses it; the film page plays the same cues.
"""
from __future__ import annotations

import math
import re
from typing import Any, Dict, List, Optional

RATE = 22050
REF = -20.0
LEVEL = -11.0
GAP = 1.2
DENSITY = 0.35
SPAN = 10.0
SOUNDS = ["whoosh", "click", "chime", "shimmer", "pop"]
OFFSET = {"whoosh": -2, "click": -7, "chime": 0, "shimmer": -3, "pop": -4}
PRI = {"chime": 1, "click": 2, "shimmer": 3, "whoosh": 3, "pop": 4}
TAU = 2 * math.pi


def _r3(x: float) -> float:
    """Math.round(x * 1000) / 1000 of the JS side (halves go up)."""
    return math.floor(x * 1000 + 0.5) / 1000


def _num(x: float) -> Any:
    return int(x) if float(x).is_integer() else x


_ADHAN = re.compile(r"(اذان|يؤذن|مؤذن|adhan|adhân|azan|appel à la prière|call to prayer)", re.I)
_MARKS = re.compile("[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]")


def hushed(b: Any, lesson: Any = None) -> bool:
    """A beat no sound plays under (twin of hushed in app/core/filmsfx.js): it shows a Qur'an item, carries a
    recitation, or its narration speaks of the adhan."""
    if not isinstance(b, dict):
        return False
    if b.get("recitation"):
        return True
    items = lesson.get("items") if isinstance(lesson, dict) and isinstance(lesson.get("items"), list) else []
    if any(isinstance(it, dict) and it.get("id") == i and it.get("type") == "quran" for i in b.get("items") or [] for it in items):
        return True
    text = _MARKS.sub("", b.get("text") if isinstance(b.get("text"), str) else "")
    return bool(_ADHAN.search(re.sub("[أإآٱ]", "ا", text)))


def cues(beats: List[Dict[str, Any]], durations: List[float], plans: Optional[List[Any]] = None,
         effects: Optional[Dict[str, Any]] = None, lesson: Any = None) -> List[Dict[str, Any]]:
    fx = effects or {}
    plans = plans or []
    cand: List[Dict[str, Any]] = []
    start = 0.0
    group = 0
    for i, b in enumerate(beats):
        d = max(0.5, float(durations[i] if i < len(durations) else 0) or 0)
        q = plans[i] if i < len(plans) and isinstance(plans[i], dict) and plans[i].get("type") else None
        base = max(0.5, d - q["think"] - q["reveal"]) if q else d
        items = b.get("items") or []
        if i > 0:
            cand.append({"t": start + 0.05, "sound": "whoosh", "gain": -3, "pri": 5, "beat": b.get("id")})
        if i == 0 and not items and not b.get("media"):
            cand.append({"t": start + 0.4, "sound": "shimmer", "gain": 0, "pri": 3, "beat": b.get("id")})
        spec = fx.get(b.get("effect")) if isinstance(b.get("effect"), str) else None
        if isinstance(spec, dict) and isinstance(spec.get("sfx"), list) and isinstance(spec.get("window"), list):
            w0 = float(spec["window"][0] or 0)
            w1 = float(spec["window"][1] or 1)
            for s in spec["sfx"]:
                if not isinstance(s, dict) or s.get("sound") not in SOUNDS:
                    continue
                at = float(s.get("at") or 0)
                t0 = start + base * (w0 + at * (w1 - w0))
                g = s.get("gain") if isinstance(s.get("gain"), (int, float)) else 0
                if s.get("each") == "second":
                    # one per second the effect counts: its "seconds" param (the beat's, else the default), spread
                    # evenly over the rest of its window; without that param, one per whole second of the window
                    group += 1
                    span = base * (w1 - w0) * (1 - at)
                    props = ((spec.get("params") or {}).get("properties") or {}) if isinstance(spec.get("params"), dict) else {}
                    bp = b.get("params") if isinstance(b.get("params"), dict) else {}
                    want = bp["seconds"] if isinstance(bp.get("seconds"), (int, float)) and not isinstance(bp.get("seconds"), bool) else (
                        props["seconds"].get("default") if isinstance(props.get("seconds"), dict) else None)
                    n = int(math.floor(want + 0.5)) if isinstance(want, (int, float)) and want >= 1 else max(1, int(math.floor(span + 1e-9)))
                    for k in range(n):
                        cand.append({"t": t0 + k * span / n, "sound": s["sound"], "gain": g, "pri": PRI[s["sound"]], "beat": b.get("id"), "group": group})
                else:
                    cand.append({"t": t0, "sound": s["sound"], "gain": g, "pri": PRI[s["sound"]], "beat": b.get("id")})
        if q:
            group += 1
            for c in range(int(math.floor(q["think"] + 0.5))):
                cand.append({"t": start + base + c, "sound": "click", "gain": 0, "pri": 2, "beat": b.get("id"), "group": group})
            if q["reveal"] > 0:  # a mock exam's question (mode ask) has no answer, so no chime
                cand.append({"t": start + base + q["think"] + q["reveal"] * 0.3 + 0.05, "sound": "chime", "gain": 0, "pri": 1, "beat": b.get("id")})
        if hushed(b, lesson):
            cand = [c for c in cand if c["beat"] != b.get("id")]
        start += d
    for i, c in enumerate(cand):
        c["t"] = _r3(c["t"])
        c["i"] = i
    order = sorted(cand, key=lambda c: (c["pri"], c["t"], c["i"]))
    kept: List[Dict[str, Any]] = []
    groups: Dict[int, bool] = {}
    dropped: Dict[int, bool] = {}

    def units(t: float, except_g: Any) -> int:
        seen: Dict[int, bool] = {}
        n = 0
        for k in kept:
            if abs(k["t"] - t) > SPAN / 2:
                continue
            if k.get("group"):
                if k["group"] == except_g or seen.get(k["group"]):
                    continue
                seen[k["group"]] = True
            n += 1
        return n

    for c in order:
        g = c.get("group")
        if g and dropped.get(g):
            continue
        if g and groups.get(g):
            kept.append(c)
            continue
        near = any(abs(k["t"] - c["t"]) < GAP and not (g and k.get("group") == g) for k in kept)
        if near or units(c["t"], g) + 1 > DENSITY * SPAN:
            if g:
                dropped[g] = True
            continue
        if g:
            groups[g] = True
        kept.append(c)
    kept = [c for c in kept if not c.get("group") or not any(
        k is not c and k.get("group") != c["group"] and abs(k["t"] - c["t"]) < 0.5 for k in kept)]
    kept.sort(key=lambda c: (c["t"], c["i"]))
    out = []
    for c in kept:
        o = {"t": _num(c["t"]), "sound": c["sound"], "gain": _num(_r3(LEVEL + OFFSET[c["sound"]] + c["gain"])), "beat": str(c["beat"])}
        if c.get("group"):
            o["group"] = c["group"]
        out.append(o)
    return out


# ------------------------------------------------------------------ the sounds (deterministic synthesis)

def _lcg(seed: int):
    state = [seed & 0xFFFFFFFF]

    def nxt() -> float:
        state[0] = (state[0] * 1664525 + 1013904223) % 4294967296
        return state[0] / 4294967296
    return nxt


def _click() -> List[float]:
    n = int(math.floor(RATE * 0.06 + 0.5))
    rnd = _lcg(16)
    out = []
    for i in range(n):
        t = i / RATE
        out.append(0.6 * (rnd() * 2 - 1) * math.exp(-t / 0.0015) + 0.8 * math.sin(TAU * 1750 * t) * math.exp(-t / 0.012)
                   + 0.35 * math.sin(TAU * 3500 * t) * math.exp(-t / 0.006))
    return out


def _pop() -> List[float]:
    n = int(math.floor(RATE * 0.14 + 0.5))
    out = []
    ph = 0.0
    for i in range(n):
        t = i / RATE
        f = 380 + 700 * math.exp(-t / 0.02)
        ph += TAU * f / RATE
        out.append(math.sin(ph) * math.exp(-t / 0.045) * min(1.0, t / 0.002))
    return out


def _whoosh() -> List[float]:
    d = 0.6
    n = int(math.floor(RATE * d + 0.5))
    rnd = _lcg(1)
    low = band = 0.0
    out = []
    for i in range(n):
        t = i / RATE
        x = t / d
        s = math.sin(math.pi * x)
        fc = 320 + 2300 * s * s
        f = 2 * math.sin(math.pi * fc / RATE)
        inp = rnd() * 2 - 1
        low += f * band
        high = inp - low - 1.1 * band
        band += f * high
        e = math.sin(math.pi / 2 * x / 0.6) ** 2 if x < 0.6 else math.cos(math.pi / 2 * (x - 0.6) / 0.4) ** 2
        out.append(band * e)
    return out


def _chime() -> List[float]:
    d = 1.3
    n = int(math.floor(RATE * d + 0.5))
    notes = [(0, 1318.5), (0.11, 1975.5)]
    parts = [(1, 1), (2, 0.35), (2.76, 0.18)]
    out = []
    for i in range(n):
        t = i / RATE
        v = 0.0
        for start, freq in notes:
            u = t - start
            if u < 0:
                continue
            att = min(1.0, u / 0.003)
            for mul, amp in parts:
                v += amp * math.sin(TAU * freq * mul * u) * math.exp(-u * mul / 0.38) * att
        out.append(v)
    return out


def _shimmer() -> List[float]:
    d = 1.4
    n = int(math.floor(RATE * d + 0.5))
    rnd = _lcg(6)
    ps = []
    for _ in range(18):
        a = rnd()
        b = rnd()
        c = rnd()
        ps.append((2400 + 3600 * a, 0.55 * b, 0.5 + 0.5 * c))
    out = []
    for i in range(n):
        t = i / RATE
        v = 0.0
        for freq, on, amp in ps:
            u = t - on
            if u < 0:
                continue
            v += amp * math.sin(TAU * freq * u) * math.exp(-u / 0.3) * min(1.0, u / 0.004)
        out.append(v * min(1.0, t / 0.15) * min(1.0, (d - t) / 0.3))
    return out


_MAKERS = {"whoosh": _whoosh, "click": _click, "chime": _chime, "shimmer": _shimmer, "pop": _pop}
_CACHE: Dict[str, List[float]] = {}


def _normalise(x: List[float]) -> List[float]:
    w = int(math.floor(RATE * 0.05 + 0.5))
    hop = int(math.floor(w / 2 + 0.5))
    best = 0.0
    s = 0
    while s + w <= max(w, len(x)):
        e = 0.0
        for i in range(s, min(len(x), s + w)):
            e += x[i] * x[i]
        best = max(best, math.sqrt(e / w))
        s += hop
    peak = max((abs(v) for v in x), default=0.0)
    k = (10 ** (REF / 20)) / best if best > 0 else 1.0
    if peak * k > 0.9:
        k = 0.9 / peak
    return [v * k for v in x]


def synth(name: str) -> List[float]:
    if name not in _MAKERS:
        return []
    if name not in _CACHE:
        _CACHE[name] = _normalise(_MAKERS[name]())
    return list(_CACHE[name])


# ------------------------------------------------------------------ mixing into the narration

def voice_level(samples: Any, rate: int) -> Optional[float]:
    """The median RMS (dBFS) of the 50 ms windows louder than -45 dBFS; None for silence."""
    w = max(1, int(rate * 0.05))
    levels = []
    for s in range(0, len(samples) - w + 1, w):
        e = 0
        for v in samples[s:s + w]:
            e += v * v
        rms = math.sqrt(e / w) / 32768.0
        if rms > 10 ** (-45 / 20):
            levels.append(20 * math.log10(rms))
    if not levels:
        return None
    levels.sort()
    return levels[len(levels) // 2]


def mix_into(samples: Any, rate: int, cue_list: List[Dict[str, Any]], voice_db: Optional[float] = None) -> int:
    """Adds the cues to `samples` (array('h') at `rate`) in place; returns the number of cues mixed. The sound is
    resampled (linear) from RATE; level: voice_db (default REF) + the cue's gain - REF."""
    vdb = REF if voice_db is None else voice_db
    n = 0
    for c in cue_list:
        x = synth(c["sound"])
        if not x:
            continue
        g = 10 ** ((vdb + float(c["gain"]) - REF) / 20) * 32767
        at = int(round(float(c["t"]) * rate))
        m = int(len(x) * rate / RATE)
        for j in range(m):
            k = at + j
            if k < 0:
                continue
            if k >= len(samples):
                break
            pos = j * RATE / rate
            i0 = int(pos)
            fr = pos - i0
            a = x[i0] if i0 < len(x) else 0.0
            b = x[i0 + 1] if i0 + 1 < len(x) else 0.0
            v = samples[k] + (a + (b - a) * fr) * g
            samples[k] = int(max(-32768, min(32767, round(v))))
        n += 1
    return n
