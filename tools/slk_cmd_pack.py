"""slk.py pack - make, check or read a lesson file (contract sections 8 and 10). Python 3.9 stdlib only.

    python3 slk.py pack <lesson.json> [-o out.slkpack] [--with-audio]   a .slkpack: lesson.json + the assets it names
    python3 slk.py pack <lesson.json> --link [--base URL]                  a lesson link (no pictures, ≤ 1800 chars)
    python3 slk.py pack check <lesson.json | file.slkpack> [--json]       what a shared lesson must hold (H2)
    python3 slk.py unpack <file.slkpack> [-o DIR] [--force]               (tools/slk_cmd_unpack.py)

Assets are read next to the lesson file (assets/... relative to its folder). `pack` refuses a lesson that `pack
check` refuses: child data, a missing picture, an item the components refuse. Audio goes in only with --with-audio
(then the read-aloud clips that `slk.py voice` made in assets/audio/ go in too, with their mapping in "assets").
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from typing import Any, Dict, List, Optional

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_lesson as L  # noqa: E402
import slk_pack as P  # noqa: E402

ROOT = os.path.dirname(HERE)
DEFAULT_BASE = os.environ.get("SLK_APP_URL", "")


def registry(path: Optional[str]) -> Dict[str, Any]:
    if path:
        return L.load_registry(path)
    reg = L.load_registry(os.path.join(ROOT, "components"))
    return reg or L.load_registry(os.path.join(ROOT, "tests", "fixtures", "components"))


def load_input(path: str) -> Dict[str, Any]:
    """A lesson file or a .slkpack -> {"ok", "lesson", "assets": {path: bytes}, "folder", "errors"}."""
    try:
        with open(path, "rb") as fh:
            data = fh.read()
    except OSError as exc:
        return {"ok": False, "errors": ["cannot read %s: %s" % (path, exc.strerror or exc)]}
    r = P.read(data)
    if not r["ok"]:
        return {"ok": False, "errors": ["%s %s" % (e["code"], e["path"]) for e in r["errors"]]}
    parsed = L.parse(r["text"])
    if not parsed["ok"] or not isinstance(parsed["value"], dict):
        return {"ok": False, "errors": ["the lesson text could not be read as JSON"]}
    lesson = parsed["value"]
    assets = dict(r["assets"])
    folder = os.path.dirname(os.path.abspath(path))
    if not P.is_zip(data):
        for ref in P.referenced(lesson):
            if P.path_problem(ref, "lesson"):
                continue
            full = os.path.join(folder, *ref.split("/"))
            if os.path.isfile(full):
                with open(full, "rb") as fh:
                    assets[ref] = fh.read()
    return {"ok": True, "lesson": lesson, "assets": assets, "folder": folder, "errors": [],
            "skipped": r.get("skipped") or [], "zipped": P.is_zip(data)}


WORDS = {
    "lesson": "the lesson has a problem", "item": "an item the components refuse",
    "child_data": "child data must never be in a lesson", "asset_missing": "named in the lesson but not found",
    "asset_kind": "not a picture or sound file", "asset_path": "an unsafe file name", "too_big": "too big",
    "asset_unused": "not used by the lesson (left out)", "audio_big": "the sounds are large (over 5 MB)",
    "audio_left_out": "sounds are left out (add --with-audio)", "second_person": "speaks to the child as 'you'; "
    "shared lessons speak in the first person", "big_lesson": "lesson.json is over 1 MB", "not_a_lesson": "not a lesson",
    "scene_code": "a creative film's scene code; lessons stay data only (scenes live in the film's folder)",
}


def print_check(r: Dict[str, Any]) -> None:
    for e in r["errors"]:
        print("  ERROR %s%s: %s%s" % (e["code"], " " + e["path"] if e["path"] else "", WORDS.get(e["code"], ""),
                                     " (%s)" % e["detail"] if e["detail"] not in (None, "") else ""))
    for w in r["warnings"]:
        print("  warning %s%s: %s" % (w["code"], " " + w["path"] if w["path"] else "", WORDS.get(w["code"], "")))
    s = r["sizes"]
    print("Sizes: lesson %d bytes, assets %d bytes (audio %d)." % (s["lesson"], s["assets"], s["audio"]))


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("target", nargs="+", metavar="lesson", help="lesson.json, or: check <lesson.json|file.slkpack>")
    p.add_argument("-o", "--out", default=None, help="output .slkpack (default: <unit>-<version>.slkpack next to it)")
    p.add_argument("--with-audio", action="store_true", help="put the sound files in too")
    p.add_argument("--link", action="store_true", help="print a lesson link instead of making a file")
    p.add_argument("--base", default=DEFAULT_BASE,
                   help="the app address for --link, e.g. https://<you>.github.io/study-loop-kit/app/ (default: $SLK_APP_URL)")
    p.add_argument("--components", default=None, help="component folder (default: components/)")
    p.add_argument("--json", action="store_true", help="print the check result as JSON")


def run(args: argparse.Namespace) -> int:
    tgt: List[str] = args.target
    reg = registry(args.components)
    if tgt[0] == "check":
        if len(tgt) != 2:
            sys.stderr.write("usage: slk.py pack check <lesson.json | file.slkpack>\n")
            return 2
        got = load_input(tgt[1])
        if not got["ok"]:
            print("NOT OK: " + "; ".join(got["errors"]))
            return 1
        assets = [{"path": k, "size": len(v)} for k, v in sorted(got["assets"].items())]
        r = P.check(got["lesson"], assets, reg, {"withAudio": True})
        if args.json:
            print(json.dumps(r, ensure_ascii=False, indent=1))
            return 0 if r["ok"] else 1
        print("Lesson %s (%s)" % (got["lesson"].get("id") or "(no id)", got["lesson"].get("version") or "?"))
        print_check(r)
        for sk in got.get("skipped") or []:
            print("  skipped in the file: %s (%s)" % (sk["path"], sk["code"]))
        print("OK" if r["ok"] else "NOT OK")
        return 0 if r["ok"] else 1
    if len(tgt) != 1:
        sys.stderr.write("usage: slk.py pack <lesson.json> [-o out.slkpack] [--with-audio] [--link]\n")
        return 2
    got = load_input(tgt[0])
    if not got["ok"]:
        print("NOT OK: " + "; ".join(got["errors"]))
        return 1
    lesson = got["lesson"]
    if args.link:
        r = P.link(lesson, args.base)
        if r["ok"]:
            print(r["url"])
            print("(%d characters)" % r["length"], file=sys.stderr)
            if not args.base:
                print("Put the app address in front of it (--base https://<you>.github.io/study-loop-kit/app/).",
                      file=sys.stderr)
            return 0
        if r["reason"] == "has_assets":
            print("This lesson has pictures or sounds: share the file instead (slk.py pack %s)." % tgt[0])
        elif r["reason"] == "too_long":
            print("The link would be %d characters (the limit is 1800): share the file instead (slk.py pack %s)."
                  % (r["length"], tgt[0]))
        else:
            print("No link: " + r["reason"])
        return 1
    if args.with_audio and got.get("folder") and not got.get("zipped"):
        # the read-aloud clips made by `slk.py voice` (assets/audio/<key>.wav) go in with their mapping
        import slk_voice as V
        fc = V.folder_clips(lesson, got["folder"])
        lesson = fc["lesson"]
        got["assets"].update(fc["assets"])
    assets = [{"path": k, "size": len(v)} for k, v in sorted(got["assets"].items())]
    r = P.check(lesson, assets, reg, {"withAudio": args.with_audio})
    if not r["ok"]:
        print("NOT OK: the lesson cannot be packed yet.")
        print_check(r)
        return 1
    m = P.make(lesson, got["assets"], reg, with_audio=args.with_audio)
    if not m["ok"]:
        print("NOT OK: " + "; ".join("%s %s" % (e["code"], e["path"]) for e in m["errors"]))
        return 1
    out = args.out
    if not out:
        unit = (lesson.get("id") or "lesson").split("/")[-1] or "lesson"
        out = os.path.join(got["folder"], "%s-%s.slkpack" % (unit, lesson.get("version") or "0.0.0"))
    with open(out, "wb") as fh:
        fh.write(m["bytes"])
    for w in r["warnings"]:
        print("  warning %s %s: %s" % (w["code"], w["path"], WORDS.get(w["code"], "")))
    for s in m["skipped"]:
        print("  left out: %s (%s)" % (s["path"], s["code"]))
    print("Wrote %s (%d bytes, %d asset(s))." % (out, len(m["bytes"]), len(got["assets"]) - len(m["skipped"])))
    return 0


COMMAND = {"name": "pack", "help": "make a .slkpack lesson file (or --link); 'pack check' checks a lesson before sharing",
           "args": _add_args, "run": run}
