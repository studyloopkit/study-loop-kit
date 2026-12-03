"""slk.py storyboard - the film's storyboard page from an outline (plan section 9, step 2; contract section 8.7).
Python 3.9 stdlib only. No model, no network.

    python3 slk.py storyboard <outline.json> [--lesson FILE] [-o storyboard.html] [--check]

The outline ({"slk":1,"kind":"outline",…}; python3 slk.py card outline) is checked against its lesson (found by its
id under packs/, or a lesson file next to the outline, or --lesson). Then one static page is written (default:
storyboard.html next to the outline): a still frame of every beat, its intent, its estimated seconds and the total.
The parent removes or reorders beats (buttons), marks one "too long", writes one short comment per beat, taps
Approve and copies a few lines for the assistant. The page works from file://, in the hub and copied anywhere; the
same outline pasted into the app shows the same storyboard there. Exit 1 when a beat or the outline has a problem
(the lines say what to fix); the page still shows the beats that are fine.
"""
from __future__ import annotations

import argparse
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_film as F  # noqa: E402
import slk_lesson as L  # noqa: E402


def lesson_of(outline_text: str, outline_path: str, given: str) -> dict:
    """{"path", "lesson", "error"} for the outline's lesson."""
    path = given
    if not path:
        p = L.parse(outline_text)
        lid = p["value"].get("lesson") if p["ok"] and isinstance(p["value"], dict) else None
        path = F.find_lesson(lid, outline_path) if isinstance(lid, str) else None
        if not path:
            return {"path": None, "lesson": None,
                    "error": "the outline's lesson %s was not found under packs/ or next to the outline: pass --lesson FILE"
                             % (repr(lid) if lid else "(no \"lesson\" id)")}
    r = F.load_lesson(path)
    return {"path": path, "lesson": r["lesson"], "error": r["error"]}


def creative_part(o: dict, outline_path: str) -> dict:
    """Creative mode (contract section 8.11): the cost line, and the scene files next to the outline put inline (each
    checked here; the page checks them again and runs them only in a sandboxed frame)."""
    import slk_creative as CR
    ids = CR.custom_beats(o)
    if o.get("mode") == "creative":
        print("Creative mode: %d beat(s) with a scene by hand (%s): about %d tokens more; the parent allows it on the "
              "storyboard." % (len(ids), ", ".join(ids) or "none", CR.estimate(len(ids))))
    folder = os.path.dirname(os.path.abspath(outline_path)) if outline_path != "-" else os.getcwd()
    r = CR.resolve(o, folder)
    if r["lines"]:
        print("\n".join(r["lines"]))
    return r["outline"]


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("outline", help="the outline file (or a chat reply holding it); - reads stdin")
    p.add_argument("--lesson", default=None, help="the lesson file (default: found from the outline's lesson id)")
    p.add_argument("-o", "--out", default=None, help="the page to write (default: storyboard.html next to the outline)")
    p.add_argument("--check", action="store_true", help="check the outline only; write nothing")


def run(args: argparse.Namespace) -> int:
    text = F.read_text(args.outline)
    if text is None:
        print("NOT OK: cannot read %s" % args.outline)
        return 2
    found = lesson_of(text, args.outline if args.outline != "-" else os.getcwd() + "/-", args.lesson)
    if found["error"]:
        print("NOT OK: " + found["error"])
        return 1
    lesson = found["lesson"]
    res = F.outline(text, lesson=lesson, registry=F.registry())
    lines = F.report(res, "outline")
    o = res["outline"] or {}
    n_all = len(res["accepted"]) + len(res["rejected"])
    print("Outline for lesson %s: %d of %d beats ready." % (o.get("lesson") or lesson.get("id"), len(res["accepted"]), n_all))
    if lines:
        print("\n".join(lines))
    if not res["ok"]:
        print("NOT OK: no storyboard; fix the lines above (python3 slk.py card outline).")
        return 1
    plan = F.plan(o, lesson)
    print("%d beats, %s:" % (len(plan["beats"]), F.minutes(plan["total"])))
    for b in plan["beats"]:
        print("  %-6s %3d s  %s%s%s" % (b["id"], b["seconds"], b["intent"], "  [%s]" % ", ".join(b["items"]) if b["items"] else "  [title]",
                                        "  effect: " + b["effect"] if b.get("effect") else ""))
    if o.get("style"):
        print("Look: %s (film/styles/%s)." % (o["style"], o["style"]))
    o = creative_part(o, args.outline)
    failed = bool(res["errors"] or res["rejected"])
    if args.check:
        print("NOT OK: fix the lines above." if failed else "OK")
        return 1 if failed else 0
    out = args.out or os.path.join(os.path.dirname(os.path.abspath(args.outline)) if args.outline != "-" else os.getcwd(),
                                   "storyboard.html")
    ids = sorted(set(i for b in o["beats"] for i in b["items"]))
    title = o.get("title") or lesson.get("title") or "Film"
    html = F.page("storyboard", {"outline": o, "lesson": F.lesson_for_page(lesson, ids), "title": title,
                                 "lang": lesson.get("lang") or "ar"},
                  title, lesson.get("lang") or "ar", lesson.get("dir") or "rtl")
    os.makedirs(os.path.dirname(os.path.abspath(out)) or ".", exist_ok=True)
    with open(out, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(html)
    print("Wrote %s (%d KB). The parent opens it, keeps, orders and comments, taps Approve and copies the lines for you."
          % (os.path.relpath(out), len(html.encode("utf-8")) // 1024))
    print("Then write the narration for the kept beats only: python3 slk.py card narration")
    if failed:
        print("NOT OK: the page shows only the ready beats; fix the lines above.")
    return 1 if failed else 0


COMMAND = {"name": "storyboard", "help": "the film's storyboard page from an outline (no model; the parent approves)",
           "args": _add_args, "run": run}
