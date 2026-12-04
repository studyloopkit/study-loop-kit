"""slk.py card - print model cards (contract sections 4 and 10). Python 3.9 stdlib only.

    python3 slk.py card classify [cloze …]   the cards of these components (names or aliases)
    python3 slk.py card --for lesson.json     only the cards for the types the lesson uses
    python3 slk.py card --all                 every card
    python3 slk.py card --index               one line per component (name: purpose), for choosing
    python3 slk.py card --lesson              the lesson format (the short form of contract section 3)
    python3 slk.py card outline | narration | effects | layouts   the film's cards (tools/slk_film.py)
    python3 slk.py card script [--host NAME] [--lang ar|fr|en]    the film script's card, with the character of the
                                              film's host (its persona: how it talks, its own lines); --host: another
                                              avatar (or none), --lang: only that language's lines
    python3 slk.py card avatars                         the films' hosts and how to add one (tools/slk_avatars.py)
    python3 slk.py card art                             the films' illustrations: the sprites of the packs (tools/slk_art.py)
    python3 slk.py card film_reply            films inside a reply to the app (the same text the paste text carries
                                              for a film / focus_film request: tools/slk_exchange.py FILM_REPLY)
    python3 slk.py card voice-key             the note on the voice key the assistant gives the parent once (ar/fr/en,
                                              tools/slk_voicekey.py; `slk.py voice-key` also says whether one is there)

`--for` starts with the lesson's own facts (id, version, language, skill ids and names, item ids in use) and the
lesson format, so a model given only that output can add items or write a sibling lesson. A model writing a new
lesson reads `card --lesson`, `card --index`, then `card <the names it picked>`.

A card is generated from component.json, at most 15 lines: the name and verb (only the lesson's language with
`--for`), the purpose (first line of the component's "card" text), the fields in a compact notation from the
schema, the rest of the "card" text, and the example as one compact JSON line. The rules common to every card
(SHARED: item envelope, the notation, hint/media, prompt, show) are printed once, at the end of the first card's
fields line. A model given only one card must write a valid item on the first try. Aliases are not printed: the
loader reads them, a model writes the name.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
from typing import Any, Dict, List

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_lesson as L  # noqa: E402
from slk_cmd_bundle import COMPONENTS_DIR  # noqa: E402

MAX_LINES = 15
MAX_IDS = 80

# The rules common to every card, printed once: at the end of the first card's fields line.
SHARED = ('ITEMS: {"id":"<new id>","skill":"<skill id>","type":"<card name>",…fields}; * = required, '
          '=x = default when left out, no type = text. Any item may add "hint" (text) and "media" {"image":"sources/<photo>","crop":[x,y,w,h]}. '
          '"prompt" (if the fields list it): instruction in the first person, like the verb by the card name (أُصَنِّفُ, never صَنِّفْ), no answer in it. '
          '`show` = how many are drawn each time: write more, so each sheet is new. '
          'Examples are tiny: write the counts asked.')

LESSON_FORMAT = """LESSON FILE: one JSON object, nothing else.
{"slk":1,"kind":"lesson","id":"dz/3ap/history/t1-d1","version":"1.0.0","title":"…","lang":"ar","dir":"rtl",
 "digits":"western","curriculum":"dz-primary","grade":"3ap","subject":"history","unit":"t1-d1",
 "license":"CC-BY-SA-4.0","authors":["…"],"reviewed_by_teacher":false,
 "skills":[{"id":"S1","name":"…","pages":"8-9","teacher_wording":"…","traps":["…"]}],"items":[…]}
- id: country/grade/subject/unit, [a-z0-9-]; one subject per lesson. version: semver from 1.0.0.
- One skill per thing exams test (name, book pages, teacher's words, traps "X, not Y",
  optional "summary": 1-3 sentences); 2+ item types each. No general knowledge.
- Item ids unique. Western digits unless "digits":"eastern". No real names, styling or "needs".
- Then: python3 slk.py check lesson.json; fix each line."""


def registry(cdir: str = COMPONENTS_DIR) -> Dict[str, Any]:
    return L.load_registry(cdir)


WORDS = {"string": "text", "integer": "int", "number": "num", "boolean": "bool", "array": "list", "object": "object"}


def _span(lo: Any, hi: Any) -> str:
    """' 2-8', ' 2+', ' ≤8' or '' for a minimum and maximum."""
    ok = lambda v: isinstance(v, int) and not isinstance(v, bool)  # noqa: E731
    if ok(lo) and ok(hi):
        return " %d" % lo if lo == hi else " %d-%d" % (lo, hi)
    if ok(lo) and lo > 1:
        return " %d+" % lo
    if ok(hi):
        return " ≤%d" % hi
    return ""


def _type_word(sch: Any, top: bool = False) -> str:
    """A compact type: text, int, bool, [text], {k:[text]}, [text,text], text|{text,image,alt}…"""
    if not isinstance(sch, dict):
        return "any"
    if isinstance(sch.get("enum"), list):
        return "|".join(json.dumps(v, ensure_ascii=False) for v in sch["enum"])
    if isinstance(sch.get("oneOf"), list):
        return "|".join(_type_word(s) for s in sch["oneOf"])
    t = sch.get("type")
    if isinstance(t, list):
        return "|".join(_type_word(dict(sch, type=x)) for x in t if isinstance(x, str))
    if t == "array":
        inner = _type_word(sch["items"]) if isinstance(sch.get("items"), dict) else "any"
        lo, hi = sch.get("minItems"), sch.get("maxItems")
        if lo == hi == 2:
            return "[%s,%s]" % (inner, inner)
        return "[%s]" % inner
    if t == "object":
        props = sch.get("properties")
        if isinstance(props, dict) and props:
            return "{" + ",".join(props) + "}"
        ap = sch.get("additionalProperties")
        if isinstance(ap, dict):
            return "{text:%s}" % _type_word(ap)
        return "{…}"
    if t == "integer" and top:
        return "int" + _span(sch.get("minimum"), sch.get("maximum"))
    return WORDS.get(t, "any") if isinstance(t, str) else "any"


def fields_line(spec: Dict[str, Any], shared: bool = True) -> str:
    sch = spec.get("schema") or {}
    props = sch.get("properties") or {}
    req = [r for r in (sch.get("required") or []) if isinstance(r, str)]
    parts = []
    for name in list(req) + [k for k in props if k not in req]:
        p = props.get(name) or {}
        word = _type_word(p, top=True)
        bit = "%s%s%s" % (name, "*" if name in req else "", "" if word == "text" else " " + word)
        if "default" in p:
            bit += " =%s" % json.dumps(p["default"], ensure_ascii=False)
        parts.append(bit)
    return "fields: " + " · ".join(parts) + (". " + SHARED if shared else "")


def purpose(spec: Dict[str, Any]) -> str:
    card = spec.get("card") or ""
    return card.strip().split("\n", 1)[0].strip()


def _verb(spec: Dict[str, Any], lang: Any = None) -> str:
    verb = spec.get("verb") or {}
    if isinstance(lang, str) and isinstance(verb.get(lang), str):
        return verb[lang]
    return " / ".join(verb[k] for k in ("ar", "fr", "en") if isinstance(verb.get(k), str))


def card_lines(spec: Dict[str, Any], shared: bool = True, lang: Any = None) -> List[str]:
    """The card: name and verb, purpose, fields, the component's own lines, the example. With shared=False the
    common rules (SHARED) are left out, for outputs that print them once; lang picks one verb."""
    text = [ln.rstrip() for ln in (spec.get("card") or "").strip().split("\n") if ln.strip()]
    lines = ["## %s (%s)" % (spec.get("name"), _verb(spec, lang)), text[0] if text else "",
             fields_line(spec, shared)]
    lines += text[1:]
    lines.append("example: " + json.dumps(spec.get("example"), ensure_ascii=False, separators=(",", ":")))
    return lines


def card_text(spec: Dict[str, Any], shared: bool = True, lang: Any = None) -> str:
    return "\n".join(card_lines(spec, shared, lang))


def cards_text(specs: List[Dict[str, Any]], lang: Any = None) -> str:
    """The first card carries the common rules (SHARED); the others leave them out, so they are read once."""
    return "\n\n".join(card_text(s, i == 0, lang) for i, s in enumerate(specs))


def index_lines(reg: Dict[str, Any]) -> List[str]:
    return ["%s: %s" % (n, purpose(reg[n])) for n in reg]


def _id_runs(ids: List[str]) -> str:
    """'a1-a6, b1, b2, c1-c4': 3 or more ids with one prefix and consecutive numbers become a range."""
    out: List[str] = []
    i = 0
    while i < len(ids):
        m = re.match(r"^(.*?)(\d+)$", ids[i])
        j = i
        if m:
            while j + 1 < len(ids):
                n = re.match(r"^(.*?)(\d+)$", ids[j + 1])
                if not (n and n.group(1) == m.group(1) and n.group(2) == str(int(m.group(2)) + j + 1 - i)
                        and not n.group(2).startswith("0")):
                    break
                j += 1
        if j - i >= 2 and not m.group(2).startswith("0"):
            out.append("%s-%s" % (ids[i], ids[j]))
        else:
            out.extend(ids[i:j + 1])
        i = j + 1
    return ", ".join(out)


def lesson_facts(lesson: Dict[str, Any]) -> str:
    """The lesson's own facts for `card --for`: id, version, language, skills, item ids in use."""
    def txt(v: Any) -> str:
        return v if isinstance(v, str) else json.dumps(v, ensure_ascii=False)
    lines = ["# THIS LESSON: %s (version %s, lang %s, digits %s)" % (
        txt(lesson.get("id")), txt(lesson.get("version")), txt(lesson.get("lang")), txt(lesson.get("digits", "western")))]
    skills = [s for s in (lesson.get("skills") or []) if isinstance(s, dict)]
    lines.append("skills: " + ("; ".join("%s = %s" % (txt(s.get("id")), txt(s.get("name"))) for s in skills)
                               or "(none yet: add them to \"skills\")"))
    ids = [it.get("id") for it in (lesson.get("items") or []) if isinstance(it, dict) and isinstance(it.get("id"), str)]
    more = ", …" if len(ids) > MAX_IDS else ""
    lines.append("item ids in use (a new item needs a new id): " + (_id_runs(ids[:MAX_IDS]) + more if ids else "none"))
    try:  # the country's local conventions (conventions/<country>.json) that differ from the usual ones, if any
        import slk_conventions as CV
        diff = CV.lines(CV.for_lesson(lesson), "rtl" if lesson.get("dir") == "rtl" or lesson.get("lang") == "ar" else "ltr")
        if diff:
            lines.append(diff)
    except Exception:
        pass
    return "\n".join(lines)


def types_of_lesson(text: str, reg: Dict[str, Any]) -> Dict[str, List[str]]:
    """{"known": [component names in first-use order], "unknown": [type texts]} for a lesson text."""
    parsed = L.parse(text)
    known: List[str] = []
    unknown: List[str] = []
    lesson = parsed.get("value") if parsed.get("ok") else None
    items = lesson.get("items") if isinstance(lesson, dict) else None
    for it in items if isinstance(items, list) else []:
        t = it.get("type") if isinstance(it, dict) else None
        if not isinstance(t, str):
            continue
        name = L.resolve_type(t, reg)
        if name is None:
            if t not in unknown:
                unknown.append(t)
        elif name not in known:
            known.append(name)
    return {"ok": lesson is not None, "known": known, "unknown": unknown,
            "lesson": lesson if isinstance(lesson, dict) else None}


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("names", nargs="*", help="component names (or aliases)")
    g = p.add_mutually_exclusive_group()
    g.add_argument("--for", dest="for_lesson", metavar="LESSON", help="only the cards a lesson needs (a file or a lesson id)")
    g.add_argument("--items", dest="items_lesson", metavar="LESSON",
                   help="one line per item of a lesson: id, type, skill, the words it shows (for a film outline)")
    g.add_argument("--all", action="store_true", help="every card")
    g.add_argument("--index", action="store_true", help="one line per component: name: purpose")
    g.add_argument("--lesson", action="store_true", help="the lesson format a model needs to write a lesson file")
    p.add_argument("--components", metavar="DIR", default=None, help="component folders (default: components/)")
    p.add_argument("--host", default=None, help="card script: the film's host whose character the card carries (an avatar, or none)")
    p.add_argument("--lang", default=None, choices=["ar", "fr", "en"], help="card script: only this language's lines of the host")


def lesson_path(arg: str) -> str:
    """A lesson file as given, or a lesson id ("dz/3ap/history/t1-d1") found under packs/ or next to here."""
    if os.path.isfile(arg):
        return arg
    try:
        import slk_film
        found = slk_film.find_lesson(arg.strip().strip("/"), os.path.join(os.getcwd(), "x"))
    except Exception:  # an odd id: the file error below says it
        found = None
    return found or arg


def item_lines(lesson: Dict[str, Any], width: int = 60) -> List[str]:
    """`card --items`: what each item shows, so an outline can pick the right ones without reading the lesson."""
    import slk_voice as V
    out = ["# ITEMS OF %s: id · type · skill · what it shows" % lesson.get("id")]
    for it in lesson.get("items") or []:
        if not isinstance(it, dict) or not isinstance(it.get("id"), str):
            continue
        try:
            words = " ".join(V.lines(it, True))
        except Exception:  # an item the voice cannot read: its prompt
            words = str(it.get("prompt") or "")
        words = " ".join(words.split())
        if len(words) > width:
            words = words[:width - 1].rstrip() + "…"
        out.append("%s · %s · %s · %s" % (it["id"], it.get("type", "?"), it.get("skill", "-"), words))
    return out


def run(args: argparse.Namespace) -> int:
    if getattr(args, "items_lesson", None):
        path = lesson_path(args.items_lesson)
        try:
            with open(path, encoding="utf-8") as fh:
                parsed = L.parse(fh.read())
        except (OSError, UnicodeDecodeError) as exc:
            sys.stderr.write("cannot read %s: %s\n" % (args.items_lesson, exc))
            return 2
        if not parsed.get("ok") or not isinstance(parsed.get("value"), dict):
            sys.stderr.write("%s does not hold a readable lesson.\n" % args.items_lesson)
            return 1
        print("\n".join(item_lines(parsed["value"])))
        return 0
    if getattr(args, "for_lesson", None):
        args.for_lesson = lesson_path(args.for_lesson)
    reg = registry(os.path.abspath(args.components) if args.components else COMPONENTS_DIR)
    if not reg:
        sys.stderr.write("No components found (components/<name>/component.json).\n")
        return 1
    if args.index:
        print("\n".join(index_lines(reg)))
        return 0
    if getattr(args, "lesson", False):
        print(LESSON_FORMAT)
        return 0
    status = 0
    head = ""
    lang = None
    if args.all:
        names = list(reg)
    elif args.for_lesson:
        try:
            with open(args.for_lesson, encoding="utf-8") as fh:
                text = fh.read()
        except (OSError, UnicodeDecodeError) as exc:
            sys.stderr.write("cannot read %s: %s\n" % (args.for_lesson, exc))
            return 2
        found = types_of_lesson(text, reg)
        if not found["ok"]:
            sys.stderr.write("%s does not hold a readable lesson.\n" % args.for_lesson)
            return 1
        names = found["known"]
        if found["unknown"]:
            sys.stderr.write("unknown item types: %s (known: %s)\n" % (", ".join(found["unknown"]), ", ".join(reg)))
            status = 1
        if not names:
            sys.stderr.write("The lesson uses no known type. Components:\n%s\n" % "\n".join(index_lines(reg)))
            return 1
        head = lesson_facts(found["lesson"]) + "\n\n" + LESSON_FORMAT + "\n\n"
        lang = found["lesson"].get("lang")
    else:
        if not args.names:
            sys.stderr.write("Name a component, or use --for LESSON, --all or --index. Components: %s\n" % ", ".join(reg))
            return 2
        names = []
        extra = []  # the film's cards (Stage 7): `card outline`, `card narration`, `card effects` (tools/slk_film.py)
        for n in args.names:
            r = L.resolve_type(n, reg)
            if r is None and n.strip().lower() == "film_reply":  # Stage 9: films in a reply (tools/slk_exchange.py)
                import slk_exchange
                extra.append(slk_exchange.FILM_REPLY)
            elif r is None and n.strip().lower() in ("voice-key", "voice_key", "voicekey"):  # the note on the key
                import slk_voicekey
                extra.append(slk_voicekey.tell_block())
            elif r is None and n.strip().lower() in ("plan", "library"):  # the revision plan (tools/slk_library.py)
                import slk_library
                extra.append(slk_library.PLAN_CARD)
            elif r is None and n.strip().lower() in ("exam", "exam_file", "mock_exam"):  # the mock exam (tools/slk_papers.py)
                import slk_papers
                extra.append(slk_papers.EXAM_CARD)
            elif r is None and n.strip().lower() in ("art", "sprites", "illustrations"):  # the films' illustrations (tools/slk_art.py)
                import slk_art
                extra.append(slk_art.card())
            elif r is None and n.strip().lower() in ("avatars", "avatar", "host"):  # the films' hosts (tools/slk_avatars.py)
                import slk_avatars
                extra.append(slk_avatars.card())
            elif r is None and n.strip().lower() == "script":  # with the host's character (its persona)
                import slk_film
                extra.append(slk_film.script_card(getattr(args, "host", None), getattr(args, "lang", None)))
            elif r is None and n.strip().lower() in ("outline", "narration", "effects", "layouts"):
                import slk_film
                extra.append(slk_film.CARDS[n.strip().lower()])
            elif r is None:
                sys.stderr.write("no component named %r; known: %s\n" % (n, ", ".join(reg)))
                status = 1
            elif r not in names:
                names.append(r)
        if extra and not names:
            print("\n\n".join(extra))
            return status
        if extra:
            head = "\n\n".join(extra) + "\n\n"
    print(head + cards_text([reg[n] for n in names], lang))
    return status


COMMAND = {"name": "card", "help": "print model cards: card <name…> | --for <lesson> | --all | --index | --lesson",
           "args": _add_args, "run": run}
