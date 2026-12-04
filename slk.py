#!/usr/bin/env python3
"""Study Loop Kit - the one command (contract section 10). Python 3.9, standard library only.

    python3 slk.py check <lesson.json>     validate a lesson against the component schemas
    python3 slk.py test                    run the Node and Python tests

Adding a command: either add an entry to COMMANDS below, or drop a module tools/slk_cmd_<name>.py that defines

    COMMAND = {"name": "serve", "help": "one line", "args": add_arguments(parser), "run": run(args) -> int}

Modules are discovered at start-up, so later stages do not need to edit this file. Commands from the contract that
are not built yet are listed in PLANNED and answer with a clear message.
"""
from __future__ import annotations

import argparse
import importlib
import json
import os
import shutil
import subprocess
import sys
from typing import Any, Callable, Dict

ROOT = os.path.dirname(os.path.abspath(__file__))
TOOLS = os.path.join(ROOT, "tools")
if TOOLS not in sys.path:
    sys.path.insert(0, TOOLS)

COMPONENTS_DIR = os.path.join(ROOT, "components")
FIXTURE_COMPONENTS_DIR = os.path.join(ROOT, "tests", "fixtures", "components")


def _out(line: str = "") -> None:
    print(line)


# ------------------------------------------------------------------ check

def _add_check_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("lesson", help="lesson file (lesson.json, *.lesson.json, or a chat reply holding one); - reads stdin")
    p.add_argument("--components", metavar="DIR", default=None,
                   help="component folder (default: components/; falls back to tests/fixtures/components while "
                        "components/ is empty)")
    p.add_argument("--json", action="store_true", help="print the full loader result as JSON")
    p.add_argument("--fix-request", action="store_true", help="print only the text to send back to the assistant")


def _registry(path: Any) -> Dict[str, Any]:
    import slk_lesson
    if path:
        reg = slk_lesson.load_registry(path)
        if not reg:
            sys.stderr.write("note: no component.json found in %s\n" % path)
        return reg
    reg = slk_lesson.load_registry(COMPONENTS_DIR)
    if reg:
        return reg
    reg = slk_lesson.load_registry(FIXTURE_COMPONENTS_DIR)
    if reg:
        sys.stderr.write("note: components/ has no component.json yet; using the test components in "
                         "tests/fixtures/components (%s)\n" % ", ".join(reg))
    return reg


def _reject(result: Dict[str, Any], item_id: Any, index: int, typ: Any, errors: list) -> None:
    for e in errors:
        e["id"] = item_id
    if item_id in result["accepted"]:
        result["accepted"].remove(item_id)
    lesson = result["lesson"] or {}
    if isinstance(lesson.get("items"), list):
        lesson["items"] = [it for it in lesson["items"] if not (isinstance(it, dict) and it.get("id") == item_id)]
    result["rejected"].append({"id": item_id, "index": index, "type": typ, "errors": errors})
    result["ok"] = len(result["accepted"]) > 0


def _picture_size(path: str) -> Any:
    """(width, height) of a PNG, GIF or JPEG file from its header, else None (standard library only)."""
    import struct
    try:
        with open(path, "rb") as fh:
            head = fh.read(64 * 1024)
    except OSError:
        return None
    if head[:8] == b"\x89PNG\r\n\x1a\n" and len(head) >= 24:
        return struct.unpack(">II", head[16:24])
    if head[:6] in (b"GIF87a", b"GIF89a"):
        return struct.unpack("<HH", head[6:10])
    if head[:2] == b"\xff\xd8":
        i = 2
        while i + 9 < len(head):
            if head[i] != 0xFF:
                i += 1
                continue
            marker = head[i + 1]
            if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                h, w = struct.unpack(">HH", head[i + 5:i + 9])
                return (w, h)
            i += 2 + struct.unpack(">H", head[i + 2:i + 4])[0]
    return None


def _quran_check(text: str, result: Dict[str, Any]) -> None:
    """Qur'an text typed into an item of another kind, or taken from a book picture, is refused (the twin of the quran
    component's lint, which the app's loader runs too): the verses come from the kit's verified text only."""
    try:
        import slk_lesson
        import slk_quran
        data = slk_quran.load()
    except (ImportError, OSError, ValueError):
        return
    raw = slk_lesson.parse(text).get("value")
    where = {}
    if isinstance(raw, dict) and isinstance(raw.get("items"), list):
        for k, x in enumerate(raw["items"]):
            if isinstance(x, dict) and isinstance(x.get("id"), str):
                where.setdefault(x["id"], k)
    for it in list((result["lesson"] or {}).get("items") or []):
        if not isinstance(it, dict) or it.get("id") not in result["accepted"]:
            continue
        m = slk_quran.lint(it, data)
        if m:
            i = where.get(it["id"], -1)
            _reject(result, it["id"], i, it.get("type"), [{"path": "items[%d]" % i, "rule": "component",
                                                          "expected": "an item without quran text",
                                                          "got": "a %s item holding quran text" % it.get("type"), "fix": m + "."}])


def _app_checks(text: str, result: Dict[str, Any], lesson_path: Any) -> None:
    """What only the app's loader sees, so `check` says OK only for items the child's app really shows:
    1. each component's own sample() problems (tools/app_check.mjs runs the app's loader with Node);
    2. a label_image picture that is not next to the lesson file (the app would skip the item)."""
    accepted = set(result["accepted"])
    _quran_check(text, result)
    if lesson_path:
        import slk_lesson
        base = os.path.dirname(os.path.abspath(lesson_path))
        raw = slk_lesson.parse(text).get("value")
        where = {}
        if isinstance(raw, dict) and isinstance(raw.get("items"), list):
            for k, x in enumerate(raw["items"]):
                if isinstance(x, dict) and isinstance(x.get("id"), str):
                    where.setdefault(x["id"], k)
        for it in (result["lesson"] or {}).get("items") or []:
            i = where.get(it.get("id"), -1) if isinstance(it, dict) else -1
            img = it.get("image") if isinstance(it, dict) and it.get("type") == "label_image" else None
            if not isinstance(img, str) or "://" in img or img.startswith("data:") or it.get("id") not in accepted:
                continue
            size = _picture_size(os.path.join(base, img)) if os.path.isfile(os.path.join(base, img)) else None
            if size and (max(size) < 400 or max(size) > 2400 or size[1] > size[0] * 1.25):
                result["warnings"].append({"id": it.get("id"), "path": "items[%d].image" % i, "note":
                                           "the picture is %d x %d px: use 600-1200 px, landscape or square, so the "
                                           "numbers stay readable and the sheet keeps the whole question" % size})
            if not os.path.isfile(os.path.join(base, img)):
                _reject(result, it["id"], i, "label_image", [{
                    "path": "items[%d].image" % i, "rule": "asset", "expected": "a picture file next to the lesson",
                    "got": '"%s", which is not next to the lesson file' % img,
                    "fix": 'Put the picture at "%s" (relative to the lesson file), or correct the path.' % img}])
    node = os.environ.get("NODE") or shutil.which("node")
    if not node or not os.path.isfile(os.path.join(ROOT, "app", "components.js")):
        result["warnings"].append({"path": "(app checks)", "note": "Node.js is not on this computer, so the app's own item "
                                   "checks were skipped here: nothing to do (the app checks each item when it opens "
                                   "the lesson); never install anything for it and no need to tell the parent"})
        return
    try:
        res = subprocess.run([node, os.path.join(TOOLS, "app_check.mjs")], input=text, capture_output=True,
                             text=True, encoding="utf-8", timeout=120)
        out = json.loads(res.stdout or "{}")
    except (OSError, ValueError, subprocess.SubprocessError) as exc:
        out = {"ok": False, "error": str(exc)}
    if not out.get("ok"):
        result["warnings"].append({"path": "(app checks)", "note": "the app's own item checks could not run: %s"
                                   % out.get("error", "no answer from Node")})
        return
    for x in out.get("rejected") or []:
        if x.get("id") in result["accepted"]:
            _reject(result, x["id"], x.get("index", -1), x.get("type"), x.get("errors") or [])


def cmd_check(args: argparse.Namespace) -> int:
    import slk_lesson
    if args.lesson == "-":
        text = sys.stdin.read()
    else:
        try:
            with open(args.lesson, encoding="utf-8") as fh:
                text = fh.read()
        except OSError as exc:
            sys.stderr.write("cannot read %s: %s\n" % (args.lesson, exc.strerror or exc))
            return 2
        except UnicodeDecodeError:
            sys.stderr.write("cannot read %s: the file is not UTF-8 text\n" % args.lesson)
            return 2

    result = slk_lesson.load(text, _registry(args.components))
    if not args.components and result["lesson"] is not None:
        _app_checks(text, result, None if args.lesson == "-" else args.lesson)
    if args.lesson != "-" and isinstance(result["lesson"], dict):
        # from-the-book: a lesson made from the library's book pages names them on each skill (make stops on it)
        import slk_library
        unit = os.path.dirname(os.path.abspath(args.lesson))
        subs = os.path.dirname(os.path.dirname(unit))
        kit = os.path.dirname(subs) if os.path.basename(subs) == "subjects" else ROOT
        for x in slk_library.page_refs(result["lesson"], unit, kit):
            result["warnings"].append({"path": x["path"], "note": "%s (fix: %s)" % (x["note"], x["fix"])})
    # exit 1 on any error (contract section 10): lesson problems, or items left out by their component schema
    failed = (not result["ok"]) or bool(result["errors"]) or bool(result["rejected"])

    if args.json:
        _out(json.dumps(result, ensure_ascii=False, indent=2))
        return 1 if failed else 0
    if args.fix_request:
        _out(slk_lesson.fix_request(result))
        return 1 if failed else 0

    lesson = result["lesson"] or {}
    total = len(result["accepted"]) + len(result["rejected"])
    head = "Lesson %s" % (lesson.get("id") or "(no id)")
    if lesson.get("version"):
        head += " (%s)" % lesson["version"]
    if lesson.get("title"):
        head += " - %s" % lesson["title"]
    if result["lesson"] is None:
        _out("The lesson could not be read.")
    else:
        _out(head)
        _out("%d of %d items ready (%d accepted, %d rejected)."
             % (len(result["accepted"]), total, len(result["accepted"]), len(result["rejected"])))

    if result["repairs"]:
        _out("")
        _out("Repaired automatically (%d):" % len(result["repairs"]))
        for r in result["repairs"]:
            _out("  - %s at %s: %s" % (r["kind"], r["path"] or "(whole text)", r["note"]))

    if result["errors"]:
        _out("")
        _out("Lesson problems (%d):" % len(result["errors"]))
        for e in result["errors"]:
            _out("  - %s: expected %s; got %s." % (e["path"] or "(lesson)", e["expected"], e["got"]))
            _out("    fix: %s" % e["fix"])

    if result["rejected"]:
        _out("")
        _out("Items not used (%d):" % len(result["rejected"]))
        for rej in result["rejected"]:
            who = rej["id"] if rej["id"] is not None else "#%d" % (rej["index"] + 1)
            kind = " (%s)" % rej["type"] if rej["type"] else ""
            for e in rej["errors"]:
                _out("  - %s%s %s: expected %s; got %s." % (who, kind, e["path"], e["expected"], e["got"]))
                _out("    fix: %s" % e["fix"])

    if result["warnings"]:
        _out("")
        _out("Warnings (%d):" % len(result["warnings"]))
        for w in result["warnings"]:
            _out("  - %s: %s" % (w["path"], w["note"]))

    _out("")
    if not result["ok"]:
        _out("NOT OK: " + ("nothing could be loaded." if result["lesson"] is None else "no item is usable."))
    elif result["errors"]:
        _out("NOT OK: the lesson loads, but fix the lesson problems above before sharing it.")
    elif result["rejected"]:
        _out("NOT OK: the lesson LOADS with %d item(s) left out. `python3 slk.py check --fix-request %s` prints "
             "the text for the assistant." % (len(result["rejected"]), args.lesson))
    else:
        _out("OK")
    return 1 if failed else 0


# ------------------------------------------------------------------ test

def _add_test_args(p: argparse.ArgumentParser) -> None:
    g = p.add_mutually_exclusive_group()
    g.add_argument("--js", action="store_true", help="only the Node tests")
    g.add_argument("--py", action="store_true", help="only the Python tests")


def cmd_test(args: argparse.Namespace) -> int:
    status = 0
    if not args.py:
        node = shutil.which("node")
        if node is None:
            _out("node not found: the JavaScript tests were skipped (install Node 18+ to run them).")
        else:
            _out("$ node tests/run.mjs")
            status |= subprocess.call([node, os.path.join("tests", "run.mjs")], cwd=ROOT)
    if not args.js:
        _out("$ python3 -m unittest discover tests")
        status |= subprocess.call([sys.executable, "-m", "unittest", "discover", "tests"], cwd=ROOT)
    _out("tests: " + ("FAILED" if status else "all passed"))
    return 1 if status else 0


# ------------------------------------------------------------------ the command table

COMMANDS: Dict[str, Dict[str, Any]] = {
    "check": {"help": "validate a lesson with the component schemas; exit 1 on errors",
              "args": _add_check_args, "run": cmd_check},
    "test": {"help": "run the Node and Python tests", "args": _add_test_args, "run": cmd_test},
}

# Contract section 10 commands that later stages add (as COMMANDS entries or tools/slk_cmd_<name>.py modules).
PLANNED: Dict[str, str] = {
    "serve": "serve app/ on 127.0.0.1 with the lesson/evidence API (stage 2)",
    "card": "print model cards for components (stage 2)",
    "bundle": "regenerate app/components.js (stage 2)",
    "pack": "make a .slkpack lesson file (stage 4)",
    "unpack": "read a .slkpack lesson file (stage 4)",
    "sync": "the assistant side of the exchange: digest, import, make (stage 4)",
    "pdf": "print the paper version to PDF with Chrome (stage 4)",
    "install": "install the skills for Claude Code, Codex, Cursor, ... (stage 4)",
}


def _discover() -> Dict[str, Dict[str, Any]]:
    found: Dict[str, Dict[str, Any]] = {}
    if not os.path.isdir(TOOLS):
        return found
    for fname in sorted(os.listdir(TOOLS)):
        if not (fname.startswith("slk_cmd_") and fname.endswith(".py")):
            continue
        modname = fname[:-3]
        try:
            mod = importlib.import_module(modname)
        except Exception as exc:  # a broken add-on must not break the other commands
            sys.stderr.write("warning: tools/%s could not be loaded: %s\n" % (fname, exc))
            continue
        spec = getattr(mod, "COMMAND", None)
        if not isinstance(spec, dict) or not isinstance(spec.get("name"), str) or not callable(spec.get("run")):
            sys.stderr.write("warning: tools/%s has no valid COMMAND dict\n" % fname)
            continue
        if spec["name"] in COMMANDS:
            sys.stderr.write("warning: tools/%s redefines built-in command %r; ignored\n" % (fname, spec["name"]))
            continue
        found[spec["name"]] = spec
    return found


def _planned(name: str, what: str) -> Callable[[argparse.Namespace], int]:
    def run(_args: argparse.Namespace) -> int:
        sys.stderr.write("'%s' is not built yet: %s.\n" % (name, what))
        return 2
    return run


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="slk.py", description="Study Loop Kit: one command for lessons, the app and the tests.")
    sub = parser.add_subparsers(dest="command", metavar="<command>")
    table = dict(COMMANDS)
    table.update(_discover())
    for name, spec in table.items():
        p = sub.add_parser(name, help=spec.get("help", ""), description=spec.get("help", ""))
        if callable(spec.get("args")):
            spec["args"](p)
        p.set_defaults(_run=spec["run"])
    for name, what in PLANNED.items():
        if name in table:
            continue
        p = sub.add_parser(name, help="(not built yet) " + what, add_help=True)
        p.add_argument("rest", nargs=argparse.REMAINDER, help=argparse.SUPPRESS)
        p.set_defaults(_run=_planned(name, what))
    return parser


def main(argv: Any = None) -> int:
    try:
        sys.stdout.reconfigure(errors="replace")  # type: ignore[attr-defined]
    except (AttributeError, ValueError):
        pass
    parser = build_parser()
    args = parser.parse_args(argv)
    if not getattr(args, "_run", None):
        parser.print_help()
        return 2
    _kit_relative(args)
    return int(args._run(args) or 0)


def _kit_relative(args: argparse.Namespace) -> None:
    """Commands run from any folder: a path given as subjects/… or inbox/… that does not exist from the current
    folder is read from the kit folder (`python3 ~/StudyLoop/slk.py check subjects/history/t2-u1/lesson.json` works
    without a `cd`, which some assistants refuse to chain)."""
    if os.path.abspath(os.getcwd()) == ROOT:
        return

    def fix(v: Any) -> Any:
        if not isinstance(v, str) or not v or os.path.isabs(v):
            return v
        head = v.replace("\\", "/").split("/")[0]
        if head in ("subjects", "inbox") and not os.path.exists(v):
            return os.path.join(ROOT, v)
        return v

    for k, v in list(vars(args).items()):
        if k.startswith("_"):
            continue
        if isinstance(v, list):
            setattr(args, k, [fix(x) for x in v])
        else:
            setattr(args, k, fix(v))


if __name__ == "__main__":
    sys.exit(main())
