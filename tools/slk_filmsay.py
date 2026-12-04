"""Study Loop Kit - when each word of a beat's narration is said (contract section 8.21, film/README.md "Word-timed
reveals"). Python 3.9 stdlib only. The film page reveals each part of a beat, and lights the rule's key words, when
the voice says them; this module gives it the times.

    tokens(text) -> [word]                   the narration's words as the page counts them (runs without spaces)
    weight(word) -> float                    how long a word takes to say: its letters, 3.5 a digit (a number is
                                             said as words), nothing for a dash or a mark alone
    breaks(words) -> [(index, strength)]     where a phrase ends: after a word ending in . ! ? ؟ … : (1, a sentence or
                                             a colon) or , ، ; ؛ (0, a comma)
    estimate(text, start, length) -> [[s, e]]   each word spread over [start, start + length] by its weight, with a
                                             short rest at each phrase end (twin of SLK.film.sayEstimate in
                                             app/core/filmsay.js; parity: tests/fixtures/filmsay/)
    analyse(samples, rate, text) -> {"n", "w", "how"}
                                             a recorded clip's map: the pauses of the voice (silence of 0.1 s or more,
                                             from the clip's own levels) matched to the text's phrase ends (a dynamic
                                             programme that keeps the speaking rate even and rewards long pauses at
                                             sentence ends), then the words of each phrase spread by their weight over
                                             its speaking time (breaths left out). "w": [s0, e0, s1, e1, ...] in the
                                             clip's seconds (2 decimals); "how": "pauses" (at least one phrase end found
                                             in the sound) or "letters" (no pause matched: the estimate)
    clip_say(path, text) -> {"n", "w", "how"} | None   the same from a WAV file

The map is computed once, when make / film writes the page (tools/slk_avatars.page_clips puts it beside the clip's
mouth levels "env"); the page never analyses sound.
"""
from __future__ import annotations

import math
import re
import unicodedata
from typing import Any, Dict, List, Optional, Tuple

_WS = re.compile("[ \t\n\r\v\f\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+")
STRONG = re.compile(r"[.!?؟…:：][\"»”)\]]*$")
WEAK = re.compile(r"[,،;؛][\"»”)\]]*$")
REST = {1: 6.0, 0: 3.0}  # the estimate's rest after a phrase end, in letters

FRAME = 0.01        # seconds per level
QUIET = 0.06        # silence: under this share of the clip's loud level (about -24 dB)
MIN_PAUSE = 0.1     # seconds of silence that count as a pause
SKIP = {1: 2.5, 0: 0.8}   # cost of a phrase end the voice runs through
BONUS = {1: 3.0, 0: 2.1}  # reward per second (up to 1 s) of a pause placed at a phrase end


def _r(x: float, d: int = 3) -> float:
    k = 10 ** d
    v = math.floor(x * k + 0.5) / k
    return 0.0 if v == 0 else v


def tokens(text: Any) -> List[str]:
    s = text if isinstance(text, str) else ""
    return [w for w in _WS.split(s.strip()) if w]


def weight(word: str) -> float:
    n = 0.0
    for c in word:
        if c == "ـ":  # a tatweel only stretches a letter
            continue
        cat = unicodedata.category(c)
        if cat == "Nd":
            n += 3.5
        elif cat.startswith("L"):
            n += 1
    return n


def breaks(words: List[str]) -> List[Tuple[int, int]]:
    out = []
    for i, w in enumerate(words[:-1]):
        if STRONG.search(w):
            out.append((i, 1))
        elif WEAK.search(w):
            out.append((i, 0))
    return out


def estimate(text: Any, start: float, length: float) -> List[List[float]]:
    """Each word's [start, end] seconds, spread by weight with a rest after each phrase end (twin of sayEstimate)."""
    ws = tokens(text)
    if not ws:
        return []
    rest = {i: REST[s] for i, s in breaks(ws)}
    total = sum(weight(w) for w in ws) + sum(rest.values())
    if total <= 0:
        total = 1.0
    out, acc = [], 0.0
    for i, w in enumerate(ws):
        s = start + acc / total * length
        acc += weight(w)
        out.append([_r(s), _r(start + acc / total * length)])
        acc += rest.get(i, 0.0)
    return out


# ------------------------------------------------------------------ a recorded clip

def _levels(samples: Any, rate: int) -> List[float]:
    step = max(1, int(round(rate * FRAME)))
    out = []
    n = len(samples)
    for i in range(0, n, step):
        chunk = samples[i:min(n, i + step):2]
        if not len(chunk):
            break
        s = 0.0
        for x in chunk:
            s += float(x) * float(x)
        out.append(math.sqrt(s / len(chunk)))
    return out


def _pauses(lv: List[float]) -> Tuple[int, int, List[Tuple[float, float]]]:
    """(first voiced frame, last voiced frame, [(start, end) seconds of each pause inside])"""
    if not lv:
        return -1, -1, []
    ref = sorted(lv)[int(0.95 * (len(lv) - 1))]
    if ref <= 0:
        return -1, -1, []
    thr = ref * QUIET
    voiced = [v >= thr for v in lv]
    if not any(voiced):
        return -1, -1, []
    first = voiced.index(True)
    last = len(voiced) - 1 - voiced[::-1].index(True)
    runs: List[List[int]] = []
    i = first
    while i <= last:
        if not voiced[i]:
            j = i
            while j <= last and not voiced[j]:
                j += 1
            # a click of 1-3 voiced frames between two silences does not end the pause
            if runs and i - runs[-1][1] <= 3:
                runs[-1][1] = j
            else:
                runs.append([i, j])
            i = j
        else:
            i += 1
    min_f = int(round(MIN_PAUSE / FRAME))
    return first, last, [(a * FRAME, b * FRAME) for a, b in runs if b - a >= min_f]


def _spread(ws: List[float], a: float, b: float, holes: List[Tuple[float, float]]) -> List[List[float]]:
    """Words of weights ws over [a, b] minus the pauses (holes) inside it: their [start, end]."""
    spans, t = [], a
    for p, q in sorted(holes):
        if p > t:
            spans.append((t, p))
        t = max(t, q)
    if b > t:
        spans.append((t, b))
    if not spans:
        spans = [(a, max(a, b))]
    talk = sum(q - p for p, q in spans) or 1e-6
    total = sum(ws) or 1.0

    def at(x: float, nxt: bool) -> float:
        u = x / total * talk
        for k, (p, q) in enumerate(spans):
            L = q - p
            if u < L or (not nxt and u <= L) or k == len(spans) - 1:
                return p + min(u, L)
            u -= L
        return spans[-1][1]
    out, acc = [], 0.0
    for w in ws:
        s = at(acc, True)
        acc += w
        out.append([s, max(s, at(acc, False))])
    return out


def analyse(samples: Any, rate: int, text: Any) -> Dict[str, Any]:
    ws = tokens(text)
    dur = len(samples) / float(rate or 1)
    if not ws:
        return {"n": 0, "w": [], "how": "letters"}
    lv = _levels(samples, rate)
    first, last, pauses = _pauses(lv)
    if first < 0:
        flat = [x for se in estimate(text, 0.0, dur) for x in se]
        return {"n": len(ws), "w": [_r(x, 2) for x in flat], "how": "letters"}
    T0, T1 = first * FRAME, (last + 1) * FRAME
    wt = [weight(w) for w in ws]
    cum = [0.0]
    for x in wt:
        cum.append(cum[-1] + x)
    W = cum[-1] or 1.0
    br = breaks(ws)
    P = pauses
    talk_all = (T1 - T0) - sum(q - p for p, q in P if q - p >= 0.25)
    R = W / max(0.3, talk_all)

    def seg_cost(letters: float, secs: float) -> float:
        if letters <= 0:
            return 0.0 if secs < 0.3 else 4.0 * secs
        if secs <= 0.05:
            return 1e6
        return letters * math.log((letters / secs) / R) ** 2

    def gap_pauses(k0: int, k1: int) -> float:
        return sum(P[k][1] - P[k][0] for k in range(k0 + 1, k1))

    # nodes: 0 = the start; 1..len(br)*len(P) = (break b, pause k); the end is handled at the last step
    nb, npz = len(br), len(P)
    best: Dict[Tuple[int, int], Tuple[float, Optional[Tuple[int, int]]]] = {(-1, -1): (0.0, None)}
    for b in range(nb):
        j, strength = br[b]
        for k in range(npz):
            a_k, b_k = P[k]
            top = None
            for (pb, pk), (c0, _) in list(best.items()):
                if pb >= b or pk >= k:
                    continue
                end_prev = T0 if pk < 0 else P[pk][1]
                letters = cum[j + 1] - (0.0 if pb < 0 else cum[br[pb][0] + 1])
                secs = a_k - end_prev - gap_pauses(pk, k)
                c = c0 + seg_cost(letters, secs) + sum(SKIP[br[x][1]] for x in range(pb + 1, b))
                c -= BONUS[strength] * min(1.0, b_k - a_k)
                if top is None or c < top[0]:
                    top = (c, (pb, pk))
            if top is not None:
                best[(b, k)] = top
    end = None
    for (pb, pk), (c0, _) in best.items():
        end_prev = T0 if pk < 0 else P[pk][1]
        letters = W - (0.0 if pb < 0 else cum[br[pb][0] + 1])
        secs = T1 - end_prev - gap_pauses(pk, npz)
        c = c0 + seg_cost(letters, secs) + sum(SKIP[br[x][1]] for x in range(pb + 1, nb))
        if end is None or c < end[0]:
            end = (c, (pb, pk))
    chain: List[Tuple[int, int]] = []
    node = end[1] if end else (-1, -1)
    while node and node != (-1, -1):
        chain.append(node)
        node = best[node][1]
    chain.reverse()
    # the words, phrase by phrase between the matched pauses
    out: List[List[float]] = []
    anchors = [(-1, -1)] + chain + [(nb, npz)]
    for x in range(len(anchors) - 1):
        (pb, pk), (qb, qk) = anchors[x], anchors[x + 1]
        w0 = 0 if pb < 0 else br[pb][0] + 1
        w1 = len(ws) if qb >= nb else br[qb][0] + 1
        a = T0 if pk < 0 else P[pk][1]
        b = T1 if qk >= npz else P[qk][0]
        out.extend(_spread(wt[w0:w1], a, b, [P[k] for k in range(pk + 1, qk)]))
    flat = [_r(v, 2) for se in out for v in se]
    return {"n": len(ws), "w": flat, "how": "pauses" if chain else "letters"}


def clip_say(path: str, text: Any) -> Optional[Dict[str, Any]]:
    try:
        import slk_voice as V
        with open(path, "rb") as fh:
            w = V.read_wav(fh.read())
    except (OSError, ImportError):
        return None
    if not w.get("ok") or not w.get("rate"):
        return None
    return analyse(w["samples"], w["rate"], text)
