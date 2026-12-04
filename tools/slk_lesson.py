"""Study Loop Kit - lesson loader (contract section 3).

Mirror of app/core/lesson.js; both run tests/fixtures/lessons/*.json and must agree exactly.

    load(text_or_obj, registry, defaults=False) -> {ok, lesson, accepted, rejected, repairs, errors, warnings}
    load_registry(path) -> {name: component.json}   (components/*/component.json, or a folder of *.json)

The choices (fatal errors, repairs, type resolution, duplicates) are documented at the top of lesson.js.
Python 3.9 standard library only.
"""
from __future__ import annotations

import copy
import json
import math
import os
import re
import unicodedata
from typing import Any, Dict, List, Optional

try:  # imported as tools.slk_lesson or with tools/ on sys.path
    from . import slk_schema as S  # type: ignore
except ImportError:  # pragma: no cover
    import slk_schema as S  # type: ignore

TOP_KEYS = ["slk", "kind", "id", "version", "title", "lang", "dir", "digits", "curriculum", "grade",
            "subject", "unit", "license", "authors", "reviewed_by_teacher", "extends", "skills", "items", "assets",
            "needs"]
FATAL_PATHS = {"", "slk", "kind", "skills", "items"}
ID_PATTERN = "^[^\\s#]+$"

ENVELOPE = {
    "type": "object",
    "required": ["slk", "kind", "id", "version", "title", "skills", "items"],
    "properties": {
        "slk": {"type": "integer", "enum": [1]},
        "kind": {"type": "string", "enum": ["lesson"]},
        "id": {"type": "string", "pattern": "^[a-z0-9-]+/[a-z0-9-]+/[a-z0-9-]+/[a-z0-9-]+$",
               "examples": ["dz/3ap/history/t1-d1"]},
        "version": {"type": "string", "pattern": "^[0-9]+\\.[0-9]+\\.[0-9]+(-[0-9A-Za-z.-]+)?(\\+[0-9A-Za-z.-]+)?$",
                    "examples": ["1.0.0"]},
        "title": {"type": "string", "minLength": 1},
        "lang": {"type": "string", "pattern": "^[a-z]{2,3}(-[A-Za-z0-9]+)*$", "examples": ["ar"]},
        "dir": {"enum": ["rtl", "ltr"]},
        "digits": {"enum": ["western", "eastern"]},
        "curriculum": {"type": "string"}, "grade": {"type": "string"}, "subject": {"type": "string"},
        "unit": {"type": "string"},
        "license": {"type": "string"},
        "authors": {"type": "array", "items": {"type": "string"}},
        "reviewed_by_teacher": {"type": "boolean"},
        "extends": {"type": "string"},
        "skills": {"type": "array", "minItems": 1},
        "items": {"type": "array", "minItems": 1},
        "assets": {"type": "object", "additionalProperties": {"type": "object"}},
        "needs": {"type": "object", "additionalProperties": {"type": "integer", "minimum": 1}},
    },
}

SKILL = {
    "type": "object",
    "required": ["id", "name"],
    "properties": {
        "id": {"type": "string", "minLength": 1, "maxLength": 64, "pattern": ID_PATTERN, "examples": ["S1"]},
        "name": {"type": "string", "minLength": 1},
        "pages": {"type": ["string", "integer"]},
        "teacher_wording": {"type": "string"},
        "traps": {"type": "array", "items": {"type": "string"}},
        "summary": {"type": "string", "minLength": 1, "maxLength": 400},
    },
}

IMPLICIT = {
    "id": {"type": "string", "minLength": 1, "maxLength": 64, "pattern": ID_PATTERN, "examples": ["a1"]},
    "skill": {"type": "string", "minLength": 1},
    "type": {"type": "string", "minLength": 1},
    "media": {"type": "object", "required": ["image"],
              "properties": {"image": {"type": "string", "minLength": 1}, "alt": {"type": "string"}}},
    # the item's illustrations in a film (contract section 8.22): [{"sprite": "<name>", …}] or names
    "art": {"type": "array", "maxItems": 3},
    "hint": {"type": "string"},
}

# ------------------------------------------------------------------ digits and text (same sets as slk.js / lesson.js)

_EASTERN = "٠١٢٣٤٥٦٧٨٩"
_PERSIAN = "۰۱۲۳۴۵۶۷۸۹"
_NON_WESTERN_RE = re.compile("[٠-٩۰-۹]")
_DIGIT_MAP = {ord(c): str(i) for i, c in enumerate(_EASTERN)}
_DIGIT_MAP.update({ord(c): str(i) for i, c in enumerate(_PERSIAN)})

_WS = " \\t\\n\\r\\v\\f\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000\\ufeff"
_TRIM_RE = re.compile("^[" + _WS + "]+|[" + _WS + "]+$")


def has_non_western(s: Any) -> bool:
    return isinstance(s, str) and _NON_WESTERN_RE.search(s) is not None


def to_western(s: Any) -> Any:
    """Eastern Arabic-Indic and Persian digits -> 0-9 (contract C6)."""
    if not isinstance(s, str):
        return s
    return s.translate(_DIGIT_MAP)


def trim(s: str) -> str:
    return _TRIM_RE.sub("", s)


def _remove_trailing_commas(s: str) -> str:
    out = []
    in_str = False
    esc = False
    n = len(s)
    i = 0
    while i < n:
        c = s[i]
        if in_str:
            out.append(c)
            if esc:
                esc = False
            elif c == "\\":
                esc = True
            elif c == '"':
                in_str = False
            i += 1
            continue
        if c == '"':
            in_str = True
            out.append(c)
            i += 1
            continue
        if c == ",":
            j = i + 1
            while j < n and s[j] in " \t\r\n":
                j += 1
            if j < n and s[j] in "}]":
                i += 1
                continue
        out.append(c)
        i += 1
    return "".join(out)


def _json_loads(t: str) -> Any:
    return S.loads(t)


def _try_parse(t: str) -> Dict[str, Any]:
    try:
        return {"ok": True, "value": _json_loads(t), "fixed": False}
    except ValueError:
        pass
    f = _remove_trailing_commas(t)
    if f != t:
        try:
            return {"ok": True, "value": _json_loads(f), "fixed": True}
        except ValueError:
            pass
    return {"ok": False}


def _match_brace(s: str, start: int) -> int:
    depth = 0
    in_str = False
    esc = False
    for i in range(start, len(s)):
        c = s[i]
        if in_str:
            if esc:
                esc = False
            elif c == "\\":
                esc = True
            elif c == '"':
                in_str = False
            continue
        if c == '"':
            in_str = True
        elif c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                return i
    return -1


def _parse_repairs(r: Dict[str, Any], how: Optional[str]) -> List[dict]:
    reps = []
    if how:
        reps.append({"kind": "unwrapped", "path": "", "note": how})
    if r.get("fixed"):
        reps.append({"kind": "trailing_commas", "path": "", "note": "trailing commas removed"})
    return reps


_FENCE_RE = re.compile(r"```[^\n`]*\n(.*?)```", re.S)


def _pick_lesson(cands: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    for c in cands:
        if "slk" in c["value"]:
            return c
    for c in cands:
        if "items" in c["value"]:
            return c
    return None


def parse(inp: Any) -> Dict[str, Any]:
    """Forgiving parse, same rules as lesson.js parse(): the whole text; else the fenced blocks holding an object
    ("slk" wins, then "items", then the first); else the balanced {...} with "slk" (or else "items")."""
    if not isinstance(inp, str):
        return {"ok": True, "value": copy.deepcopy(inp), "repairs": []}
    s = inp[1:] if inp.startswith("﻿") else inp
    r = _try_parse(trim(s))
    if r["ok"]:
        return {"ok": True, "value": r["value"], "repairs": _parse_repairs(r, None)}

    fenced = []
    for m in _FENCE_RE.finditer(s):
        r = _try_parse(trim(m.group(1)))
        if r["ok"] and isinstance(r["value"], dict):
            fenced.append(r)
    if fenced:
        fp = _pick_lesson(fenced) or fenced[0]
        return {"ok": True, "value": fp["value"], "repairs": _parse_repairs(fp, "lesson found inside a code block")}

    cands = []
    i = 0
    while i < len(s):
        j = s.find("{", i)
        if j < 0:
            break
        end = _match_brace(s, j)
        if end < 0:
            i = j + 1
            continue
        r = _try_parse(s[j:end + 1])
        if r["ok"] and isinstance(r["value"], dict):
            cands.append(r)
            i = end + 1
        else:
            i = j + 1
    pick = _pick_lesson(cands)
    if pick is not None:
        return {"ok": True, "value": pick["value"],
                "repairs": _parse_repairs(pick, "lesson found inside surrounding text")}
    return {"ok": False, "value": None, "repairs": []}


_BIDI_RE = re.compile("[\u202a-\u202e\u2066-\u2069]")


def _repair_strings(node: Any, path: str, repairs: List[dict], do_digits: bool,
                    warnings: Optional[List[dict]] = None) -> Any:
    if isinstance(node, str):
        s = node
        if _BIDI_RE.search(s):
            s = _BIDI_RE.sub("", s)
            repairs.append({"kind": "bidi", "path": path, "note": "direction control characters removed"})
        if do_digits and has_non_western(s):
            s = to_western(s)
            repairs.append({"kind": "digits", "path": path, "note": "Eastern digits written as 0-9"})
        tr = trim(s)
        if tr != s:
            s = tr
            repairs.append({"kind": "trimmed", "path": path, "note": "spaces trimmed"})
        return s
    if isinstance(node, list):
        return [_repair_strings(v, S.join_index(path, i), repairs, do_digits, warnings) for i, v in enumerate(node)]
    if isinstance(node, dict):
        out: Dict[str, Any] = {}
        for key in S.js_keys(node):
            nk = key
            bidi = _BIDI_RE.search(key) is not None
            if bidi:
                nk = _BIDI_RE.sub("", nk)
            dig = do_digits and has_non_western(nk)
            if dig:
                nk = to_western(nk)
            if key == "__proto__" or nk == "__proto__":
                repairs.append({"kind": "dropped_key", "path": S.join_key(path, nk), "note": "unsafe field name dropped"})
                continue
            if nk != key and (nk in node or nk in out):
                # two names would become one: keep this one as written, never drop an entry silently
                if warnings is not None:
                    warnings.append({"id": None, "path": S.join_key(path, _BIDI_RE.sub("", key)),
                                     "note": "this field name differs from another one only by its digits or "
                                             "direction marks; it was kept as written"})
                nk = key
            else:
                if bidi:
                    repairs.append({"kind": "bidi", "path": S.join_key(path, nk),
                                    "note": "direction control characters removed from a field name"})
                if dig:
                    repairs.append({"kind": "digits", "path": S.join_key(path, nk),
                                    "note": "Eastern digits in a field name written as 0-9"})
            out[nk] = _repair_strings(node[key], S.join_key(path, nk), repairs, do_digits, warnings)
        return _js_ordered(out)
    return node


def _js_ordered(d: Dict[str, Any]) -> Dict[str, Any]:
    """A dict whose iteration order is JavaScript's property order."""
    keys = S.js_keys(d)
    if keys == list(d.keys()):
        return d
    return {k: d[k] for k in keys}


_NORM_RE = re.compile("[" + _WS + "-]+")
_ASCII_LOWER = {c: c + 32 for c in range(65, 91)}


def _norm_type(name: Any) -> str:
    """ASCII-only, as lesson.js normType: A-Z lower-cased, runs of white space and "-" -> "_"."""
    return _NORM_RE.sub("_", trim(str(name)).translate(_ASCII_LOWER))


def to_registry(reg: Any) -> Dict[str, Any]:
    out: Dict[str, Any] = {}
    if isinstance(reg, list):
        for c in reg:
            if isinstance(c, dict) and isinstance(c.get("name"), str):
                out[c["name"]] = c
        return _js_ordered(out)
    if isinstance(reg, dict):
        for k in S.js_keys(reg):
            if isinstance(reg[k], dict):
                out[k] = reg[k]
    return out


def resolve_type(name: Any, registry: Dict[str, Any]) -> Optional[str]:
    if not isinstance(name, str):
        return None
    if name in registry:
        return name
    low = _norm_type(name)
    if low in registry:
        return low
    for key in S.js_keys(registry):
        al = registry[key].get("aliases")
        if isinstance(al, list):
            for a in al:
                if isinstance(a, str) and _norm_type(a) == low:
                    return key
    return None


def _alias_fill(it: dict, was: str, comp: Any, p: str, repairs: List[dict]) -> None:
    """An alias that names one of the component's own values ("tip", "did_you_know", "definition_box" for a callout's
    kind) also gives that value to the field the item left out (twin: aliasFill in lesson.js)."""
    sch = comp.get("schema") if isinstance(comp, dict) else None
    props = sch.get("properties") if isinstance(sch, dict) and isinstance(sch.get("properties"), dict) else {}
    low = _norm_type(was)
    for k in S.js_keys(props):
        en = props[k].get("enum") if isinstance(props[k], dict) else None
        if not isinstance(en, list) or k in it:
            continue
        for v in en:
            if isinstance(v, str) and (low == v or low.startswith(v + "_")):
                it[k] = v
                repairs.append({"kind": "alias", "path": S.join_key(p, k),
                                "note": k + ' "' + v + '" taken from the type "' + was + '"'})
                break


def item_schema(comp: Optional[dict]) -> Dict[str, Any]:
    cs = comp.get("schema") if isinstance(comp, dict) and isinstance(comp.get("schema"), dict) else {}
    out: Dict[str, Any] = {}
    for k in S.js_keys(cs):
        if k not in ("properties", "required", "additionalProperties", "type"):
            out[k] = cs[k]
    props: Dict[str, Any] = dict(IMPLICIT)
    cp = cs.get("properties") if isinstance(cs.get("properties"), dict) else {}
    for k in S.js_keys(cp):
        if k not in IMPLICIT:
            props[k] = cp[k]
    req = ["id", "skill", "type"]
    if isinstance(cs.get("required"), list):
        for k in cs["required"]:
            if k not in req:
                req.append(k)
    out["type"] = "object"
    out["properties"] = props
    out["required"] = req
    return out


def _mk_err(path: str, rule: str, expected: str, got: str, fix: str) -> Dict[str, Any]:
    return {"path": path, "rule": rule, "expected": expected, "got": got, "fix": fix}


# ------------------------------------------------------------------ book pictures (contract §8.13; twin of media() in lesson.js)

CROP_MIN = 5
_CROP_NUM = re.compile(r"^[ ]*[0-9]+(\.[0-9]+)?[ ]*%?[ ]*$")


def _num(x: Any) -> bool:
    return S.is_number(x) and math.isfinite(x)


def _pf(x: Any) -> Any:
    v = float(x.replace("%", "").strip())
    return int(v) if v == int(v) else v


def _box_text(c: Any) -> str:
    if isinstance(c, list):
        return "[" + ", ".join(S.fmt_num(x) if _num(x) else S.describe(x) for x in c) + "]"
    return S.describe(c)


def media(m: Any, path: str, repairs: List[dict]) -> Dict[str, Any]:
    """{value, errors} for a picture {image, crop?: [x, y, w, h] percent, alt?, size?: [W, H]}; same as SLK.lesson.media."""
    errs: List[dict] = []
    if not isinstance(m, dict):
        errs.append(_mk_err(path, "type", 'a picture {"image": "sources/p21.jpg", "crop": [x, y, w, h]}', S.describe(m),
                            'Write media as an object: "image" (the photo\'s path next to the lesson file) and an optional "crop".'))
        return {"value": m, "errors": errs}
    v = dict(m)
    if "image" not in v and isinstance(v.get("src"), str):
        v["image"] = v.pop("src")
        repairs.append({"kind": "renamed", "path": S.join_key(path, "src"), "note": '"src" read as "image"'})
    if "crop" in v and v["crop"] is not None:
        cp = S.join_key(path, "crop")
        c = v["crop"]
        if isinstance(c, dict) and all(k in c for k in ("x", "y", "w", "h")):
            c = [c["x"], c["y"], c["w"], c["h"]]
            repairs.append({"kind": "crop_list", "path": cp, "note": "crop {x, y, w, h} written as [x, y, w, h]"})
        if isinstance(c, list) and any(isinstance(x, str) and _CROP_NUM.fullmatch(x) for x in c):
            c = [_pf(x) if isinstance(x, str) and _CROP_NUM.fullmatch(x) else x for x in c]
            repairs.append({"kind": "crop_numbers", "path": cp, "note": "crop texts read as numbers"})
        fix = ("Write the crop as [left, top, width, height] in percent of the photo (0-100), for example [10, 20, 60, 35]; "
               "leave it out to show the whole photo.")
        if not isinstance(c, list) or len(c) != 4 or not all(_num(x) for x in c):
            errs.append(_mk_err(cp, "crop", "[x, y, w, h]: four numbers in percent of the picture", _box_text(v["crop"]), fix))
        elif any(x > 100 for x in c):
            errs.append(_mk_err(cp, "crop", "four numbers from 0 to 100 (percent of the picture)", _box_text(c),
                                "The crop is in percent of the photo, not in pixels: x and w are pixels / the photo's "
                                "width x 100, y and h pixels / its height x 100."))
        elif any(x < 0 for x in c) or c[2] < CROP_MIN or c[3] < CROP_MIN:
            errs.append(_mk_err(cp, "crop", "x, y from 0; a width and a height of at least %d (percent)" % CROP_MIN,
                                _box_text(c), fix))
        elif c[0] + c[2] > 102 or c[1] + c[3] > 102:
            errs.append(_mk_err(cp, "crop", "a box inside the picture: x + w and y + h at most 100", _box_text(c),
                                "Keep the box inside the photo: x + w <= 100 and y + h <= 100 (percent)."))
        else:
            if c[0] + c[2] > 100 or c[1] + c[3] > 100:
                c = [c[0], c[1], min(c[2], 100 - c[0]), min(c[3], 100 - c[1])]
                repairs.append({"kind": "crop_edge", "path": cp, "note": "crop cut at the picture's edge"})
            v["crop"] = c
    if "size" in v:
        sz = v["size"]
        if not (isinstance(sz, list) and len(sz) == 2 and all(_num(x) and x == int(x) and x > 0 for x in sz)):
            del v["size"]
            repairs.append({"kind": "dropped", "path": S.join_key(path, "size"),
                            "note": "size dropped (slk.py make writes it: [width, height] in px)"})
    return {"value": v, "errors": errs}


# ------------------------------------------------------------------ declared checks (component.json "checks")

_FOLD_DROP = re.compile("[\u0300-\u036f\u064b-\u065f\u0670\u0640\u200b-\u200f\u202a-\u202e\u2066-\u2069]")
_FOLD_MAP = {0x0671: "\u0627", 0x0649: "\u064a", 0x06cc: "\u064a", 0x0629: "\u0647", 0x06a9: "\u0643"}
_FOLD_GONE = re.compile("[" + _WS + ".,;:!?'\"()\\[\\]\\-\u2013\u2014\u2026\u00ab\u00bb\u060c\u061b\u061f"
                        "\u2019\u2018\u201c\u201d]+")


def fold(s: Any) -> str:
    """Coarse form for the "one_of" check (same as lesson.js fold)."""
    t = unicodedata.normalize("NFD", str(s))
    t = _FOLD_DROP.sub("", t).translate(_FOLD_MAP)
    return _FOLD_GONE.sub("", t.lower())


def count_blanks(text: str) -> int:
    """Number of {blanks} with a non-empty answer, read like SLK.compare.blanks (same as lesson.js)."""
    n, i, ln, esc = 0, 0, len(text), "{}|\\"
    while i < ln:
        ch = text[i]
        if ch == "\\" and i + 1 < ln and text[i + 1] in esc:
            i += 2
            continue
        if ch != "{":
            i += 1
            continue
        j, cur, good, closed = i + 1, "", False, False
        while j < ln:
            c = text[j]
            if c == "\\" and j + 1 < ln and text[j + 1] in esc:
                cur += text[j + 1]
                j += 2
                continue
            if c == "{":
                break
            if c == "}":
                closed = True
                break
            if c == "|":
                if trim(cur) != "":
                    good = True
                cur = ""
            else:
                cur += c
            j += 1
        if not closed:
            i += 1
            continue
        if trim(cur) != "":
            good = True
        if good:
            n += 1
        i = j + 1
    return n


def _js_string(x: str) -> str:
    return json.dumps(x, ensure_ascii=False)


def _run_checks(comp: Any, it: Dict[str, Any], p: str, refs: Optional[dict] = None) -> List[dict]:
    """refs = {"ids": {item id: its type as written}, "registry": ...}: what rule "item_ref" looks the field up in."""
    out: List[dict] = []
    rules = comp.get("checks") if isinstance(comp, dict) else None
    for r in rules if isinstance(rules, list) else []:
        if not isinstance(r, dict) or not isinstance(r.get("rule"), str) or not isinstance(r.get("field"), str):
            continue
        fix = r["fix"] if isinstance(r.get("fix"), str) else None
        val = it.get(r["field"])
        fp = S.join_key(p, r["field"])
        if r["rule"] == "has_blank":
            if isinstance(val, str) and count_blanks(val) == 0:
                out.append(_mk_err(fp, "has_blank", 'a text with at least one {blank}, like "… {answer} …"',
                                   S.describe(val),
                                   fix or 'Put each answer to find in braces inside the text, for example "… {1962} …".'))
        elif r["rule"] == "one_of" and isinstance(r.get("in"), str):
            lst = it.get(r["in"])
            if not isinstance(lst, list):
                continue
            key = r["key"] if isinstance(r.get("key"), str) else None
            texts = []
            for o in lst:
                if isinstance(o, str):
                    texts.append(o)
                elif key and isinstance(o, dict) and isinstance(o.get(key), str):
                    texts.append(o[key])
            folded = [fold(x) for x in texts]
            answers = val if isinstance(val, list) else [val]
            for k, a in enumerate(answers):
                if not isinstance(a, str) or fold(a) in folded:
                    continue
                shown = ", ".join(_js_string(x) for x in texts[:8]) + (", …" if len(texts) > 8 else "")
                out.append(_mk_err(S.join_index(fp, k) if isinstance(val, list) else fp, "one_of",
                                   "one of the " + r["in"] + ": " + shown, S.describe(a),
                                   fix or 'Copy the answer exactly from "' + r["in"] + '", or add it there.'))
        elif r["rule"] == "item_ref" and refs is not None:
            # the field names another item of the same lesson (do_the_verb "from"), of one of "types" when listed
            if not isinstance(val, str):
                continue
            types = [x for x in r["types"] if isinstance(x, str)] if isinstance(r.get("types"), list) else None
            ok = val != it.get("id") and val in refs["ids"]
            if ok and types is not None:
                ok = resolve_type(refs["ids"][val], refs["registry"]) in types
            if not ok:
                listed = " (" + ", ".join(types) + ")" if types is not None else ""
                out.append(_mk_err(fp, "item_ref", "the id of another item of this lesson" + listed, S.describe(val),
                                   fix or 'Set "' + r["field"] + '" to the id of another item of this lesson'
                                   + (" whose type is " + ", ".join(types) if types is not None else "") + "."))
    return out


# ------------------------------------------------------------------ lint: two warnings on accepted items (lesson.js)

def scan_blanks(text: str) -> Dict[str, Any]:
    """Blanks read like count_blanks: {"spans": [{start, end, alts}], "filled": text with each blank's first answer}."""
    spans: List[dict] = []
    filled, i, ln, esc = "", 0, len(text), "{}|\\"
    while i < ln:
        ch = text[i]
        if ch == "\\" and i + 1 < ln and text[i + 1] in esc:
            filled += text[i + 1]
            i += 2
            continue
        if ch != "{":
            filled += ch
            i += 1
            continue
        j, cur, alts, closed = i + 1, "", [], False
        while j < ln:
            c = text[j]
            if c == "\\" and j + 1 < ln and text[j + 1] in esc:
                cur += text[j + 1]
                j += 2
                continue
            if c == "{":
                break
            if c == "}":
                closed = True
                break
            if c == "|":
                alts.append(trim(cur))
                cur = ""
            else:
                cur += c
            j += 1
        if not closed:
            filled += ch
            i += 1
            continue
        alts.append(trim(cur))
        good = [a for a in alts if a != ""]
        if not good:
            filled += text[i:j + 1]
            i = j + 1
            continue
        spans.append({"start": i, "end": j, "alts": good})
        filled += good[0]
        i = j + 1
    return {"spans": spans, "filled": filled}


def _is_letter_code(c: int) -> bool:
    return (65 <= c <= 90 or 97 <= c <= 122 or (0xc0 <= c <= 0x24f and c not in (0xd7, 0xf7))
            or 0x300 <= c <= 0x36f or 0x610 <= c <= 0x61a or 0x620 <= c <= 0x65f or 0x66e <= c <= 0x6d3
            or c == 0x6d5)


def _is_letter_at(s: str, k: int) -> bool:
    return 0 <= k < len(s) and _is_letter_code(ord(s[k]))


def _lint_glued(it: Dict[str, Any], index: int, comp: Any, warnings: List[dict]) -> None:
    rules = comp.get("checks") if isinstance(comp, dict) else None
    fields: List[str] = []
    for r in rules if isinstance(rules, list) else []:
        if isinstance(r, dict) and r.get("rule") == "has_blank" and isinstance(r.get("field"), str) \
                and r["field"] not in fields:
            fields.append(r["field"])
    for f in fields:
        text = it.get(f)
        if not isinstance(text, str):
            continue
        for b in scan_blanks(text)["spans"]:
            s, e = b["start"], b["end"] + 1
            while _is_letter_at(text, s - 1):
                s -= 1
            if s == b["start"] and s - 1 >= 0 and text[s - 1] in ("'", "’") and _is_letter_at(text, s - 2):
                s -= 1
                while _is_letter_at(text, s - 1):
                    s -= 1
            while _is_letter_at(text, e):
                e += 1
            if s == b["start"] and e == b["end"] + 1:
                continue
            before, after = text[s:b["start"]], text[b["end"] + 1:e]
            stuck = ('"' + before + '" and "' + after + '"') if before and after else '"' + (before or after) + '"'
            warnings.append({"id": it["id"], "path": S.join_key(S.join_index("items", index), f),
                             "note": "the letters " + stuck + " touch the blank {" + "|".join(b["alts"])
                             + "}: letters belong inside the braces, like {"
                             + "|".join(before + a + after for a in b["alts"]) + "}"})


# Texts compared for repeats (see lintRepeats in lesson.js for the whole rule).
_LINT_SKIP = {"id", "skill", "type", "hint", "media", "art", "prompt", "title", "columns", "ends", "find"}
_WORDS_RE = re.compile("[" + _WS + "]+")
_DIGITS_RE = re.compile("[0-9]+")


def _lint_texts(it: Dict[str, Any], path: str) -> Dict[str, Any]:
    out: List[dict] = []
    all_: List[str] = []
    count = [0]

    def add(s: str, p: str, stem: bool) -> None:
        filled = scan_blanks(s)["filled"]
        f = fold(filled)
        all_.append(f)
        words = [w for w in _WORDS_RE.split(trim(filled)) if fold(w) != "" and not re.match("^[0-9]+$", fold(w))]
        count[0] += len(words)
        if len(words) < 4 or len(f) < 8:
            return
        bag: Dict[str, int] = {}
        for ch in f:
            bag[ch] = bag.get(ch, 0) + 1
        out.append({"path": p, "stem": stem, "text": f, "bag": bag, "digits": ",".join(_DIGITS_RE.findall(f))})

    def walk(node: Any, p: str, top: bool) -> None:
        if isinstance(node, str):
            add(node, p, top)
        elif isinstance(node, list):
            for i, v in enumerate(node):
                walk(v, S.join_index(p, i), False)
        elif isinstance(node, dict):
            for k in S.js_keys(node):
                if p == path and k in _LINT_SKIP:
                    continue
                kp = S.join_key(p, k)
                if p != path:
                    add(k, kp, False)
                walk(node[k], kp, p == path)

    walk(it, path, False)
    # a top-level text that copies one of the item's own members (the answer of a choice) is a member too
    members = {t["text"] for t in out if not t["stem"]}
    for t in out:
        if t["stem"] and t["text"] in members:
            t["stem"] = False
    return {"texts": out, "whole": "\u0001".join(all_) if count[0] >= 4 else ""}


def _bag_distance(a: dict, b: dict) -> int:
    extra_a = sum(max(0, n - b["bag"].get(k, 0)) for k, n in a["bag"].items())
    extra_b = sum(max(0, n - a["bag"].get(k, 0)) for k, n in b["bag"].items())
    return max(extra_a, extra_b)


def _within_edits(a: str, b: str, k: int) -> bool:
    prev = list(range(len(b) + 1))
    for i in range(1, len(a) + 1):
        cur = [i]
        best = i
        for j in range(1, len(b) + 1):
            v = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (0 if a[i - 1] == b[j - 1] else 1))
            cur.append(v)
            if v < best:
                best = v
        if best > k:
            return False
        prev = cur
    return prev[len(b)] <= k


def _near_same(a: dict, b: dict) -> bool:
    if a["text"] == b["text"]:
        return True
    if a["digits"] != b["digits"]:
        return False
    k = max(len(a["text"]), len(b["text"])) // 10
    if k == 0 or abs(len(a["text"]) - len(b["text"])) > k or _bag_distance(a, b) > k:
        return False
    return _within_edits(a["text"], b["text"], k)


def _lint_repeats(lst: List[dict], warnings: List[dict]) -> None:
    info = [_lint_texts(x["item"], S.join_index("items", x["index"])) for x in lst]
    for b in range(1, len(lst)):
        hit = None
        for a in range(b):
            if info[b]["whole"] != "" and info[a]["whole"] == info[b]["whole"]:
                hit = {"a": a, "pa": S.join_index("items", lst[a]["index"]),
                       "pb": S.join_index("items", lst[b]["index"]), "same": True, "whole": True}
                break
            A, B = info[a]["texts"], info[b]["texts"]
            for tb in B:
                for ta in A:
                    if not ta["stem"] and not tb["stem"]:
                        continue
                    if _near_same(ta, tb):
                        hit = {"a": a, "pa": ta["path"], "pb": tb["path"], "same": ta["text"] == tb["text"],
                               "whole": False}
                        break
                if hit:
                    break
            if hit:
                break
        if hit:
            other = lst[hit["a"]]["item"]["id"]
            if hit["whole"]:
                note = 'this item repeats item "' + other + '" (' + hit["pa"] + "): keep only one of the two"
            else:
                note = ("this text " + ("repeats" if hit["same"] else "nearly repeats") + ' item "' + other + '" ('
                        + hit["pa"] + "): write a new sentence, or keep only one of the two items")
            warnings.append({"id": lst[b]["item"]["id"], "path": hit["pb"], "note": note})


def load(inp: Any, registry: Any = None, defaults: bool = False) -> Dict[str, Any]:
    registry = to_registry(registry if registry is not None else {})
    result: Dict[str, Any] = {"ok": False, "lesson": None, "accepted": [], "rejected": [], "repairs": [],
                              "errors": [], "warnings": []}

    parsed = parse(inp)
    if not parsed["ok"]:
        result["errors"].append(_mk_err(
            "", "parse", 'a lesson in JSON (an object starting with {"slk": 1, …})',
            "text without a readable JSON object",
            "Send the whole lesson as one JSON object in a code block, with no comments and double quotes around every text."))
        return result
    result["repairs"] = parsed["repairs"]
    raw = parsed["value"]
    if not isinstance(raw, dict):
        result["errors"].append(_mk_err(
            "", "type", 'a lesson object {"slk": 1, "kind": "lesson", …}', S.describe(raw),
            'Send one lesson object with "slk", "kind", "id", "version", "title", "skills" and "items".'))
        return result

    kept: Dict[str, Any] = {}
    for k in S.js_keys(raw):
        if k in TOP_KEYS:
            kept[k] = raw[k]
        else:
            result["repairs"].append({"kind": "dropped_key", "path": k, "note": 'unknown lesson field "' + k + '" dropped'})

    digits = trim(kept["digits"]) if isinstance(kept.get("digits"), str) else kept.get("digits")
    lesson = _repair_strings(kept, "", result["repairs"], digits != "eastern", result["warnings"])

    if lesson.get("kind") is None:
        lesson["kind"] = "lesson"
        result["repairs"].append({"kind": "default", "path": "kind", "note": 'missing "kind" set to "lesson"'})

    env = {k: v for k, v in lesson.items() if v is not None}
    fatal = False
    for e in S.check(ENVELOPE, env, root="the lesson")["errors"]:
        result["errors"].append(e)
        if e["path"] in FATAL_PATHS:
            fatal = True
    if fatal:
        return result

    skills: List[dict] = []
    skill_ids: Dict[str, bool] = {}
    for i, sk in enumerate(lesson["skills"]):
        p = S.join_index("skills", i)
        result["errors"].extend(S.check(SKILL, sk, path=p)["errors"])
        if not isinstance(sk, dict) or not isinstance(sk.get("id"), str) or sk["id"] == "":
            continue
        if sk["id"] in skill_ids:
            result["errors"].append(_mk_err(
                S.join_key(p, "id"), "unique", "a skill id used only once", S.describe(sk["id"]),
                'Give this skill a new id, or merge it into the first skill "' + sk["id"] + '".'))
            continue
        skill_ids[sk["id"]] = True
        skills.append(sk)
    skill_list = ", ".join(s["id"] for s in skills)

    taken: Dict[str, bool] = {}
    seen: Dict[str, bool] = {}
    out_items: List[Any] = []
    lint_list: List[dict] = []
    ref_ids: Dict[str, Any] = {}
    for it in lesson["items"]:
        if isinstance(it, dict) and isinstance(it.get("id"), str) and it["id"] != "":
            taken[it["id"]] = True
            if it["id"] not in ref_ids:
                ref_ids[it["id"]] = it.get("type")
    type_list = ", ".join(S.js_keys(registry))
    schemas: Dict[str, Any] = {}

    for i, it in enumerate(lesson["items"]):
        p = S.join_index("items", i)
        if not isinstance(it, dict):
            result["rejected"].append({"id": None, "index": i, "type": None, "errors": [{
                "id": None, "path": p, "rule": "type", "expected": "an object", "got": S.describe(it),
                "fix": 'Write each item as an object like {"id": "a1", "skill": "S1", "type": "…", …}.'}]})
            continue

        iid = it.get("id")
        if S.is_number(iid):
            as_text = S.fmt_num(iid)
            result["repairs"].append({"kind": "id_text", "path": S.join_key(p, "id"),
                                      "note": 'number id written as text "' + as_text + '"'})
            it["id"] = as_text
            taken[as_text] = True
        elif not isinstance(iid, str) or iid == "":
            n = i + 1
            while ("auto-%d" % n) in taken:
                n += 1
            it["id"] = "auto-%d" % n
            taken[it["id"]] = True
            result["repairs"].append({"kind": "auto_id", "path": S.join_key(p, "id"),
                                      "note": 'missing id set to "' + it["id"] + '"'})

        comp = None
        if isinstance(it.get("type"), str):
            resolved = resolve_type(it["type"], registry)
            if resolved is not None:
                if resolved != it["type"]:
                    result["repairs"].append({"kind": "alias", "path": S.join_key(p, "type"),
                                              "note": 'type "' + it["type"] + '" read as "' + resolved + '"'})
                    was = it["type"]
                    it["type"] = resolved
                    _alias_fill(it, was, registry[resolved], p, result["repairs"])
                comp = registry[resolved]

        errs: List[dict] = []
        if it["id"] in seen:
            k = 2
            while (it["id"] + "-" + str(k)) in taken:
                k += 1
            errs.append(_mk_err(S.join_key(p, "id"), "unique", "an item id used only once", S.describe(it["id"]),
                                'Give this item a new id that is not used elsewhere, for example "'
                                + it["id"] + "-" + str(k) + '".'))
        seen[it["id"]] = True
        sk_ref = it.get("skill")
        if isinstance(sk_ref, str) and sk_ref != "" and sk_ref not in skill_ids:
            errs.append(_mk_err(
                S.join_key(p, "skill"), "skill_unknown",
                ("one of the lesson skills: " + skill_list) if skill_list else 'a skill listed in "skills"',
                S.describe(sk_ref),
                ('Set "skill" to one of: ' + skill_list + ' (or add this skill to "skills").') if skill_list
                else 'Add the skill to "skills" first.'))
        if isinstance(it.get("type"), str) and it["type"] != "" and comp is None:
            errs.append(_mk_err(
                S.join_key(p, "type"), "type_unknown",
                ("one of the known types: " + type_list) if type_list else "a known item type",
                S.describe(it["type"]),
                ("Use one of the known types: " + type_list + "; or ask for a new component.") if type_list
                else "No components are installed; run the bundle step first."))

        if "media" in it and it["media"] is not None:
            md = media(it["media"], S.join_key(p, "media"), result["repairs"])
            it["media"] = md["value"]
            errs.extend(md["errors"])
        key = ("c:" + it["type"]) if comp is not None else ""
        if key not in schemas:
            schemas[key] = item_schema(comp)
        sch = schemas[key]
        chk = S.check(sch, it, defaults=bool(defaults), path=p)
        errs.extend(chk["errors"])

        for f in S.js_keys(it):
            if f not in sch["properties"]:
                result["warnings"].append({"id": it["id"], "path": S.join_key(p, f),
                                           "note": 'unknown field "' + f + '" is kept but not used'})

        if not errs and comp is not None:
            errs = _run_checks(comp, it, p, {"ids": ref_ids, "registry": registry})

        if errs:
            for e in errs:
                e["id"] = it["id"]
            result["rejected"].append({"id": it["id"], "index": i,
                                       "type": it["type"] if isinstance(it.get("type"), str) else None,
                                       "errors": errs})
        else:
            result["accepted"].append(it["id"])
            out_items.append(chk["value"] if defaults else it)
            lint_list.append({"item": it, "index": i, "comp": comp})

    # lint (warnings only): letters glued to a blank, then texts repeated across items (display-only items may repeat a
    # question's words), then skills with nothing to practise (same as lesson.js)
    for x in lint_list:
        _lint_glued(x["item"], x["index"], x["comp"], result["warnings"])
    _lint_repeats([x for x in lint_list if not is_display(x["comp"])], result["warnings"])
    _lint_display_only(skills, lesson["skills"], lint_list, result["warnings"])

    lesson["skills"] = skills
    lesson["items"] = out_items
    result["lesson"] = lesson
    result["ok"] = len(result["accepted"]) > 0
    return result


def is_display(comp: Any) -> bool:
    """A display-only component (contract section 4): "answer" and "marking" are "none"; its items are read, never
    answered, scored, scheduled or printed on a sheet. Same as SLK.lesson.isDisplay."""
    return isinstance(comp, dict) and comp.get("answer") == "none"


def own_media(comp: Any, item: Any) -> bool:
    """The item's component draws the item's own "media" itself (component.json "own_media": {field: [values]}, every
    listed field holding one of its values; contract section 4): the film and the summary do not show that picture
    again. Same as SLK.kit.ownMedia."""
    om = comp.get("own_media") if isinstance(comp, dict) else None
    if not isinstance(om, dict) or not om or not isinstance(item, dict) or not isinstance(item.get("media"), dict):
        return False
    return all(isinstance(v, list) and item.get(k) in v for k, v in om.items())


def _lint_display_only(skills: List[dict], all_skills: List[Any], lst: List[dict], warnings: List[dict]) -> None:
    for sk in skills:
        mine = [x for x in lst if x["item"].get("skill") == sk["id"]]
        if not mine or not all(is_display(x["comp"]) for x in mine):
            continue
        types: List[str] = []
        for x in mine:
            if x["item"]["type"] not in types:
                types.append(x["item"]["type"])
        k = next(i for i, s in enumerate(all_skills) if s is sk)
        warnings.append({"id": None, "path": S.join_index("skills", k),
                         "note": 'skill "%s" has only items to read (%s): nothing to practise or check; add at least one question'
                                 % (sk["id"], ", ".join(types))})


def fix_request(result: Optional[Dict[str, Any]]) -> str:
    """Text for "Copy the fix request" (plan D4). Same text as SLK.lesson.fixRequest."""
    if not result:
        return ""
    lines: List[str] = []
    lesson = result.get("lesson")
    lid = lesson.get("id") if isinstance(lesson, dict) and isinstance(lesson.get("id"), str) else ""
    if result["errors"]:
        lines.append("Lesson problems:")
        for e in result["errors"]:
            lines.append("- " + ('"' + e["path"] + '"' if e["path"] else "the lesson") + ": expected " + e["expected"]
                         + "; got " + e["got"] + ". Fix: " + e["fix"])
    if result["rejected"]:
        lines.append("Items that could not be used:")
        for r in result["rejected"]:
            for e in r["errors"]:
                who = ("#" + str(r["index"] + 1)) if r["id"] is None else ('"' + r["id"] + '"')
                lines.append("- item " + who + ', "' + e["path"] + '": expected ' + e["expected"] + "; got " + e["got"]
                             + ". Fix: " + e["fix"])
    if not lines:
        return ""
    head = ("Some parts of the lesson" + (' "' + lid + '"' if lid else "") + " could not be used. "
            "Please send back only the corrected items (same ids) and lesson fields, as JSON in one code block.")
    return "\n".join([head] + lines)


def with_defaults(item: Any, comp: Optional[dict]) -> Any:
    return S.check(item_schema(comp), item, defaults=True)["value"]


def load_registry(path: str) -> Dict[str, Any]:
    """components/<name>/component.json (the repo layout) or a flat folder of <name>.json (test fixtures)."""
    reg: Dict[str, Any] = {}
    if not os.path.isdir(path):
        return reg
    for entry in sorted(os.listdir(path)):
        full = os.path.join(path, entry)
        spec_path = None
        if os.path.isdir(full) and os.path.isfile(os.path.join(full, "component.json")):
            spec_path = os.path.join(full, "component.json")
        elif entry.endswith(".json") and os.path.isfile(full):
            spec_path = full
        if spec_path is None:
            continue
        with open(spec_path, encoding="utf-8") as fh:
            spec = S.loads(fh.read())
        if isinstance(spec, dict) and isinstance(spec.get("name"), str):
            reg[spec["name"]] = spec
    return _js_ordered(reg)
