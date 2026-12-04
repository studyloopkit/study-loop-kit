"""slk.py plan - the revision plan the assistant wrote from the library (KIT/library/plan.json; contract 8.14).
Python 3.9 stdlib only.

    python3 slk.py plan check [--json]   validate plan.json against library.json: fix lines, then PLAN OK / NOT OK
    python3 slk.py plan next [--json]    the next lesson to make: NEXT subjects/<s>/<u> --pages … «title», or PLAN DONE
    python3 slk.py plan status [--json]  every lesson in order: ready | making | to do
    python3 slk.py plan page [--no-open] the revision page library/index.html, written and opened (section 8.15)

`check` also writes the revision page when the plan is OK; `make` refreshes it after each lesson of the plan.

How to write it: python3 slk.py card plan.
"""
from __future__ import annotations

import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_library as LB  # noqa: E402
import slk_revision as RV  # noqa: E402

WORD = {"ready": "ready ", "making": "making", "todo": "to do "}


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("action", nargs="?", choices=["check", "next", "status", "page"], default="check",
                   help="check (default), next, status or page")
    p.add_argument("--json", action="store_true", help="print the result as JSON")
    p.add_argument("--no-open", action="store_true", help="page: write the revision page without opening it")


def run(args: argparse.Namespace) -> int:
    man = LB.read_manifest()
    plan = LB.read_plan()
    r = LB.check_plan(plan, man)
    slk = os.path.join(ROOT, "slk.py")
    if args.action == "check":
        pg = RV.build(ROOT) if r["ok"] else None
        if args.json:
            if pg:
                r = dict(r, page=pg["path"])
            print(json.dumps(r, ensure_ascii=False, indent=1))
        else:
            lines = LB.check_lines(r)
            if pg and pg["ok"]:
                lines.insert(len(lines) - 1, "  the revision page (the parent's one place): %s" % pg["path"])
            print("\n".join(lines))
        return 0 if r["ok"] else 1
    if not r["ok"]:
        print("\n".join(LB.check_lines(r)))
        return 1
    rows = RV.lesson_rows(plan, ROOT)
    if args.action == "page":
        pg = RV.build(ROOT)
        opened = False
        if not args.no_open:
            import slk_cmd_make as MK
            opened = MK.open_in_browser(pg["path"])
        if args.json:
            print(json.dumps(dict(pg, opened=opened), ensure_ascii=False, indent=1))
        else:
            print("PAGE OK %s%s" % (pg["path"], " (opened in the browser)" if opened else ""))
        return 0
    if args.action == "status":
        if args.json:
            print(json.dumps([{k: v for k, v in x.items() if k not in ("mtime",)} for x in rows], ensure_ascii=False,
                             indent=1))
        else:
            for x in rows:
                print("  %s  %s  «%s»%s" % (WORD[x["status"]], x["path"], x["title"], "  (not on the exam)" if x["on_exam"] is False else ""))
            print("%d ready, %d being made, %d to do" % tuple(sum(1 for x in rows if x["status"] == k)
                                                           for k in ("ready", "making", "todo")))
        return 0
    # a lesson being made first (a new conversation finishes it), then the exam's lessons, then the rest
    nxt = RV.next_lesson(rows)
    ready = sum(1 for x in rows if x["status"] == "ready")
    if args.json:
        print(json.dumps({"next": {k: v for k, v in nxt.items() if k != "mtime"} if nxt else None, "done": nxt is None,
                          "ready": ready, "total": len(rows)}, ensure_ascii=False, indent=1))
        return 0
    if not nxt:
        print("PLAN DONE: every lesson of the plan has its pack (%d/%d)" % (ready, len(rows)))
        return 0
    print("NEXT %s%s  «%s»%s" % (nxt["path"], (" --pages " + " ".join(nxt["pages"])) if nxt["pages"] else "", nxt["title"],
                                ("  requirements: " + "; ".join(nxt["requirements"])) if nxt["requirements"] else ""))
    if not nxt["pages"]:
        print("  no book pages (not in these books): write the lesson from the teacher's list, the subject's exams and "
              "the curriculum; the film shows the lesson's items (no book pictures)")
    print("  %s (%d/%d ready): python3 %s make %s, then write lesson.json + film-script.json there and make again" % (
        "being made" if nxt["status"] == "making" else "to do", ready, len(rows), slk, nxt["path"]))
    return 0


COMMAND = {"name": "plan", "help": "the revision plan (library/plan.json): plan check | next | status | page",
           "args": _add_args, "run": run}
