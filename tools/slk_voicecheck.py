"""Study Loop Kit - the recorded narration checked against its script (the owner's decision `voice-check`).
Python 3.9 stdlib only.

When `slk.py make` / `slk.py film` (or `video --make-voice`) records a film's narration with the kit's Gemini key, each
clip is transcribed with the same key (one generateContent request of a text model with up to BATCH clips inline,
"transcribe verbatim, numbers as digits", a JSON list back) and compared with the line it should say:

    numbers   every number of the script is heard (as digits, or as its words), none other: "said 15 for 50"
    names     a capitalised word inside a French / English sentence is heard: "name not heard: Alger"
    words     a word-level diff on a skeleton (Arabic without vowel marks, alef / hamza forms as one, ta marbuta as
              ha, final ya as ya; French / English lower case without accents or punctuation); a word that differs by
              a little spelling noise (similarity >= SIMILAR) or that is glued to its neighbour still counts as heard.
              A failing line: a content word (>= 4 letters, not a small function word) dropped, more than one short
              word dropped, or ADDED_MAX+ words the script does not have (the voice read its notes aloud)
    notes     NOTES_MAX+ words of the request's own notes (the director's notes: the kit's style line, a host's voice
              direction) heard and not in the script, or that many Latin words in an Arabic line: "read its notes
              aloud: warm lively teacher" (gemini-3.8 once did; the direction is never part of the text to say)

A failing line is recorded again ONCE (the same request path as the recording), checked again, and kept either way:
the film never waits on it. What still differs is reported, one line per beat: `voice check b3: said 15 for 50;
dropped: الدقيقة`. Results are kept per clip key in assets/audio/checks.json, so a clip is transcribed once (a failing
one is reported again from the file, at no cost). The checks share the recording's time budget; a quota answer (429)
stops them ("not checked (quota)": the next make goes on), never a failure.

    request(wavs, lang) -> body            texts_of(json, n) -> [text] | None       compare(text, heard, lang) -> result
    load(adir) · save(adir, data)          check_lines(lines, adir, post, sleep, ...) -> {"checked", "ok", "failed", ...}
    report(res) -> [line]

The key is never here: `post(url, body) -> (status, text)` adds it in the x-goog-api-key header (slk_cmd_voice.poster).
"""
from __future__ import annotations

import base64
import difflib
import json
import os
import re
import time
import unicodedata
from collections import Counter
from typing import Any, Callable, Dict, List, Optional, Tuple

try:
    from . import slk_voice as V  # type: ignore
except ImportError:  # pragma: no cover
    import slk_voice as V  # type: ignore

# text models, tried in order: a model the key cannot use (404) or still overloaded after one wait (503) -> the next
# (2026-12: gemini-flash-latest often answers 503 "high demand"; newer keys get 404 on gemini-2.5-flash)
MODELS = ["gemini-flash-latest", "gemini-3.5-flash-lite", "gemini-2.5-flash", "gemini-2.0-flash"]
BATCH = 5                 # clips per transcription request
BATCH_BYTES = 3_000_000   # audio bytes per request (inline data)
GAP_S = 6.0               # seconds between two transcription requests (a text model's free tier: about 10 a minute)
TTS_GAP_S = 22.0          # seconds between two speech requests (free tier: 3 a minute), before a line is recorded again
SIMILAR = 0.75            # a word heard with this much of its letters in place counts as said
ADDED_MAX = 3             # this many unknown words heard is a line read wrongly (e.g. its director's notes)
NOTES_MAX = 2             # this many words of the request's notes heard (and not in the script): the notes were read aloud
FILE = "checks.json"
VERSION = 1


class OutOfTime(Exception):
    """Raised by the caller's sleep when the time budget is spent: the checks stop where they are."""


# ------------------------------------------------------------------ the request

LANGS = {"ar": "Arabic", "fr": "French", "en": "English"}


def _lang2(lang: Any) -> str:
    return str(lang or "")[:2].lower() if isinstance(lang, str) else ""


def instruction(n: int, lang: str) -> str:
    name = LANGS.get(_lang2(lang), "the language spoken")
    return ("You will hear %d short audio clip%s of a teacher reading aloud in %s. Transcribe each clip verbatim: "
            "exactly the words spoken, in order, nothing added, nothing corrected, nothing translated. Write every "
            "number with the digits 0-9. Vowel marks are not needed. No commentary. Answer with a JSON list of %d "
            "strings, one per clip, in the order given." % (n, "" if n == 1 else "s", name, n))


def request(wavs: List[bytes], lang: str) -> Dict[str, Any]:
    parts: List[Dict[str, Any]] = [{"text": instruction(len(wavs), lang)}]
    for i, w in enumerate(wavs):
        parts.append({"text": "Clip %d:" % (i + 1)})
        parts.append({"inline_data": {"mime_type": "audio/wav", "data": base64.b64encode(bytes(w)).decode("ascii")}})
    return {"contents": [{"parts": parts}],
            "generationConfig": {"temperature": 0, "responseMimeType": "application/json",
                                 "responseSchema": {"type": "ARRAY", "items": {"type": "STRING"}}}}


def texts_of(j: Any, n: int) -> Optional[List[str]]:
    """The n transcripts of an answer, or None (no text, not a list of n strings)."""
    try:
        parts = j["candidates"][0]["content"]["parts"] or []
    except (KeyError, IndexError, TypeError):
        return None
    text = "".join(p.get("text", "") for p in parts if isinstance(p, dict) and isinstance(p.get("text"), str)).strip()
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text)
    try:
        v = json.loads(text)
    except ValueError:
        return None
    if isinstance(v, list) and len(v) == n and all(isinstance(x, str) for x in v):
        return v
    return None


# ------------------------------------------------------------------ the comparison

_AR_MARKS = re.compile("[ؐ-ًؚ-ٰٟۖ-ۭـ]")
_AR_MAP = str.maketrans({"أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا", "ؤ": "و", "ئ": "ي", "ة": "ه", "ى": "ي", "ء": ""})
_NUM = re.compile(r"[0-9]+(?:[.,][0-9]+)?")
_TOKEN = re.compile("[0-9]+(?:[.,][0-9]+)?|(?:[^\\W\\d_]|[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640])+", re.U)
FUNCTION = {
    "ar": set("في من الي علي عن و ف ب ل ما لا لم لن هذا هذه ذلك تلك ثم او ان قد هو هي هم نحن انا انت كل مع عند الذي التي يا".split()),
    "fr": set("le la les l un une des de du d et a au aux en je j il elle on ce c est que qu qui ne n pas se s sur pour "
              "par dans y ou nous vous tu te t me m mon ma mes son sa ses".split()),
    "en": set("the a an of to and in on is it i you we he she that this at for with by or as be are my your its".split()),
}


def skeleton(word: str, lang: str) -> str:
    """A word as compared: Arabic without vowel marks and with one alef, ha for ta marbuta; else lower case, no accents."""
    w = V._to_western(word)
    if _lang2(lang) == "ar" or re.search("[؀-ۿ]", w):
        return _AR_MARKS.sub("", w).translate(_AR_MAP)
    w = unicodedata.normalize("NFD", w.lower())
    return "".join(c for c in w if unicodedata.category(c) != "Mn")


def tokens(text: str, lang: str) -> List[Tuple[str, str]]:
    """[(skeleton, as written)] of a text's words and numbers (a number keeps its digits; 1,5 and 1.5 as one)."""
    s = V._to_western(str(text or "")).replace("’", "'").replace("'", " ")
    out = []
    for m in _TOKEN.finditer(s):
        raw = m.group(0)
        sk = raw.replace(",", ".") if _NUM.fullmatch(raw) else skeleton(raw, lang)
        if sk:
            out.append((sk, raw))
    return out


def _is_num(sk: str) -> bool:
    return bool(_NUM.fullmatch(sk))


def _similar(a: str, b: str) -> bool:
    if a == b:
        return True
    if min(len(a), len(b)) < 3:
        return False
    return difflib.SequenceMatcher(None, a, b).ratio() >= SIMILAR


def number_words(n: str, lang: str) -> List[List[str]]:
    """The ways a number may be said, each as skeleton words (cardinal, ordinal, feminine, year)."""
    try:
        v = float(n)
    except ValueError:
        return []
    if v != int(v):
        return []
    out = []
    for kw in ({}, {"ordinal": True}, {"ordinal": True, "feminine": True}, {"year": True}):
        w = V.words(int(v), lang, **kw)
        if w:
            ws = [sk for sk, _ in tokens(w, lang)]
            if ws and ws not in out:
                out.append(ws)
    return out


def _all_in(words: List[str], pool: List[str]) -> bool:
    return bool(words) and all(any(_similar(w, p) for p in pool) for w in words)


_LATIN_WORD = re.compile(r"[A-Za-z][A-Za-z'-]{2,}")


def notes_heard(text: str, heard: str, lang: str, notes: str = "") -> List[str]:
    """The words of the request's notes that the clip says although the script does not: every word of 4 letters or
    more of `notes` (the director's notes sent with the line: V.notes(lang, style)) and of the request's headings;
    in an Arabic line, any Latin word of 3 letters or more. [] when fewer than NOTES_MAX are heard."""
    L = _lang2(lang) or "ar"
    low = lambda t: [w.lower() for w in _LATIN_WORD.findall(str(t or ""))]  # noqa: E731
    script = set(low(text))
    vocab = set(w for w in low(notes + " Director's notes Transcript Style Character") if len(w) >= 4)
    out: List[str] = []
    for w in low(heard):
        if w in script or w in out:
            continue
        if w in vocab or L == "ar":
            out.append(w)
    return out if len(out) >= NOTES_MAX else []


def compare(text: str, heard: str, lang: str, notes: str = "") -> Dict[str, Any]:
    """{"ok", "numbers": ["said 15 for 50", …], "names": [w], "dropped": [w], "added": [w], "notes": [w], "note"}:
    the line as written (`text`, digits allowed) against what the clip says (`heard`); notes: the director's notes
    the line was recorded with (their words must not be heard)."""
    L = _lang2(lang) or "ar"
    want, got = tokens(text, L), tokens(heard, L)
    res: Dict[str, Any] = {"ok": True, "numbers": [], "names": [], "dropped": [], "added": [], "notes": [], "note": ""}
    if not got:
        res.update(ok=False, note="heard nothing")
        return res
    want_w = [sk for sk, _ in want if not _is_num(sk)]
    got_w = [sk for sk, _ in got if not _is_num(sk)]
    # numbers: as digits on both sides, else said in words on the other side
    nw, ng = Counter(sk for sk, _ in want if _is_num(sk)), Counter(sk for sk, _ in got if _is_num(sk))
    missing = [n for n in (nw - ng).elements() if not any(_all_in(ws, got_w) for ws in number_words(n, L))]
    extra = [n for n in (ng - nw).elements() if not any(_all_in(ws, want_w) for ws in number_words(n, L))]
    for m, e in zip(missing, extra):
        res["numbers"].append("said %s for %s" % (e, m))
    res["numbers"] += ["number not heard: %s" % m for m in missing[len(extra):]]
    res["numbers"] += ["said %s, not in the script" % e for e in extra[len(missing):]]
    # the words of numbers (either side) are left out of the word comparison
    said_nums = set()
    for n in list(nw) + list(ng):
        for ws in number_words(n, L):
            said_nums.update(ws)
    # names: a capitalised word that is not the first of its sentence (French, English)
    names = set()
    if L != "ar":
        for m in re.finditer(r"(?<![.!?:\n]\s)(?<!^)\b([A-ZÀ-Ý][\w\-]+)", str(text or "")):
            if m.start() > 0:
                names.add(skeleton(m.group(1), L))
    a = [(sk, raw) for sk, raw in want if not _is_num(sk) and sk not in said_nums]
    b = [(sk, raw) for sk, raw in got if not _is_num(sk) and sk not in said_nums]
    sm = difflib.SequenceMatcher(None, [x[0] for x in a], [x[0] for x in b], autojunk=False)
    used_b = set()
    left_a = []
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            used_b.update(range(j1, j2))
        else:
            left_a += list(range(i1, i2))
    joined = "".join(x[0] for x in b)
    dropped = []
    for i in left_a:
        sk = a[i][0]
        k = next((j for j in range(len(b)) if j not in used_b and _similar(sk, b[j][0])), None)
        if k is not None:
            used_b.add(k)
            continue
        if len(sk) >= 3 and sk in joined:
            continue  # glued to a neighbour ("والقلب" for "و القلب") or cut differently
        dropped.append(a[i])
    fn = FUNCTION.get(L, set())
    content = [raw for sk, raw in dropped if len(sk) >= 4 and sk not in fn]
    short = [raw for sk, raw in dropped if not (len(sk) >= 4 and sk not in fn)]
    res["names"] = [raw for sk, raw in dropped if sk in names]
    res["dropped"] = [raw for sk, raw in dropped if sk not in names]
    joined_a = "".join(x[0] for x in a)
    added = [raw for j, (sk, raw) in enumerate(b) if j not in used_b and sk not in fn and len(sk) >= 3
             and sk not in joined_a and not any(_similar(sk, x[0]) for x in a)]
    res["added"] = added if len(added) >= ADDED_MAX else []
    res["notes"] = notes_heard(text, heard, L, notes)
    res["ok"] = not (res["numbers"] or res["names"] or content or len(short) > 1 or res["added"] or res["notes"])
    bits = list(res["numbers"])
    if res["names"]:
        bits.append("name not heard: " + ", ".join(res["names"][:3]))
    if res["dropped"] and not res["ok"]:
        bits.append("dropped: " + " ".join(res["dropped"][:6]))
    if res["notes"]:
        bits.append("read its notes aloud: " + " ".join(res["notes"][:6]))
    elif res["added"]:
        bits.append("added: " + " ".join(res["added"][:6]))
    res["note"] = "; ".join(bits)
    return res


# ------------------------------------------------------------------ results kept beside the clips

def load(adir: str) -> Dict[str, Any]:
    try:
        with open(os.path.join(adir, FILE), encoding="utf-8") as fh:
            v = json.load(fh)
        if isinstance(v, dict) and isinstance(v.get("clips"), dict):
            return v
    except (OSError, ValueError):
        pass
    return {"v": VERSION, "clips": {}}


def save(adir: str, data: Dict[str, Any]) -> None:
    try:
        os.makedirs(adir, exist_ok=True)
        tmp = os.path.join(adir, "." + FILE + ".tmp")
        with open(tmp, "w", encoding="utf-8", newline="\n") as fh:
            json.dump(data, fh, ensure_ascii=False, indent=1, sort_keys=True)
            fh.write("\n")
        os.replace(tmp, os.path.join(adir, FILE))
    except OSError:
        pass


# ------------------------------------------------------------------ the checks

def _clip(adir: str, line: Dict[str, Any]) -> Optional[Tuple[str, str]]:
    """(clip key, voice) of the line's clip in adir (any offered voice), else None."""
    for v in V.voices():
        k = V.clip_key(line["spoken"], v, line["lang"])
        if os.path.isfile(os.path.join(adir, k + ".wav")):
            return k, v
    return None


def check_lines(lines: List[Dict[str, Any]], adir: str, post: Callable[[str, Dict[str, Any]], Any],
                sleep: Callable[[float], None], tts_post: Optional[Callable[[str, Dict[str, Any]], Any]] = None,
                models: Optional[List[str]] = None, last_tts: Optional[float] = None,
                clock: Callable[[], float] = time.monotonic, style: Any = None) -> Dict[str, Any]:
    """Transcribe every line's clip not checked yet, compare, record a failing line again once (tts_post), check it
    again. lines: [{"id", "text", "spoken", "lang"}]. sleep may raise OutOfTime (the caller's budget). style: the
    host's voice direction the lines were recorded with (its words must not be heard; a new recording carries it).
    -> {"checked", "ok", "failed": [{"id", "note", "again"}], "unchecked", "stop": None | "quota" | "time" | "key" |
        "offline" | "busy", "requests", "rerecorded"}"""
    chain = list(models or MODELS)
    data = load(adir)
    store = data["clips"]
    res: Dict[str, Any] = {"checked": 0, "ok": 0, "failed": [], "unchecked": 0, "stop": None, "requests": 0,
                           "rerecorded": 0}
    state = {"first": True, "last_tts": last_tts}
    todo: List[Dict[str, Any]] = []
    for l in lines:
        c = _clip(adir, l)
        if not c:
            continue
        k, voice = c
        rec = store.get(k)
        if isinstance(rec, dict) and rec.get("v") == VERSION and (rec.get("ok") or rec.get("final")):
            res["checked"] += 1
            if rec.get("ok"):
                res["ok"] += 1
            else:
                res["failed"].append({"id": l["id"], "note": rec.get("note", ""), "again": True})
            continue
        # again: this clip is already the one new recording a failing line gets
        todo.append(dict(l, key=k, voice=voice, again=bool(isinstance(rec, dict) and rec.get("v") == VERSION and rec.get("again"))))

    def transcribe(batch: List[Dict[str, Any]]) -> Optional[List[str]]:
        """The batch's transcripts, None on a stop (res["stop"] set) or [] when the answer was unusable."""
        wavs = []
        for x in batch:
            with open(os.path.join(adir, x["key"] + ".wav"), "rb") as fh:
                wavs.append(fh.read())
        waited = False
        while True:
            if not chain:
                res["stop"] = "quota"
                return None
            if not state["first"]:
                sleep(GAP_S)
            state["first"] = False
            res["requests"] += 1
            status, text = post(V.url(chain[0]), request(wavs, batch[0]["lang"]))
            if status == 200:
                try:
                    j = json.loads(text or "")
                except ValueError:
                    j = None
                got = texts_of(j, len(batch))
                return got if got is not None else []
            kind = V.error_kind(status, text)
            if kind == "model":
                chain.pop(0)
                continue
            if kind == "daily":
                res["stop"] = "quota"
                return None
            if kind in ("minute", "busy") and not waited:
                waited = True
                sleep(min(60, V.retry_delay(text) or 20) if kind == "minute" else 20)
                continue
            if kind == "busy" and len(chain) > 1:  # still overloaded: the next model, with its own wait
                chain.pop(0)
                waited = False
                continue
            res["stop"] = "quota" if kind == "minute" else kind if kind in ("key", "offline", "region") else "busy"
            return None

    def again(x: Dict[str, Any]) -> bool:
        """Record the line again (one speech request); True when a new clip is in place."""
        if tts_post is None:
            return False
        path = os.path.join(adir, x["key"] + ".wav")
        prev = os.path.join(adir, "." + x["key"] + ".prev.wav")
        if state["last_tts"] is not None:
            wait = TTS_GAP_S - (clock() - state["last_tts"])
            if wait > 0:
                sleep(wait)
        os.replace(path, prev)
        made = False
        try:
            def have(k: str) -> bool:
                return os.path.isfile(os.path.join(adir, k + ".wav"))

            def keep(k: str, b: bytes, meta: Dict[str, Any]) -> Dict[str, Any]:
                with open(os.path.join(adir, k + ".wav"), "wb") as fh:
                    fh.write(b)
                return {"ok": True}
            r = V.make_clips([{"spoken": x["spoken"], "lang": x["lang"]}], x["voice"], have, keep, tts_post,
                             lambda s: None, batch=1, max_requests=1, style=style)
            state["last_tts"] = clock()
            res["requests"] += r.get("requests", 0)
            made = os.path.isfile(path)
            if r.get("stop") in ("daily", "busy", "key", "offline", "region"):
                res["stop"] = res["stop"] or ("quota" if r["stop"] == "daily" else r["stop"])
        finally:
            if made:
                os.remove(prev)
            else:
                os.replace(prev, path)
        return made

    def batches(xs: List[Dict[str, Any]]) -> List[List[Dict[str, Any]]]:
        out: List[List[Dict[str, Any]]] = []
        size = 0
        for x in xs:
            n = os.path.getsize(os.path.join(adir, x["key"] + ".wav"))
            if out and len(out[-1]) < BATCH and size + n <= BATCH_BYTES:
                out[-1].append(x)
                size += n
            else:
                out.append([x])
                size = n
        return out

    queue = batches(todo)
    retry: List[Dict[str, Any]] = []
    try:
        while queue and not res["stop"]:
            b = queue[0]
            got = transcribe(b)
            queue.pop(0)
            if got is None:
                queue.insert(0, b)
                break
            if not got:
                if len(b) > 1:  # not a list of the right length: one clip per request
                    queue = [[x] for x in b] + queue
                else:
                    res["unchecked"] += 1
                continue
            alone: List[Dict[str, Any]] = []
            for x, heard in zip(b, got):
                c = compare(x["text"], heard, x["lang"], V.notes(x["lang"], style))
                if not c["ok"] and len(b) > 1:
                    # several clips in one request: the model's list can come back shifted by a line, so a line
                    # that seems wrong is heard again on its own before it counts (a good clip is never recorded again)
                    alone.append(x)
                    continue
                res["checked"] += 1
                if c["ok"]:
                    res["ok"] += 1
                    store[x["key"]] = {"v": VERSION, "ok": True, "again": x["again"]}
                    continue
                # final: no new recording is made for it any more (it had one); else the next make records it again
                store[x["key"]] = {"v": VERSION, "ok": False, "again": x["again"], "final": x["again"],
                                   "note": c["note"][:300]}
                failed = {"id": x["id"], "note": c["note"], "again": x["again"]}
                res["failed"].append(failed)
                if not x["again"] and again(x):
                    # the new clip has the same key (same text, voice, language): checked again below
                    res["rerecorded"] += 1
                    res["failed"].remove(failed)
                    store[x["key"]] = {"v": VERSION, "ok": False, "again": True, "note": c["note"][:300]}
                    res["checked"] -= 1
                    retry.append(dict(x, again=True))
            queue = [[x] for x in alone] + queue
            save(adir, data)
            if retry and not queue:
                queue, retry = batches(retry), []
    except OutOfTime:
        res["stop"] = "time"
    queue += [[x] for x in retry]
    res["unchecked"] += sum(len(b) for b in queue)
    save(adir, data)
    return res


WORDS = {"quota": "not checked (quota): the next make checks them",
         "time": "not checked in the time allowed: the next make checks them",
         "key": "not checked (the key was refused)", "offline": "not checked (no connection)",
         "region": "not checked (not available here)", "busy": "not checked (the service is busy)"}


def report(res: Dict[str, Any]) -> List[str]:
    """The lines make prints: a summary, then one line per beat whose clip still differs from its script."""
    if not res["checked"] and not res["unchecked"]:
        return []
    head = "Voice check: %d of %d recorded line(s) match their script" % (res["ok"], res["checked"])
    if res["rerecorded"]:
        head += ", %d recorded again" % res["rerecorded"]
    if res["unchecked"]:
        head += "; %d %s" % (res["unchecked"], WORDS.get(res["stop"] or "", "not checked"))
    out = [head + "."]
    for f in res["failed"]:
        out.append("  voice check %s: %s (%s)" % (f["id"], f["note"] or "differs from its script",
                                                  "kept after one new recording; listen to it, or write it more simply"
                                                  " and make again" if f.get("again") else "kept; the next make records it again"))
    return out
