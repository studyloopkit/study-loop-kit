"""Study Loop Kit - forgiving answer comparison, the Python twin of app/core/compare.js (contract section 7).

Python 3.9, standard library only. Both languages run tests/fixtures/compare/*.json (tests/test_compare.py also
asks Node for the JavaScript results and requires them to be equal).

    normalize(text, lang=None, opts=None) -> str           the comparison form (never shown)
    match(given, expected, lang=None, opts=None) -> "exact" | "near" | "wrong"
    blanks(text) -> [{"text": ...} | {"blank": [alternatives]}]
    alternatives(expected) -> [str]                          every accepted answer, braces expanded
    one_edit(a, b) -> bool                                   at most one insertion, deletion, substitution or swap
    letter_count(s) -> int

JavaScript details reproduced on purpose: white space is JavaScript's \\s set (not Python's), numbers given as
answers are written as JavaScript's String(n) writes them, lower-casing is done on the whole text (final sigma),
and text is compared in code points (Array.from), which is what Python strings are.

Limit of the parity: case and letter tables come from each runtime. Python 3.9 has Unicode 13; Node 22 has a newer
ICU. Letters added in Unicode 14 or later (for example U+2C2F, U+A7C0, U+1C89, U+10570) may compare differently.
Up to Unicode 13 (Arabic, French and English text included) a fuzz of 36,000 cases found no difference.
"""
from __future__ import annotations

import re
import unicodedata
from typing import Any, Dict, List, Optional

try:  # tools/ on sys.path (tests, slk.py)
    import slk_schema as _S
except ImportError:  # pragma: no cover - imported as a package
    from . import slk_schema as _S  # type: ignore

# JavaScript's \s: WhiteSpace + LineTerminator.
_JS_WS = "\t\n\x0b\x0c\r \xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"
_WS_RUN = re.compile("[" + _JS_WS + "]+")
_JS_WS_CHARS = "\t\n\x0b\x0c\r \xa0\u1680" + "".join(chr(c) for c in range(0x2000, 0x200b)) + \
    "\u2028\u2029\u202f\u205f\u3000\ufeff"
_INVISIBLE = re.compile("[\xad\u061c\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]")
_TASHKEEL = re.compile("[\u064b-\u065f\u0670\u0640]")
_LETTER_MAP = {
    "\u0623": "\u0627", "\u0625": "\u0627", "\u0622": "\u0627", "\u0671": "\u0627",  # alif forms -> bare alif
    "\u0649": "\u064a",  # alif maqsura -> ya
    "\u0629": "\u0647",  # ta marbuta -> ha
    "\u0624": "\u0648",  # waw with hamza -> waw
    "\u0626": "\u064a",  # ya with hamza -> ya
    "\u06cc": "\u064a", "\u06a9": "\u0643",  # Persian ya, kaf
    "\u2019": "'", "\u2018": "'", "\u02bc": "'", "\xb4": "'", "`": "'",  # apostrophes
}
_LETTER_TABLE = {ord(k): v for k, v in _LETTER_MAP.items()}
_COMBINING = re.compile("[\u0300-\u036f]")
_DIGIT = re.compile("[0-9]")
_ARABIC_LETTER = re.compile("[\u0621-\u064a\u066e-\u06d3\u06fa-\u06ff]")
_EASTERN = "\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669"
_PERSIAN = "\u06f0\u06f1\u06f2\u06f3\u06f4\u06f5\u06f6\u06f7\u06f8\u06f9"
_TO_WESTERN = {ord(c): str(i) for i, c in enumerate(_EASTERN)}
_TO_WESTERN.update({ord(c): str(i) for i, c in enumerate(_PERSIAN)})
MAX_ALTERNATIVES = 64


def _to_text(v: Any) -> str:
    if isinstance(v, str):
        return v
    if _S.is_number(v):
        f = float(v)
        if f != f or f in (float("inf"), float("-inf")):
            return ""
        return _S.fmt_num(v)
    return ""


def _squash(s: str) -> str:
    """SLK.text.squash: runs of JavaScript white space -> one space, then trim."""
    return _WS_RUN.sub(" ", s).strip(_JS_WS_CHARS)




def normalize(text: Any, lang: Optional[str] = None, opts: Optional[Dict[str, Any]] = None) -> str:
    s = _to_text(text)
    if not s:
        return ""
    s = unicodedata.normalize("NFC", s)
    s = _INVISIBLE.sub("", s)
    s = s.translate(_TO_WESTERN)
    s = _TASHKEEL.sub("", s).translate(_LETTER_TABLE)
    s = s.lower()
    if isinstance(opts, dict) and opts.get("accents") is False:
        s = unicodedata.normalize("NFC", _COMBINING.sub("", unicodedata.normalize("NFD", s)))
    return _squash(s)


# ------------------------------------------------------------------ braces

def _push_text(parts: List[Dict[str, Any]], t: str) -> None:
    if not t:
        return
    if parts and "text" in parts[-1]:
        parts[-1]["text"] += t
    else:
        parts.append({"text": t})


def blanks(text: Any) -> List[Dict[str, Any]]:
    """Split cloze text at unescaped braces (same rules as compare.js blanks)."""
    if not isinstance(text, str):
        return []
    parts: List[Dict[str, Any]] = []
    buf, i, n, esc = "", 0, len(text), "{}|\\"
    while i < n:
        ch = text[i]
        if ch == "\\" and i + 1 < n and text[i + 1] in esc:
            buf += text[i + 1]
            i += 2
            continue
        if ch != "{":
            buf += ch
            i += 1
            continue
        j, alts, cur, raw, closed = i + 1, [], "", "{", False
        while j < n:
            c = text[j]
            if c == "\\" and j + 1 < n and text[j + 1] in esc:
                cur += text[j + 1]
                raw += c + text[j + 1]
                j += 2
                continue
            if c == "{":
                break
            if c == "}":
                closed = True
                break
            if c == "|":
                alts.append(cur)
                cur = ""
            else:
                cur += c
            raw += c
            j += 1
        if not closed:
            buf += "{"
            i += 1
            continue
        alts.append(cur)
        alts = [a for a in (_squash(x) for x in alts) if a != ""]
        if not alts:
            buf += re.sub(r"\\([{}|\\])", r"\1", raw) + "}"
            i = j + 1
            continue
        _push_text(parts, buf)
        buf = ""
        parts.append({"blank": alts})
        i = j + 1
    _push_text(parts, buf)
    return parts


def alternatives(expected: Any) -> List[str]:
    if isinstance(expected, list):
        out: List[str] = []
        for e in expected:
            for a in alternatives(e):
                if a not in out:
                    out.append(a)
        return out[:MAX_ALTERNATIVES]
    s = _to_text(expected)
    if not s:
        return []
    acc = [""]
    for p in blanks(s):
        opts = [p["text"]] if "text" in p else p["blank"]
        nxt: List[str] = []
        for a in acc:
            if len(nxt) >= MAX_ALTERNATIVES:
                break
            for o in opts:
                if len(nxt) >= MAX_ALTERNATIVES:
                    break
                nxt.append(a + o)
        acc = nxt
    return acc


# ------------------------------------------------------------------ distance

def one_edit(a: Any, b: Any) -> bool:
    x, y = _to_text(a), _to_text(b)
    if len(x) > len(y):
        x, y = y, x
    m, n = len(x), len(y)
    if n - m > 1:
        return False
    i = 0
    while i < m and x[i] == y[i]:
        i += 1
    if i == m:
        return True
    if m == n:
        if x[i + 1:] == y[i + 1:]:
            return True
        return i + 1 < m and x[i] == y[i + 1] and x[i + 1] == y[i] and x[i + 2:] == y[i + 2:]
    return x[i:] == y[i + 1:]


def letter_count(s: str) -> int:
    n = 0
    for ch in s:
        if ch.lower() != ch.upper() or _ARABIC_LETTER.match(ch):
            n += 1
    return n


def _digits_of(s: str) -> str:
    return "".join(_DIGIT.findall(s))


def match(given: Any, expected: Any, lang: Optional[str] = None, opts: Optional[Dict[str, Any]] = None) -> str:
    g = normalize(given, lang, opts)
    if not g:
        return "wrong"
    alts = [a for a in (normalize(x, lang, opts) for x in alternatives(expected)) if a != ""]
    if g in alts:
        return "exact"
    for a in alts:
        if letter_count(a) >= 4 and _digits_of(a) == _digits_of(g) and one_edit(g, a):
            return "near"
    return "wrong"
