"""Transcribe-check (and trim) the demo's Gemini takes with a LOCAL Whisper (mlx-whisper, whisper-large-v3-turbo).

    <mlx python> demo/voice_check.py trim  <workdir/lang>   # before `gemini_tts.mjs align/build`
    <mlx python> demo/voice_check.py tidy  <workdir/lang>   # after trim: stray blips, long tails and pauses > 0.55 s
    <mlx python> demo/voice_check.py check <workdir/lang>   # after build: every line, compared with the script (+ onset guard)
    <mlx python> demo/voice_check.py gaps  <workdir/lang>   # after build: speech-to-speech silences > 0.6 s in voice.wav

Why: gemini-3.8-flash-tts sometimes reads the English director's notes aloud before the line, or adds a few words;
the Gemini transcript QA does not always report it (it read the script, not the audio, on 2026-12-03). Whisper hears it.
trim: cuts everything before the line's first words (and after its last word) at the nearest pause; the take is kept
as voice/req-<id>.orig.wav, and align-/qa- files of a cut take are removed so `align` and `build` redo them.
check: writes asr-check.json {line: {script, heard, score, ok, words}} (score = similarity of the plain words, 0..1).
Needs: numpy, mlx_whisper, an ffmpeg ($FFMPEG).
"""
import difflib
import json
import os
import re
import subprocess
import sys
import unicodedata

import numpy as np

FF = os.environ.get("FFMPEG", "ffmpeg")
REPO = os.environ.get("MLX_WHISPER_REPO", "mlx-community/whisper-large-v3-turbo")
SR = 16000


def pcm(path):
    raw = subprocess.run([FF, "-nostdin", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def words(path, lang):
    import mlx_whisper
    out = mlx_whisper.transcribe(pcm(path), path_or_hf_repo=REPO, language=lang, task="transcribe", word_timestamps=True,
                                 condition_on_previous_text=False, verbose=None)
    return [[round(w["start"], 2), w["word"].strip(), round(w["end"], 2)] for s in out["segments"] for w in s.get("words", [])]


AR_MARKS = re.compile("[ً-ْٰـ]")
NUM = {"en": {"10": "ten", "23": "twenty-three"}, "fr": {"10": "dix", "23": "vingt-trois"},
       "ar": {"10": "عشر", "23": "ثلاثة وعشرون"}}


def norm(s, lang="en"):
    s = unicodedata.normalize("NFKC", s).lower().replace("’", "'")
    for k, v in NUM.get(lang, {}).items():
        s = re.sub(r"\b%s\b" % k, v, s)
    s = AR_MARKS.sub("", s)
    s = s.translate(str.maketrans({"أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا", "ى": "ي", "ة": "ه", "ؤ": "و", "ئ": "ي"}))
    s = re.sub(r"[^\w\s'-]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def sim(a, b):
    return difflib.SequenceMatcher(None, a, b).ratio()


def silences(path, noise=-40, d=0.18):
    r = subprocess.run([FF, "-nostdin", "-i", path, "-af", f"silencedetect=n={noise}dB:d={d}", "-f", "null", "-"],
                       capture_output=True, text=True).stderr
    st = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", r)]
    en = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", r)]
    return list(zip(st, en + [None] * (len(st) - len(en))))


def dur(path):
    r = subprocess.run([FF, "-nostdin", "-i", path], capture_output=True, text=True).stderr
    m = re.search(r"Duration: (\d+):(\d+):([\d.]+)", r)
    return int(m[1]) * 3600 + int(m[2]) * 60 + float(m[3])


def load(d):
    S = json.load(open(os.path.join(d, "script.json")))
    lang = {"Arabic": "ar", "French": "fr", "English": "en"}[S["language"].split()[0]]
    return S, lang


def trim(d):
    S, lang = load(d)
    report = {}
    for R in S["requests"]:
        rid, text = R["id"], R["lines"][0]["text"]
        f = os.path.join(d, "voice", f"req-{rid}.wav")
        orig = f.replace(".wav", ".orig.wav")
        src = orig if os.path.exists(orig) else f
        W = words(src, lang)
        total = dur(src)
        sc = norm(text, lang).split()
        cut0, cut1 = 0.0, total
        # 1) the director's notes, read aloud: "... the transcript, word for word"
        for i in range(1, len(W)):
            if norm(W[i][1]).startswith("word") and norm(W[i - 1][1]) == "for":
                cut0 = max(cut0, W[i][2])
        # 2) extra words before the script's first two words
        first = None
        for i in range(len(W) - 1):
            a, b = norm(W[i][1], lang), norm(W[i + 1][1], lang)
            if sim(a, sc[0]) > 0.6 and (len(sc) < 2 or sim(b, sc[1]) > 0.55):
                first = i
                if W[i][0] >= cut0 - 0.05:
                    break
        if first is not None and W[first][0] > 0.6:
            cut0 = max(cut0, W[first][0] - 0.02)
        # 3) extra words after the script's last word
        last = None
        for i in range(len(W) - 1, -1, -1):
            if sim(norm(W[i][1], lang), sc[-1]) > 0.6:
                last = i
                break
        if last is not None and last < len(W) - 1 and (W[-1][2] - W[last][2]) > 0.5:
            cut1 = W[last][2] + 0.12
        # snap to pauses: the cut start goes to the end of the last pause before the first kept word
        sil = silences(src, -42, 0.1)
        if cut0 > 0:
            if first is not None and W[first][0] >= cut0 - 0.3:
                w0 = W[first][0]
                gaps = [(a, b) for a, b in sil if b and b <= w0 + 0.15 and b >= cut0 - 0.8]
                cut0 = max(0.0, (max(g[1] for g in gaps) if gaps else w0) - 0.06)
            else:  # the line itself was not heard (e.g. Arabic after English notes): the first pause after the notes
                gaps = [(a, b) for a, b in sil if b and a >= cut0 - 0.25]
                if gaps:
                    cut0 = gaps[0][1] - 0.06
        if cut1 < total:
            gaps = [(a, b) for a, b in sil if a >= cut1 - 0.3 and a <= cut1 + 0.6]
            if gaps:
                cut1 = gaps[0][0] + 0.05
        # no long silence at either end (the film's gaps come from the script's gap settings)
        lead = [b for a, b in sil if a <= cut0 + 0.15 and b and b > cut0 + 0.12]
        if lead:
            cut0 = lead[0] - 0.06
        tail = [a for a, b in sil if (b is None or b >= cut1 - 0.02) and a < cut1 - 0.12 and a > cut0]
        if tail:
            cut1 = tail[-1] + 0.08
        changed = cut0 > 0.05 or cut1 < total - 0.05
        report[rid] = {"heard": " ".join(w[1] for w in W), "cut": [round(cut0, 2), round(cut1, 2)] if changed else None, "dur": round(total, 2)}
        if changed:
            if not os.path.exists(orig):
                os.rename(f, orig)
            subprocess.run([FF, "-nostdin", "-v", "error", "-y", "-i", orig, "-ss", f"{cut0:.3f}", "-to", f"{cut1:.3f}", "-c:a", "pcm_s16le", f], check=True)
            for x in (f"align-{rid}.json", f"qa-{rid}.json"):
                p = os.path.join(d, "voice", x)
                if os.path.exists(p):
                    os.remove(p)
        print(f"{rid}: {'cut %.2f-%.2f of %.2f s' % (cut0, cut1, total) if changed else 'kept'}  | {report[rid]['heard'][:150]}")
    json.dump(report, open(os.path.join(d, "asr-trim.json"), "w"), ensure_ascii=False, indent=1)


HOP = 0.01  # 10 ms envelope


def env_db(x):
    h = int(SR * HOP)
    n = len(x) // h
    e = np.sqrt((x[: n * h].reshape(n, h) ** 2).mean(1) + 1e-12)
    return 20 * np.log10(e)


def runs(mask):
    """[start, end) index runs where mask is true"""
    out, a = [], None
    for i, m in enumerate(mask):
        if m and a is None:
            a = i
        elif not m and a is not None:
            out.append([a, i]); a = None
    if a is not None:
        out.append([a, len(mask)])
    return out


def speech_runs(db, on=-33.0, min_gap=0.06):
    """speech segments (in 10 ms frames): above `on` dBFS, joined across gaps shorter than min_gap"""
    rs = runs(db > on)
    j = []
    for r in rs:
        if j and (r[0] - j[-1][1]) * HOP < min_gap:
            j[-1][1] = r[1]
        else:
            j.append(r)
    return j


def tidy_take(x):
    """the cuts that make a take clean: a stray blip before the first word or after the last one (a short segment cut off
    from the line by a real pause), a long silence tail, and pauses inside the line longer than 0.55 s (kept at 0.45 s).
    Returns (keep spans in seconds, notes)."""
    db = env_db(x)
    sp = speech_runs(db)
    notes = []
    if not sp:
        return [[0, len(x) / SR]], notes
    # 1) stray blips: a segment under 80 ms before a >= 60 ms gap (start), under 150 ms after a >= 0.3 s gap (end)
    while len(sp) > 1 and (sp[0][1] - sp[0][0]) * HOP < 0.08 and (sp[1][0] - sp[0][1]) * HOP >= 0.06:
        notes.append("blip at start %.2f-%.2f s cut" % (sp[0][0] * HOP, sp[0][1] * HOP)); sp = sp[1:]
    while len(sp) > 1 and (sp[-1][1] - sp[-1][0]) * HOP < 0.15 and (sp[-1][0] - sp[-2][1]) * HOP >= 0.3:
        notes.append("blip at end %.2f-%.2f s cut" % (sp[-1][0] * HOP, sp[-1][1] * HOP)); sp = sp[:-1]
    # 2) the start: 60 ms before the first segment's onset (the onset itself: where the level first passes -45 dB)
    i0 = sp[0][0]
    while i0 > 0 and db[i0 - 1] > -45 and (sp[0][0] - i0) * HOP < 0.12:
        i0 -= 1
    a = max(0.0, i0 * HOP - 0.06)
    # 3) the end: the last segment's decay until -45 dB (at most 150 ms), then 60 ms
    i1 = sp[-1][1]
    while i1 < len(db) and db[i1] > -45 and (i1 - sp[-1][1]) * HOP < 0.15:
        i1 += 1
    b = min(len(x) / SR, i1 * HOP + 0.06)
    # 4) long pauses inside the line (between segments, measured from decay to onset at -45 dB)
    spans, cur = [], a
    for p, q in zip(sp[:-1], sp[1:]):
        g0, g1 = p[1], q[0]
        while g0 < g1 and db[g0] > -45:
            g0 += 1
        while g1 > g0 and db[g1 - 1] > -45:
            g1 -= 1
        gap = (g1 - g0) * HOP
        if gap > 0.55:
            mid0 = g0 * HOP + 0.22
            mid1 = g1 * HOP - 0.23
            spans.append([cur, mid0]); cur = mid1
            notes.append("pause %.2f s at %.2f shortened to 0.45 s" % (gap, g0 * HOP))
    spans.append([cur, b])
    if a > 0.05:
        notes.append("start cut at %.2f s" % a)
    if b < len(x) / SR - 0.05:
        notes.append("tail cut at %.2f of %.2f s" % (b, len(x) / SR))
    return spans, notes


def tidy(d):
    """run after `trim`, before `align`: applies tidy_take to every take (idempotent); the take before tidying is kept as
    voice/req-<id>.pretidy.wav. A cut take loses its align-/qa- files so `align` and `build` redo them."""
    S, lang = load(d)
    rep = {}
    for R in S["requests"]:
        rid = R["id"]
        f = os.path.join(d, "voice", f"req-{rid}.wav")
        if not os.path.exists(f):
            continue
        x = pcm(f)
        spans, notes = tidy_take(x)
        total = len(x) / SR
        changed = len(spans) > 1 or spans[0][0] > 0.005 or spans[0][1] < total - 0.005
        rep[rid] = notes
        print(f"{rid}: " + ("; ".join(notes) if changed else "clean"))
        if not changed:
            continue
        pre = f.replace(".wav", ".pretidy.wav")
        os.replace(f, pre)
        # each kept span with 10 ms fades at the joins (inner joins only), concatenated
        parts = []
        for k, (a, b) in enumerate(spans):
            fi = "afade=t=in:d=0.01," if k > 0 else ""
            fo = ",areverse,afade=t=in:d=0.06,areverse" if k == len(spans) - 1 else ",areverse,afade=t=in:d=0.01,areverse"
            parts.append(f"[0:a]atrim={a:.3f}:{b:.3f},asetpts=PTS-STARTPTS,{fi}anull{fo}[p{k}]")
        fc = ";".join(parts) + ";" + "".join(f"[p{k}]" for k in range(len(spans))) + f"concat=n={len(spans)}:v=0:a=1[o]"
        subprocess.run([FF, "-nostdin", "-v", "error", "-y", "-i", pre, "-filter_complex", fc, "-map", "[o]", "-c:a", "pcm_s16le", f], check=True)
        for x_ in (f"align-{rid}.json", f"qa-{rid}.json"):
            p = os.path.join(d, "voice", x_)
            if os.path.exists(p):
                os.remove(p)
    json.dump(rep, open(os.path.join(d, "tidy.json"), "w"), ensure_ascii=False, indent=1)


def onset_db(path, ms=20):
    x = pcm(path)
    n = int(SR * ms / 1000)
    return float(20 * np.log10(np.sqrt((x[:n] ** 2).mean()) + 1e-12))


def gaps(d, limit=0.6):
    """speech-to-speech silences in the built voice track (voice/voice.wav), below -40 dBFS, ignoring blips < 60 ms"""
    T = json.load(open(os.path.join(d, "timing.json")))
    db = env_db(pcm(os.path.join(d, "voice", "voice.wav")))
    sp = speech_runs(db, on=-40.0, min_gap=0.0)
    sp = [r for r in sp if (r[1] - r[0]) * HOP >= 0.06]
    out = []
    for p, q in zip(sp[:-1], sp[1:]):
        g = (q[0] - p[1]) * HOP
        if g > limit:
            out.append([round(p[1] * HOP, 2), round(q[0] * HOP, 2), round(g, 2)])
    for a, b, g in out:
        print(f"GAP {g:.2f} s  {a:.2f} -> {b:.2f}")
    print(f"{len(out)} speech gaps over {limit} s (voice {T['lead']:.2f}-{T['end']:.2f} s)")
    return out


def check(d):
    S, lang = load(d)
    T = json.load(open(os.path.join(d, "timing.json")))
    out, bad = {}, 0
    for l in T["lines"]:
        text = next(x["text"] for R in S["requests"] for x in R["lines"] if x["id"] == l["id"])
        W = words(os.path.join(d, "voice", f"{l['id']}.wav"), lang)
        heard = " ".join(w[1] for w in W)
        score = sim(norm(text, lang), norm(heard, lang))
        # onset guard: a take that starts inside a sound (the first 20 ms already loud) has a clipped first word
        req = os.path.join(d, "voice", f"req-{l['req']}.wav")
        on = onset_db(req)
        ok = bool(score >= 0.82 and (float(W[0][0]) < 0.5 if W else False))
        bad += not ok
        out[l["id"]] = {"script": text, "heard": heard, "score": round(float(score), 3), "ok": bool(ok), "onset_db": round(on, 1), "onset_ok": on <= -30,
                        "words": [[float(a), b, float(c)] for a, b, c in W]}
        print(f"{l['id']}: {'ok ' if ok else 'BAD'} {score:.2f}  onset {on:.0f} dB{'' if on <= -30 else ' CLIPPED START?'}  {heard}")
    json.dump(out, open(os.path.join(d, "asr-check.json"), "w"), ensure_ascii=False, indent=1)
    print(f"{len(out) - bad}/{len(out)} lines ok")


if __name__ == "__main__":
    {"trim": trim, "tidy": tidy, "check": check, "gaps": gaps}[sys.argv[1]](sys.argv[2])
