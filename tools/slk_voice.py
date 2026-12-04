"""Study Loop Kit - recorded read-aloud clips (plan section 7.2, F1-F3). Python 3.9 stdlib only.

Mirror of app/core/voice.js: what is read aloud, number words (ar with full vowel marks, fr, en), clip keys, the
request, WAV handling, splitting one take into lines, batches, error kinds and the queue. The rules are documented
at the top of that file; both run tests/fixtures/voice/*.json and tests/test_voice.py compares them case by case.

    words(n, lang, ordinal=False, feminine=False, year=False) -> text | None
    spoken(text, lang) -> text            lines(item_or_variant, all=False) -> [text]
    lesson_lines(lesson) -> [{"item", "text", "spoken", "lang"}]
    clip_key(spoken, voice, lang) -> "v" + 16 hex          hash16(bytes_or_text) -> 16 hex
    prompt(texts, lang, style=None) · request(texts, voice, lang, style=None) · url(model)
    clean_style(style) -> the direction of a host's recorded voice, "" when it is not one short plain line
    notes(lang, style, several) -> the director's notes of a request (what the voice must never say aloud)
    voices() -> the voices a clip may have been recorded with (VOICES + the hosts' own, film/avatars)
    audio_of(json) · to_wav(bytes, mime) · read_wav(bytes) · wav(samples, rate) · split(wav_bytes, n)
    batches(lines, batch=5, chars=500) · error_kind(status, text) · retry_delay(text)
    make_clips(lines, voice, key, have, save, post, sleep, ...) -> result      (the command line's queue)
    with_clips(lesson, clips) · without_audio(lesson) · clips_of(lesson)

The key is only ever put in the x-goog-api-key header by the caller's `post`: never in a URL, a result or a message.
"""
from __future__ import annotations

import array
import base64
import copy
import json
import re
import sys
from typing import Any, Callable, Dict, List, Optional

try:
    from . import slk_compare as C  # type: ignore
    from . import slk_schema as S  # type: ignore
except ImportError:  # pragma: no cover
    import slk_compare as C  # type: ignore
    import slk_schema as S  # type: ignore

BASE = "https://generativelanguage.googleapis.com/v1beta/"
MODELS = ["gemini-3.8-flash-tts", "gemini-3.1-flash-tts-preview", "gemini-2.5-flash-preview-tts"]
DEFAULT_VOICE = "Sulafat"
VOICES = ["Sulafat", "Kore", "Achernar", "Vindemiatrix", "Leda", "Charon", "Iapetus"]
GAP = "…"
SPLIT = {"frameMs": 20, "silentPermille": 40, "minGap": 12, "lineGap": 20, "ratio10": 13, "pad": 5}

_WS_RUN = re.compile("[" + C._JS_WS + "]+")


def _str(s: Any) -> str:
    return _WS_RUN.sub(" ", s).strip(C._JS_WS_CHARS) if isinstance(s, str) else ""


def _is_obj(v: Any) -> bool:
    return isinstance(v, dict)


# ------------------------------------------------------------------ hashing

def _utf8(s: str) -> bytes:
    """UTF-8 bytes as app/core/voice.js utf8() makes them: a surrogate pair written as two code units joins, and every
    lone surrogate becomes one U+FFFD (so a clip key is the same in both languages)."""
    out, i, n = [], 0, len(s)
    while i < n:
        c = ord(s[i])
        if 0xD800 <= c <= 0xDBFF and i + 1 < n and 0xDC00 <= ord(s[i + 1]) <= 0xDFFF:
            out.append(chr(0x10000 + ((c - 0xD800) << 10) + (ord(s[i + 1]) - 0xDC00)))
            i += 2
            continue
        out.append("\ufffd" if 0xD800 <= c <= 0xDFFF else s[i])
        i += 1
    return "".join(out).encode("utf-8")


def hash16(data: Any) -> str:
    b = _utf8(data) if isinstance(data, str) else bytes(data)
    m = 0xFFFFFFFF
    h1 = 2166136261
    h2 = (2166136261 ^ 0x5bd1e995) & m
    for x in b:
        h1 = ((h1 ^ x) * 16777619) & m
    h2 = ((h2 ^ 35) * 16777619) & m
    for x in b:
        h2 = ((h2 ^ x) * 16777619) & m
    return "%08x%08x" % (h1, h2)


def clip_key(spoken_text: str, voice: str, lang: str) -> str:
    return "v" + hash16("%s\n%s\n%s" % (lang or "", voice or "", spoken_text or ""))


# ------------------------------------------------------------------ Arabic

AR_UNIT = ["صِفْرٌ", "وَاحِدٌ", "اِثْنَانِ", "ثَلَاثَةٌ", "أَرْبَعَةٌ", "خَمْسَةٌ", "سِتَّةٌ", "سَبْعَةٌ", "ثَمَانِيَةٌ", "تِسْعَةٌ", "عَشَرَةٌ"]
AR_CONSTRUCT = ["", "", "", "ثَلَاثَةُ", "أَرْبَعَةُ", "خَمْسَةُ", "سِتَّةُ", "سَبْعَةُ", "ثَمَانِيَةُ", "تِسْعَةُ", "عَشَرَةُ"]
AR_TEEN = ["", "أَحَدَ عَشَرَ", "اِثْنَا عَشَرَ", "ثَلَاثَةَ عَشَرَ", "أَرْبَعَةَ عَشَرَ", "خَمْسَةَ عَشَرَ", "سِتَّةَ عَشَرَ",
           "سَبْعَةَ عَشَرَ", "ثَمَانِيَةَ عَشَرَ", "تِسْعَةَ عَشَرَ"]
AR_TEN = ["", "", "عِشْرُونَ", "ثَلَاثُونَ", "أَرْبَعُونَ", "خَمْسُونَ", "سِتُّونَ", "سَبْعُونَ", "ثَمَانُونَ", "تِسْعُونَ"]
AR_HUNDRED = ["", "مِائَةٌ", "مِائَتَانِ", "ثَلَاثُمِائَةٍ", "أَرْبَعُمِائَةٍ", "خَمْسُمِائَةٍ", "سِتُّمِائَةٍ", "سَبْعُمِائَةٍ",
              "ثَمَانِمِائَةٍ", "تِسْعُمِائَةٍ"]
AR_HUNDRED_OF = ["", "مِائَةُ", "مِائَتَا", "ثَلَاثُمِائَةِ", "أَرْبَعُمِائَةِ", "خَمْسُمِائَةِ", "سِتُّمِائَةِ", "سَبْعُمِائَةِ",
                 "ثَمَانِمِائَةِ", "تِسْعُمِائَةِ"]
AR_ORD = ["", "الأَوَّلُ", "الثَّانِي", "الثَّالِثُ", "الرَّابِعُ", "الخَامِسُ", "السَّادِسُ", "السَّابِعُ", "الثَّامِنُ", "التَّاسِعُ", "العَاشِرُ"]
AR_ORD_UNIT = ["", "الحَادِي", "الثَّانِي", "الثَّالِثُ", "الرَّابِعُ", "الخَامِسُ", "السَّادِسُ", "السَّابِعُ", "الثَّامِنُ", "التَّاسِعُ"]
AR_ORD_TEEN = ["", "الحَادِيَ عَشَرَ", "الثَّانِيَ عَشَرَ", "الثَّالِثَ عَشَرَ", "الرَّابِعَ عَشَرَ", "الخَامِسَ عَشَرَ", "السَّادِسَ عَشَرَ",
               "السَّابِعَ عَشَرَ", "الثَّامِنَ عَشَرَ", "التَّاسِعَ عَشَرَ"]
AR_ORD_TEN = ["", "", "العِشْرُونَ", "الثَّلَاثُونَ", "الأَرْبَعُونَ", "الخَمْسُونَ", "السِّتُّونَ", "السَّبْعُونَ", "الثَّمَانُونَ", "التِّسْعُونَ"]
AR_ORD_HUNDRED = ["", "المِائَةُ", "المِائَتَانِ", "الثَّلَاثُمِائَةِ", "الأَرْبَعُمِائَةِ", "الخَمْسُمِائَةِ", "السِّتُّمِائَةِ",
                  "السَّبْعُمِائَةِ", "الثَّمَانِمِائَةِ", "التِّسْعُمِائَةِ"]
AR_FIRST, AR_POINT, AR_AD, AR_AH = "أَوَّلُ", "فَاصِلَةٌ", "لِلْمِيلَادِ", "لِلْهِجْرَةِ"


def _wa(w: str) -> str:
    if w[:2] == "اِ":
        return "وَا" + w[2:]
    return "وَ" + w


def _ar_join(parts: List[str]) -> str:
    return " ".join(p if i == 0 else _wa(p) for i, p in enumerate(parts))


def _ar_below100(n: int) -> str:
    if n <= 10:
        return AR_UNIT[n]
    if n < 20:
        return AR_TEEN[n - 10]
    u, t = n % 10, n // 10
    return _ar_join([AR_UNIT[u], AR_TEN[t]]) if u else AR_TEN[t]


def _ar_below1000(n: int) -> str:
    h, r = n // 100, n % 100
    parts = []
    if h:
        parts.append(AR_HUNDRED[h])
    if r:
        parts.append(_ar_below100(r))
    return _ar_join(parts)


AR_K = {"one": "أَلْفٌ", "two": "أَلْفَانِ", "plural": "آلَافٍ", "acc": "أَلْفًا", "gen": "أَلْفٍ"}
AR_M = {"one": "مِلْيُونٌ", "two": "مِلْيُونَانِ", "plural": "مَلَايِينَ", "acc": "مِلْيُونًا", "gen": "مِلْيُونٍ"}


def _ar_scale(k: int, W: Dict[str, str]) -> List[str]:
    if k == 1:
        return [W["one"]]
    if k == 2:
        return [W["two"]]
    if k <= 10:
        return [AR_CONSTRUCT[k] + " " + W["plural"]]
    if k < 100:
        return [_ar_below100(k) + " " + W["acc"]]
    h, r = k // 100, k % 100
    if not r:
        return [AR_HUNDRED_OF[h] + " " + W["gen"]]
    if r == 1:
        return [AR_HUNDRED_OF[h] + " " + W["gen"], W["one"]]
    if r == 2:
        return [AR_HUNDRED_OF[h] + " " + W["gen"], W["two"]]
    if r <= 10:
        return [AR_HUNDRED[h], AR_CONSTRUCT[r] + " " + W["plural"]]
    return [AR_HUNDRED[h], _ar_below100(r) + " " + W["acc"]]


def _ar_cardinal(n: int) -> str:
    if n == 0:
        return AR_UNIT[0]
    m, k, r = n // 1000000, (n // 1000) % 1000, n % 1000
    parts: List[str] = []
    if m:
        parts += _ar_scale(m, AR_M)
    if k:
        parts += _ar_scale(k, AR_K)
    if r:
        parts.append(_ar_below1000(r))
    return _ar_join(parts)


def _ar_ordinal(n: int) -> Optional[str]:
    if n < 1 or n > 999:
        return None
    h, r = n // 100, n % 100
    parts, rest = [], None
    if r:
        if r <= 10:
            rest = AR_ORD[r]
        elif r < 20:
            rest = AR_ORD_TEEN[r - 10]
        else:
            u, t = r % 10, r // 10
            rest = AR_ORD_UNIT[u] + " " + _wa(AR_ORD_TEN[t]) if u else AR_ORD_TEN[t]
    if h:
        parts.append(AR_ORD_HUNDRED[h])
    if rest:
        parts.append(rest)
    return _ar_join(parts)


# ------------------------------------------------------------------ French

FR_UNIT = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize",
           "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"]
FR_TEN = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante"]


def _fr_below100(n: int) -> str:
    if n < 20:
        return FR_UNIT[n]
    t, u = n // 10, n % 10
    if t in (7, 9):
        base = "soixante" if t == 7 else "quatre-vingt"
        r = n - (60 if t == 7 else 80)
        if t == 7 and r == 11:
            return "soixante et onze"
        return base + "-" + FR_UNIT[r]
    if t == 8:
        return "quatre-vingt-" + FR_UNIT[u] if u else "quatre-vingts"
    if not u:
        return FR_TEN[t]
    if u == 1:
        return FR_TEN[t] + " et un"
    return FR_TEN[t] + "-" + FR_UNIT[u]


def _fr_below1000(n: int, last: bool) -> str:
    h, r = n // 100, n % 100
    out = []
    if h:
        out.append("cent" if h == 1 else FR_UNIT[h] + (" cents" if r == 0 and last else " cent"))
    if r:
        w = _fr_below100(r)
        if not last and w == "quatre-vingts":
            w = "quatre-vingt"
        out.append(w)
    return " ".join(out)


def _fr_cardinal(n: int) -> str:
    if n == 0:
        return FR_UNIT[0]
    m, k, r = n // 1000000, (n // 1000) % 1000, n % 1000
    out = []
    if m:
        out.append(_fr_below1000(m, True) + (" million" if m == 1 else " millions"))
    if k:
        out.append("mille" if k == 1 else _fr_below1000(k, False) + " mille")
    if r:
        out.append(_fr_below1000(r, True))
    return " ".join(out)


def _fr_ordinal(n: int, feminine: bool) -> str:
    if n == 1:
        return "première" if feminine else "premier"
    w = _fr_cardinal(n)
    if w.endswith("vingts") or w.endswith("cents"):
        w = w[:-1]
    if w.endswith("cinq"):
        return w + "uième"
    if w.endswith("neuf"):
        return w[:-1] + "vième"
    if w.endswith("e"):
        w = w[:-1]
    return w + "ième"


# ------------------------------------------------------------------ English

EN_UNIT = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
           "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"]
EN_TEN = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]
EN_ORD = {"one": "first", "two": "second", "three": "third", "five": "fifth", "eight": "eighth", "nine": "ninth",
          "twelve": "twelfth"}


def _en_below100(n: int) -> str:
    if n < 20:
        return EN_UNIT[n]
    u = n % 10
    return EN_TEN[n // 10] + ("-" + EN_UNIT[u] if u else "")


def _en_below1000(n: int) -> str:
    h, r = n // 100, n % 100
    if not h:
        return _en_below100(r)
    return EN_UNIT[h] + " hundred" + (" and " + _en_below100(r) if r else "")


def _en_cardinal(n: int) -> str:
    m, k, r = n // 1000000, (n // 1000) % 1000, n % 1000
    if not m and not k:
        return _en_below1000(r)
    out = []
    if m:
        out.append(_en_below1000(m) + " million")
    if k:
        out.append(_en_below1000(k) + " thousand")
    if r:
        out.append(("and " if r < 100 else "") + _en_below1000(r))
    return " ".join(out)


def _en_year(n: int) -> Optional[str]:
    if n < 1100 or n > 2099 or n % 1000 == 0:
        return None
    if 2000 <= n < 2010:
        return _en_cardinal(n)
    a, b = n // 100, n % 100
    if not b:
        return _en_below100(a) + " hundred"
    return _en_below100(a) + " " + ("oh " + EN_UNIT[b] if b < 10 else _en_below100(b))


def _en_ordinal(n: int) -> str:
    w = _en_cardinal(n)
    last = re.search(r"([a-z]+)$", w).group(1)
    head = w[:len(w) - len(last)]
    if last in EN_ORD:
        return head + EN_ORD[last]
    if last.endswith("y"):
        return head + last[:-1] + "ieth"
    return head + last + "th"


MAX = 999999999


def _lang2(lang: Any) -> str:
    return str(lang or "")[:2].lower() if isinstance(lang, str) else ""


def words(n: Any, lang: str, ordinal: bool = False, feminine: bool = False, year: bool = False) -> Optional[str]:
    L = _lang2(lang)
    if isinstance(n, bool) or not isinstance(n, (int, float)) or n != n or n < 0 or n > MAX or int(n) != n:
        return None
    n = int(n)
    if L == "ar":
        return _ar_ordinal(n) if ordinal else _ar_cardinal(n)
    if L == "fr":
        if ordinal:
            return _fr_ordinal(n, feminine) if n >= 1 else None
        return _fr_cardinal(n)
    if L == "en":
        if ordinal:
            return _en_ordinal(n) if n >= 1 else None
        if year:
            y = _en_year(n)
            if y:
                return y
        return _en_cardinal(n)
    return None


def _digit_words(s: str, L: str) -> str:
    return " ".join(words(int(c), L) or "" for c in s)


# ------------------------------------------------------------------ spoken(text, lang)

_AR_LETTER = re.compile("[ء-يٱ-ۓ]")
_LATIN_LETTER = re.compile("[A-Za-zÀ-ɏ]")
_MARKS = re.compile("[ً-ٰٟـ]")
_BIDI = re.compile("[‎‏‪-‮⁦-⁩]")
_NEXT_STOP = re.compile("[.,،؛:!?؟()«»\"]")
_FR_ORD = re.compile("^(ère|ere|re|er|ème|eme|è|e)(?![A-Za-zÀ-ɏ])")
_EN_ORD = re.compile("^(st|nd|rd|th)(?![A-Za-z])", re.I)
_AR_PRE = re.compile("الـ ?$")
MONTHS = ["جانفي", "فيفري", "مارس", "أفريل", "افريل", "ماي", "جوان", "جويلية", "أوت", "اوت", "سبتمبر", "أكتوبر", "اكتوبر",
          "نوفمبر", "ديسمبر", "يناير", "فبراير", "أبريل", "ابريل", "مايو", "يونيو", "يوليو", "أغسطس", "اغسطس"]


def _is_digit(c: str) -> bool:
    return "0" <= c <= "9" and len(c) == 1


def _to_western(s: str) -> str:
    out = []
    for c in s:
        o = ord(c)
        if 0x0660 <= o <= 0x0669:
            out.append(str(o - 0x0660))
        elif 0x06f0 <= o <= 0x06f9:
            out.append(str(o - 0x06f0))
        else:
            out.append(c)
    return "".join(out)


def _next_word(s: str, i: int) -> str:
    while i < len(s) and s[i] == " ":
        i += 1
    j = i
    while j < len(s) and s[j] != " " and not _NEXT_STOP.match(s[j]):
        j += 1
    return s[i:j]


# ---- Arabic grammar around a number (speech only; same rules as app/core/voice.js): case after a preposition or a
# noun in idafa, a counted noun after 3-10 (construct, gender by polarity), a day before a month (ordinal), م after a
# number (era or metres).
AR_GEN_WORDS = ["في", "من", "الى", "إلى", "على", "عن", "حتى", "منذ", "مذ", "بين", "سنة", "سنه", "عام", "نحو",
                "حوالي", "حوالى", "قبل", "بعد", "خلال", "مع", "عند", "لمدة", "مدة", "طوال", "يوم", "ليلة", "صباح", "مساء",
                "تاريخ", "بتاريخ", "سالب"]
AR_NOT_NOUN = ["في", "من", "الى", "إلى", "على", "عن", "او", "أو", "ثم", "هو", "هي", "هم", "و", "ف", "مع", "حتى",
               "قد", "لا", "ما", "ان", "أن", "إن", "كان", "كانت", "م", "هـ", "ه"]
AR_FEM = ["سنين", "دقائق", "جمل", "اوراق", "أوراق", "قصص", "حصص", "فواكه", "نساء", "ليال", "ليالي", "مدن"]
AR_MASC_AT = ["حيوانات", "نباتات", "امتحانات", "اختبارات", "اجتماعات", "مطارات", "قطارات", "مشروبات", "مستشفيات",
              "ملفات", "سجلات", "حمامات", "مكونات", "أصوات", "اصوات", "أوقات", "اوقات", "أبيات", "ابيات", "أموات", "اموات",
              "بيانات", "تمرينات", "مخلوقات"]
AR_FEM_CONSTRUCT = ["", "", "", "ثَلَاثُ", "أَرْبَعُ", "خَمْسُ", "سِتُّ", "سَبْعُ", "ثَمَانِي", "تِسْعُ", "عَشْرُ"]
AR_METRE = {"one": "مِتْرٌ وَاحِدٌ", "two": "مِتْرَانِ", "plural": "أَمْتَارٍ", "acc": "مِتْرًا", "gen": "مِتْرٍ"}
AR_MINUS = "سَالِبُ"
_GEN_RULES = [(re.compile("ثْنَا$"), "ثْنَيْ"), (re.compile("تَا$"), "تَيْ"), (re.compile("انِ$"), "يْنِ"),
              (re.compile("ُ(ّ?)ونَ$"), "ِ\\1ينَ"), (re.compile("ُ(ّ?)مِائَ"), "ِ\\1مِائَ"),
              (re.compile("ٌ(ّ?)$"), "ٍ\\1"), (re.compile("ُ(ّ?)$"), "ِ\\1")]
_FRACTION = re.compile("^([0-9]{1,2})/([0-9]{1,2})(?![0-9/])")
_GROUP3 = re.compile("^[0-9]{3}(?![0-9])")
_AR_ERA = re.compile("^ ?(م|هـ)(?![ء-ي])")
FRACTIONS = {
    "ar": {"1/2": "نِصْفٌ", "1/3": "ثُلُثٌ", "1/4": "رُبُعٌ", "over": "عَلَى"},
    "fr": {"1/2": "un demi", "1/3": "un tiers", "1/4": "un quart", "over": "sur"},
    "en": {"1/2": "one half", "1/3": "one third", "1/4": "one quarter", "over": "over"},
}
MINUS = {"ar": AR_MINUS, "fr": "moins", "en": "minus"}
RANGE = {"ar": "إِلَى", "fr": "à", "en": "to"}


def _ar_plain(w: str) -> str:
    return _MARKS.sub("", w or "")


def _ar_gen(phrase: str) -> str:
    out = []
    for w in phrase.split(" "):
        for rx, rep in _GEN_RULES:
            w = rx.sub(rep, w, count=1)
        out.append(w)
    return " ".join(out)


def _ar_cased(phrase: str, c: Optional[str]) -> str:
    return _ar_gen(phrase) if c == "gen" else phrase


def _ar_prev(s: str, frm: int) -> Dict[str, Any]:
    glued = frm > 0 and s[frm - 1] != " "
    head = s[:frm].rstrip(" ")
    m = re.search("[^ ]*$", head)
    word = _ar_plain(m.group(0) if m else "")
    word = re.sub("^[«(\"]+", "", word)
    return {"word": word, "glued": glued}


def _ar_bare(w: str) -> str:
    return re.sub("^[وف]", "", w) if len(w) > 2 else w


def _ar_case_of(prev: Dict[str, Any], last: Optional[str]) -> str:
    w = prev["word"]
    if w in ("و", "ف"):
        return last or "nom"
    if prev["glued"] and re.match("^[وف]?(ب|ل|ك|لل)$", w):
        return "gen"
    if w in AR_GEN_WORDS or _ar_bare(w) in AR_GEN_WORDS:
        return "gen"
    if w in MONTHS:
        return "gen"
    return "nom"


def _ar_counted(nxt: str) -> Optional[str]:
    w = _ar_plain(nxt)
    if not w or not _AR_LETTER.match(w[0]) or w in AR_NOT_NOUN or re.match("^(ال|وال|فال)", w) or w in MONTHS:
        return None
    if w in AR_FEM or (w.endswith("ات") and w not in AR_MASC_AT):
        return "f"
    return "m"


def _read_number(s: str, i: int, L: str, last: Optional[str] = None) -> Dict[str, Any]:
    frm = j = i
    f0 = _FRACTION.match(s[i:])
    if f0 and (i == 0 or s[i - 1] not in "0123456789/"):
        F = FRACTIONS[L]
        key = "%d/%d" % (int(f0.group(1)), int(f0.group(2)))
        below = words(int(f0.group(2)), L) or ""
        say = F.get(key) or "%s %s %s" % (words(int(f0.group(1)), L), F["over"], _ar_gen(below) if L == "ar" else below)
        return {"from": frm, "to": i + len(f0.group(0)), "say": say, "gcase": None}
    while j < len(s) and _is_digit(s[j]):
        j += 1
    digits, frac, to = s[i:j], None, j
    ordinal = feminine = year = metre = False
    after = ""
    gseps = ", " if L == "en" else (" " if L in ("fr", "ar") else "")
    if gseps and len(digits) <= 3:
        k, grouped = j, digits
        gsep = s[j] if j < len(s) else ""
        while k < len(s) and gsep and gsep in gseps and s[k] == gsep and _GROUP3.match(s[k + 1:k + 5]):
            grouped += s[k + 1:k + 4]
            k += 4
        if k != j:
            digits = grouped
            to = j = k
        else:
            year = L == "en"
    elif L == "en":
        year = True
    sep = s[j] if j < len(s) else ""
    seps = ",.٫" if L == "ar" else ("," if L == "fr" else ("." if L == "en" else ""))
    if sep and sep in seps and j + 1 < len(s) and _is_digit(s[j + 1]):
        k2 = j + 1
        while k2 < len(s) and _is_digit(s[k2]):
            k2 += 1
        frac = s[j + 1:k2]
        to = k2
    rest = s[to:]
    prev = _ar_prev(s, frm) if L == "ar" else None
    n = None if len(digits) > 9 or (len(digits) > 1 and digits[0] == "0") else int(digits)
    if frac is None:
        if L == "fr":
            m = _FR_ORD.match(rest)
            if m:
                ordinal = True
                feminine = m.group(1) in ("ère", "ere", "re")
                to += len(m.group(1))
        elif L == "en":
            m = _EN_ORD.match(rest)
            if m:
                ordinal = True
                to += len(m.group(1))
        elif L == "ar":
            mm = _AR_PRE.search(s[max(0, frm - 4):frm])
            if mm:
                ordinal = True
                frm -= len(mm.group(0))
    if L == "ar":
        m3 = _AR_ERA.match(rest)
        if m3 and not ordinal:
            yearish = n is not None and frac is None and (n >= 1000 or _ar_bare(prev["word"]) in ("سنة", "سنه", "عام"))
            if m3.group(1) == "هـ" or yearish:
                after = AR_AD if m3.group(1) == "م" else AR_AH
            else:
                metre = True
            to += len(m3.group(0))
    gcase = None
    if n is None:
        say = _digit_words(digits, L)
    elif ordinal and L == "ar" and not _ar_ordinal(n):
        ws = _ar_cardinal(n).split(" ")
        ws[0] = "ال" + re.sub("ٍ$", "ِ", re.sub("ٌ$", "ُ", ws[0]))
        say = " ".join(ws)
    elif ordinal:
        say = words(n, L, ordinal=True, feminine=feminine) or words(n, L)
    elif L == "ar":
        gcase = _ar_case_of(prev, last)
        nxt = _next_word(s, to)
        if frac is None and not metre and not after and 1 <= n <= 31 and _ar_plain(nxt) in MONTHS:
            say = _ar_cased(AR_FIRST, gcase) if n == 1 else _ar_cased(_ar_ordinal(n), gcase) + " مِنْ"
        elif metre:
            if frac is not None:
                say = _ar_cardinal(n)
            elif 1 <= n <= 999:
                say = _ar_join(_ar_scale(n, AR_METRE))
            else:
                say = _ar_cardinal(n) + " مِنَ الأَمْتَارِ"
            say = _ar_cased(say, gcase)
        else:
            counted = _ar_counted(nxt) if frac is None and 3 <= n <= 10 and to < len(s) and s[to] == " " else None
            base = AR_FEM_CONSTRUCT[n] if counted == "f" else (AR_CONSTRUCT[n] if counted == "m" else _ar_cardinal(n))
            say = _ar_cased(base, gcase)
    else:
        say = words(n, L, year=year and frac is None and len(digits) == 4)
    if frac is not None:
        if (len(frac) > 1 and frac[0] == "0") or len(frac) > 9:
            fw = _digit_words(frac, L)
        else:
            fw = words(int(frac), L)
        say += " " + (AR_POINT if L == "ar" else "virgule" if L == "fr" else "point") + " " + fw
        if metre:
            say += " مِتْرٍ"
    if after:
        say += " " + after
    return {"from": frm, "to": to, "say": say, "gcase": gcase}


_ISO_DATE = re.compile("(^|[^0-9])([0-9]{4})-([0-9]{1,2})-([0-9]{1,2})(?![0-9])")
_RANGE = re.compile("(^|[^0-9-])([0-9]{1,4})-([0-9]{1,4})(?![0-9-])")
_MINUS = re.compile("(^|[\\s(«])-(?=[0-9])")


def _dashes(s: str, L: str) -> str:
    s = _ISO_DATE.sub(lambda m: "%s%s %d %d" % (m.group(1), m.group(2), int(m.group(3)), int(m.group(4))), s)
    s = _RANGE.sub(lambda m: "%s%s %s %s" % (m.group(1), m.group(2), RANGE[L], m.group(3)), s)
    return _MINUS.sub(lambda m: m.group(1) + MINUS[L] + " ", s)


def spoken(text: Any, lang: str) -> str:
    L = _lang2(lang)
    s = "" if text is None else (text if isinstance(text, str) else str(text))
    s = _str(_BIDI.sub("", _to_western(s)))
    if L not in ("ar", "fr", "en"):
        return s
    s = _dashes(s, L)
    letter = _AR_LETTER if L == "ar" else _LATIN_LETTER
    out, i, last = "", 0, None
    while i < len(s):
        c = s[i]
        if not _is_digit(c):
            out += c
            i += 1
            continue
        r = _read_number(s, i, L, last)
        if r["gcase"]:
            last = r["gcase"]
        if i - r["from"]:
            out = out[:len(out) - (i - r["from"])]
        if out and letter.match(out[-1]):
            out += " "
        out += r["say"]
        if r["to"] < len(s) and (letter.match(s[r["to"]]) or _is_digit(s[r["to"]])):
            out += " "
        i = r["to"]
    return _str(out)


# ------------------------------------------------------------------ what is read aloud

def _blanks(text: str) -> List[Dict[str, Any]]:
    return C.blanks(text)


def _cloze_text(parts: List[Any], all_: bool) -> str:
    s = ""
    for p in parts:
        if _is_obj(p) and "blank" in p:
            if all_ or p.get("hide") is not False:
                s += " " + GAP + " "
            else:
                b = p.get("blank")
                s += (b[0] if isinstance(b, list) and b and isinstance(b[0], str) else "") or ""
        elif _is_obj(p) and isinstance(p.get("text"), str):
            s += p["text"]
    return _str(s)


def _opt_text(o: Any) -> str:
    if isinstance(o, str):
        return o
    if _is_obj(o) and isinstance(o.get("text"), str):
        return o["text"]
    return ""


def _list(v: Any) -> List[Any]:
    return v if isinstance(v, list) else []


def _keys(v: Any) -> List[str]:
    return S.js_keys(v) if _is_obj(v) else []


def _lines_choice(v: Dict[str, Any], all_: bool, push: Callable[[Any], None]) -> None:
    push(v.get("question"))
    for o in _list(v.get("options")):
        push(_opt_text(o))


def _lines_classify(v: Dict[str, Any], all_: bool, push: Callable[[Any], None]) -> None:
    push(v.get("prompt"))
    groups = v.get("groups") if _is_obj(v.get("groups")) else {}
    names = _keys(groups)
    for g in names:
        push(g)
    if not all_ and isinstance(v.get("order"), list):
        for c in v["order"]:
            push(c)
        return
    for g in names:
        for m in _list(groups[g]):
            push(m)


def _lines_cloze(v: Dict[str, Any], all_: bool, push: Callable[[Any], None]) -> None:
    push(v.get("prompt"))
    text = v.get("text") if isinstance(v.get("text"), str) else ""
    has_parts = isinstance(v.get("parts"), list)
    parts = v["parts"] if (not all_ and has_parts) else _blanks(text)
    # every gap is read as "…", also one the variant shows filled in: one line per cloze, so its clip always exists
    push(_cloze_text(parts, True))
    if not all_:
        for t in _list(v.get("tiles")):
            push(t)
        return
    bank = v.get("bank")
    if bank is True or isinstance(bank, list):
        for p in _blanks(text):
            if "blank" in p and p["blank"]:
                push(p["blank"][0])
        for w in _list(bank):
            if isinstance(w, str):
                push(w.strip(C._JS_WS_CHARS))


def _lines_fact(v: Dict[str, Any], all_: bool, push: Callable[[Any], None]) -> None:
    push(v.get("front"))
    push(v.get("back"))
    push(v.get("example"))


def _lines_match(v: Dict[str, Any], all_: bool, push: Callable[[Any], None]) -> None:
    push(v.get("prompt"))
    for c in _list(v.get("columns")):
        push(c)
    pairs = [p for p in _list(v.get("pairs")) if isinstance(p, list)]
    for p in pairs:
        push(p[0] if len(p) > 0 else None)
    if not all_ and isinstance(v.get("second"), list):
        for s in v["second"]:
            push(s)
    else:
        for p in pairs:
            push(p[1] if len(p) > 1 else None)


def _lines_passage(v: Dict[str, Any], all_: bool, push: Callable[[Any], None]) -> None:
    push(v.get("title"))
    push(v.get("prompt"))
    for para in re.split(r"\n+", v.get("text") if isinstance(v.get("text"), str) else ""):
        push(para)
    if not all_ and isinstance(v.get("qs"), list):
        for q in v["qs"]:
            if not _is_obj(q):
                continue
            push(q.get("ask"))
            if q.get("kind") == "choice" and isinstance(q.get("options"), list):
                for o in q["options"]:
                    push(o)
        return
    qs = v.get("questions") if _is_obj(v.get("questions")) else {}
    for ask in _keys(qs):
        push(ask)
        if isinstance(qs[ask], list):
            for o in qs[ask]:
                push(o)
    for ask in _keys(v.get("find")):
        push(ask)


def _lines_sequence(v: Dict[str, Any], all_: bool, push: Callable[[Any], None]) -> None:
    push(v.get("prompt"))
    src = v.get("order") if (not all_ and isinstance(v.get("order"), list)) else _list(v.get("steps"))
    for s in src:
        push(s)


def _lines_truefalse(v: Dict[str, Any], all_: bool, push: Callable[[Any], None]) -> None:
    push(v.get("prompt"))
    if not all_ and isinstance(v.get("statements"), list):
        for s in v["statements"]:
            push(_opt_text(s))
        return
    for s in _list(v.get("true")):
        push(s)
    for f in _list(v.get("false")):
        push(f[0] if isinstance(f, list) and f else (None if isinstance(f, list) else f))


LINES = {"choice": _lines_choice, "classify": _lines_classify, "cloze": _lines_cloze, "fact": _lines_fact,
         "match": _lines_match, "passage": _lines_passage, "sequence": _lines_sequence, "truefalse": _lines_truefalse}


def lines(v: Any, all_: bool = False) -> List[str]:
    out: List[str] = []
    if not _is_obj(v) or not isinstance(v.get("type"), str) or v["type"] not in LINES:
        return out
    seen = set() if all_ else None

    def push(s: Any) -> None:
        s = _str(s)
        if not s:
            return
        if seen is not None:
            if s in seen:
                return
            seen.add(s)
        out.append(s)

    LINES[v["type"]](v, bool(all_), push)
    return out


def speech_text(v: Any, lang: str) -> str:
    return "\n".join(x for x in (spoken(t, lang) for t in lines(v, False)) if x)


def lesson_lang(lesson: Any) -> str:
    return (_lang2(lesson.get("lang")) if _is_obj(lesson) else "") or "ar"


def lesson_lines(lesson: Any) -> List[Dict[str, Any]]:
    out: List[Dict[str, Any]] = []
    seen = set()
    L = lesson_lang(lesson)
    for it in _list(lesson.get("items") if _is_obj(lesson) else None):
        for t in lines(it, True):
            sp = spoken(t, L)
            if not sp or sp in seen:
                continue
            seen.add(sp)
            out.append({"item": it.get("id") if _is_obj(it) and isinstance(it.get("id"), str) else None,
                        "text": t, "spoken": sp, "lang": L})
    return out


# ------------------------------------------------------------------ the request

STYLE = {
    "ar": "a calm, warm and clear female teacher reading to a 9-year-old child, in Modern Standard Arabic (fusha) "
          "with every vowel and case ending, at a slow, even pace",
    "fr": "a calm, warm and clear female teacher reading to a 9-year-old child, in standard French, at a slow, even pace",
    "en": "a calm, warm and clear female teacher reading to a 9-year-old child, in clear standard English, at a slow, "
          "even pace",
}


# A host's own voice direction (avatar.json persona.voice.style, tools/slk_avatars.py STYLE_RE): one short line of
# plain English, letters, spaces, comma, semicolon, apostrophe and hyphen only. It goes in the request's notes (the
# speech models refuse systemInstruction, and have no other field for a single speaker's style), never in the
# transcript; anything else (a line break, a heading, a colon, digits, quotes, another script) is dropped whole, so
# nothing a contributor writes there can pass for a line to say. The voice check knows the notes' words
# (tools/slk_voicecheck.py notes_heard: gemini-3.8 once read its English notes aloud).
_STYLE = re.compile("^[A-Za-z][A-Za-z ,;'-]{10,158}[a-z]$")


def clean_style(style: Any) -> str:
    return style if isinstance(style, str) and _STYLE.fullmatch(style) else ""


def notes(lang: str, style: Any = None, several: bool = False) -> str:
    L = _lang2(lang)
    out = "Style: " + STYLE.get(L, STYLE["en"]) + "."
    own = clean_style(style)
    if own:
        out += "\nCharacter: " + own + "."
    if several:
        out += ("\nRead every line of the transcript once, in order, exactly as written. "
                "After each line, stay silent for two full seconds before the next one.")
    return out


def prompt(texts: Any, lang: str, style: Any = None) -> str:
    lst = [x for x in (_str(t) for t in (texts if isinstance(texts, list) else [texts])) if x]
    return "## Director's notes\n" + notes(lang, style, len(lst) > 1) + "\n\n## Transcript:\n" + "\n\n".join(lst)


def voices() -> List[str]:
    """The voices a clip may have been recorded with: the app's (VOICES), the default, and every host's own."""
    out = list(VOICES) + [DEFAULT_VOICE]
    try:
        import slk_avatars as AV
        for spec in AV.registry().values():
            v = AV.voice_of(spec)[0]
            if v:
                out.append(v)
    except Exception:  # a broken avatar folder never hides the recorded clips
        pass
    return list(dict.fromkeys(out))


def request(texts: Any, voice: str, lang: str, style: Any = None) -> Dict[str, Any]:
    return {
        "contents": [{"parts": [{"text": prompt(texts, lang, style)}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice or DEFAULT_VOICE}}},
        },
    }


def url(model: str) -> str:
    from urllib.parse import quote
    return BASE + "models/" + quote(model, safe="-_.!~*'()") + ":generateContent"


# ------------------------------------------------------------------ audio bytes

def is_wav(b: Any) -> bool:
    return isinstance(b, (bytes, bytearray)) and len(b) >= 12 and b[:4] == b"RIFF" and b[8:12] == b"WAVE"


def _rate_of(mime: Any) -> int:
    m = re.search(r"rate=([0-9]+)", str(mime or ""), re.I)
    return int(m.group(1)) if m else 24000


def _header(data_len: int, rate: int, channels: int = 1) -> bytes:
    import struct
    return (b"RIFF" + struct.pack("<I", 36 + data_len) + b"WAVE" + b"fmt " +
            struct.pack("<IHHIIHH", 16, 1, channels, rate, rate * channels * 2, channels * 2, 16) +
            b"data" + struct.pack("<I", data_len))


def wrap(pcm: bytes, rate: int = 24000) -> bytes:
    n = len(pcm) - (len(pcm) % 2)
    return _header(n, rate or 24000, 1) + bytes(pcm[:n])


def to_wav(b: bytes, mime: Any = "") -> bytes:
    return bytes(b) if is_wav(b) else wrap(b, _rate_of(mime))


def read_wav(b: bytes) -> Dict[str, Any]:
    if not is_wav(b):
        return {"ok": False}
    import struct
    pos, rate, channels, bits, off, ln = 12, 24000, 1, 16, -1, 0
    while pos + 8 <= len(b):
        cid = b[pos:pos + 4]
        size = struct.unpack("<I", b[pos + 4:pos + 8])[0]
        if cid == b"fmt " and pos + 24 <= len(b):
            channels = struct.unpack("<H", b[pos + 10:pos + 12])[0] or 1
            rate = struct.unpack("<I", b[pos + 12:pos + 16])[0] or 24000
            bits = struct.unpack("<H", b[pos + 22:pos + 24])[0] or 16
        if cid == b"data":
            off = pos + 8
            ln = len(b) - off if (size == 0 or size == 0xFFFFFFFF or off + size > len(b)) else size
            break
        pos += 8 + size + (size % 2)
    if off < 0 or bits != 16:
        return {"ok": False}
    fb = 2 * channels
    n = ln // fb
    raw = array.array("h")
    raw.frombytes(bytes(b[off:off + n * fb]))
    if sys.byteorder == "big":  # pragma: no cover
        raw.byteswap()
    samples = raw if channels == 1 else raw[::channels]
    return {"ok": True, "rate": rate, "channels": channels, "bits": bits, "samples": samples, "duration": n / rate}


def wav(samples: Any, rate: int) -> bytes:
    a = array.array("h", samples)
    if sys.byteorder == "big":  # pragma: no cover
        a.byteswap()
    return wrap(a.tobytes(), rate)


def from_b64(s: str) -> Optional[bytes]:
    t = re.sub(r"[\s=]", "", str(s)).replace("-", "+").replace("_", "/")
    if re.search(r"[^A-Za-z0-9+/]", t):
        return None
    t += "=" * (-len(t) % 4)
    try:
        return base64.b64decode(t)
    except Exception:  # pragma: no cover
        return None


def audio_of(j: Any) -> Dict[str, Any]:
    try:
        parts = j["candidates"][0]["content"]["parts"] or []
    except (KeyError, IndexError, TypeError):
        parts = []
    chunks = []
    for p in parts if isinstance(parts, list) else []:
        d = p.get("inlineData") or p.get("inline_data") if _is_obj(p) else None
        if not _is_obj(d) or not isinstance(d.get("data"), str) or not d["data"]:
            continue
        b = from_b64(d["data"])
        if b:
            chunks.append((b, str(d.get("mimeType") or d.get("mime_type") or "")))
    if not chunks:
        return {"ok": False, "code": "no_audio"}
    if len(chunks) == 1:
        return {"ok": True, "bytes": to_wav(chunks[0][0], chunks[0][1]), "mime": chunks[0][1]}
    joined, rate = array.array("h"), 24000
    for b, mime in chunks:
        w = read_wav(to_wav(b, mime))
        if w["ok"]:
            rate = w["rate"]
            joined.extend(w["samples"])
    return {"ok": True, "bytes": wav(joined, rate), "mime": chunks[0][1]}


# ------------------------------------------------------------------ splitting one take into lines

def split(b: bytes, n: int) -> Dict[str, Any]:
    w = read_wav(b)
    if not w["ok"]:
        return {"ok": False, "reason": "not_wav", "pieces": [], "cuts": [], "found": 0}
    smp, rate = w["samples"], w["rate"]
    frame = max(1, int(rate * SPLIT["frameMs"] / 1000 + 0.5))
    F = len(smp) // frame
    sums = [sum(map(abs, smp[i * frame:(i + 1) * frame])) for i in range(F)]
    peak = max(sums) if sums else 0
    if not peak:
        return {"ok": False, "reason": "silent", "pieces": [], "cuts": [], "found": 0}
    silent = [x * 1000 <= peak * SPLIT["silentPermille"] for x in sums]
    first = silent.index(False)
    last = len(silent) - 1 - silent[::-1].index(False)
    gaps, a = [], -1
    for i in range(first, last + 1):
        if silent[i] and a < 0:
            a = i
        if not silent[i] and a >= 0:
            gaps.append({"a": a, "b": i - 1, "len": i - a})
            a = -1
    cands = [g for g in gaps if g["len"] >= SPLIT["minGap"]]
    found = len(cands) + 1
    n = max(1, int(n or 1))

    def fail(why: str) -> Dict[str, Any]:
        return {"ok": False, "reason": why, "pieces": [], "cuts": [], "found": found}

    if len(cands) < n - 1:
        return fail("count")
    srt = sorted(cands, key=lambda g: (-g["len"], g["a"]))
    chosen = srt[:n - 1]
    if n > 1:
        L1 = chosen[-1]["len"]
        if L1 < SPLIT["lineGap"]:
            return fail("count")
        if len(srt) > n - 1 and L1 * 10 < srt[n - 1]["len"] * SPLIT["ratio10"]:
            return fail("unclear")
    chosen.sort(key=lambda g: g["a"])
    pad, total = SPLIT["pad"] * frame, len(smp)
    cuts, start = [], max(0, first * frame - pad)
    for g in chosen:
        mid = (g["a"] + g["b"] + 1) * frame // 2
        cuts.append([start, min(g["a"] * frame + pad, mid)])
        start = max((g["b"] + 1) * frame - pad, mid)
    cuts.append([start, min(total, (last + 1) * frame + pad)])
    if last == F - 1:
        cuts[-1][1] = total
    return {"ok": True, "found": found, "cuts": cuts, "rate": rate,
            "pieces": [wav(smp[c[0]:c[1]], rate) for c in cuts]}


# ------------------------------------------------------------------ batches, errors

def batches(lst: List[Dict[str, Any]], batch: int = 5, chars: int = 500) -> List[List[Dict[str, Any]]]:
    mx = int(batch) if batch and batch > 0 else 5
    ch = chars if chars and chars > 0 else 500
    out, cur, size = [], [], 0
    for l in lst:
        ln = len(str(l.get("spoken") or ""))
        if cur and (len(cur) >= mx or size + ln > ch or cur[0].get("lang") != l.get("lang")):
            out.append(cur)
            cur, size = [], 0
        cur.append(l)
        size += ln
    if cur:
        out.append(cur)
    return out


def error_kind(status: int, text: Any) -> str:
    t = str(text or "")
    if not status:
        return "offline"
    if status == 400 and re.search(r"API[_ ]?KEY|api key", t, re.I):
        return "key"
    if status == 400 and re.search(r"FAILED_PRECONDITION|location is not supported|not supported in your (country|region)", t, re.I):
        return "region"
    if status in (401, 403):
        return "key"
    if status == 404:
        return "model"
    if status == 429:
        # only a 429 that names the day is the daily quota; any other one is waited out (it may pass in a minute)
        day = bool(re.search(r"PerDay|per day|per_day|daily", t, re.I))
        return "daily" if day else "minute"
    if status >= 500:
        return "busy"
    return "other"


def retry_delay(text: Any) -> Optional[int]:
    t = str(text or "")
    m = re.search(r'"retryDelay"\s*:\s*"([0-9.]+)s"', t) or re.search(r"retry in ([0-9.]+)\s*s", t, re.I)
    if not m:
        return None
    v = float(m.group(1))
    return int(v) if v == int(v) else int(v) + 1


# ------------------------------------------------------------------ the queue (command line: synchronous)

def too_long(seconds: float, spoken: str) -> bool:
    """A clip far longer than its words could take: the voice went on (a long silence, or words repeated). A slow
    reader says about 2 words a second; 3 times that, plus a margin, is never a good take."""
    words = len([w for w in re.split(r"\s+", spoken or "") if w])
    return seconds > max(20.0, 3.0 * (words / 2.0 + 1.0))


def make_clips(lines_in: List[Dict[str, Any]], voice: str, have: Callable[[str], bool],
               save: Callable[[str, bytes, Dict[str, Any]], Dict[str, Any]],
               post: Callable[[str, Dict[str, Any]], Any], sleep: Callable[[float], None],
               models: Optional[List[str]] = None, exhausted: Optional[List[str]] = None, gap_ms: int = 21000,
               batch: int = 5, chars: int = 500, max_requests: Optional[int] = None,
               busy_waits: Optional[List[int]] = None, on_progress: Optional[Callable[[Dict[str, Any]], None]] = None,
               on_request: Optional[Callable[[Dict[str, Any]], None]] = None, style: Any = None) -> Dict[str, Any]:
    """post(url, body) -> (status, text): the caller adds the key header. Same rules as SLK.voice.makeClips.
    style: a host's voice direction (clean_style), in every request's notes; the clip keys do not change with it."""
    voice = voice or DEFAULT_VOICE
    chain = list(models) if models else list(MODELS)
    waits = list(busy_waits) if busy_waits is not None else [30000, 90000]
    res: Dict[str, Any] = {"total": 0, "done": 0, "made": 0, "requests": 0, "stop": None,
                           "exhausted": list(exhausted or []), "failed": [], "splits": []}
    seen, lst = set(), []
    for l in lines_in or []:
        sp = _str(l.get("spoken")) if _is_obj(l) else ""
        L = (_lang2(l.get("lang")) if _is_obj(l) else "") or "ar"
        if not sp:
            continue
        key = clip_key(sp, voice, L)
        if key in seen:
            continue
        seen.add(key)
        lst.append({"key": key, "spoken": sp, "lang": L})
    res["total"] = len(lst)

    def progress() -> None:
        if on_progress:
            on_progress(res)

    def model() -> Optional[str]:
        for m in chain:
            if m not in res["exhausted"]:
                return m
        return None

    def call(b: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
        tries = 0
        while True:
            m = model()
            if not m:
                res["stop"] = "daily"
                return None
            if max_requests is not None and res["requests"] >= max_requests:
                res["stop"] = "budget"  # a refused call counts too
                return None
            res["requests"] += 1
            if on_request:
                on_request({"model": m, "lines": len(b), "n": res["requests"]})
            status, text = post(url(m), request([x["spoken"] for x in b], voice, b[0]["lang"], style))
            text = text or ""
            if status == 200:
                try:
                    j = json.loads(text)
                except ValueError:
                    j = None
                a = audio_of(j) if j is not None else {"ok": False}
                if a["ok"]:
                    return {"ok": True, "bytes": a["bytes"], "model": m}
                return {"ok": False, "kind": "other"}
            kind = error_kind(status, text)
            if kind in ("daily", "model"):
                res["exhausted"].append(m)
                if not model():
                    res["stop"] = "daily"
                    return None
                sleep(gap_ms / 1000.0)
                continue
            if kind in ("minute", "busy"):
                if tries >= len(waits):
                    res["stop"] = "busy"
                    return None
                d = min(90, retry_delay(text) or 30) * 1000 if kind == "minute" else waits[tries]
                tries += 1
                sleep(d / 1000.0)
                continue
            if kind in ("key", "offline", "region"):
                res["stop"] = kind
                return None
            return {"ok": False, "kind": "other"}

    missing = [l for l in lst if not have(l["key"])]
    res["done"] = len(lst) - len(missing)
    progress()
    queue = [list(b) for b in batches(missing, batch, chars)]
    first = True
    while queue and not res["stop"]:
        if max_requests is not None and res["requests"] >= max_requests:
            res["stop"] = "budget"
            break
        b = queue.pop(0)
        miss = [l for l in b if not have(l["key"])]
        res["done"] += len(b) - len(miss)
        if not miss:
            continue
        if not first:
            sleep(gap_ms / 1000.0)
        first = False
        r = call(miss)
        if r is None:
            break
        if not r["ok"]:
            if len(miss) > 1:
                queue = [[l] for l in miss] + queue
            else:
                res["failed"].append(miss[0]["key"])
            continue
        parts = split(r["bytes"], len(miss))
        res["splits"].append({"lines": len(miss), "ok": parts["ok"], "found": parts["found"],
                              "reason": parts.get("reason")})
        if not parts["ok"] and len(miss) > 1:
            queue = [[l] for l in miss] + queue
            continue
        if not parts["ok"]:
            # one line that is silent or not a WAV is never kept as a clip (it would play nothing, and never be remade)
            res["failed"].append(miss[0]["key"])
            continue
        pieces = parts["pieces"]
        long_ = [l for l, piece in zip(miss, pieces) if too_long(read_wav(piece).get("duration", 0.0), l["spoken"])]
        if long_:
            # a take the voice ran on: recorded again once, alone; still too long, never kept (the device voice reads it)
            again = [l for l in long_ if not l.get("again")]
            res["failed"] += [l["key"] for l in long_ if l.get("again")]
            queue = [[dict(l, again=True)] for l in again] + queue
            res.setdefault("too_long", []).extend(l["key"] for l in long_)
            keep = [(l, piece) for l, piece in zip(miss, pieces) if l not in long_]
        else:
            keep = list(zip(miss, pieces))
        for l, piece in keep:
            got = save(l["key"], piece, {"text": l["spoken"], "voice": voice, "lang": l["lang"], "model": r["model"]})
            if got and got.get("ok") is False:
                if got.get("code") == "quota":
                    res["stop"] = "quota"
                break
            res["done"] += 1
            res["made"] += 1
            progress()
    return res


# ------------------------------------------------------------------ clips inside a lesson file

_CLIP_PATH = re.compile(r"^assets/audio/(v[0-9a-f]{16})\.wav$")
_SOUND = re.compile(r"\.(mp3|ogg|oga|m4a|wav|opus)$", re.I)
_VOICE_NAME = re.compile(r"^[A-Z][a-z]{1,23}$")
_KEY = re.compile(r"^v[0-9a-f]{16}$")


def without_audio(lesson: Any) -> Any:
    if not _is_obj(lesson):
        return lesson
    L = copy.deepcopy(lesson)
    if _is_obj(L.get("assets")):
        for p in list(L["assets"].keys()):
            if _SOUND.search(p):
                del L["assets"][p]
        if not L["assets"]:
            del L["assets"]
    return L


def with_clips(lesson: Any, clips: List[Dict[str, Any]]) -> Any:
    L = without_audio(lesson)
    if not _is_obj(L):
        return L
    for c in clips or []:
        if not _is_obj(c) or not isinstance(c.get("key"), str) or not _KEY.match(c["key"]):
            continue
        if not _is_obj(L.get("assets")):
            L["assets"] = {}
        L["assets"]["assets/audio/" + c["key"] + ".wav"] = {
            "kind": "voice", "text": str(c.get("text") or ""), "voice": str(c.get("voice") or ""),
            "lang": str(c.get("lang") or "")}
    return L


def clips_of(lesson: Any) -> List[Dict[str, Any]]:
    out: List[Dict[str, Any]] = []
    if not _is_obj(lesson) or not _is_obj(lesson.get("assets")):
        return out
    # a clip counts only for a line of this very lesson, in its language: a file cannot bring sound for another
    # lesson's lines (the device's store keeps clips by line, for every lesson)
    own = set(l["spoken"] for l in lesson_lines(lesson))
    lang = lesson_lang(lesson)
    for p in S.js_keys(lesson["assets"]):
        m = _CLIP_PATH.match(p)
        a = lesson["assets"][p]
        if not m or not _is_obj(a) or not all(isinstance(a.get(k), str) for k in ("text", "voice", "lang")):
            continue
        if clip_key(a["text"], a["voice"], a["lang"]) != m.group(1):
            continue
        if a["lang"] != lang or a["text"] not in own or not _VOICE_NAME.match(a["voice"]):
            continue
        out.append({"path": p, "key": m.group(1), "text": a["text"], "voice": a["voice"], "lang": a["lang"]})
    return out


def folder_clips(lesson: Any, folder: str) -> Dict[str, Any]:
    """The clips of a lesson's lines found in <folder>/assets/audio/ (any known voice):
    {"lesson": lesson with the clip mapping, "assets": {path: bytes}}. Used by `slk.py pack --with-audio`."""
    import os
    found, assets = [], {}
    adir = os.path.join(folder, "assets", "audio")
    if os.path.isdir(adir):
        names = set(os.listdir(adir))
        voices = list(dict.fromkeys(VOICES + [DEFAULT_VOICE]))
        for l in lesson_lines(lesson):
            for v in voices:
                k = clip_key(l["spoken"], v, l["lang"])
                if k + ".wav" in names:
                    with open(os.path.join(adir, k + ".wav"), "rb") as fh:
                        assets["assets/audio/%s.wav" % k] = fh.read()
                    found.append({"key": k, "text": l["spoken"], "voice": v, "lang": l["lang"]})
                    break
    return {"lesson": with_clips(lesson, found) if found else without_audio(lesson), "assets": assets}
