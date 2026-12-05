"""Study Loop Kit - what `make` decides about a film by itself, and the teaching checks of `film-check` (the owner's
decisions teach-then-ask, gender, auto-pick, look-per-subject, religious-rules; contract section 8.19).
Python 3.9 stdlib only; Python side only (the film page reads the result from film.json).

    child_gender(path) -> "f" | "m" | None    the child's settings: child.json in the unit's folder, its subject's
                                              folder or subjects/ ({"gender": "f" | "m"}, no name)
    subject_of(lesson) -> "history" | …       the lesson's subject (lesson.subject, else a word of its id)
    look_for(lesson) -> style name            history museum, arabic notebook, math chalkboard, others clean
    auto_pick(outline, lesson, gender)        the rule table: one effect on at most half the beats, in place;
                                              -> [(beat id, effect)] (nothing when the script names any effect)
    teach_findings(beats, lesson)             ask_first (FAIL): a skill asked before it is taught; teach_parts
                                              (warning): a skill's explain beat without its book picture or trick
    instruction_findings(beats, lesson)       instructions (FAIL): narration that is mostly instructions to the child
    gender_findings(beats, gender)            gender (warning): a word said to the child as a boy or a girl only
    style_findings(beats, lesson)             the host talks TO the child (contract section 8.22): reads_cards (the
                                              voice reads a card word for word), third_person (explain beats that
                                              never address the child), long_line (a line over 22 words, a beat over
                                              14 s), no_hook (the film opens with no question and nothing to do)
    faith_findings(beats, lesson)             quran_picture, quran_typed, sacred_picture (FAIL), recitation (warning)
    hushed(beat, items)                       a beat no sound effect may play under (a recitation, the adhan)

A finding is {beat, rule, level: fail | warn, note, fix}, as in tools/slk_cmd_film_check.py.
"""
from __future__ import annotations

import json
import os
import re
import sys
import unicodedata
from typing import Any, Dict, List, Optional, Tuple

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_film as F  # noqa: E402

# ------------------------------------------------------------------ the child, the subject, the look


def child_gender(path: Optional[str]) -> Optional[str]:
    """"f" / "m" from the nearest child.json going up from path to the kit's subjects/ folder (the unit, its subject,
    subjects/), else None. The file holds no name; the app's Settings and the assistant write it."""
    if not path:
        return None
    d = os.path.abspath(path if os.path.isdir(path) else os.path.dirname(path))
    for _ in range(4):
        p = os.path.join(d, "child.json")
        if os.path.isfile(p):
            try:
                with open(p, encoding="utf-8") as fh:
                    g = json.load(fh).get("gender")
            except (ValueError, OSError, AttributeError):
                g = None
            if g in ("f", "m"):
                return g
        if os.path.basename(d) == "subjects":
            break
        up = os.path.dirname(d)
        if up == d:
            break
        d = up
    return None


# the same words as subjectOf in app/core/filmstage.js (the clean look's colours by subject)
SUBJECTS = [("history", r"^(hist|histoire|tarikh|تاريخ)"), ("geography", r"^(geo|جغرافيا)"),
            ("science", r"^(sci|svt|bio|علوم)"), ("math", r"^(math|رياضيات)"),
            ("islamic", r"^(islam|quran|tarbiya|تربية)"), ("arabic", r"^(arab|lugha|عربية)"),
            ("french", r"^(french|francais|français|فرنسية)$"), ("english", r"^(english|anglais|إنجليزية)$"),
            ("civic", r"^(civi|madani)")]
# a look per subject (decision look-per-subject): the museum for history, the exercise book for Arabic, the board
# for maths; science and every other subject the kit's own clean look
LOOKS = {"history": "museum", "arabic": "notebook", "math": "chalkboard", "science": "clean"}


def subject_of(lesson: Any) -> str:
    if not isinstance(lesson, dict):
        return ""
    words = ([lesson["subject"]] if isinstance(lesson.get("subject"), str) else []) + (
        lesson["id"].split("/")[1:] if isinstance(lesson.get("id"), str) else [])
    for w in words:
        w = str(w).lower()
        for name, rx in SUBJECTS:
            if re.search(rx, w):
                return name
    return ""


def look_for(lesson: Any) -> str:
    return LOOKS.get(subject_of(lesson), "clean")


# ------------------------------------------------------------------ items: teaching or asking

# display items teach (component "answer": "none": callout, diagram); a fact card and the verified Qur'an show the
# words to keep. Every other item asks the child something.
TEACH_TYPES = ("callout", "diagram", "fact", "quran")


def _reg() -> Dict[str, Any]:
    try:
        return F.registry()
    except Exception:  # a broken component folder must not break the checks
        return {}


def is_teach(item: Any, reg: Optional[Dict[str, Any]] = None) -> bool:
    if not isinstance(item, dict):
        return False
    t = item.get("type")
    if t in TEACH_TYPES:
        return True
    spec = (reg if reg is not None else _reg()).get(t) if isinstance(t, str) else None
    return isinstance(spec, dict) and spec.get("answer") == "none"


def _skills(lesson: Any) -> List[Dict[str, Any]]:
    return [s for s in (lesson.get("skills") or []) if isinstance(s, dict) and isinstance(s.get("id"), str)] \
        if isinstance(lesson, dict) else []


def _skill_name(lesson: Any, sid: str) -> str:
    for s in _skills(lesson):
        if s["id"] == sid:
            return s.get("name") if isinstance(s.get("name"), str) else sid
    return sid


def _beat_skill(b: Dict[str, Any], items: Dict[str, Any]) -> Optional[str]:
    """The skill of the beat's first item (as filmstage skillOf), else None."""
    for i in b.get("items") or []:
        it = items.get(i)
        if isinstance(it, dict) and isinstance(it.get("skill"), str):
            return it["skill"]
    return None


def _content(beats: List[Dict[str, Any]]) -> List[Tuple[int, Dict[str, Any]]]:
    """The beats between the title and the recap."""
    out = []
    for i, b in enumerate(beats):
        if (i == 0 and not b.get("items") and not F.media_list(b.get("media"))) or b.get("recap"):
            continue
        out.append((i, b))
    return out


# ------------------------------------------------------------------ teach, then ask

def _f(beat: Any, rule: str, note: str, fix: str, level: str = "fail") -> Dict[str, Any]:
    return {"beat": beat, "rule": rule, "level": level, "note": note, "fix": fix}


def teach_findings(beats: List[Dict[str, Any]], lesson: Any) -> List[Dict[str, Any]]:
    """ask_first: the first item of a skill the film shows is a question, with no rule, fact or diagram of that skill
    shown before it (in an earlier beat or earlier in the same beat). teach_parts (warning): the beat that teaches a
    skill first shows no book picture or no trick card (the owner's stations: pictures, the rule, a trick, practice)."""
    reg = _reg()
    items = F.lesson_items(lesson)
    taught: Dict[str, str] = {}
    asked: Dict[str, bool] = {}
    out: List[Dict[str, Any]] = []
    for _, b in _content(beats):
        for iid in b.get("items") or []:
            it = items.get(iid)
            if not isinstance(it, dict) or not isinstance(it.get("skill"), str):
                continue
            s = it["skill"]
            if is_teach(it, reg):
                taught.setdefault(s, b["id"])
            elif s not in taught and not asked.get(s):
                asked[s] = True
                out.append(_f(b["id"], "ask_first", "the film asks «%s» (item %s) before it teaches it: the narration "
                              "gives the task, never the rule" % (_skill_name(lesson, s), iid),
                              "Teach, then ask: put an explain beat before it: the book's picture (media) + the "
                              "skill's rule (a callout item, kind remember, the book's words) + one trick (callout "
                              "kind trick), one sentence each; add those callouts to lesson.json (new ids) if missing "
                              "(python3 slk.py card script)."))
    order = [b for _, b in _content(beats)]
    for s, bid in taught.items():
        # the station: every beat that shows the skill, and the picture-only beats right before one of them (a
        # station may spread its picture, its rule and its trick over a few short beats: one idea per beat)
        station = []
        for k, b in enumerate(order):
            if any(isinstance(items.get(i), dict) and items[i].get("skill") == s for i in b.get("items") or []):
                j = k - 1
                while j >= 0 and not order[j].get("items") and F.media_list(order[j].get("media")):
                    station.append(order[j])
                    j -= 1
                station.append(b)
        its = [items.get(i) for b in station for i in b.get("items") or []]
        # (an illustration on a beat, "art", shows the thing as a book picture does)
        pic = any(F.media_list(b.get("media")) or b.get("art") for b in station) or any(isinstance(x, dict) and (F.media_list(x.get("media")) or x.get("art")) for x in its)
        trick = any(isinstance(x, dict) and x.get("type") == "callout" and x.get("kind") == "trick" for x in its)
        miss = [w for w, ok in (("book picture or illustration", pic), ("trick card (callout kind trick)", trick)) if not ok]
        if miss:
            out.append(_f(bid, "teach_parts", "the explain beats of «%s» have no %s" % (_skill_name(lesson, s), " and no ".join(miss)),
                          "A station shows the book's picture, the rule, one example and one easy trick before it asks.", "warn"))
    return out


# the first words of an instruction to the child (normalised: no vowel marks, one alef, ة -> ه, ى -> ي, lower case,
# no accents): the components' own verbs are added from the kit (component.json "verb")
INSTRUCTION = {
    "ar": ["اضع", "اكمل", "اختار", "اختر", "ارتب", "رتب", "اصنف", "صنف", "اقرا", "اجيب", "اجب", "اربط", "اصل", "احسب",
           "اكتب", "انقل", "اسمي", "اقارن", "احول", "الون", "اسطر", "احيط", "اشطب", "ابحث", "اجد", "ضع", "اكمل", "لاحظ",
           "انظر", "اعد", "اعيد", "استمع", "اتلو", "احفظ", "اشير", "اجمع", "اطرح", "اضرب", "اقسم", "انفذ", "املا", "ارسم"],
    "fr": ["je coche", "je complete", "je choisis", "je range", "je classe", "je lis", "je reponds", "j'ecris", "je relie",
           "je recopie", "je compte", "je calcule", "j'entoure", "je souligne", "je colorie", "je trouve", "je cherche",
           "je regarde", "j'observe", "coche", "complete", "choisis", "range", "classe", "lis", "reponds", "ecris",
           "relie", "entoure", "souligne", "observe", "regarde", "calcule", "compte"],
    "en": ["i tick", "i mark", "i complete", "i choose", "i sort", "i read", "i answer", "i write", "i match", "i copy",
           "i count", "i find", "i look", "i circle", "i put", "tick", "mark", "complete", "choose", "sort", "read",
           "answer", "write", "match", "copy", "count", "find", "look", "circle", "put"],
}
INSTRUCTION_MAX_WORDS = 8  # a longer sentence that starts with a verb is usually the rule said in the first person


def norm(s: Any) -> str:
    s = unicodedata.normalize("NFKD", s if isinstance(s, str) else "")
    s = "".join(c for c in s if not unicodedata.combining(c) and c != "ـ").lower()
    for a, b in (("أ", "ا"), ("إ", "ا"), ("آ", "ا"), ("ٱ", "ا"), ("ة", "ه"), ("ى", "ي"), ("’", "'")):
        s = s.replace(a, b)
    s = re.sub(r"[«»\"“”().,;:!?؟،؛…]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def _verbs(lang: str) -> List[str]:
    out = list(INSTRUCTION.get(lang, []))
    for spec in _reg().values():
        v = spec.get("verb") if isinstance(spec, dict) else None
        if isinstance(v, dict) and isinstance(v.get(lang), str):
            w = norm(v[lang])
            w = " ".join(w.split()[:2 if lang != "ar" else 1])
            if w and w not in out:
                out.append(w)
    return out


def is_instruction(sentence: str, lang: str, prompts: Optional[List[str]] = None) -> bool:
    """A sentence that only tells the child what to do («أَضَعُ عَلامَةً…», « Je coche… »): it starts with a task verb
    and is short, or it is an item's own prompt."""
    s = norm(sentence)
    if not s:
        return False
    if prompts and s in prompts:
        return True
    words = s.split()
    if len(words) > INSTRUCTION_MAX_WORDS:
        return False
    if lang == "ar":
        first = words[0]
        first = first[1:] if len(first) > 3 and first[0] in "وف" and first[1:] in _verbs(lang) else first
        return first in _verbs(lang)
    return any(s == v or s.startswith(v + " ") for v in _verbs(lang))


def instruction_findings(beats: List[Dict[str, Any]], lesson: Any) -> List[Dict[str, Any]]:
    """instructions (FAIL): more than half of the narration's sentences between the title and the recap only tell the
    child what to do (at least 3 sentences). The screen already shows the task; the voice teaches."""
    lang = str((lesson or {}).get("lang") or "ar")[:2] if isinstance(lesson, dict) else "ar"
    items = F.lesson_items(lesson)
    prompts = [norm(it.get("prompt")) for it in items.values() if isinstance(it, dict) and isinstance(it.get("prompt"), str)]
    said, told = 0, []
    for _, b in _content(beats):
        for s in F.sentences(b.get("text")):
            said += 1
            if is_instruction(s, lang, prompts):
                told.append((b["id"], s))
    if said >= 3 and len(told) * 2 > said:
        return [_f(told[0][0], "instructions", "%d of the narration's %d sentences only tell the child what to do "
                   "(%s): the screen shows the task, the voice must teach" % (len(told), said, " · ".join(
                       "%s «%s»" % (b, s[:40]) for b, s in told[:3])),
                   "Rewrite the narration so it TEACHES: the rule in the book's words, one example, why it is so, an "
                   "easy trick; a practice beat says what to notice, not the task (python3 slk.py card script).")]
    return []


# a word said to a boy (m) or a girl (f) at the start of a sentence (normalised, with the vowel mark that tells them
# apart kept in the raw word); the first person (أَتَذَكَّرُ) or {girl|boy|unknown} forms fit every child
_TO_BOY = re.compile(r"(^|[\s«:،.!؟])(تَذَكَّرْ|اِنْتَبِهْ|انْتَبِهْ|لاحِظْ|أَحْسَنْتَ|فَكِّرْ|اُنْظُرْ|انْظُرْ|اِسْمَعْ|اسْمَعْ|"
                     r"اِعْلَمْ|اعْلَمْ|دَوْرُكَ)(?=$|[\s:،.!؟»])")
_TO_GIRL = re.compile(r"(^|[\s«:،.!؟])(تَذَكَّري|اِنْتَبِهي|انْتَبِهي|لاحِظي|أَحْسَنْتِ|فَكِّري|اُنْظُري|انْظُري|اِسْمَعي|اسْمَعي|"
                      r"اِعْلَمي|اعْلَمي|دَوْرُكِ)(?=$|[\s:،.!؟»])")


def gender_findings(beats: List[Dict[str, Any]], gender: Optional[str]) -> List[Dict[str, Any]]:
    """gender (warning): the narration says a word to a boy when the child is a girl (or to a girl when a boy), or
    to either when the kit does not know the child."""
    out = []
    for b in beats:
        t = b.get("text") if isinstance(b.get("text"), str) else ""
        boy = _TO_BOY.search(t) if gender != "m" else None
        girl = _TO_GIRL.search(t) if gender != "f" else None
        hit = boy or girl
        if hit:
            out.append(_f(b["id"], "gender", "«%s» speaks to a %s%s" % (hit.group(2), "boy" if boy else "girl",
                                                                       "" if gender else " (the kit does not know the child)"),
                          "Say it in the first person (أَتَذَكَّرُ، أَنْتَبِهُ) or in both forms: {تَذَكَّري|تَذَكَّرْ|"
                          "أَتَذَكَّرُ}; make picks the child's (subjects/child.json \"gender\").", "warn"))
    return out


# ------------------------------------------------------------------ the host talks TO the child (section 8.22)
# The narration the owner approved (his hand-made films, the pulse prototype): the host speaks to the child in the
# second person, opens with a question or something to do, gives an example from the child's life, says the rule
# naturally in short spoken lines (one idea per beat), a vivid image or a surprise, "let's count together", then the
# questions, then praise. The cards on screen are short and the voice never reads one word for word.

LINE_WORDS = 22       # a spoken line (one sentence) over this many words is hard to follow by ear
LINE_WORDS_FAIL = 34
BEAT_SECONDS = 14.0   # a beat over this many seconds of narration holds more than one idea
BEAT_SECONDS_FAIL = 24.0
CARD_MIN = 5          # a card of fewer words may be said as it is (a title, a pair of words)
READS_WARN, READS_FAIL = 0.7, 0.85
TALK_WORDS = 5        # a beat of fewer words is a label, not a line that could speak to the child
COLD_BEATS = 3        # this many explain beats, none speaking to the child: the film reads a text (FAIL)
HOOK_WORDS = 8        # an opening of fewer words is too short to judge (a warning at most)
# how a line speaks to the child, per language (normalised words: norm). Arabic: a call, an invitation, "you", a
# verb said to the child, a "we" form (لِنَنْظُرْ, نَعُدُّ مَعًا: the third form of {girl|boy|unknown})
_YOU = {
    "ar": re.compile(r"(^| )(يا|هيا|تعال|تعالي|انت|انتم|انتما|معا|هل|لن[اأيتنم]\w+|دورك|دوركم|احسنت|احسنتم|"
                     r"انظر|انظري|لاحظ|لاحظي|تخيل|تخيلي|ضع|ضعي|جرب|جربي|اسمع|اسمعي|فكر|فكري|تذكر|تذكري|انتبه|انتبهي|"
                     r"قل|قولي|عد|عدي|اقرا|اقرئي|اكمل|اكملي|اختر|اختاري|رتب|رتبي|هات|هاتي|خذ|خذي|امسك|امسكي)( |$)"),
    "fr": re.compile(r"(^| )(tu|te|toi|ton|ta|tes|t|vous|votre|vos|nous|notre|on|ensemble|regarde|imagine|ecoute|"
                     r"pose|mets|essaie|compte|observe|viens|allons|allez|souviens|rappelle|dis|montre|touche|prends|"
                     r"cherche|trouve|devine|pense|lis|bravo)( |$)"),
    "en": re.compile(r"(^| )(you|your|yours|we|our|us|let's|lets|together|look|imagine|listen|put|try|count|"
                     r"watch|come|remember|say|show|touch|take|find|guess|think|read|notice|well done)( |$)"),
}
# a word that ends with the child's «كَ / كِ / كُمْ» (قَلْبُكِ, يَدَكَ): read on the vowelled text; ذلِكَ and its kin are not
_AR_YOUR = re.compile(r"[\u0621-\u064a][\u064e\u064f\u0650]\u0643(?:[\u064e\u0650]|\u064f\u0645\u0652?)(?=$|[\s\u060c.!\u061f:\u061b\u00bb\u2026])")
_AR_NOT_YOUR = re.compile(r"(\u0630[\u064e\u0670]?\u0644\u0650\u0643|\u062a\u0650\u0644\u0652\u0643|\u0647\u064f\u0646\u0627(?:\u0644\u0650)?\u0643|\u0623\u064f\u0648\u0644\u0626\u0650\u0643)[\u064e\u0650]?$")  # ذلك تلك هناك هنالك أولئك
# an Arabic verb in a "we" form at the start of a word: نَعُدُّ, نُضاعِفُ, نَكْتَشِفُ
_AR_WE = re.compile(r"(^|[\s«:،.!؟])[وف]?[\u064e]?ن[\u064e\u064f][\u0621-\u064a][\u064e-\u0652]?[\u0621-\u064a]")
# an invitation to do something now, or a question: the hook of a film's first words
_DO = {
    "ar": re.compile(r"(^| )(هيا|تعال|تعالي|انظر|انظري|لاحظ|لاحظي|تخيل|تخيلي|ضع|ضعي|جرب|جربي|اسمع|اسمعي|فكر|فكري|"
                     r"قل|قولي|عد|عدي|امسك|امسكي|هات|هاتي|خذ|خذي|لن[اأيتنم]\w+|هل)( |$)"),
    "fr": re.compile(r"(^| )(regarde|imagine|ecoute|pose|mets|essaie|compte|observe|viens|allons|allez|dis|montre|"
                     r"touche|prends|cherche|devine|pense|sais-tu|et si|on va)( |$)"),
    "en": re.compile(r"(^| )(look|imagine|listen|put|try|count|watch|come|say|show|touch|take|guess|think|let's|"
                     r"lets|do you|did you|have you|can you|what if)( |$)"),
}
_QUESTION = re.compile("[?؟]")


def _lang_of(lesson: Any) -> str:
    l = str((lesson or {}).get("lang") or "ar")[:2] if isinstance(lesson, dict) else "ar"
    return l if l in _YOU else "en"


def addresses(text: Any, lang: str) -> bool:
    """The line speaks to the child: a question, a call or an invitation, "you / your", a "we" that takes the child
    along. Lenient on purpose (a doubt counts as speaking to the child): only a plain third-person line is False."""
    t = text if isinstance(text, str) else ""
    if _QUESTION.search(t) or _YOU[lang if lang in _YOU else "en"].search(norm(t)):
        return True
    if lang == "ar":
        if any(not _AR_NOT_YOUR.search(m.group(0)) and not _AR_NOT_YOUR.search(w)
               for w in t.split() for m in [_AR_YOUR.search(w)] if m):
            return True
        return bool(_AR_WE.search(t))
    return False


def hooks(text: Any, lang: str) -> bool:
    """The words ask something or invite the child to do something now."""
    t = text if isinstance(text, str) else ""
    return bool(_QUESTION.search(t) or _DO[lang if lang in _DO else "en"].search(norm(t)))


def _card_words(item: Any) -> List[str]:
    """The words a card shows (a callout's title and text, a fact's two sides), normalised."""
    if not isinstance(item, dict):
        return []
    if item.get("type") == "callout":
        parts = [item.get("title"), item.get("text")]
    elif item.get("type") == "fact":
        parts = [item.get("back")]
    else:
        return []
    return [w for w in norm(" ".join(x for x in parts if isinstance(x, str))).replace("=", " ").split() if w]


def _lcs(a: List[str], b: List[str]) -> int:
    """The longest run of a's words that b says in the same order (not necessarily side by side)."""
    prev = [0] * (len(b) + 1)
    for x in a:
        cur = [0]
        for j, y in enumerate(b):
            cur.append(prev[j] + 1 if x == y else max(prev[j + 1], cur[j]))
        prev = cur
    return prev[-1]


def style_findings(beats: List[Dict[str, Any]], lesson: Any) -> List[Dict[str, Any]]:
    """reads_cards: a beat's narration says most of its card's words in the card's order (FAIL from 85%, a warning
    from 70%; cards of 5 words or more). third_person: the explain beats (they teach: a rule, a fact, a picture; no
    question; 5 words or more) never speak to the child (FAIL when none of 3 or more does, a warning when most do
    not). long_line: a spoken line over 22 words or a beat over about 14 s (warnings; FAIL over 34 words or 24 s).
    no_hook: neither the title beat nor the first beat after it asks a question or invites the child to do something
    (a warning; FAIL when their 8 words or more do not speak to the child at all)."""
    out: List[Dict[str, Any]] = []
    lang = _lang_of(lesson)
    items = F.lesson_items(lesson)
    reg = _reg()
    content = _content(beats)
    explain: List[Tuple[Dict[str, Any], bool]] = []
    for _, b in content:
        text = b.get("text") if isinstance(b.get("text"), str) else ""
        its = [items[i] for i in b.get("items") or [] if isinstance(items.get(i), dict)]
        said = norm(text).split()
        # ---- the voice reads the card
        worst: Optional[Tuple[float, str]] = None
        for it in its:
            card = _card_words(it)
            if len(card) < CARD_MIN or not said:
                continue
            r = _lcs(card, said) / float(len(card))
            if r >= READS_WARN and (worst is None or r > worst[0]):
                worst = (r, it.get("id"))
        if worst:
            out.append(_f(b["id"], "reads_cards", "the voice says %d%% of card %s word for word: the child reads it "
                          "and hears it twice" % (round(worst[0] * 100), worst[1]),
                          "Keep the card short and SAY IT ANOTHER WAY: start from what the child sees or does, then "
                          "the rule in your own spoken words, the why, an example (python3 slk.py card script).",
                          "fail" if worst[0] >= READS_FAIL else "warn"))
        # ---- long lines, long beats
        longest = max([F.words(x) for x in F.sentences(text)] or [0])
        secs = F.words(text) / 2.2 + 1.5
        quran = any(it.get("type") == "quran" for it in its)
        if not quran and (longest > LINE_WORDS or secs > BEAT_SECONDS):
            what = ("a spoken line of %d words" % longest) if longest > LINE_WORDS else ("about %d s of narration" % secs)
            out.append(_f(b["id"], "long_line", "%s in one beat: too much to follow by ear" % what,
                          "One idea per beat, in short spoken lines (a line of 22 words at most, a beat of about 14 "
                          "s): cut the line in two, or split the beat (10-16 short beats for a lesson).",
                          "fail" if longest > LINE_WORDS_FAIL or secs > BEAT_SECONDS_FAIL else "warn"))
        # ---- an explain beat: it teaches and asks nothing
        teaches = bool(F.media_list(b.get("media"))) or any(is_teach(it, reg) for it in its)
        asks = b.get("quiz") == "ask" or any(not is_teach(it, reg) for it in its)
        if teaches and not asks and not quran and F.words(text) >= TALK_WORDS:
            explain.append((b, addresses(text, lang)))
    cold = [b["id"] for b, ok in explain if not ok]
    if len(explain) >= 2 and len(cold) * 2 > len(explain):
        every = len(cold) == len(explain) and len(cold) >= COLD_BEATS
        out.append(_f(cold[0], "third_person", "%d of the %d explain beats never speak to the child (%s): the film "
                      "reads a text instead of talking" % (len(cold), len(explain), ", ".join(cold[:6])),
                      "The host talks TO the child: a question, something to do now (look, put your hand, count "
                      "with me), \"you\" and \"we\"; a word said to the child in both forms {girl|boy|unknown} "
                      "(python3 slk.py card script).", "fail" if every else "warn"))
    # ---- the hook: the title beat's words or the first beat after it
    first = [b for i, b in enumerate(beats) if i == 0 and (not content or content[0][0] != 0)] + [b for _, b in content[:1]]
    opening = " ".join(b.get("text") for b in first if isinstance(b.get("text"), str))
    if content and opening.strip() and not hooks(opening, lang):
        out.append(_f(first[-1]["id"], "no_hook", "the film opens with no question and nothing for the child to do",
                      "Open with a hook: a question the child wants answered, or something to do right now (put "
                      "your hand on…, look at…, guess…), then the picture and the rule.",
                      "warn" if addresses(opening, lang) or F.words(opening) < HOOK_WORDS else "fail"))
    return out


# ------------------------------------------------------------------ the rule table (decision auto-pick)

PULSE = re.compile(r"(نبض|دقات القلب|دقه|القلب|pouls|coeur|battement|heart|pulse|heartbeat)")
MOVE = [("hop", r"(يقفز|تقفز|القفز|قفز|saute|sauter|bondit|hop|jump)", "🐇"),
        ("fly", r"(يطير|تطير|الطيران|طير|vole|voler|fly|flies)", "🐦"),
        ("crawl", r"(يزحف|تزحف|الزحف|rampe|ramper|crawl)", "🐌"),
        ("walk", r"(يمشي|تمشي|المشي|marche|marcher|walk|walks)", "🐞")]
BPM = re.compile(r"(?<![0-9])([5-9][0-9]|1[0-9][0-9])(?![0-9])")
STAMP = {"ar": {"f": "أَحْسَنْتِ!", "m": "أَحْسَنْتَ!", None: "مُمْتاز!"}, "fr": "Bravo !", "en": "Well done!"}


def _lang(lesson: Any) -> str:
    l = str((lesson or {}).get("lang") or "ar")[:2] if isinstance(lesson, dict) else "ar"
    return l if l in ("ar", "fr", "en") else "en"


# ------------------------------------------------------------------ moments found in the narration (section 8.23)

_PUNCT = "«»\"“”().,;:!?؟،؛…"
_NUM_WORDS: Dict[str, Dict[str, int]] = {}


def _numfold(w: str) -> str:
    s = norm(w).replace(" ", "")
    if re.search(r"[\u0600-\u06ff]", s):
        s = re.sub(r"^(?:و|ف)(?=.{3})", "", s)
        s = re.sub(r"ين$", "ون", s)
    return s


def number_of(token: str, lang: str) -> Optional[int]:
    """The whole number a narration word says (digits, or one word: ten, vingt, أَرْبَعون), else None."""
    t = token.strip(_PUNCT + " ")
    if re.fullmatch(r"[0-9]{1,5}", t):
        return int(t)
    lg = lang if lang in ("ar", "fr", "en") else "en"
    if lg not in _NUM_WORDS:
        import slk_voice as V
        table: Dict[str, int] = {}
        for n in list(range(0, 101)) + list(range(200, 1001, 100)):
            w = V.words(n, lg)
            if isinstance(w, str) and " " not in w.strip():
                table.setdefault(_numfold(w), n)
        _NUM_WORDS[lg] = table
    return _NUM_WORDS[lg].get(_numfold(t))


def sound_word(text: str) -> Optional[Tuple[str, int]]:
    """(the word, how many times) when the narration repeats a short sound word three times or more in a row
    («دُق، دُق، دُق!», "toc, toc, toc"): at most 4 letters, never a number."""
    toks = [t for t in re.split(r"\s+", text or "") if t.strip(_PUNCT + " ")]
    i = 0
    while i < len(toks):
        f = norm(toks[i]).replace(" ", "")
        j = i
        while j + 1 < len(toks) and norm(toks[j + 1]).replace(" ", "") == f:
            j += 1
        if j - i + 1 >= 3 and 1 < len(f) <= 4 and not re.search(r"[0-9]", f):
            return toks[i].strip(_PUNCT + " "), min(5, j - i + 1)
        i = j + 1
    return None


def counted(text: str, lang: str) -> Optional[Dict[str, Any]]:
    """{"from", "to", "step"[, "equals"]} when the narration counts: three numbers or more in a row with one step (ten,
    twenty, thirty…); then, when a later number is 2 to 10 times the last one counted, the operation («80 = 2 × 40»)."""
    toks = [t for t in re.split(r"\s+", text or "") if t.strip(_PUNCT + " ")]
    nums = [number_of(t, lang) for t in toks]
    best: Optional[Tuple[int, int]] = None
    i = 0
    while i < len(nums):
        if nums[i] is None:
            i += 1
            continue
        j = i
        while j + 1 < len(nums) and nums[j + 1] is not None and (j == i or nums[j + 1] - nums[j] == nums[i + 1] - nums[i]) \
                and nums[j + 1] > nums[j]:
            j += 1
        if j - i + 1 >= 3 and (best is None or j - i > best[1] - best[0]):
            best = (i, j)
        i = j + 1
    if not best:
        return None
    a, b = nums[best[0]], nums[best[1]]
    out: Dict[str, Any] = {"from": a, "to": b, "step": nums[best[0] + 1] - a}
    for v in nums[best[1] + 1:]:
        if v is not None and b > 0 and v > b and v % b == 0 and 2 <= v // b <= 10:
            out["equals"] = "%d = %d × %d" % (v, v // b, b)
            break
    return out


def key_words(item: Any) -> Optional[str]:
    """The words to keep of a rule or trick card: what follows its last colon, when it is short (1 to 4 words)."""
    text = item.get("text") if isinstance(item, dict) and isinstance(item.get("text"), str) else ""
    if ":" not in text and "：" not in text:
        return None
    tail = re.split(r"[:：]", text)[-1].strip().rstrip(".!؟?…").strip()
    n = len([w for w in tail.split() if w])
    return tail if 1 <= n <= 4 and len(tail) <= 34 else None


FLOW = re.compile(r"(يخرج|يذهب|ينتقل|يجري|يسري|يمر|يصل|يسافر|يرسل|يضخ)\b.*\b(الي|نحو|عبر)\b|"
                  r"\b(va|vont|circule|passe|sort|voyage|envoie|pompe)\b.*\b(vers|jusqu|dans|a travers)|"
                  r"\b(goes|go|flows|travels|moves|sends|pumps)\b.*\b(to|into|through|around)\b")


def auto_moments(outline: Dict[str, Any], lesson: Any, texts: Optional[Dict[str, str]] = None) -> List[Tuple[str, str]]:
    """After the illustrations are chosen: a path between them (dot_trail) on the first beat with a drawing whose
    narration says that something goes from one to the other, when that beat has no effect yet. In place."""
    beats = outline.get("beats") if isinstance(outline.get("beats"), list) else []
    try:
        import slk_filmkit as FK
        if "dot_trail" not in FK.registry()["effects"]:
            return []
    except Exception:
        return []
    for b in beats:
        if not isinstance(b, dict) or b.get("effect") or not b.get("art"):
            continue
        if FLOW.search(norm((texts or {}).get(b.get("id")) or b.get("text") or b.get("intent") or "")):
            b["effect"] = "dot_trail"
            b["params"] = {"from": 0, "to": 1}
            return [(b.get("id"), "dot_trail")]
    return []


def auto_pick(outline: Dict[str, Any], lesson: Any, gender: Optional[str] = None,
              texts: Optional[Dict[str, str]] = None, praise: str = "") -> List[Tuple[str, str]]:
    """When the script names no effect, give the film the rule table's effects, one per beat, on at most half the
    beats (the question beats' own effects are not counted, as in the outline's rule), in this order of value:
    parts_map on the title of a long film (3+ parts, 8+ beats); part_banner (the part's name, the book's page) on the
    first beat of each part (2+ parts; a part with no pages: wipe); timeline_train on a timeline (a beat with no book picture: the train covers the board); heartbeat where the
    lesson is about the pulse, walk_trail where it is about moving (once each, never on a beat that asks something: a
    match or an order is a question too); stamp on the recap; ken_burns on a
    beat that shows only a book picture; highlight on the rule's key word (a remember callout with a title); the
    moments of section 8.23: sound_pills where the narration repeats a short sound word three times, counter (with
    its sum) where it counts, key_pill for the short words after a rule's colon. Never on
    a question beat, a custom beat or a pause card. texts: {beat id: narration} (else the beat's text or intent).
    praise: the host's own word for the recap's stamp (its persona, tools/slk_avatars.py stamp_text; else the kit's).
    -> [(beat id, effect)]"""
    beats = outline.get("beats") if isinstance(outline.get("beats"), list) else []
    if not beats or any(isinstance(b, dict) and b.get("effect") for b in beats):
        return []
    kit = {}
    try:
        import slk_filmkit as FK
        kit = FK.registry()["effects"]
    except Exception:
        kit = {}
    items = F.lesson_items(lesson)
    lang = _lang(lesson)
    reg = _reg()
    plans = F.quiz_plan(beats, lesson, on=outline.get("quiz") is not False)
    skills = _skills(lesson)
    parts: List[str] = []
    for b in beats:
        s = _beat_skill(b, items)
        if s and s not in parts:
            parts.append(s)
    text_all = norm(" ".join([str((lesson or {}).get("title") or "")] + [str(s.get("name") or "") for s in skills]))
    want: List[Tuple[int, int, str, Dict[str, Any]]] = []  # (rank, index, effect, params)
    seen: List[str] = []
    used_topic = {"heartbeat": False, "walk_trail": False}
    last = len(beats) - 1
    for i, b in enumerate(beats):
        if not isinstance(b, dict):
            continue
        its = [items[x] for x in b.get("items") or [] if x in items]
        s = _beat_skill(b, items)
        first = bool(s) and s not in seen
        if first:
            seen.append(s)
        if b.get("effect") or (i < len(plans) and plans[i]):
            continue
        if i == 0 and not its and not F.media_list(b.get("media")):
            if len(parts) >= 3 and len(beats) >= 8:
                want.append((0, i, "parts_map", {"part": 0}))
            continue
        if i == last and i > 0 and not its and not F.media_list(b.get("media")) and not b.get("component"):
            st = STAMP[lang]
            want.append((4, i, "stamp", {"text": praise or (st[gender] if isinstance(st, dict) else st), "color": "green"}))
            continue
        # the moments the narration itself asks for (section 8.23), where the beat teaches (never beside an asking
        # item): a sound word said three times -> its pills on the beat; a count -> the big counter and its sum
        raw0 = (texts or {}).get(b.get("id")) or b.get("text") or b.get("intent") or ""
        teaches = b.get("quiz") != "ask" and not any(not is_teach(x, reg) for x in its)
        if teaches and len(its) <= 1:
            sw = sound_word(raw0)
            if sw:
                want.append((1, i, "sound_pills", {"word": sw[0], "count": sw[1]}))
                continue
            cn = counted(raw0, lang)
            if cn:
                want.append((1, i, "counter", cn))
                continue
        if first:
            if len(parts) >= 2:
                pages = next((x.get("pages") for x in skills if x["id"] == s), "")
                if isinstance(pages, str) and pages.strip():
                    want.append((1, i, "part_banner", {}))
                else:
                    want.append((1, i, "wipe" if len(seen) % 2 else "page_turn", {}))
                continue
        # a timeline: a sequence with years or dates (the train's cars are dated); never a plain order (a surah's
        # meanings, the steps of a recipe); the train hides a picture
        if any(x.get("type") == "sequence" and re.search(r"[0-9\u0660-\u0669]", json.dumps(x.get("steps") or x.get("items")
               or x.get("events") or "", ensure_ascii=False)) for x in its) and not F.media_list(b.get("media")):
            want.append((2, i, "timeline_train", {}))
            continue
        raw = (texts or {}).get(b.get("id")) or b.get("text") or b.get("intent") or ""
        said = norm(raw)
        # a topic effect takes room beside the board: never on a beat that asks something (a match, an order… that
        # has no question flow is still a question), only where the beat teaches
        asks = b.get("quiz") == "ask" or any(not is_teach(x, reg) for x in its)
        if not asks and not used_topic["heartbeat"] and (PULSE.search(said) or PULSE.search(text_all)) and PULSE.search(said):
            m = BPM.search(raw)
            used_topic["heartbeat"] = True
            # the lesson's own rate, else only the heart: never the effect's default 80, a number the book may not give
            want.append((3, i, "heartbeat", {"bpm": int(m.group(1))} if m and 40 <= int(m.group(1)) <= 180 else {"show_rate": False}))
            continue
        mv = None if asks else next(((mode, icon) for mode, rx, icon in MOVE if re.search(rx, said)), None)
        if not used_topic["walk_trail"] and mv:
            used_topic["walk_trail"] = True
            want.append((3, i, "walk_trail", {"mode": mv[0], "icon": mv[1]}))
            continue
        if F.media_list(b.get("media")) and not its:
            want.append((5, i, "ken_burns", {"move": "in"}))
            continue
        rule = next((x for x in its if x.get("type") == "callout" and x.get("kind") in ("remember", "definition")
                     and isinstance(x.get("title"), str) and 0 < len(x["title"]) <= 30), None)
        if rule:
            want.append((6, i, "highlight", {"words": [rule["title"]]}))
            continue
        # the words to keep of one rule or trick card (what follows its colon), in a big pill
        kw = key_words(its[0]) if len(its) == 1 and its[0].get("type") == "callout" and not F.media_list(b.get("media")) else None
        if kw:
            want.append((5, i, "key_pill", {"words": [kw]}))
    cap = max(1, len(beats) // 2)
    keep = sorted(want, key=lambda w: (w[0], w[1]))[:cap]
    done = []
    for _, i, name, params in sorted(keep, key=lambda w: w[1]):
        if kit and name not in kit:
            continue
        beats[i]["effect"] = name
        if params:
            beats[i]["params"] = params
        done.append((beats[i]["id"], name))
    return done


# ------------------------------------------------------------------ layouts (contract section 8.21)

# boards that fill the stage (as the host's DENSE_TYPES in app/core/filmhost.js): never in a half-board layout
DENSE_TYPES = ("compare", "source_doc", "passage", "classify", "match", "times_table", "column_arithmetic", "sequence")
RULE_TYPES = ("callout", "fact")
# stage effects that leave a layout its board (a banner, a wipe, a stamp, the camera moves); any other stage effect
# owns the board (a train of dates, a spotlight, a map): the beat keeps the plain card
LAYOUT_FX = ("part_banner", "wipe", "page_turn", "stamp", "push_in", "ken_burns")


def _notion(it: Dict[str, Any]) -> bool:
    """A card that names a notion (two of them side by side contrast): a fact, or a definition callout."""
    return it.get("type") == "fact" or (it.get("type") == "callout" and it.get("kind") == "definition")


def beat_shape(b: Dict[str, Any], i: int, n: int, items: Dict[str, Any], plan: Any, effects: Dict[str, Any],
               reg: Optional[Dict[str, Any]] = None) -> Tuple[str, bool]:
    """(the beat's shape for the layouts' "fits", whether its first picture has a crop and a size)"""
    fx = b.get("effect") if isinstance(b.get("effect"), str) else ""
    spec = effects.get(fx) if fx else None
    parts = F.beat_parts(b, items, reg)
    pics = [p for p in parts if p["kind"] == "pic"]
    its = [items[p["id"]] for p in parts if p["kind"] == "item" and isinstance(items.get(p["id"]), dict)]
    media = list(F.media_list(b.get("media")))
    for it in its:
        media += F.media_list(it.get("media"))
    first = media[0] if media else None
    cropped = bool(first and isinstance(first.get("crop"), list) and isinstance(first.get("size"), list))
    if not parts:
        return ("recap" if b.get("recap") or (i == n - 1 and i > 0) else "title"), False
    dense = any(it.get("type") in DENSE_TYPES or F.item_words(it) >= 45 for it in its)
    # a question with its book picture keeps the picture beside it (the question flow plays on any layout)
    if plan and pics and not dense and len(its) <= 3 and b.get("quiz") != "ask" and not (isinstance(spec, dict) and spec.get("target") == "stage" and fx not in LAYOUT_FX):
        return "picture", cropped
    if plan or b.get("quiz") == "ask":
        return "question", cropped
    if isinstance(spec, dict) and spec.get("target") == "stage" and fx not in LAYOUT_FX:
        return "busy", cropped
    if spec is not None and spec.get("target") == "text" and not its:
        return "busy", cropped
    if pics and not dense and len(its) <= 3:
        if not its:
            return "picture_only", cropped
        if len(its) <= 2 and all(it.get("type") in RULE_TYPES for it in its):
            return "picture_rule", cropped
        return "picture", cropped
    # a real comparison: two notions side by side (two facts or definitions); a rule and its trick, or any cards that
    # do not contrast two notions, stack calmly one under another ("rules")
    if len(its) == 2 and not pics and not dense and all(_notion(it) for it in its):
        return "two", False
    if 2 <= len(its) <= 3 and not pics and all(it.get("type") in RULE_TYPES for it in its):
        return "rules", False
    # one callout alone (a rule, a trick, a watch-out, a did-you-know): the card is the board's subject
    if len(its) == 1 and not pics and its[0].get("type") == "callout":
        return "rule", False
    return "any", cropped


def auto_layout(outline: Dict[str, Any], lesson: Any, style: Optional[str] = None) -> List[Tuple[str, str]]:
    """A layout for every beat the script left without one (film/layouts/<name>/layout.json: "fits" the beat's shape,
    "rank", "needs"), so that no two beats in a row look the same: among the layouts that fit, the best rank, less
    each time it was already used (3 a use), never the previous beat's when another fits. A named layout stays. A
    hand-made scene ("custom") gets none. On a dark look (style.json "dark") the desk's paper sheet is not used.
    -> [(beat id, layout)], in place."""
    beats = outline.get("beats") if isinstance(outline.get("beats"), list) else []
    try:
        import slk_filmkit as FK
        kit = FK.registry()
    except Exception:
        return []
    layouts = kit.get("layouts") or {}
    if not layouts:
        return []
    dark = bool((kit.get("styles") or {}).get(style or outline.get("style") or "", {}).get("dark"))
    items = F.lesson_items(lesson)
    reg = _reg()
    plans = F.quiz_plan(beats, lesson, on=outline.get("quiz") is not False, reg=reg)
    used: Dict[str, int] = {}
    prev = None
    out: List[Tuple[str, str]] = []
    for i, b in enumerate(beats):
        if not isinstance(b, dict) or b.get("effect") == "custom":
            prev = None
            continue
        if isinstance(b.get("layout"), str) and b["layout"] in layouts:
            prev = b["layout"]
            used[prev] = used.get(prev, 0) + 1
            continue
        shape, cropped = beat_shape(b, i, len(beats), items, plans[i] if i < len(plans) else None, kit.get("effects") or {}, reg)
        cand = []
        for name, spec in layouts.items():
            fits = spec.get("fits") if isinstance(spec.get("fits"), list) else []
            if shape not in fits:
                continue
            if "crop" in (spec.get("needs") or []) and not cropped:
                continue
            if dark and name == "desk":
                continue
            cand.append((int(spec.get("rank") or 9) + 3 * used.get(name, 0), name))
        if not cand:
            continue
        cand.sort()
        pick = next((nm for _, nm in cand if nm != prev), cand[0][1])
        b["layout"] = pick
        used[pick] = used.get(pick, 0) + 1
        prev = pick
        out.append((b.get("id"), pick))
    return out


# ------------------------------------------------------------------ religious rules (decision religious-rules)

# a person the kit never shows in a picture: the Prophet ﷺ (and the prophets), the angels; God is never pictured
_SACRED = re.compile(r"(النبي|النبى|الرسول|رسول الله|محمد صلى|الانبياء|نبي الله|ملاك|ملائكه|الملائكه|جبريل|ميكائيل|"
                     r"اسرافيل|عزرائيل|prophete|prophet|messager d'allah|messenger of allah|ange|anges|angel|angels|"
                     r"archange|gabriel|jibril|صوره الله|image de dieu|picture of god)")
_PLACE = re.compile(r"(مسجد|المسجد|مدينه|المدينه|قبر|روضه|mosquee|mosque|medine|medina|tombe|calligraph|خط|كتابه)")
_SACRED_ICONS = re.compile("[\U0001F47C\U0001F607]")  # 👼 😇


def hushed(beat: Dict[str, Any], items: Dict[str, Any]) -> bool:
    """A beat no sound effect plays under (tools/slk_sfx.hushed, twin of app/core/filmsfx.js)."""
    import slk_sfx as SX
    return SX.hushed(beat, {"items": list(items.values())})


def faith_findings(beats: List[Dict[str, Any]], lesson: Any) -> List[Dict[str, Any]]:
    """quran_picture (FAIL): a book picture of Qur'an verses (its alt names a surah or a verse, or the beat shows a
    quran item with a book picture); quran_typed (FAIL): verses typed into the narration or an effect's text;
    sacred_picture (FAIL): a picture or an effect's icon that shows the Prophet ﷺ, a prophet or an angel (God is never
    pictured); a picture of a place (the Prophet's mosque) is fine."""
    import slk_quran as Q
    items = F.lesson_items(lesson)
    out: List[Dict[str, Any]] = []
    try:
        data = Q.load()
    except Exception:  # no bundled text: nothing to compare with
        data = None
    for b in beats:
        bid = b.get("id")
        pics = list(F.media_list(b.get("media")))
        quran_items = [i for i in b.get("items") or [] if isinstance(items.get(i), dict) and items[i].get("type") == "quran"]
        for i in b.get("items") or []:
            if isinstance(items.get(i), dict) and items[i].get("type") != "quran":
                pics += F.media_list(items[i].get("media"))
        for m in pics:
            alt = m.get("alt") if isinstance(m.get("alt"), str) else ""
            if quran_items or Q._PICTURE_WORDS.search(alt) or (data and alt and Q.find(alt, data)):
                out.append(_f(bid, "quran_picture", "a book picture of Qur'an verses (%s): a crop cuts verses and "
                              "cannot be checked" % (alt or m.get("image")),
                              "Show the verses through the quran item only (the verified text): remove this picture; "
                              "\"items\": [\"<the quran item's id>\"] (lesson: {\"type\": \"quran\", \"surah\": n, "
                              "\"from\": a, \"to\": b})."))
                break
        for m in pics:
            alt = norm(m.get("alt"))
            if _SACRED.search(alt) and not _PLACE.search(alt):
                out.append(_f(bid, "sacred_picture", "a picture that shows «%s»" % m.get("alt"),
                              "Never a picture of the Prophet ﷺ, a prophet or an angel (nor of God): remove it; show a "
                              "place, the book's text or a callout instead."))
                break
        texts = [b.get("text") or ""] + [v for v in (b.get("params") or {}).values() if isinstance(v, str)]
        if any(_SACRED_ICONS.search(t) for t in texts):
            out.append(_f(bid, "sacred_picture", "an angel drawn by an effect's icon",
                          "Never an angel (nor a prophet) in a picture or an icon: choose another icon."))
        if data:
            runs = Q.find("\n".join(texts), data)
            if runs:
                su, a, z = runs[0]
                out.append(_f(bid, "quran_typed", "Qur'an verses (%d:%s) are typed into the narration: the voice "
                              "would read them" % (su, "%d-%d" % (a, z) if z > a else a),
                              "Never type verses into the narration: name the surah and the verse numbers, and show "
                              "the quran item (its verified text); its recitation is a recording with its credit."))
    return out
