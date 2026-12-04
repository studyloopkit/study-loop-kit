"""The Qur'an text of the kit: exact, fully vowelled verses that never come from a book crop or from a model's memory.
Python 3.9 stdlib only. The twin of components/quran/sample.js (skeleton, find, lint: same fixtures,
tests/fixtures/quran/).

The text is the Tanzil Project's Uthmani text (tanzil.net, version 1.1, Creative Commons Attribution 3.0: verbatim,
credited, with a link to tanzil.net), for al-Fatiha (1) and Juz' 'Amma (78-114), the primary-school range. It lives in
ONE file, components/quran/data.js (the app reads it there; this module parses the same file), written by `build`:

    python3 tools/slk_quran.py build <tanzil uthmani txt> <alquran.cloud juz 30 json> <alquran.cloud surah 1 json>
                                     [--quran-com DIR]  (qc-<n>.json from api.quran.com, chapters 1 and 78-114)

`build` copies each verse character for character from the Tanzil file and compares every verse with a second
source: alquran.cloud's quran-uthmani edition (exact text, character for character) and, when given, api.quran.com's
text_uthmani (another encoding of the Uthmani script: compared on the letters' skeleton). Any mismatch is REPORTED and
nothing is written: a verse is never guessed or "fixed".

    verses(surah, a, b) -> [(n, text)]            the verses, exactly as bundled
    skeleton(text) -> str                         the letters only (no vowel marks, alef or hamza forms, final ya,
                                                  spaces), so the Uthmani and the common spelling compare equal
    find(text) -> [(surah, a, b)]                 bundled verses typed into a text (a run of verses of 12+ letters)
    lint(item) -> problem | None                  the lesson check: Qur'an text typed into another item kind, or taken
                                                  from a book picture (refused; the fix names the quran item to write)
"""
from __future__ import annotations

import json
import os
import re
import sys
import unicodedata
from typing import Any, Dict, List, Optional, Tuple

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DATA_JS = os.path.join(ROOT, "components", "quran", "data.js")
SURAHS = [1] + list(range(78, 115))
MIN_LETTERS = 12  # a run of verses shorter than this is not looked for (والعصر, الله الصمد: ordinary words too)
START, END = "/*DATA*/", "/*END DATA*/"
DHIKR = {(1, 1), (1, 2)}  # بِسْمِ اللهِ الرَّحْمٰنِ الرَّحيمِ, الحَمْدُ لِلّٰهِ رَبِّ العالَمينَ: not looked for alone

_DAGGER = re.compile("[وى][ً-ٟۡ]*ٰ")  # وٰ ىٰ: an alef sound (الصَّلَوٰة، أَلْهَىٰكُم)
_MARKS = re.compile("[ؐ-ًؚ-ٰٟۖ-ۭ࣓-ࣿـ‌‍‎‏]")
_ALEFS = re.compile("[اٱأإآءٲٳ]")
_NONLETTER = re.compile("[^ء-يٱ-ۓ\\s]+")

_cache: Dict[str, Any] = {}


def skeleton(text: Any) -> str:
    """The letters of an Arabic text, for comparing a typed text with the bundled verses (twin: C.skeleton)."""
    s = unicodedata.normalize("NFC", str(text or ""))
    s = _DAGGER.sub("", s)
    s = _MARKS.sub("", s)
    s = _NONLETTER.sub(" ", s)
    s = _ALEFS.sub("", s)
    s = s.replace("ؤ", "و").replace("ئ", "ي").replace("ى", "ي").replace("ة", "ه")
    words = [w[:-1] if len(w) > 1 and w.endswith("ي") else w for w in s.split()]
    return "".join(words)


def load(path: str = DATA_JS) -> Dict[str, Any]:
    """The bundled data: {"source": {...}, "surahs": {"<n>": {"name", "verses": [text, ...]}}} (cached)."""
    if path in _cache:
        return _cache[path]
    with open(path, encoding="utf-8") as fh:
        src = fh.read()
    a, b = src.index(START) + len(START), src.index(END)
    data = json.loads(src[a:b])
    _cache[path] = data
    return data


def basmala(data: Optional[Dict[str, Any]] = None) -> str:
    d = data or load()
    return d["surahs"]["1"]["verses"][0]


def verses(surah: int, a: int = 1, b: Optional[int] = None, data: Optional[Dict[str, Any]] = None) -> List[Tuple[int, str]]:
    """[(n, text)] of surah a..b, exactly as bundled (verse 1 of a surah other than 1 and 9 starts with the basmala in
    the source; the views show it as a heading: split_basmala)."""
    d = data or load()
    s = d["surahs"].get(str(surah))
    if not s:
        return []
    vs = s["verses"]
    b = len(vs) if b is None else b
    return [(n, vs[n - 1]) for n in range(max(1, a), min(len(vs), b) + 1)]


def split_basmala(surah: int, n: int, text: str, data: Optional[Dict[str, Any]] = None) -> Tuple[str, str]:
    """(basmala heading or "", the verse without it): Tanzil writes the basmala (its 4 words, «بِّسْمِ» with a shadda
    in 95 and 97) at the start of verse 1 of every surah but 1 and 9 (twin: C.splitBasmala)."""
    if surah in (1, 9) or n != 1:
        return "", text
    words = text.split(" ")
    if len(words) > 4 and skeleton(" ".join(words[:4])) == skeleton(basmala(data)):
        return " ".join(words[:4]), " ".join(words[4:])
    return "", text


def _windows(data: Dict[str, Any]) -> List[Tuple[int, int, int, str]]:
    key = "windows"
    if key in data:
        return data[key]
    out = []
    for sid, s in data["surahs"].items():
        su = int(sid)
        sk = []
        for n, t in enumerate(s["verses"], 1):
            sk.append(skeleton(split_basmala(su, n, t, data)[1]))
        for i in range(len(sk)):
            if (su, i + 1) in DHIKR:
                continue  # said every day as a dhikr (before eating, after it): not looked for alone
            acc, j = "", i
            while j < len(sk) and len(acc) < MIN_LETTERS:
                acc += sk[j]
                j += 1
            if len(acc) >= MIN_LETTERS:
                out.append((su, i + 1, j, acc))
    data[key] = out
    return out


def find(text: Any, data: Optional[Dict[str, Any]] = None) -> List[Tuple[int, int, int]]:
    """The bundled verses a text holds (the common spelling or the Uthmani one, with or without vowel marks), merged
    into runs: [(surah, first, last)]."""
    d = data or load()
    sk = skeleton(text)
    if len(sk) < MIN_LETTERS:
        return []
    hits = sorted((su, a, b) for su, a, b, w in _windows(d) if w in sk)
    runs: List[List[int]] = []
    for su, a, b in hits:
        if runs and runs[-1][0] == su and a <= runs[-1][2] + 1:
            runs[-1][2] = max(runs[-1][2], b)
        else:
            runs.append([su, a, b])
    return [tuple(r) for r in runs]  # type: ignore[misc]


def _texts(v: Any, out: List[str], key: str = "") -> None:
    if isinstance(v, str):
        if key not in ("id", "skill", "type", "image"):
            out.append(v)
    elif isinstance(v, list):
        for x in v:
            _texts(x, out)
    elif isinstance(v, dict):
        for k, x in v.items():
            if isinstance(k, str) and k not in ("id", "skill", "type"):
                out.append(k)
            _texts(x, out, k if isinstance(k, str) else "")


_PICTURE_WORDS = re.compile(r"(سور[ةه]|سُورَ|آي[ةه]|آيات|آيَة|آيات|مُصْحَف|مصحف|sourate|surah|sura\b|verset|verse|qur'?an|coran)",
                            re.I)


def lint(item: Any, data: Optional[Dict[str, Any]] = None) -> Optional[str]:
    """A sentence for a model when the item holds Qur'an text it must not hold (twin: C.lint), else None."""
    if not isinstance(item, dict) or item.get("type") == "quran":
        return None
    d = data or load()
    med = item.get("media")
    if isinstance(med, dict) and isinstance(med.get("alt"), str) and (_PICTURE_WORDS.search(med["alt"]) or find(med["alt"], d)):
        return ("Qur'an text never comes from a book picture: remove this picture and write a quran item instead, "
                "{\"type\": \"quran\", \"surah\": <number>, \"from\": <first verse>, \"to\": <last verse>}")
    if item.get("type") == "copy_text" and item.get("quran") is True and not find(item.get("text"), d):
        return ("Qur'an text is never typed into a copy_text item: write a quran item instead, {\"type\": \"quran\", "
                "\"surah\": <number>, \"from\": <first verse>, \"to\": <last verse>, \"task\": \"write\"}")
    texts: List[str] = []
    _texts(item, texts)
    runs = find("\n".join(texts), d)
    if not runs:
        return None
    su, a, b = runs[0]
    name = d["surahs"][str(su)].get("name", "")
    return ("Qur'an verses (%s %d, %s) are typed into this %s item: the kit never retypes them; write a quran item "
            "instead, {\"type\": \"quran\", \"surah\": %d, \"from\": %d, \"to\": %d} (\"task\": \"complete\" to complete "
            "a verse, \"write\" to copy it); the other items name the surah and the verse numbers only"
            % (name, su, "%d-%d" % (a, b) if b > a else str(a), item.get("type"), su, a, b))


# ------------------------------------------------------------------ build (maintainers, once)

def _tanzil(path: str) -> Tuple[Dict[int, List[str]], str]:
    verses_: Dict[int, List[str]] = {}
    notice: List[str] = []
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            line = line.rstrip("\n")
            if line.startswith("#"):
                notice.append(line)
                continue
            if not line.strip():
                continue
            s, n, t = line.split("|", 2)
            s_, n_ = int(s), int(n)
            if s_ in SURAHS:
                verses_.setdefault(s_, [])
                if n_ != len(verses_[s_]) + 1:
                    raise ValueError("verse %d:%d out of order in %s" % (s_, n_, path))
                verses_[s_].append(t)
    return verses_, "\n".join(notice)


def _encoding(s: str) -> str:
    """The same letters and marks written two ways, for the cross-check only (the bundled text is never changed): no
    byte-order mark or ۞ (the quarter sign alquran.cloud adds), hamza on a tatweel (ـَٔ, Tanzil 1.1) = hamza (ءَ)."""
    s = unicodedata.normalize("NFC", s).replace("\ufeff", "").replace("\u06de", "")
    s = s.replace("\u0640\u064e\u0654", "\u0621\u064e").replace("\u0640\u0654\u064e", "\u0621\u064e")
    return re.sub(" +", " ", s).strip()


def build(tanzil: str, cloud_juz: str, cloud_fatiha: str, quran_com: Optional[str] = None,
          out: str = DATA_JS, say=print) -> int:
    tv, notice = _tanzil(tanzil)
    if "Tanzil" not in notice or "Creative Commons Attribution 3.0" not in notice:
        say("the Tanzil file has no Tanzil licence notice: is it the file from tanzil.net?")
        return 1
    m = re.search(r"Tanzil Quran Text \(([^)]*)\)", notice)
    edition = m.group(1) if m else "Uthmani"
    cloud: Dict[Tuple[int, int], str] = {}
    names: Dict[int, str] = {}
    for f in (cloud_juz, cloud_fatiha):
        with open(f, encoding="utf-8") as fh:
            dd = json.load(fh)["data"]
        if "surahs" in dd:  # a juz
            for a in dd["ayahs"]:
                cloud[(a["surah"]["number"], a["numberInSurah"])] = a["text"]
                names[a["surah"]["number"]] = a["surah"]["name"]
        else:
            for a in dd["ayahs"]:
                cloud[(dd["number"], a["numberInSurah"])] = a["text"]
            names[dd["number"]] = dd["name"]
    problems: List[str] = []
    variants: List[str] = []
    total = 0
    for s in SURAHS:
        if s not in tv:
            problems.append("surah %d is missing from the Tanzil file" % s)
            continue
        for n, t in enumerate(tv[s], 1):
            total += 1
            c = cloud.get((s, n))
            if c is None:
                problems.append("%d:%d is missing from alquran.cloud" % (s, n))
            elif unicodedata.normalize("NFC", c) != unicodedata.normalize("NFC", t):
                if _encoding(c) == _encoding(t):
                    variants.append("%d:%d" % (s, n))
                else:
                    problems.append("%d:%d differs from alquran.cloud:\n  tanzil: %s\n  cloud:  %s" % (s, n, t, c))
        extra = [k for k in cloud if k[0] == s and k[1] > len(tv[s])]
        if extra:
            problems.append("surah %d: alquran.cloud has %d more verse(s)" % (s, len(extra)))
    qc_checked = 0
    if quran_com:
        for s in SURAHS:
            p = os.path.join(quran_com, "qc-%d.json" % s)
            if not os.path.isfile(p):
                problems.append("quran.com: %s is missing" % p)
                continue
            with open(p, encoding="utf-8") as fh:
                vs = json.load(fh)["verses"]
            if len(vs) != len(tv.get(s, [])):
                problems.append("surah %d: quran.com has %d verses, Tanzil %d" % (s, len(vs), len(tv.get(s, []))))
                continue
            for n, v in enumerate(vs, 1):
                t = tv[s][n - 1]
                words = t.split(" ")
                if s != 1 and n == 1 and skeleton(" ".join(words[:4])) == skeleton(tv[1][0]):
                    t = " ".join(words[4:])  # quran.com does not put the basmala in verse 1
                if skeleton(v["text_uthmani"]) != skeleton(t):
                    problems.append("%d:%d letters differ from quran.com:\n  tanzil: %s\n  qc:     %s" % (s, n, t, v["text_uthmani"]))
                qc_checked += 1
    if problems:
        say("NOT WRITTEN: %d mismatch(es); nothing is guessed:" % len(problems))
        for p in problems[:40]:
            say("  - " + p)
        return 1
    data = {"source": {"name": "Tanzil Quran Text (%s)" % edition, "url": "https://tanzil.net",
                       "license": "Creative Commons Attribution 3.0", "terms": "verbatim copies only: changing the text is "
                       "not allowed; the source (Tanzil Project) is indicated, with a link to tanzil.net",
                       "checked": "every verse equal to alquran.cloud quran-uthmani" +
                       ((" (%d with the same letters in another encoding: %s)" % (len(variants), ", ".join(variants)))
                        if variants else "") +
                       (", and its letters to api.quran.com text_uthmani" if quran_com else ""),
                       "surahs": "1, 78-114"},
            "surahs": {str(s): {"name": names.get(s, ""), "verses": tv[s]} for s in SURAHS}}
    body = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    licence = "\n".join(" * " + l.lstrip("#").rstrip() for l in notice.split("\n") if l.strip())
    js = ("/* quran — the bundled Qur'an text (contract section 4; components/quran/component.json card). GENERATED by\n"
          " * `python3 tools/slk_quran.py build` from the Tanzil Project's file, every verse compared with a second source;\n"
          " * never edit it by hand. Al-Fatiha (1) and Juz' 'Amma (78-114). The text is copied verbatim; its notice follows.\n"
          " *\n%s\n */\n"
          "(function (root) {\n  \"use strict\";\n  var SLK = root.SLK = root.SLK || {};\n  SLK.components = SLK.components || {};\n"
          "  var C = SLK.components.quran = SLK.components.quran || {};\n  C.data = %s%s%s;\n"
          "})(typeof globalThis !== \"undefined\" ? globalThis : this);\n") % (licence, START, body, END)
    with open(out, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(js)
    _cache.pop(out, None)
    if variants:
        say("note: %d verse(s) equal to alquran.cloud in another encoding only (a byte-order mark, the ۞ quarter sign, "
            "hamza on a tatweel ـَٔ written ءَ), letters checked: %s" % (len(variants), ", ".join(variants)))
    say("QURAN OK: %d verses of %d surahs written to %s; alquran.cloud: all equal (%d in another encoding)%s" % (
        total, len(SURAHS), os.path.relpath(out, ROOT), len(variants), (", quran.com letters: %d equal" % qc_checked) if quran_com else ""))
    return 0


def main(argv: Optional[List[str]] = None) -> int:
    import argparse
    ap = argparse.ArgumentParser(prog="slk_quran.py", description="build or search the bundled Qur'an text")
    sub = ap.add_subparsers(dest="cmd")
    b = sub.add_parser("build")
    b.add_argument("tanzil")
    b.add_argument("cloud_juz")
    b.add_argument("cloud_fatiha")
    b.add_argument("--quran-com", default=None)
    f = sub.add_parser("find")
    f.add_argument("text")
    a = ap.parse_args(argv)
    if a.cmd == "build":
        return build(a.tanzil, a.cloud_juz, a.cloud_fatiha, a.quran_com)
    if a.cmd == "find":
        print(json.dumps(find(a.text)))
        return 0
    ap.print_help()
    return 2


if __name__ == "__main__":
    sys.exit(main())
