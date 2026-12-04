"""Study Loop Kit - films in Python: the twin of app/core/film.js (outline and narration checks, the storyboard
estimate) plus the cards and the two static pages that `slk.py storyboard` and `slk.py video` write (plan section 9,
contract section 8.7). Python 3.9, standard library only. Same results as the JS on tests/fixtures/film/*.json
(tests/test_film.py runs both).

    outline(text_or_obj, lesson=None, registry=None, kit=None) -> {ok, outline, accepted, rejected, repairs, errors, warnings}
        (kit: {"styles", "effects"} the outline may name; default film/ through tools/slk_filmkit.py)
    narration(text_or_obj, outline=None)             -> {ok, narration, ...}
    outline_id(outline) · film(outline, narration) · words(text) · item_words(item) · beat_seconds(beat, lesson)
    plan(outline, lesson) -> {beats: [{id, intent, items, component?, seconds}], total} · minutes(seconds)
    OUTLINE_CARD, NARRATION_CARD: the cards (`slk.py card outline` / `card narration`)
    page(kind, data, title, lang, dir) -> the HTML of a storyboard or film page: one file that works from file://,
        in the hub (an iframe) and copied anywhere, with the app's own scripts inlined (core, components, ui/film.js)
"""
from __future__ import annotations

import base64
import json
import math
import os
import re
import sys
from typing import Any, Dict, List, Optional

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_lesson as L  # noqa: E402
import slk_schema as S  # noqa: E402
import slk_voice as V  # noqa: E402

ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,24}$")
MAX_BEATS, MAX_ITEMS, INTENT_MAX, TEXT_MAX, TITLE_MAX, ITEM_WORDS_MAX = 60, 4, 200, 700, 160, 60
OUTLINE_KEYS = ["slk", "kind", "lesson", "id", "title", "style", "mode", "quiz", "host", "beats"]
BEAT_KEYS = ["id", "intent", "items", "component", "effect", "params", "custom", "media", "quiz", "layout", "art"]
MAX_MEDIA = 3
MAX_ART = 3
SAFE_PATH = re.compile(r"^(?![\\/])(?!.*(^|[\\/])\.\.([\\/]|$))(?!.*:)[^\x00]+$")
CUSTOM = "custom"  # an effect name kept for beats made by hand later (creative mode): passes through untouched
NARRATION_KEYS = ["slk", "kind", "outline", "lang", "beats"]
NBEAT_KEYS = ["id", "text"]
_WS = " \t\n\r\v\f\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"
WS_RUN = re.compile("[" + _WS + "]+")
LINE_BREAK = re.compile("[\n\r\u2028\u2029]")
BIDI_RE = re.compile("[\u202a-\u202e\u2066-\u2069]")
# JavaScript's \s, for splitting "a1, c3"
_JS_SPACE = " \t\n\r\v\f\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"
ITEM_SPLIT = re.compile("[" + _JS_SPACE + ",;\u060c\u061b]+")

OUTLINE_CARD = """## outline (a film plan, before any narration)
A film for one lesson: 6-12 beats; each is one line of intent and the lesson items it shows. No narration yet.
{"slk":1,"kind":"outline","lesson":"<lesson id>","title":"<film title>","beats":[{"id":"b1","intent":"…","items":["a1"]}]}
- beats: in teaching order; ids b1, b2… unique. A beat shows its items with the answers, step by step.
- intent: one short line for the parent (aim ≤ 120 letters; over 200 is refused), in their language: what the beat teaches.
- items: 0-3 item ids (python3 slk.py card --items <lesson> lists id, type, words); [] = title card (last beat: recap).
- component: leave it out (each item's own type draws it).
- style (optional, the film's look): %(styles)s. Default clean.
- effect (optional, a beat's motion) + params: %(effects)s.
  e.g. "effect":"kashida","params":{"word":"الزَّمان"}; on half the beats at most, rounded up (card effects).
- A beat lasts about 7-13 s (the time to say its narration): the parent sees the total, so keep it short.
- mode "creative": only when the parent asks for hand-made scenes; read skills/study-loop/references/creative-film.md first.
- Title beat first, recap beat last; one fact per beat reads best (items share its time); no child's name.
- Then: python3 slk.py storyboard outline.json --lesson <lesson.json>. The parent keeps, orders and comments."""

NARRATION_CARD = """## narration (the film's words, after the storyboard)
Words spoken over the film: one text per beat the parent KEPT, in the kept order the storyboard result gives.
{"slk":1,"kind":"narration","outline":"<the outline's lesson id>","beats":[{"id":"b1","text":"…"}]}
- Never a removed beat. A beat marked "too long": half as long. Answer each parent comment.
- text: 1-4 short sentences (≤ 60 words), in the lesson's language; Arabic fully vowelled.
- Say what the screen shows as it appears (it shows the answers step by step). Warm, simple, no names.
- Digits are fine (1954): the voice says them as words; film-check warns on a number it cannot say: write that one in words.
- Then: python3 slk.py video outline.json narration.json --lesson <lesson.json> (a film page; nothing to render)."""

SCRIPT_CARD = """## script (the default film: plan and words together, no storyboard; contract sections 8.13, 8.19, 8.22)
Write film-script.json next to lesson.json; `python3 slk.py make <unit folder>` (or `slk.py film film-script.json`) builds it.
TEACH, THEN ASK. Each skill is a station: the book's picture, the rule (a callout item, kind "remember", the book's
or teacher's words, SHORT), one example, one trick (callout kind "trick": an easy way to remember), THEN 1-2
practice beats (its questions). Missing callouts: add them to lesson.json (new ids).
{"slk":1,"kind":"script","lesson":"<lesson id>","title":"<film title>","beats":[
 {"id":"b1","items":[],"text":"<the hook>"},
 {"id":"b2","items":[],"media":{"image":"sources/p21.jpg","crop":[8,12,84,40],"alt":"<what it shows>"},"text":"<look…>"},
 {"id":"b3","items":["k1"],"text":"<the rule, said another way>"},
 {"id":"b4","items":["c1"],"text":"<what to look at>"}]}
THE VOICE IS THE HOST TALKING TO THE CHILD, never a reader of the screen. 10-16 short beats, ONE idea each:
a hook (a question, or something to do now) > an example from the child's life (the book's picture) > the rule in
short spoken lines > a vivid image or a surprise > "let's count / try together" > the questions > praise + recap.
- 2nd person: every word said TO the child in three forms {girl|boy|unknown} (the third: "we" or a neutral word);
  make picks the child's. No child's name.
- The card is short; the voice NEVER reads it word for word: it says it another way, with the why and an example.
  On a question beat: what to look at, never the answer, never only the task («أَضَعُ عَلامَةً…»).
- A line: 22 words at most. A beat: about 14 s (30 words), one part (a picture OR an item) reads best; with 2-3
  parts (4 at most), ONE SENTENCE PER PART, in order, pictures first (the screen changes part at each sentence).
Examples (the tone, not the words):
 ar «{ضَعي|ضَعْ|لِنَضَعْ} قَلَمًا في الشَّمْس. أَيْنَ ظِلُّه؟ وَلِماذا يَطولُ في المَساء؟» · «مُفاجَأَة: عِنْدَ الظُّهْرِ يَكادُ الظِّلُّ يَخْتَفي تَحْتَ القَدَمَيْن!»
 fr « Pose ta main au soleil. Tu vois son ombre ? » · « Soleil bas : l’ombre s’étire. Soleil haut : elle rétrécit. On mesure ensemble ? »
 en "Look at the lamp post in the picture. Where is its shadow?" · "Let's count the steps together: one, two, three…"
film-check FAILS (each line says the fix): a skill asked before it is taught, mostly instructions, a card read word
for word (reads_cards), explain beats that never speak to the child (third_person), a line over 34 words
(long_line), an opening with no hook (no_hook).
- Beats: title first (items []), per skill its explain beats then its practice, recap last (items []). A common
  mistake: a callout kind "careful" (pink: «X، لا Y») after the practice. items: 0-3 lesson item ids a beat shows.
- media: the BOOK'S OWN PICTURE (a photo in sources/) wherever the book shows something (tools, engravings, a map, a
  scene): {"image": path from the lesson folder, "crop": [x, y, w, h] = left, top, width, height in PERCENT of the photo,
  "alt": a few words}. ALWAYS crop to the one picture, inside its frame, leaving out captions, text and watermarks
  (read the box off the photo; a whole page is unreadable on screen; never cut through lines of text). Up to 3 per
  beat; pictures show first, then the items. Qur'an verses: the quran item only, never a picture of them.
- text: lesson language, Arabic fully vowelled. Digits are fine (the voice says them; film-check warns on one it
  cannot say: write that one in words).
- Look, effects, layouts and illustrations: make picks them (the subject's look; part banners, zooms on pictures, a
  stamp on the recap; a sound word said three times, a count or a rule's key words staged large; drawings that fit
  the words, from the unit's art/ folder or a pack; a layout per beat, each part shown when the voice names it). Name
  one only to change that (card effects, card layouts, card art)."""


def script_card(host: Optional[str] = None, lang: Optional[str] = None) -> str:
    """`card script [--host NAME] [--lang ar|fr|en]`: the script card, then the character of the film's host (its
    persona: tools/slk_avatars.py persona_block) so the narration is written in that voice. host: an avatar's name;
    None = the kit's (app/config.js filmHost, auto = the kit's own host); "none" = no character."""
    out = SCRIPT_CARD
    try:
        import slk_avatars as AV
        reg = AV.registry()
        name = AV.pick(script=host, kit=AV.kit_default(), names=sorted(reg))
        block = AV.persona_block(name, reg[name], lang) if name else ""
        others = [k for k in sorted(reg) if k != name and AV.persona(reg[k])]
    except Exception:  # a broken avatar folder must not break the card
        name, block, others = None, "", []
    if block:
        out += "\n" + block + "\n(In maths there is no host: the same way of talking, without its name and lines." + (
            " Another host: python3 slk.py card script --host %s.)" % " | ".join(others) if others else ")")
    return out


def _with_kit(card: str) -> str:
    """The outline card with the looks and effects film/ holds (one short line each)."""
    try:
        import slk_filmkit as FK
        reg = FK.registry()
    except Exception:  # a broken module folder must not break the card
        reg = {"styles": {}, "effects": {}}
    return card % {"styles": " · ".join(sorted(reg["styles"])) or "clean",
                   "effects": " · ".join(sorted(reg["effects"])) or "none"}


def _param_word(name: str, ps: Dict[str, Any]) -> str:
    t, d = ps.get("type"), ps.get("default")
    if "enum" in ps:
        what = "|".join(str(x) for x in ps["enum"])
    elif t == "integer":
        what = "%s-%s" % (ps.get("minimum", ""), ps.get("maximum", ""))
    elif t == "array":
        what = "list of ≤ %s texts" % ps.get("maxItems", "")
    elif t == "boolean":
        what = "true|false"
    else:
        what = "text ≤ %s" % ps.get("maxLength", "")
    return "%s (%s%s)" % (name, what, "" if d in ("", [], None) else ", default %s" % json.dumps(d, ensure_ascii=False))


def effects_card() -> str:
    """`card effects`: one line per look and per effect (what it does, its params), for a model choosing names."""
    try:
        import slk_filmkit as FK
        reg = FK.registry()
    except Exception:
        reg = {"styles": {}, "effects": {}}
    lines = ["## effects (optional film looks and beat motions; name them in the outline)",
             "style (film level): " + "; ".join("%s = %s" % (k, str(v.get("about", "")).rstrip(".")) for k, v in sorted(reg["styles"].items()))]
    for k, v in sorted(reg["effects"].items()):
        props = ((v.get("params") or {}).get("properties") or {})
        ps = ", ".join(_param_word(n, p) for n, p in props.items() if isinstance(p, dict))
        lines.append("- %s [%s%s]: %s%s%s" % (k, v.get("kind", ""), ", auto: question beats" if v.get("auto") else "",
                                             v.get("about", ""), (" params: " + ps) if ps else "",
                                             (" When: " + v["when"]) if isinstance(v.get("when"), str) else ""))
    lines.append("Rule table (make applies it when the script names no effect, on at most half the beats): page_turn or "
                 "wipe between parts; part_banner (the page) on a part's first beat; parts_map on the title of a long "
                 "film; push_in or ken_burns on a book-picture beat; kashida, boxed or highlight on the rule's key word; "
                 "timeline_train for timelines and order; walk_trail / heartbeat / counter / balance where the lesson is "
                 "about moving, the pulse, counting, comparing; stamp on the recap. Look per subject: history museum, "
                 "arabic notebook, math chalkboard, others clean. " +
                 "Text effects (kashida, boxed, highlight, typewriter, chalk_write) draw the beat's heading, or params.text above the "
                 "board. An unknown name is dropped with a warning. Gallery: python3 slk.py film-gallery (site/film.html). "
                 "Question beats (a choice, true/false or cloze item last in the beat) get the auto effects by themselves "
                 "(thinking time, the answer, a star; never counted in the half-the-beats rule); \"quiz\": false in the "
                 "script or outline turns them off. Sounds (whoosh, click, chime, shimmer) come with the film, quiet and sparse. "
                 "The film's host (a small character beside the board, never an effect): \"host\": \"<avatar>\" | \"none\" "
                 "at film level; python3 slk.py card avatars.")
    return "\n".join(lines)


def layouts_card() -> str:
    """`card layouts`: one line per layout (film/layouts/<name>/layout.json): what it draws, the beats it fits, when."""
    try:
        import slk_filmkit as FK
        reg = FK.registry().get("layouts") or {}
    except Exception:
        reg = {}
    lines = ["## layouts (how a beat's parts sit on the board; make picks one per beat, never the same twice in a row)"]
    for k, v in sorted(reg.items(), key=lambda kv: (kv[1].get("rank", 9), kv[0])):
        lines.append("- %s [fits: %s%s]: %s When: %s" % (k, ", ".join(v.get("fits") or []), "; needs a crop" if "crop" in
                                                     (v.get("needs") or []) else "", v.get("about", ""), v.get("when", "")))
    lines.append("Every part appears when the narration names it (one sentence per part, in order) and stays; the rule's "
                 "key words light up as the voice says them. A beat may name one: \"layout\": \"<name>\" (never needed; "
                 "an unknown name is dropped with a warning). Add one: film/layouts/<name>/ (film/README.md).")
    return "\n".join(lines)


OUTLINE_CARD = _with_kit(OUTLINE_CARD)
CARDS = {"outline": OUTLINE_CARD, "narration": NARRATION_CARD, "effects": effects_card(), "script": SCRIPT_CARD,
         "layouts": layouts_card()}


def _is_obj(v: Any) -> bool:
    return isinstance(v, dict)


def _has(o: Any, k: str) -> bool:
    return isinstance(o, dict) and k in o


def _head(s: str, n: int) -> str:
    return s[:n] + "…" if len(s) > n else s


def _got(v: Any) -> str:
    if v is None:
        return "nothing"
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, str):
        return "an empty text" if v == "" else "«" + _head(v, 40) + "»"
    if isinstance(v, (int, float)):
        return "the number " + S.fmt_num(v)
    if isinstance(v, list):
        return "a list"
    return "an object"


def _err(path: str, rule: str, expected: str, got: str, fix: str) -> Dict[str, Any]:
    return {"path": path, "rule": rule, "expected": expected, "got": got, "fix": fix}


def _join_key(p: str, k: str) -> str:
    return p + "." + k if p else str(k)


def _join_index(p: str, i: int) -> str:
    return "%s[%d]" % (p, i)


def _clean(s: str, path: str, repairs: List[dict]) -> str:
    out = s
    if BIDI_RE.search(out):
        out = BIDI_RE.sub("", out)
        repairs.append({"kind": "bidi", "path": path, "note": "direction control characters removed"})
    tr = L.trim(out)
    if tr != out:
        out = tr
        repairs.append({"kind": "trimmed", "path": path, "note": "spaces trimmed"})
    return out


def _clean_id(v: Any, path: str, repairs: List[dict]) -> Any:
    if S.is_number(v) and float(v) == math.floor(float(v)) and float(v) >= 0:
        repairs.append({"kind": "id_text", "path": path, "note": "number written as text"})
        return S.fmt_num(v)
    if not isinstance(v, str):
        return v
    s = _clean(v, path, repairs)
    if L.has_non_western(s):
        s = L.to_western(s)
        repairs.append({"kind": "digits", "path": path, "note": "Eastern digits written as 0-9"})
    return s


def _parse(inp: Any) -> Dict[str, Any]:
    p = L.parse(inp)
    if p["ok"] and _is_obj(p["value"]):
        p["repairs"] = [dict(r, note=re.sub(r"^lesson ", "found ", r["note"])) if r["kind"] == "unwrapped" else r
                        for r in p["repairs"]]
    return p


def _envelope(v: Dict[str, Any], kind: str, res: Dict[str, Any]) -> bool:
    if "slk" not in v:
        res["repairs"].append({"kind": "added", "path": "slk", "note": "\"slk\": 1 added"})
    elif not (S.is_number(v["slk"]) and float(v["slk"]) == 1):
        res["repairs"].append({"kind": "slk", "path": "slk", "note": "\"slk\" set to 1"})
    if "kind" not in v:
        res["repairs"].append({"kind": "added", "path": "kind", "note": "\"kind\": \"%s\" added" % kind})
        return True
    if isinstance(v["kind"], str) and L.trim(v["kind"]).lower() == kind:
        if v["kind"] != kind:
            res["repairs"].append({"kind": "kind", "path": "kind", "note": "\"kind\" written \"%s\"" % kind})
        return True
    res["errors"].append(_err("kind", "kind", "\"%s\"" % kind, _got(v["kind"]),
                              "Send the film outline: {\"slk\":1,\"kind\":\"outline\",…} (python3 slk.py card outline)."
                              if kind == "outline" else
                              "Send the narration: {\"slk\":1,\"kind\":\"narration\",…} (python3 slk.py card narration)."))
    return False


def _unknown(o: Dict[str, Any], known: List[str], path: str, res: Dict[str, Any]) -> None:
    for k in S.js_keys(o):
        if k not in known:
            res["warnings"].append({"path": _join_key(path, k), "note": "unknown field dropped"})


def lesson_items(lesson: Any) -> Dict[str, Any]:
    out: Dict[str, Any] = {}
    for it in (lesson.get("items") if _is_obj(lesson) and isinstance(lesson.get("items"), list) else []):
        if _is_obj(it) and isinstance(it.get("id"), str) and it["id"] not in out:
            out[it["id"]] = it
    return out


# ------------------------------------------------------------------ looks and effects (film/README.md, contract 8.10)

def _kit_of(kit: Any) -> Dict[str, Dict[str, Any]]:
    """The modules an outline may name: `kit`, else film/styles and film/effects (tools/slk_filmkit.py)."""
    if not isinstance(kit, dict):
        import slk_filmkit as FK
        kit = FK.registry()
    st, ef, av, lo = kit.get("styles"), kit.get("effects"), kit.get("avatars"), kit.get("layouts")
    return {"styles": st if isinstance(st, dict) else {}, "effects": ef if isinstance(ef, dict) else {},
            "avatars": av if isinstance(av, dict) else {}, "layouts": lo if isinstance(lo, dict) else {}}


def _names_of(o: Dict[str, Any]) -> str:
    return ", ".join(sorted(o)) if o else "none"


def _beat_look(b: Dict[str, Any], path: str, kit: Dict[str, Any], res: Dict[str, Any], look: Dict[str, Any]) -> None:
    name = None
    if "effect" in b and b["effect"] is not None and b["effect"] != "":
        en = L.trim(b["effect"]).lower() if isinstance(b["effect"], str) else None
        if en == CUSTOM or (en and en in kit["effects"]):
            name = en
        else:
            res["warnings"].append({"path": _join_key(path, "effect"), "note": "unknown effect %s dropped: the beat plays "
                                    "without one (effects: %s)" % (_got(b["effect"]), _names_of(kit["effects"]))})
    if name:
        look["effect"] = name
    if "params" in b and b["params"] is not None:
        pp = _join_key(path, "params")
        if not name:
            res["warnings"].append({"path": pp, "note": "params dropped: the beat has no effect"})
        elif not _is_obj(b["params"]):
            res["warnings"].append({"path": pp, "note": "params dropped: write them as an object {\"name\": value}"})
        elif name == CUSTOM:
            look["params"] = json.loads(json.dumps(b["params"]))
        else:
            sch = kit["effects"][name].get("params") if _is_obj(kit["effects"][name].get("params")) else {}
            props = sch.get("properties") if _is_obj(sch.get("properties")) else {}
            keep: Dict[str, Any] = {}
            for k in S.js_keys(b["params"]):
                kp = _join_key(pp, k)
                val = b["params"][k]
                if k not in props:
                    res["warnings"].append({"path": kp, "note": "unknown param dropped (%s takes: %s)" % (name, _names_of(props))})
                    continue
                if isinstance(val, str):
                    val = _clean(val, kp, res["repairs"])
                c = S.check(props[k], val, path=kp)
                if not c["valid"]:
                    res["warnings"].append({"path": kp, "note": "param dropped, its default is used: expected %s; got %s"
                                            % (c["errors"][0]["expected"], c["errors"][0]["got"])})
                    continue
                keep[k] = json.loads(json.dumps(val))
            if keep:
                look["params"] = keep
    if "custom" in b and b["custom"] is not None:
        if _is_obj(b["custom"]):
            look["custom"] = json.loads(json.dumps(b["custom"]))
        else:
            res["warnings"].append({"path": _join_key(path, "custom"), "note": "custom dropped: write it as an object"})
    # a beat's layout (film/layouts/<name>/, contract section 8.21): make picks one by itself; a script may name one
    if "layout" in b and b["layout"] is not None and b["layout"] != "":
        ln = L.trim(b["layout"]).lower() if isinstance(b["layout"], str) else None
        if ln and ln in kit["layouts"]:
            look["layout"] = ln
        else:
            res["warnings"].append({"path": _join_key(path, "layout"), "note": "unknown layout %s dropped: make picks one "
                                    "(layouts: %s)" % (_got(b["layout"]), _names_of(kit["layouts"]))})
    # a beat's own question flow (a review film, contract section 8.20): false = none on this beat; "ask" = a mock
    # exam's question (the item as on paper, the thinking time, no answer)
    if "quiz" in b and b["quiz"] is not None:
        if b["quiz"] is False or b["quiz"] == "ask":
            look["quiz"] = b["quiz"]
        else:
            res["warnings"].append({"path": _join_key(path, "quiz"), "note": "quiz %s dropped: write false (no question "
                                    "flow on this beat) or \"ask\" (a mock exam's question)" % _got(b["quiz"])})


def _new(key: str) -> Dict[str, Any]:
    return {"ok": False, key: None, "accepted": [], "rejected": [], "repairs": [], "errors": [], "warnings": []}


def _beat_id(b: Dict[str, Any], i: int, path: str, taken: Dict[str, bool], res: Dict[str, Any], errs: List[dict],
             auto: bool) -> Optional[str]:
    p = _join_key(path, "id")
    if "id" not in b or b["id"] == "" or b["id"] is None:
        if not auto:
            errs.append(_err(p, "required", "a beat id of the outline", "nothing",
                             "Give each beat the id it has in the outline (b1, b2…)."))
            return None
        bid = "auto-%d" % (i + 1)
        while bid in taken:
            bid += "x"
        res["repairs"].append({"kind": "auto_id", "path": p, "note": "missing id set to " + bid})
        return bid
    v = _clean_id(b["id"], p, res["repairs"])
    if not isinstance(v, str) or not ID_RE.match(v):
        errs.append(_err(p, "pattern", "an id of 1-24 letters A-Z, digits, - or _ (b1, b2…)", _got(v),
                         "Name the beat b1, b2… (Latin letters and digits only)."))
        return None
    if v in taken:
        errs.append(_err(p, "unique", "an id no other beat has", _got(v), "Give this beat its own id; ids are never used twice."))
        return None
    return v


def outline(inp: Any, lesson: Any = None, registry: Any = None, kit: Any = None) -> Dict[str, Any]:
    res = _new("outline")
    p = _parse(inp)
    if not p["ok"] or not _is_obj(p["value"]):
        res["errors"].append(_err("", "unreadable", "one JSON object {\"slk\":1,\"kind\":\"outline\",…}",
                                  _got(p["value"]) if p["ok"] else "text that is not JSON",
                                  "Send the outline as one JSON object (python3 slk.py card outline)."))
        return res
    res["repairs"] = list(p["repairs"])
    v = p["value"]
    lesson = lesson if _is_obj(lesson) else None
    reg = registry if isinstance(registry, dict) else {}
    if not _envelope(v, "outline", res):
        return res
    out: Dict[str, Any] = {"slk": 1, "kind": "outline"}

    lid = _clean_id(v["lesson"], "lesson", res["repairs"]) if "lesson" in v else None
    file_id = lesson.get("id") if lesson and isinstance(lesson.get("id"), str) else None
    if not isinstance(lid, str) or lid == "":
        if file_id:
            lid = file_id
            res["repairs"].append({"kind": "added", "path": "lesson", "note": "lesson id taken from the lesson file"})
        else:
            res["errors"].append(_err("lesson", "required", "the lesson id (\"dz/3ap/history/t1-d1\")", _got(v.get("lesson")),
                                      "Write the id of the lesson the film is about."))
            lid = None
    elif file_id and lid != file_id:
        res["errors"].append(_err("lesson", "lesson", "the id of the lesson file (%s)" % file_id, _got(lid),
                                  "Write the outline for this lesson's id, or give the lesson it was written for."))
    if lid is not None:
        out["lesson"] = lid

    if "id" in v:
        oid = _clean_id(v["id"], "id", res["repairs"])
        if isinstance(oid, str) and oid != "":
            out["id"] = oid
        else:
            res["repairs"].append({"kind": "dropped", "path": "id", "note": "an id that is not a text was dropped"})
    if "title" in v:
        if isinstance(v["title"], str) and L.trim(v["title"]) != "":
            title = WS_RUN.sub(" ", _clean(v["title"], "title", res["repairs"]))
            if len(title) > TITLE_MAX:
                title = title[:TITLE_MAX]
                res["repairs"].append({"kind": "cut", "path": "title", "note": "title cut to %d letters" % TITLE_MAX})
            out["title"] = title
        else:
            res["repairs"].append({"kind": "dropped", "path": "title",
                                   "note": "an empty title or one that is not a text was dropped"})
    kits = _kit_of(kit)
    if "style" in v and v["style"] is not None and v["style"] != "":
        sn = L.trim(v["style"]).lower() if isinstance(v["style"], str) else None
        if sn and sn in kits["styles"]:
            out["style"] = sn
        else:
            res["warnings"].append({"path": "style", "note": "unknown style %s dropped: the clean look is used (styles: %s)"
                                    % (_got(v["style"]), _names_of(kits["styles"]))})
    # creative mode (contract section 8.11): the only mode; "effect": "custom" beats may then carry a hand-made scene
    if "mode" in v and v["mode"] is not None and v["mode"] != "":
        if isinstance(v["mode"], str) and L.trim(v["mode"]).lower() == "creative":
            out["mode"] = "creative"
        else:
            res["warnings"].append({"path": "mode", "note": "mode %s dropped: the only mode is \"creative\" (custom scenes, "
                                    "the parent approves)" % _got(v["mode"])})
    # the question effects (app/core/filmstage.js quizPlan; quiz_plan here) are on by default; false turns them off
    if "quiz" in v and v["quiz"] is not None:
        if v["quiz"] is False:
            out["quiz"] = False
        elif v["quiz"] is not True:
            res["warnings"].append({"path": "quiz", "note": "quiz %s dropped: write false to turn the question effects "
                                    "off (on by default)" % _got(v["quiz"])})
    # the film's host (contract section 8.18): an avatar's name, "none", or "auto" (the kit's choice, as when left out)
    if "host" in v and v["host"] is not None and v["host"] != "":
        hn = L.trim(v["host"]).lower() if isinstance(v["host"], str) else None
        if hn and (hn in ("none", "auto") or hn in kits["avatars"]):
            out["host"] = hn
        else:
            res["warnings"].append({"path": "host", "note": "unknown host %s dropped: the kit's choice is used (write none, "
                                    "auto or an avatar: %s)" % (_got(v["host"]), _names_of(kits["avatars"]))})
    _unknown(v, OUTLINE_KEYS, "", res)

    beats_in = v.get("beats")
    if not isinstance(beats_in, list) or not beats_in:
        res["errors"].append(_err("beats", "required", "a list of 1-%d beats" % MAX_BEATS, _got(beats_in),
                                  "List the beats: [{\"id\":\"b1\",\"intent\":\"…\",\"items\":[\"a1\"]}, …]."))
        return res

    items = lesson_items(lesson) if lesson else None
    taken: Dict[str, bool] = {}
    beats: List[Dict[str, Any]] = []
    written: Dict[str, bool] = {}
    for b in beats_in:
        if _is_obj(b) and isinstance(b.get("id"), str):
            written[L.trim(b["id"])] = True
    for i, b in enumerate(beats_in):
        path = _join_index("beats", i)
        errs: List[dict] = []

        def reject(bid: Any) -> None:
            res["rejected"].append({"id": bid, "index": i, "errors": errs})

        if not _is_obj(b):
            errs.append(_err(path, "type", "a beat object {\"id\",\"intent\",\"items\"}", _got(b), "Write each beat as an object."))
            reject(None)
            continue
        if i >= MAX_BEATS:
            errs.append(_err(path, "maxItems", "at most %d beats" % MAX_BEATS, "beat %d" % (i + 1),
                             "Keep the film to %d beats or fewer." % MAX_BEATS))
            reject(b["id"] if isinstance(b.get("id"), str) else None)
            continue
        auto_taken = dict(written)
        auto_taken.update(taken)
        explicit = "id" in b and b["id"] != "" and b["id"] is not None
        bid = _beat_id(b, i, path, taken if explicit else auto_taken, res, errs, True)
        if bid is None:
            reject(b["id"] if isinstance(b.get("id"), str) else None)
            continue

        intent = b.get("intent")
        ip = _join_key(path, "intent")
        if not isinstance(intent, str) or L.trim(intent) == "":
            errs.append(_err(ip, "required", "one line saying what the beat teaches", _got(intent),
                             "Add \"intent\": one line for the parent (what this beat shows)."))
        else:
            intent = _clean(intent, ip, res["repairs"])
            if LINE_BREAK.search(intent):
                res["repairs"].append({"kind": "one_line", "path": ip, "note": "intent written on one line"})
            intent = WS_RUN.sub(" ", intent)
            if len(intent) > INTENT_MAX:
                errs.append(_err(ip, "maxLength", "one line of at most %d letters" % INTENT_MAX, "%d letters" % len(intent),
                                 "Shorten the intent to one line; the narration comes later."))

        lst: List[str] = []
        lp = _join_key(path, "items")
        its = b.get("items")
        if its is None:
            its = []
        if isinstance(its, str):
            its = [] if L.trim(its) == "" else [x for x in ITEM_SPLIT.split(L.trim(its)) if x]
            res["repairs"].append({"kind": "items_list", "path": lp, "note": "items written as a list"})
        elif S.is_number(its):
            its = [its]
            res["repairs"].append({"kind": "items_list", "path": lp, "note": "items written as a list"})
        if not isinstance(its, list):
            errs.append(_err(lp, "type", "a list of item ids [\"a1\",\"c3\"]", _got(its),
                             "Write items as a list of the lesson's item ids."))
        else:
            for k, x in enumerate(its):
                xp = _join_index(lp, k)
                s = _clean_id(x, xp, res["repairs"])
                if not isinstance(s, str) or s == "":
                    errs.append(_err(xp, "type", "an item id of the lesson", _got(s), "Write the item's id as text (\"a1\")."))
                    continue
                if s in lst:
                    res["repairs"].append({"kind": "duplicate", "path": xp, "note": "the same item twice: kept once"})
                    continue
                if items is not None and s not in items:
                    errs.append(_err(xp, "item", "an item id of lesson %s" % (lesson.get("id") or "(this lesson)"), _got(s),
                                     "Use an id the lesson has (python3 slk.py card --for <lesson> lists them)."))
                    continue
                lst.append(s)
            if len(lst) > MAX_ITEMS:
                errs.append(_err(lp, "maxItems", "at most %d items in a beat" % MAX_ITEMS, "%d items" % len(lst),
                                 "Split this beat in two, or show fewer items."))

        comp = None
        if "component" in b and b["component"] is not None and b["component"] != "":
            cp = _join_key(path, "component")
            name = L.trim(b["component"]) if isinstance(b["component"], str) else None
            resolved = None if name is None else ("title" if name.lower() == "title" else L.resolve_type(name, reg))
            if resolved is None:
                res["warnings"].append({"path": cp, "note": "unknown component %s dropped: the items' own type draws them"
                                        % _got(b["component"])})
            elif (len(lst) > 0) if resolved == "title" else (items is not None and any(
                    items[x].get("type") != resolved and L.resolve_type(items[x].get("type"), reg) != resolved for x in lst)):
                res["warnings"].append({"path": cp, "note": "component %s dropped: it does not draw every item of this beat "
                                        "(each item's own type draws it)" % resolved})
            else:
                comp = resolved
        look: Dict[str, Any] = {}
        _beat_look(b, path, kits, res, look)
        _unknown(b, BEAT_KEYS, path, res)
        med = beat_media(b, path, res, errs)
        arts = beat_art(b, path, res)

        if errs:
            reject(bid)
            continue
        taken[bid] = True
        beat: Dict[str, Any] = {"id": bid, "intent": intent, "items": lst}
        if comp:
            beat["component"] = comp
        for k in ("effect", "params", "custom", "quiz", "layout"):
            if k in look:
                beat[k] = look[k]
        if med:
            beat["media"] = med
        if arts:
            beat["art"] = arts
        beats.append(beat)
        res["accepted"].append(bid)
    out["beats"] = beats
    _busy(beats, res)
    res["outline"] = out
    res["ok"] = len(beats) > 0 and not any(e["rule"] in ("unreadable", "kind") for e in res["errors"])
    return res


_ART_NAME = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,40}(/[A-Za-z0-9][A-Za-z0-9_-]{0,40})?\Z")


def _num(v: Any) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool) and v == v and v not in (float("inf"), float("-inf"))


def _unit01(v: Any) -> bool:
    return isinstance(v, list) and len(v) == 2 and all(_num(x) and 0 <= x <= 1 for x in v)


def beat_art(b: Dict[str, Any], path: str, res: Dict[str, Any]) -> List[Dict[str, Any]]:
    """A beat's illustrations (contract §8.23): "art": [{"sprite": "<name>", "side"?, "size"?, "at"?, "when"?, "glow"?,
    "beat"?, "flip"?}] (a name alone is fine), at most 3; a bad one is dropped with a warning. Twin of beatArt in
    app/core/film.js."""
    out: List[Dict[str, Any]] = []
    if "art" not in b or b["art"] is None:
        return out
    ap = _join_key(path, "art")
    many = isinstance(b["art"], list)
    for k, a in enumerate(b["art"] if many else [b["art"]]):
        pp = _join_index(ap, k) if many else ap
        o = {"sprite": a} if isinstance(a, str) else a
        nm = L.trim(o["sprite"]) if _is_obj(o) and isinstance(o.get("sprite"), str) else ""
        if not _ART_NAME.match(nm):
            res["warnings"].append({"path": pp, "note": 'illustration dropped: write {"sprite": "<name>"} (python3 slk.py card art)'})
            continue
        if len(out) >= MAX_ART:
            res["warnings"].append({"path": pp, "note": "illustration dropped: at most %d on a beat" % MAX_ART})
            continue
        x: Dict[str, Any] = {"sprite": nm}
        if o.get("side") in ("start", "end"):
            x["side"] = o["side"]
        if _num(o.get("size")) and 0.15 <= o["size"] <= 1:
            x["size"] = o["size"]
        if _unit01(o.get("at")):
            x["at"] = [o["at"][0], o["at"][1]]
        if isinstance(o.get("when"), str) and L.trim(o["when"]) != "" and len(L.trim(o["when"])) <= 40:
            x["when"] = L.trim(o["when"])
        if isinstance(o.get("glow"), bool):
            x["glow"] = o["glow"]
        elif _unit01(o.get("glow")):
            x["glow"] = [o["glow"][0], o["glow"][1]]
        if isinstance(o.get("beat"), bool):
            x["beat"] = o["beat"]
        if isinstance(o.get("flip"), bool):
            x["flip"] = o["flip"]
        out.append(x)
    return out


def beat_media(b: Dict[str, Any], path: str, res: Dict[str, Any], errs: List[dict]) -> List[Dict[str, Any]]:
    """A beat's book pictures (contract §8.13): one or a list of up to 3, each checked by slk_lesson.media, the path a
    photo next to the lesson file -> the accepted pictures as a list. Twin of beatMedia in app/core/film.js."""
    out: List[Dict[str, Any]] = []
    if "media" not in b or b["media"] is None:
        return out
    mp = _join_key(path, "media")
    many = isinstance(b["media"], list)
    lst = b["media"] if many else [b["media"]]
    if len(lst) > MAX_MEDIA:
        errs.append(_err(mp, "maxItems", "at most %d pictures in a beat" % MAX_MEDIA, "%d pictures" % len(lst),
                         "Split this beat in two, or show fewer pictures."))
        return out
    for k, m in enumerate(lst):
        pp = _join_index(mp, k) if many else mp
        r = L.media(m, pp, res["repairs"])
        bad = list(r["errors"])
        img = r["value"].get("image") if isinstance(r["value"], dict) else None
        if not bad and (not isinstance(img, str) or L.trim(img) == "" or not SAFE_PATH.match(img)):
            bad.append(_err(_join_key(pp, "image"), "path", 'a photo next to the lesson file ("sources/p21.jpg")', _got(img),
                            "Copy the photo into the lesson's folder (sources/) and write its path from there."))
        if bad:
            errs.extend(bad)
            continue
        out.append(r["value"])
    return out


def media_list(m: Any) -> List[Dict[str, Any]]:
    lst = m if isinstance(m, list) else [m] if isinstance(m, dict) else []
    return [x for x in lst if isinstance(x, dict) and isinstance(x.get("image"), str) and x["image"] != ""]


def _busy(beats: List[Dict[str, Any]], res: Dict[str, Any]) -> None:
    """The card's rule "effects on half the beats at most": a warning (the effects are kept; the parent sees a busy film)."""
    fx = [b["id"] for b in beats if isinstance(b.get("effect"), str) and b["effect"] != CUSTOM]
    most = (len(beats) + 1) // 2
    if len(fx) > most:
        res["warnings"].append({"path": "beats", "note": "effects on %d of %d beats (%s): half the beats at most (%d); "
                                "a busy film tires the eye, remove the weakest" % (len(fx), len(beats), ", ".join(fx), most)})


def outline_id(o: Any) -> Optional[str]:
    if not _is_obj(o):
        return None
    if isinstance(o.get("id"), str) and o["id"]:
        return o["id"]
    return o["lesson"] if isinstance(o.get("lesson"), str) else None


def narration(inp: Any, outline: Any = None) -> Dict[str, Any]:  # noqa: C901 - one reader, like the JS
    res = _new("narration")
    p = _parse(inp)
    if not p["ok"] or not _is_obj(p["value"]):
        res["errors"].append(_err("", "unreadable", "one JSON object {\"slk\":1,\"kind\":\"narration\",…}",
                                  _got(p["value"]) if p["ok"] else "text that is not JSON",
                                  "Send the narration as one JSON object (python3 slk.py card narration)."))
        return res
    res["repairs"] = list(p["repairs"])
    v = p["value"]
    o = outline if _is_obj(outline) else None
    oid = outline_id(o)
    if not _envelope(v, "narration", res):
        return res
    out: Dict[str, Any] = {"slk": 1, "kind": "narration"}
    ref = _clean_id(v["outline"], "outline", res["repairs"]) if "outline" in v else None
    if not isinstance(ref, str) or ref == "":
        if oid:
            ref = oid
            res["repairs"].append({"kind": "added", "path": "outline", "note": "outline id taken from the outline"})
        else:
            res["errors"].append(_err("outline", "required", "the outline's id (its lesson id)", _got(v.get("outline")),
                                      "Write \"outline\": the outline's \"id\", or its \"lesson\"."))
            ref = None
    elif oid and ref != oid:
        res["errors"].append(_err("outline", "outline", "the outline's id (%s)" % oid, _got(ref),
                                  "Write the narration for this outline, or give the outline it was written for."))
    if ref is not None:
        out["outline"] = ref
    if "lang" in v:
        if isinstance(v["lang"], str) and re.match(r"^[a-z]{2,3}$", L.trim(v["lang"]).lower()):
            out["lang"] = L.trim(v["lang"]).lower()
        else:
            res["repairs"].append({"kind": "dropped", "path": "lang",
                                   "note": "a language that is not a 2-3 letter code was dropped"})
    _unknown(v, NARRATION_KEYS, "", res)
    beats_in = v.get("beats")
    if not isinstance(beats_in, list) or not beats_in:
        res["errors"].append(_err("beats", "required", "a list of narrated beats [{\"id\":\"b1\",\"text\":\"…\"}]",
                                  _got(beats_in), "List the kept beats, in the kept order, each with its text."))
        return res
    known = {b["id"]: True for b in (o.get("beats") if o and isinstance(o.get("beats"), list) else [])
             if _is_obj(b) and isinstance(b.get("id"), str)}
    taken: Dict[str, bool] = {}
    beats: List[Dict[str, Any]] = []
    for i, b in enumerate(beats_in):
        path = _join_index("beats", i)
        errs: List[dict] = []

        def reject(bid: Any) -> None:
            res["rejected"].append({"id": bid, "index": i, "errors": errs})

        if not _is_obj(b):
            errs.append(_err(path, "type", "a beat object {\"id\",\"text\"}", _got(b),
                             "Write each beat as {\"id\":\"b1\",\"text\":\"…\"}."))
            reject(None)
            continue
        bid = _beat_id(b, i, path, taken, res, errs, False)
        if bid is None:
            reject(b["id"] if isinstance(b.get("id"), str) else None)
            continue
        if o is not None and bid not in known:
            errs.append(_err(_join_key(path, "id"), "beat", "a beat of the outline", _got(bid),
                             "Narrate only beats of the outline, with their ids."))
        text = b.get("text")
        tp = _join_key(path, "text")
        if not isinstance(text, str) or L.trim(text) == "":
            errs.append(_err(tp, "required", "the words spoken over this beat", _got(text), "Add \"text\": 1-4 short sentences."))
        else:
            text = _clean(text, tp, res["repairs"])
            if len(text) > TEXT_MAX:
                errs.append(_err(tp, "maxLength", "at most %d letters" % TEXT_MAX, "%d letters" % len(text),
                                 "Shorten this beat's text (1-4 short sentences)."))
        _unknown(b, NBEAT_KEYS, path, res)
        if errs:
            reject(bid)
            continue
        taken[bid] = True
        beats.append({"id": bid, "text": text})
        res["accepted"].append(bid)
    out["beats"] = beats
    res["narration"] = out
    res["ok"] = len(beats) > 0 and not any(e["rule"] in ("unreadable", "kind") for e in res["errors"])
    return res


def film(o: Any, n: Any) -> List[Dict[str, Any]]:
    by_id = {b["id"]: b for b in (o.get("beats") if _is_obj(o) and isinstance(o.get("beats"), list) else []) if _is_obj(b)}
    out = []
    for nb in (n.get("beats") if _is_obj(n) and isinstance(n.get("beats"), list) else []):
        b = by_id.get(nb.get("id"))
        if not b:
            continue
        x: Dict[str, Any] = {"id": b["id"], "intent": b["intent"], "items": list(b.get("items") or [])}
        if b.get("component"):
            x["component"] = b["component"]
        for k in ("effect", "params", "custom", "media", "quiz", "layout", "art"):
            if k in b:
                x[k] = json.loads(json.dumps(b[k]))
        x["text"] = nb["text"]
        out.append(x)
    _mark_recap(out)
    return out


# ------------------------------------------------------------------ lengths

def words(text: Any) -> int:
    if not isinstance(text, str):
        return 0
    return len([w for w in WS_RUN.split(text) if w != ""])


def item_words(item: Any) -> int:
    return min(words(" ".join(V.lines(item, True))), ITEM_WORDS_MAX)


def beat_seconds(beat: Any, lesson: Any) -> int:
    m = lesson_items(lesson)
    w = sum(item_words(m[i]) for i in ((beat or {}).get("items") or []) if i in m)
    # the film lasts as long as its narration takes to say (read_seconds: words / 2.2 + 1.5): before the narration is
    # written, a beat's narration is guessed at 10 words plus one per 5 the items show, 12 to 24 words
    nw = min(24, max(12, 10 + w // 5))
    return int(math.floor(nw / 2.2 + 1.5 + 0.5))  # Math.round of the JS: the player's own pace (readSeconds)


def plan(o: Any, lesson: Any) -> Dict[str, Any]:
    beats, total = [], 0
    for b in (o.get("beats") if _is_obj(o) and isinstance(o.get("beats"), list) else []):
        s = beat_seconds(b, lesson)
        x: Dict[str, Any] = {"id": b["id"], "intent": b["intent"], "items": list(b.get("items") or [])}
        if b.get("component"):
            x["component"] = b["component"]
        for k in ("effect", "params", "custom", "media", "quiz", "layout", "art"):
            if k in b:
                x[k] = json.loads(json.dumps(b[k]))
        x["seconds"] = s
        total += s
        beats.append(x)
    _mark_recap(beats)
    return {"beats": beats, "total": total}


_SENTENCE = re.compile(r"[^.!?؟…]+[.!?؟…]*[\"»”)]?[ ]*")


def sentences(text: Any) -> List[str]:
    """The narration's sentences (twin of sentences in app/core/film.js): a beat with one sentence per part changes
    part at each sentence."""
    s = L.trim(WS_RUN.sub(" ", text)) if isinstance(text, str) else ""
    if not s:
        return []
    found = _SENTENCE.findall(s) or [s]
    return [x for x in (L.trim(y) for y in found) if x != ""]


_GENDER = re.compile(r"\{([^{}|]*)\|([^{}|]*)(?:\|([^{}|]*))?\}")


def gendered(text: Any, g: Optional[str] = None) -> Any:
    """A word said TO the child in both forms, «{girl|boy|unknown}» (the third: the first person or a neutral word,
    for a child the kit does not know; without it, the boy's form): g "f" | "m" | None picks one (twin of gendered
    in app/core/film.js). Braces without a "|" (a cloze blank) are left alone."""
    if not isinstance(text, str) or "|" not in text:
        return text

    def one(m: Any) -> str:
        f, b, u = m.group(1), m.group(2), m.group(3)
        return L.trim(f if g == "f" else b if g == "m" else (u if u is not None else b))
    return _GENDER.sub(one, text)


def gender_gaps(text: Any) -> List[str]:
    """The «{girl|boy}» pairs of a text that have no third form (what a child of unknown gender hears is the boy's)."""
    return [m.group(0) for m in _GENDER.finditer(text) if m.group(3) is None] if isinstance(text, str) else []


def beat_parts(beat: Dict[str, Any], items: Dict[str, Any], reg: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
    """What a beat shows, in order (twin of parts in app/core/film.js): its pictures, then each item (an item's own
    picture just before it, unless its component draws it itself: own_media, a picture diagram), each picture once
    -> [{"kind": "pic", "image"} | {"kind": "item", "id"}]. reg: the components (default: the kit's)."""
    out: List[Dict[str, Any]] = []
    seen = set()
    reg = reg if isinstance(reg, dict) else registry()

    def key(m: Dict[str, Any]) -> str:
        c = m.get("crop")
        return m["image"] + "|" + (",".join(_js_num(x) for x in c) if isinstance(c, list) else "")

    for m in media_list(beat.get("media")):
        if key(m) not in seen:
            seen.add(key(m))
            out.append({"kind": "pic", "image": m["image"]})
    for i in beat.get("items") or []:
        it = items.get(i)
        if not isinstance(it, dict):
            continue
        ms = media_list(it.get("media"))
        if ms and L.own_media(reg.get(it.get("type")) if isinstance(it.get("type"), str) else None, it):
            seen.add(key(ms[0]))  # drawn by the item's own slide, with its labels
        elif ms and key(ms[0]) not in seen:
            seen.add(key(ms[0]))
            out.append({"kind": "pic", "image": ms[0]["image"], "item": i})
        out.append({"kind": "item", "id": i})
    return out


# ------------------------------------------------------------------ question beats (twin of SLK.film.quizPlan)
# A beat whose last part is a question item gets THINK seconds of thinking time and its answer after the narration
# (app/core/filmstage.js): the film's timeline and the MP4's sound follow these seconds.
QUIZ_THINK = 5
QUIZ_REVEAL = {"choice": 2.4, "truefalse": 2.2, "cloze": 2.8}


def quiz_plan(beats: List[Dict[str, Any]], lesson: Any, on: bool = True,
              reg: Optional[Dict[str, Any]] = None) -> List[Optional[Dict[str, Any]]]:
    """[None | {k, n, item, type, think, reveal}] per beat (the JS plan also holds "ask", the slide's pause point).
    A beat's "quiz": false has none; "quiz": "ask" (a mock exam's question, any item kind) has the thinking time only
    (reveal 0, mode "ask")."""
    items = lesson_items(lesson)
    out: List[Optional[Dict[str, Any]]] = []
    for b in beats:
        if not on or not isinstance(b, dict) or b.get("effect") in ("custom", "pause_card") or b.get("quiz") is False:
            out.append(None)
            continue
        ps = beat_parts(b, items, reg)
        last = ps[-1] if ps else None
        it = items.get(last["id"]) if last and last["kind"] == "item" else None
        if b.get("quiz") == "ask":
            out.append({"k": len(ps) - 1, "n": len(ps), "item": it["id"], "type": it.get("type"), "think": QUIZ_THINK,
                        "reveal": 0, "mode": "ask"} if isinstance(it, dict) else None)
            continue
        if not isinstance(it, dict) or it.get("type") not in QUIZ_REVEAL:
            out.append(None)
            continue
        out.append({"k": len(ps) - 1, "n": len(ps), "item": it["id"], "type": it["type"], "think": QUIZ_THINK,
                    "reveal": QUIZ_REVEAL[it["type"]]})
    return out


def quiz_seconds(q: Any) -> float:
    return float(q["think"]) + float(q["reveal"]) if isinstance(q, dict) and q.get("type") else 0.0


def _js_num(x: Any) -> str:
    if isinstance(x, bool):
        return "true" if x else "false"
    if isinstance(x, float) and x.is_integer():
        return str(int(x))
    return str(x)


def _mark_recap(beats: List[Dict[str, Any]]) -> None:
    """The closing beat with no items draws the recap (one line per skill), not the title card again."""
    last = beats[-1] if len(beats) > 1 else None
    if (last is not None and not last.get("items") and not media_list(last.get("media")) and not last.get("component")
            and last.get("effect") != "custom"):
        last["recap"] = True


def minutes(sec: float) -> str:
    sec = max(0, int(math.floor(sec + 0.5)))
    m, s = divmod(sec, 60)
    parts = []
    if m:
        parts.append("%d min" % m)
    if s or not m:
        parts.append("%d s" % s)
    return "about " + " ".join(parts)


# ------------------------------------------------------------------ the pages

# the app's own scripts, inlined in that order: the page needs the loader's parse, the kit, the read-aloud lines and
# number words, every component (their slide.js, or their paper view as the fallback) and the film's DOM code;
# app/config.js gives the site's address for the brand mark in the corner of every frame (SLK.kit.brand)
PAGE_SCRIPTS = ["app/core/slk.js", "app/core/schema.js", "app/core/lesson.js", "app/core/compare.js", "app/core/kit.js",
                "app/core/voice.js", "app/core/film.js", "app/core/filmsay.js", "app/core/filmstage.js", "app/core/filmscene.js", "app/core/filmhost.js", "app/core/filmsfx.js", "app/config.js", "app/components.js",
                "app/filmkit.js", "app/ui/film.js"]
# Readex is a variable font (one file covers 300-700); the titles' Baloo is left out to keep the page light
FONTS = [("Readex", "300 700", "readex-arabic-400.woff2", ""),
         ("Readex", "300 700", "readex-latin-400.woff2", "U+0000-00FF, U+0131, U+0152-0153, U+02C6, U+2000-206F, U+20AC, U+2122")]


def _read(rel: str) -> str:
    with open(os.path.join(ROOT, rel), encoding="utf-8") as fh:
        return fh.read()


# a look that names Baloo (film/styles/<name>/style.json "fonts") gets it embedded too, as the app declares it
LOOK_FONTS = {"Baloo": [("Baloo", "700", "baloo-arabic-700.woff2", ""),
                        ("Baloo", "700", "readex-latin-700.woff2", "U+0030-0039, U+0025, U+002D-002F")]}


def _font_css(families: Optional[List[str]] = None) -> str:
    out = []
    fonts = list(FONTS)
    for fam in families or []:
        fonts.extend(LOOK_FONTS.get(fam, []))
    for fam, weight, name, rng in fonts:
        p = os.path.join(ROOT, "assets", "fonts", name)
        if not os.path.isfile(p):
            continue
        with open(p, "rb") as fh:
            b64 = base64.b64encode(fh.read()).decode("ascii")
        out.append("@font-face{font-family:\"%s\";src:url(data:font/woff2;base64,%s) format(\"woff2\");font-weight:%s;"
                   "font-display:swap;%s}" % (fam, b64, weight, ("unicode-range:%s;" % rng) if rng else ""))
    return "\n".join(out)


def script_json(value: Any) -> str:
    """JSON that is safe inside a <script> element (no "</", no U+2028/2029)."""
    text = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    return (text.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")
            .replace("\u2028", "\\u2028").replace("\u2029", "\\u2029"))


def _safe_script(src: str) -> str:
    # a classic script inlined in the page: "</script" would end it early
    return re.sub(r"</(script)", r"<\\/\1", src, flags=re.I)


_MARK = re.compile(r"\n/\* =+ ([a-z][a-z0-9_]*) \*/\n")
_CARDS_MARK = "\n/* the model cards"


def components_js(names: Optional[List[str]] = None) -> str:
    """app/components.js cut to the components a page needs (the prelude, then only those components; the model
    cards are left out). The cut follows the bundle's own section marks; without them, the whole file."""
    src = _read("app/components.js")
    if names is None:
        return src
    marks = list(_MARK.finditer(src))
    if not marks:
        return src
    end_all = src.find(_CARDS_MARK, marks[-1].end())
    end_all = len(src) if end_all < 0 else end_all
    out = [src[:marks[0].start()]]
    for i, m in enumerate(marks):
        stop = marks[i + 1].start() if i + 1 < len(marks) else end_all
        if m.group(1) in names:
            out.append(src[m.start():stop])
    return "".join(out) + "\n"


def used_types(items: Any) -> List[str]:
    """The component names a page must load for these items: each item's type, and the type of each question an item
    holds in a list of objects (a document with questions of other kinds, source_doc "questions")."""
    out = set()
    for it in items if isinstance(items, list) else []:
        if not isinstance(it, dict):
            continue
        if isinstance(it.get("type"), str):
            out.add(it["type"])
        for v in it.values():
            if isinstance(v, list):
                out.update(x["type"] for x in v if isinstance(x, dict) and isinstance(x.get("type"), str))
    return sorted(out)


def summary_top_components() -> List[str]:
    """The components whose component.json says "summary_top": true (they draw a block at the top of every lesson's
    summary, the lesson map), read from app/components.js: a summary page loads them even when the lesson has no item
    of theirs (contract section 4)."""
    src = _read("app/components.js")
    marks = list(_MARK.finditer(src))
    out = []
    for i, m in enumerate(marks):
        stop = marks[i + 1].start() if i + 1 < len(marks) else len(src)
        head = src[m.end():min(stop, m.end() + 200000)]
        spec_end = head.find("\n  var c = SLK.components[")
        if spec_end >= 0 and re.search(r'\n    "summary_top": true[,\n]', head[:spec_end]):
            out.append(m.group(1))
    return out


def page(kind: str, data: Dict[str, Any], title: str, lang: str, direction: str) -> str:
    esc = lambda s: (str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")  # noqa: E731
                     .replace('"', "&quot;"))
    import slk_filmkit as FK
    used = used_types((data.get("lesson") or {}).get("items"))
    # the film's look and the beats' effects: only those modules go in the page (data["kit"] = "all": every one)
    o = data.get("outline") if isinstance(data.get("outline"), dict) else {}
    reg = FK.registry()
    if data.get("kit") == "all":
        looks, fxs = sorted(reg["styles"]), sorted(reg["effects"])
        lays: Optional[List[str]] = None
    else:
        # the beats' layouts (contract section 8.21), with the card (every layout's fallback) and the side layout's
        # print and cards (the zoom layout lands on them)
        lays = sorted(set(b["layout"] for b in (o.get("beats") or []) if isinstance(b, dict) and isinstance(b.get("layout"), str)))
        if lays:
            lays = sorted(set(lays) | {"card"} | ({"side"} if "zoom" in lays else set()))
        looks = sorted(set(["clean"] + ([o["style"]] if isinstance(o.get("style"), str) else [])))
        fxs = sorted(set(b["effect"] for b in (o.get("beats") or []) if isinstance(b, dict) and isinstance(b.get("effect"), str)))
        # the question effects a question beat gets by itself (effect.json "auto"), unless the film turns them off
        if o.get("quiz") is not False:
            fxs = sorted(set(fxs) | set(k for k, v in reg["effects"].items() if isinstance(v, dict) and v.get("auto")))
    # the film's host (contract section 8.18): the avatar the page's player will choose, its pictures inlined
    hosts: List[str] = []
    if kind == "video":
        import slk_avatars as AV
        if data.get("kit") == "all":
            hosts = sorted(reg.get("avatars") or {})
        else:
            one = AV.pick(script=o.get("host"), kit=AV.kit_default(), lesson=data.get("lesson"), names=sorted(reg.get("avatars") or {}))
            hosts = [one] if one else []
    families = sorted(set(f for s in looks for f in FK.fonts_of(s)))

    def source(rel: str) -> str:
        if rel == "app/components.js":
            return components_js(used)
        if rel == "app/filmkit.js":
            import slk_art as ART
            # the packs' sprites the film shows (the unit's own come by address, data["art"]); "all": every sprite
            art = None if data.get("kit") == "all" else ART.used(o, data.get("lesson"))
            return FK.kit_js(looks, fxs, hosts, layouts=lays, art=art)
        return _read(rel)
    rels = list(PAGE_SCRIPTS)
    if o.get("mode") == "creative":
        # creative mode (contract section 8.11): the scan and the sandboxed frames, only in a creative film's pages
        rels.insert(rels.index("app/core/filmstage.js") + 1, "app/core/creative.js")
        rels.insert(rels.index("app/ui/film.js"), "app/ui/creative.js")
    texts = [(rel, source(rel)) for rel in rels]
    scripts = "\n".join("<script>/* %s */\n%s</script>" % (rel, _safe_script(src)) for rel, src in texts)
    return """<!doctype html>
<html lang="%s" dir="%s">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="frame-src 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Study Loop Kit (python3 slk.py %s)">
<title>%s</title>
<style>%s</style>
</head>
<body class="slk-film-page">
<div id="slk-film-root"></div>
<script>window.SLK_FILM_PAGE = %s;</script>
%s
</body>
</html>
""" % (esc(lang), esc(direction), esc(kind), esc(title), _font_css(families), script_json(dict(data, page=kind)), scripts)


def find_lesson(lesson_id: str, near: str) -> Optional[str]:
    """The lesson file for an id: packs/<id>/lesson.json, else a lesson file next to `near` with that id."""
    if isinstance(lesson_id, str) and re.match(r"^[a-z0-9-]+(/[a-z0-9-]+)*$", lesson_id):
        p = os.path.join(ROOT, "packs", *lesson_id.split("/"), "lesson.json")
        if os.path.isfile(p):
            return p
    folder = os.path.dirname(os.path.abspath(near))
    for name in sorted(os.listdir(folder)) if os.path.isdir(folder) else []:
        if name == "lesson.json" or name.endswith(".lesson.json"):
            p = os.path.join(folder, name)
            try:
                with open(p, encoding="utf-8") as fh:
                    v = L.parse(fh.read())
            except (OSError, UnicodeDecodeError):
                continue
            if v["ok"] and _is_obj(v["value"]) and v["value"].get("id") == lesson_id:
                return p
    return None


def registry() -> Dict[str, Any]:
    return L.load_registry(os.path.join(ROOT, "components"))


def load_lesson(path: str) -> Dict[str, Any]:
    """{"lesson": loaded lesson (accepted items only) | None, "error": text | None}"""
    try:
        with open(path, encoding="utf-8") as fh:
            text = fh.read()
    except (OSError, UnicodeDecodeError) as exc:
        return {"lesson": None, "error": "cannot read %s: %s" % (path, exc)}
    r = L.load(text, registry())
    if not r.get("lesson"):
        return {"lesson": None, "error": "the lesson %s does not load (python3 slk.py check %s)" % (path, path)}
    lesson = r["lesson"]
    ok = set(r["accepted"])
    lesson = dict(lesson, items=[it for it in (lesson.get("items") or []) if _is_obj(it) and it.get("id") in ok])
    return {"lesson": lesson, "error": None}


def lesson_for_page(lesson: Dict[str, Any], ids: List[str]) -> Dict[str, Any]:
    """The lesson facts a page needs: language, digits, title and only the items the film shows, plus the items they
    name (do_the_verb "from" draws from another item of the lesson: without it the beat would show a broken item)."""
    keep = set(ids)
    by_id = {it.get("id"): it for it in (lesson.get("items") or []) if _is_obj(it)}
    todo = list(keep)
    while todo:
        ref = (by_id.get(todo.pop()) or {}).get("from")
        if isinstance(ref, str) and ref in by_id and ref not in keep:
            keep.add(ref)
            todo.append(ref)
    # the closing recap draws one line per skill (its name, then its summary or its first fact): the page keeps the
    # skills' names and summaries and each skill's first fact, else the last beat would fall back to the title card
    for sk in lesson.get("skills") or []:
        if not _is_obj(sk):
            continue
        first = next((it for it in (lesson.get("items") or []) if _is_obj(it) and it.get("skill") == sk.get("id")
                      and it.get("type") == "fact" and isinstance(it.get("back"), str) and it["back"]), None)
        if first is not None:
            keep.add(first.get("id"))
    out = {k: lesson[k] for k in ("id", "version", "title", "lang", "dir", "digits") if k in lesson}
    out["skills"] = [{k: sk[k] for k in ("id", "name", "summary", "pages") if k in sk} for sk in (lesson.get("skills") or [])
                     if _is_obj(sk)]
    out["items"] = [it for it in (lesson.get("items") or []) if _is_obj(it) and it.get("id") in keep]
    return out


def read_text(path: str) -> Optional[str]:
    if path == "-":
        return sys.stdin.read()
    try:
        with open(path, encoding="utf-8") as fh:
            return fh.read()
    except (OSError, UnicodeDecodeError):
        return None


def report(res: Dict[str, Any], what: str) -> List[str]:
    """The checker's lines for a model: repairs, errors, rejected beats, warnings."""
    lines = []
    for r in res["repairs"]:
        lines.append("  repaired %s at %s: %s" % (r["kind"], r["path"] or "(whole text)", r["note"]))
    for e in res["errors"]:
        lines.append("  - %s: expected %s; got %s.\n    fix: %s" % (e["path"] or "(%s)" % what, e["expected"], e["got"], e["fix"]))
    for rej in res["rejected"]:
        who = rej["id"] if rej["id"] is not None else "beat #%d" % (rej["index"] + 1)
        for e in rej["errors"]:
            lines.append("  - %s %s: expected %s; got %s.\n    fix: %s" % (who, e["path"], e["expected"], e["got"], e["fix"]))
    for w in res["warnings"]:
        lines.append("  warning %s: %s" % (w["path"], w["note"]))
    return lines
