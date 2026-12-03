"""WebVTT captions of the demo film for one language: demo/.work/<lang>/demo-<lang>.vtt
    python3 demo/captions.py <lang>
The script's own words (not the transcript), cut at punctuation into cues of at most ~60 characters, timed with the
local Whisper word times of each final line (asr-check.json). Numbers in Western digits (10, 23); Arabic without
the TTS vowel marks (shadda included).
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
lang = sys.argv[1]
D = os.path.join(HERE, ".work", lang)
T = json.load(open(os.path.join(D, "timing.json")))
A = json.load(open(os.path.join(D, "asr-check.json")))
NUM = {"ar": [("عشر دقائق", "10 دقائق"), ("ثلاثة وعشرون", "23")], "fr": [("Dix minutes", "10 minutes"), ("vingt-trois", "23")],
       "en": [("Ten minutes", "10 minutes"), ("twenty-three", "23")]}[lang]


def clean(s):
    if lang == "ar":
        s = re.sub("[ً-ْٰ]", "", s)  # all the TTS marks, the shadda too (unvowelled text, as the front page writes it)
        s = s.replace("ٱ", "ا")
    for a, b in NUM:
        s = s.replace(a, b)
    return s


def chunks(text, limit=60):
    out = []
    for sent in [p.strip() for p in re.split(r"(?<=[:;.…])\s+", text) if p.strip()]:
        parts = [p.strip() for p in re.split(r"(?<=[,،])\s+", sent) if p.strip()]
        cur = ""
        for p in parts:
            if cur and len(cur) + 1 + len(p) > limit:
                out.append(cur); cur = p
            else:
                cur = (cur + " " + p).strip()
        if cur:
            out.append(cur)
    # a very short tail joins the cue before it
    merged = []
    for c in out:
        if merged and (len(c) < 14 or len(merged[-1]) < 14) and len(merged[-1]) + len(c) < 80:
            merged[-1] += " " + c
        else:
            merged.append(c)
    return merged


def ts(x):
    h, x = divmod(x, 3600); m, s = divmod(x, 60)
    return f"{int(h):02d}:{int(m):02d}:{s:06.3f}"


cues = []
for l in T["lines"]:
    words = A[l["id"]]["words"]
    text = clean(l["text"])
    cs = chunks(text)
    n_script = sum(len(c.split()) for c in cs)
    k = 0
    for i, c in enumerate(cs):
        a_ix = round(k / n_script * len(words))
        k += len(c.split())
        b_ix = round(k / n_script * len(words)) - 1
        st = l["t"] + (words[a_ix][0] if i else 0.0)
        en = l["t"] + (words[min(b_ix, len(words) - 1)][2] if i < len(cs) - 1 else l["dur"])
        cues.append((st, en + 0.25, c))
# no overlaps
for i in range(len(cues) - 1):
    if cues[i][1] > cues[i + 1][0]:
        cues[i] = (cues[i][0], cues[i + 1][0], cues[i][2])
vtt = "WEBVTT\n\n" + "\n".join(f"{i + 1}\n{ts(a)} --> {ts(b)}\n{c}\n" for i, (a, b, c) in enumerate(cues))
assert not re.search("[٠-٩]", vtt), "Eastern digits in the captions"
out = os.path.join(D, f"demo-{lang}.vtt")
open(out, "w").write(vtt)
print(f"{out}: {len(cues)} cues")
