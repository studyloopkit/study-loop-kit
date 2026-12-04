"""A country's local ways of drawing school things, as data: conventions/<country>.json (twin of
conventions/conventions.js, SLK.conventions). Python 3.9 stdlib only.

    data()                     {"default", "countries": {id: file}, "curricula": {profile id: country}}
    resolve(country, lang)     the default, then the country's file, then its "lang"[lang] part (nested objects merged)
    country_of(lesson)         the curriculum profile's country, else "country", else the id's first part with a file
    for_lesson(lesson, lang)   resolve(country_of(lesson), lang or lesson["lang"])
    timeline_dir(conv, dir)    "rtl" | "ltr": conv["timeline_dir"], else the reading direction
    lines(conv, reading)       one short text for a model (`card --for`): what this country draws differently

A country adds its file: conventions/README.md.
"""
from __future__ import annotations

import json
import os
from typing import Any, Dict, List, Optional

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
FOLDER = os.path.join(ROOT, "conventions")
_CACHE: Dict[str, Dict[str, Any]] = {}


def _read(path: str) -> Any:
    try:
        with open(path, encoding="utf-8-sig") as fh:
            return json.load(fh)
    except (OSError, ValueError, UnicodeDecodeError):
        return None


def data(root: str = ROOT) -> Dict[str, Any]:
    """Every conventions/*.json (an unreadable file or one that is not {"kind": "conventions"} is skipped) and the
    curriculum profiles' countries. The same object `slk.py bundle` writes as SLK.conventions.data."""
    if root in _CACHE:
        return _CACHE[root]
    out: Dict[str, Any] = {"default": {}, "countries": {}, "curricula": {}}
    folder = os.path.join(root, "conventions")
    for f in sorted(os.listdir(folder)) if os.path.isdir(folder) else []:
        if not f.endswith(".json"):
            continue
        v = _read(os.path.join(folder, f))
        if not isinstance(v, dict) or v.get("kind") != "conventions":
            continue
        name = f[:-5]
        if name == "default":
            out["default"] = v
        elif isinstance(v.get("country"), str) and v["country"] == name:
            out["countries"][name] = v
    cur = os.path.join(root, "curricula")
    for f in sorted(os.listdir(cur)) if os.path.isdir(cur) else []:
        v = _read(os.path.join(cur, f)) if f.endswith(".json") else None
        if isinstance(v, dict) and isinstance(v.get("id"), str) and isinstance(v.get("country"), str):
            out["curricula"][v["id"]] = v["country"]
    _CACHE[root] = out
    return out


def _merge(a: Dict[str, Any], b: Dict[str, Any]) -> Dict[str, Any]:
    out = dict(a)
    for k, v in b.items():
        if k == "lang":
            continue
        out[k] = _merge(out[k], v) if isinstance(out.get(k), dict) and isinstance(v, dict) else v
    return out


def resolve(country: Optional[str], lang: Optional[str] = None, root: str = ROOT) -> Dict[str, Any]:
    d = data(root)
    base = d["default"] if isinstance(d["default"], dict) else {}
    c = d["countries"].get(country) if isinstance(country, str) else None
    out = _merge(base, c or {})
    langs = c["lang"] if c and isinstance(c.get("lang"), dict) else base.get("lang") if isinstance(base.get("lang"), dict) else {}
    if isinstance(lang, str) and isinstance(langs.get(lang), dict):
        out = _merge(out, langs[lang])
    out["country"] = country if c else None
    out.pop("lang", None)
    return out


def country_of(lesson: Any, root: str = ROOT) -> Optional[str]:
    if not isinstance(lesson, dict):
        return None
    d = data(root)
    cur = d["curricula"].get(lesson.get("curriculum")) if isinstance(lesson.get("curriculum"), str) else None
    if isinstance(cur, str) and cur:
        return cur
    if isinstance(lesson.get("country"), str) and lesson["country"] in d["countries"]:
        return lesson["country"]
    head = lesson.get("id").split("/")[0] if isinstance(lesson.get("id"), str) else ""
    return head if head and head in d["countries"] else None


def for_lesson(lesson: Any, lang: Optional[str] = None, root: str = ROOT) -> Dict[str, Any]:
    return resolve(country_of(lesson, root), lang or (lesson.get("lang") if isinstance(lesson, dict) else None), root)


def timeline_dir(conv: Optional[Dict[str, Any]], reading: str = "ltr") -> str:
    t = (conv or {}).get("timeline_dir")
    return t if t in ("rtl", "ltr") else ("rtl" if reading == "rtl" else "ltr")


def lines(conv: Dict[str, Any], reading: str = "ltr") -> str:
    """For a model writing a lesson (`card --for`): only what this country does differently from the usual ways (a
    time line in the reading direction, Western digits, column sums left to right with the sign on the left). "" when
    nothing differs (Algeria in Arabic: its time line runs right to left, the reading way)."""
    parts: List[str] = []
    td = timeline_dir(conv, reading)
    if td != ("rtl" if reading == "rtl" else "ltr"):
        parts.append("time lines %s (oldest on the %s)" % ("right to left" if td == "rtl" else "left to right",
                                                           "right" if td == "rtl" else "left"))
    if conv.get("digits") == "eastern":
        parts.append("Eastern digits")
    cs = conv.get("column_sums") if isinstance(conv.get("column_sums"), dict) else {}
    if cs.get("dir", "ltr") != "ltr" or cs.get("sign", "left") != "left":
        parts.append("column sums %s, the sign on the %s" % ("left to right" if cs.get("dir", "ltr") == "ltr" else
                                                            "right to left", cs.get("sign", "left")))
    return ("conventions (%s): %s" % (conv.get("country") or "default", "; ".join(parts))) if parts else ""
