"""slk.py app - "open Study Loop": the app served in the background and opened in the browser, in one command that
returns at once (contract section 10). Python 3.9 stdlib only.

    python3 slk.py app                         every subject (subjects/), the app opened in the browser
    python3 slk.py app subjects/history        one subject (or a unit folder: its subject)
    python3 slk.py app … --no-open             start it, do not open a tab
    python3 slk.py app … --port N              the port to try first (default 8765; a busy one: any free port)

A server of THIS folder that already answers is reused; else `slk.py serve` is started detached from the assistant
(it keeps running when the conversation or its background tasks end, until the computer restarts), so the assistant
never has to keep a background task alive. Prints `Study Loop app: http://127.0.0.1:<port>/app/`; exit 1 when the
app could not start (then: open app/index.html, SETUP.md step 5).
"""
from __future__ import annotations

import argparse
import os
import re
import sys
import time
from typing import Any, Dict, Optional

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if HERE not in sys.path:
    sys.path.insert(0, HERE)


def served_folder(arg: Optional[str]) -> str:
    """subjects/ (default), subjects/<s>, or the subject of a unit folder subjects/<s>/<u>."""
    if not arg:
        return os.path.join(ROOT, "subjects")
    p = os.path.abspath(arg if os.path.isabs(arg) or os.path.exists(arg) else os.path.join(ROOT, arg))
    if os.path.isfile(os.path.join(p, "lesson.json")) and os.path.basename(os.path.dirname(os.path.dirname(p))) == "subjects":
        return os.path.dirname(p)
    return p


def start_app(folder: str, port: int = 8765) -> Dict[str, Any]:
    """-> {"ok", "url", "note"}"""
    import slk_cmd_make as MK
    import slk_cmd_serve as SV
    os.makedirs(folder, exist_ok=True)
    lessons = SV.find_lessons(folder)
    if lessons:
        sv = MK.ensure_server(folder, lessons[0]["path"], port)
        return {"ok": sv["ok"], "url": sv["url"], "note": sv["note"]}
    # no lesson yet: any server of this folder, else a new one
    j = MK._get_json("http://127.0.0.1:%d/api/lessons" % port)
    if isinstance(j, dict) and j.get("root_id") == SV.root_id(folder):
        return {"ok": True, "url": "http://127.0.0.1:%d/app/" % port, "note": "already running"}
    log = os.path.join(folder, ".serve.log")
    why = MK._start(folder, 0 if MK.port_taken(port) else port, log)
    if why:
        return {"ok": False, "url": None, "note": "the app could not start (%s)" % why}
    for _ in range(60):
        time.sleep(0.1)
        try:
            with open(log, encoding="utf-8") as fh:
                m = re.search(r"http://127\.0\.0\.1:(\d+)/app/", fh.read())
        except OSError:
            m = None
        if m:
            return {"ok": True, "url": m.group(0), "note": "started in the background"}
    return {"ok": False, "url": None, "note": "the app did not answer (see %s)" % log}


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("folder", nargs="?", default=None, help="subjects/<subject> or a unit folder (default: subjects/)")
    p.add_argument("--port", type=int, default=8765, help="the port to try first (default 8765)")
    p.add_argument("--no-open", action="store_true", help="do not open the app in the browser")


def run(args: argparse.Namespace) -> int:
    import slk_cmd_make as MK
    folder = served_folder(args.folder)
    r = start_app(folder, args.port)
    if not r["ok"]:
        print("The app could not start: %s" % r["note"])
        print("fix: open %s in the browser and say: press \"I received a lesson\" (SETUP.md step 5)"
              % os.path.join(ROOT, "app", "index.html"))
        return 1
    print("Study Loop app: %s (%s)" % (r["url"], r["note"]))
    if not args.no_open:
        print("Opened in the browser." if MK.open_in_browser(r["url"]) else
              "Could not open a browser tab: give the parent the address above.")
    return 0


COMMAND = {"name": "app", "help": "open Study Loop: the app served in the background (detached) and opened; returns at once",
           "args": _add_args, "run": run}
