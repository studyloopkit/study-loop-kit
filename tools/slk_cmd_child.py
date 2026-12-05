"""slk.py child - the child's school year, asked once and kept on this computer (contract section 10). Python 3.9 stdlib.

    python3 slk.py child                       "year: 3ap (Year 3 primary, dz-primary)", or "year: not known" with the
                                               ASK line: ask the parent once, in the same sentence as the photos
    python3 slk.py child --grade 3ap [--curriculum dz-primary]
                                               saves the parent's answer in KIT/subjects/child.json (merged with what
                                               is there: the child's gender, notes; never a name). Lessons take their
                                               "grade" from it: never a guess from the look of a page
    python3 slk.py child --json                {"grade": "3ap" | null, "curriculum": … | null, "known": bool, "title": …}

subjects/ is git-ignored (child data stays on this computer). `make` notes a lesson whose "grade" differs.
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import re
import sys
from typing import Any, Dict, List, Optional

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

GRADE_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,15}$")


def child_path(root: str = ROOT) -> str:
    return os.path.join(root, "subjects", "child.json")


def read(root: str = ROOT) -> Dict[str, Any]:
    try:
        with open(child_path(root), encoding="utf-8") as fh:
            d = json.load(fh)
        return d if isinstance(d, dict) else {}
    except (OSError, ValueError):
        return {}


def known_grades(root: str = ROOT) -> List[Dict[str, Any]]:
    """[{grade, curriculum, title: {ar, fr, en}}] from curricula/*.json"""
    out: List[Dict[str, Any]] = []
    for p in sorted(glob.glob(os.path.join(root, "curricula", "*.json"))):
        try:
            with open(p, encoding="utf-8") as fh:
                c = json.load(fh)
        except (OSError, ValueError):
            continue
        for g, spec in sorted((c.get("grades") or {}).items()):
            out.append({"grade": g, "curriculum": c.get("id"), "title": (spec or {}).get("title") or {}})
    return out


def grade_info(root: str = ROOT) -> Dict[str, Any]:
    d = read(root)
    g = d.get("grade") if isinstance(d.get("grade"), str) and GRADE_RE.match(d.get("grade") or "") else None
    cur = d.get("curriculum") if isinstance(d.get("curriculum"), str) else None
    title = None
    for k in known_grades(root):
        if g and k["grade"] == g and (not cur or k["curriculum"] == cur):
            cur = cur or k["curriculum"]
            title = k["title"].get("en") or None
    return {"grade": g, "curriculum": cur, "known": bool(g), "title": title}


def ask_line(root: str = ROOT) -> str:
    kit = os.path.join(root, "slk.py")
    ids = "; ".join("%s = %s (%s)" % (k["grade"], k["title"].get("en", k["grade"]), k["curriculum"])
                    for k in known_grades(root)) or "none listed yet"
    return ("ASK WITH THE PHOTOS (once, in the SAME sentence that asks for the book pages, never a question of its own): "
            "which school year the child is in (e.g. «3rd year of primary»). Save the answer: python3 %s child --grade "
            "<id> [--curriculum <id>] (known: %s; other years the same form: 1ap-5ap primary, 1am-4am middle school). "
            "Never answered: the curriculum's units (curricula/*.json) that match the book's pages, else your best "
            "guess, and say in one line of your last message that it is a guess. A folder of all the books: never ask (the "
            "books say it)." % (kit, ids))


def status_line(root: str = ROOT) -> str:
    i = grade_info(root)
    if not i["known"]:
        return "year: not known"
    return "year: %s%s (KIT/subjects/child.json; every lesson's \"grade\": \"%s\"%s)" % (
        i["grade"], (" = " + i["title"]) if i["title"] else "", i["grade"],
        (", \"curriculum\": \"%s\"" % i["curriculum"]) if i["curriculum"] else "")


def save(root: str, grade: str, curriculum: Optional[str] = None) -> Dict[str, Any]:
    grade = (grade or "").strip().lower()
    if not GRADE_RE.match(grade):
        return {"ok": False, "error": "a year id is lowercase letters, digits and -, e.g. 3ap"}
    if curriculum is not None:
        curriculum = curriculum.strip()
        if not os.path.isfile(os.path.join(root, "curricula", curriculum + ".json")):
            return {"ok": False, "error": "no curricula/%s.json" % curriculum}
    d = read(root)
    d.setdefault("kind", "child")
    d["grade"] = grade
    if curriculum:
        d["curriculum"] = curriculum
    else:
        match = [k["curriculum"] for k in known_grades(root) if k["grade"] == grade]
        if len(match) == 1 and not d.get("curriculum"):
            d["curriculum"] = match[0]
    p = child_path(root)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    tmp = p + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(d, fh, ensure_ascii=False, indent=2)
        fh.write("\n")
    os.replace(tmp, p)
    return {"ok": True, "path": p}


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("--grade", help="save the child's school year (the parent's answer), e.g. 3ap")
    p.add_argument("--curriculum", help="its curriculum (curricula/<id>.json), e.g. dz-primary")
    p.add_argument("--json", action="store_true", help="one JSON object")


def run(args: argparse.Namespace) -> int:
    if args.grade:
        r = save(ROOT, args.grade, args.curriculum)
        if not r["ok"]:
            print("NOT SAVED: %s" % r["error"])
            return 1
        print("SAVED %s" % status_line(ROOT))
        return 0
    i = grade_info(ROOT)
    if args.json:
        print(json.dumps(i, ensure_ascii=False))
        return 0
    print(status_line(ROOT))
    if not i["known"]:
        print(ask_line(ROOT))
    return 0


COMMAND = {"name": "child", "help": "the child's school year, asked once with the photos and kept in "
           "subjects/child.json (--grade saves the parent's answer)", "args": _add_args, "run": run}

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    _add_args(ap)
    sys.exit(run(ap.parse_args()))
