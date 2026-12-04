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


# the last message of a whole revision, ready to give as it is (cheap models report too much otherwise)
DONE = {
    "ar": "المراجعة جاهزة: %d درسًا في %d موادّ، كلّها في صفحة المراجعة المفتوحة الآن: لكلّ درس فيلمه وملخّصه "
          "واختباره مع الحلّ، ولكلّ مادّة فيلم مراجعة واختبار تجريبي وملخّص. اطبعوا اختبارًا، يجيب طفلكم وحده، ثمّ أرسلوا لي صور الورقة.",
    "fr": "La révision est prête : %d leçons dans %d matières, toutes sur la page de la révision ouverte maintenant : "
          "pour chaque leçon son film, son résumé et son test avec le corrigé, et pour chaque matière un film de "
          "révision, un examen blanc et un résumé. Imprimez un test, votre enfant répond seul, puis envoyez-moi les photos de la feuille.",
    "en": "The revision is ready: %d lessons in %d subjects, all on the revision page now open: for each lesson its "
          "film, summary and test with the answers, and for each subject a review film, a mock exam and a summary. Print a test, your "
          "child answers alone, then send me photos of the sheet.",
}


def done_message(lang, lessons: int, subjects: int) -> str:
    return DONE.get(lang if lang in DONE else "en") % (lessons, subjects)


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
    # a lesson being made first (a new conversation finishes it), then the teacher's list, then ONE question to the
    # parent before the rest (list-first) unless the plan's "scope" holds the parent's own word
    step = RV.plan_step(rows, plan)
    nxt = step["next"]
    ready = sum(1 for x in rows if x["status"] == "ready")
    # the end of a subject (every planned lesson of it ready): its mock exam + key, its one-page summary, its review
    # film, in this order, with no question (contract section 8.20); before the next lesson
    import slk_review as RVW
    due = RVW.due(ROOT, plan)
    if args.json:
        print(json.dumps({"next": dict({k: v for k, v in nxt.items() if k != "mtime"},
                                       aims=LB.lesson_aims(plan, nxt["subject"], nxt["unit"])) if nxt else None,
                          "ask": step["ask"], "left": len(step["rest"]), "done": nxt is None and not step["ask"],
                          "ready": ready, "total": len(rows), "end_of_subject": due}, ensure_ascii=False, indent=1))
        return 0
    for line in RVW.due_lines(ROOT, plan):
        print(line)
    if due:
        print("  do these now, one command per call, in this order, with no question to the parent (allow each 10 "
              "minutes; LOOK at subjects/<s>/review/frames/sheet.png), then the line below")
    if step["ask"]:
        subs = []
        for x in step["rest"]:
            if x["subject"] not in subs:
                subs.append(x["subject"])
        print("ASK the teacher's list is ready (%d/%d lessons ready). Before the other %d lesson(s) (%s), ask the parent "
              "ONE short question in their language, e.g. «قائمة المعلّم جاهزة. هل أُكمل الدروس الأخرى (%d)؟» / "
              "\"The teacher's list is ready. Shall I go on with the other %d lessons?\"" % (
                  ready, len(rows), len(step["rest"]), ", ".join(subs), len(step["rest"]), len(step["rest"])))
        print("  their answer -> \"scope\" in %s: \"all\" (go on), \"list\" (stop here) or the subjects they name "
              "([\"history\"]); then python3 %s plan next. Never ask when they already said (\"do everything\", "
              "\"only history\"): write that scope and go on." % (os.path.join(LB.lib_dir(ROOT), "plan.json"), slk))
        return 0
    if not nxt:
        left = len(step["rest"])
        print("PLAN DONE: every lesson %s has its pack (%d/%d)%s" % (
            "of the plan" if not left else "the parent asked for", ready, len(rows),
            "; %d other lesson(s) left out by the parent's word (\"scope\")" % left if left else ""))
        subjects = len(set(x["subject"] for x in rows if x["status"] == "ready"))
        print("TELL THE PARENT (this message as it is, in your last reply; at most ONE more line, only for something "
              "they must do; no list of checks, no file names, no commands):")
        print("  " + done_message(plan.get("lang"), ready, subjects))
        return 0
    print("NEXT %s%s  «%s»%s" % (nxt["path"], (" --pages " + " ".join(nxt["pages"])) if nxt["pages"] else "", nxt["title"],
                                ("  requirements: " + "; ".join(nxt["requirements"])) if nxt["requirements"] else ""))
    for line in LB.aims_lines(LB.lesson_aims(plan, nxt["subject"], nxt["unit"])):
        print(line)
    if not nxt["pages"]:
        print("  no book pages (not in these books): write the lesson from the teacher's list, the subject's exams and "
              "the curriculum; the film shows the lesson's items (no book pictures)")
    print("  %s (%d/%d ready): python3 %s make %s, then write lesson.json + film-script.json there from those pages "
          "(they are in the folder: never ask the parent for photos of them) and make again" % (
              "being made" if nxt["status"] == "making" else "to do", ready, len(rows), slk, nxt["path"]))
    return 0


COMMAND = {"name": "plan", "help": "the revision plan (library/plan.json): plan check | next | status | page",
           "args": _add_args, "run": run}
