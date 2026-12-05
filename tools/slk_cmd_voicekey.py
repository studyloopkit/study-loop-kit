"""slk.py voice-key - the films' voice key in KIT/.env (contract section 10). Python 3.9 stdlib only.

    python3 slk.py voice-key            "voice key: yes" or "voice key: no". No key: the note to give the parent once
                                        (TELL block, ar / fr / en, tools/slk_voicekey.py), printed only the first time
                                        (then "already told": say nothing more). A key: the lessons still made with the
                                        device voice, to `make` again (REMAKE line)
    python3 slk.py voice-key --stdin    reads ONE key from stdin (a parent pasted it in the chat anyway), checks its
                                        form ("AIza" + 35 characters), writes GEMINI_API_KEY into KIT/.env (that line
                                        only, file mode 600). Prints SAVED or NOT SAVED; never the key
    python3 slk.py voice-key --json     {"key": bool, "told": day or null, "device_units": [...]} (with --stdin: {"saved": bool, "code"})

The app's Voice page does the same when the kit's server serves it (POST /api/voice-key, tools/slk_cmd_serve.py).
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_voicekey as VK  # noqa: E402


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("--stdin", action="store_true", help="read one key from stdin and save it to KIT/.env")
    p.add_argument("--json", action="store_true", help="one JSON object")


def _read_key() -> str:
    if sys.stdin is None:
        return ""
    if sys.stdin.isatty():
        import getpass
        return getpass.getpass("key (not shown): ")
    return sys.stdin.read(4096)


def run(args: argparse.Namespace) -> int:
    if args.stdin:
        key = re.sub(r"[\s\"'`]", "", _read_key() or "")
        r = VK.save_key(ROOT, key)
        if args.json:
            print(json.dumps({"saved": r["ok"], "code": r["code"]}))
            return 0 if r["ok"] else 1
        if not r["ok"]:
            if r["code"] == "format":
                print("NOT SAVED: this is not a Google AI Studio key (it starts with AIza and has 39 characters; %d "
                      "read). Nothing was changed." % len(key))
            else:
                print("NOT SAVED: KIT/.env could not be written. Nothing was changed.")
            return 1
        print("SAVED: the voice key is in KIT/.env, on this computer only. The films record their voice from the next "
              "make. For the questions read aloud in the app, it goes on the app's Voice page too (in the app: Settings, then Voice).")
        block = VK.remake_block(ROOT)
        if block:
            print(block)
        return 0
    has = VK.has_key(ROOT)
    if args.json:
        print(json.dumps({"key": has, "told": VK.told(ROOT), "device_units": VK.device_units(ROOT) if has else []}))
        return 0
    print("voice key: %s" % ("yes" if has else "no"))
    if has:
        block = VK.remake_block(ROOT)
        print(block or "Every lesson already made has the recorded voice (or will at its next make).")
        return 0
    day = VK.told(ROOT)
    if day:
        print("The parent was already told how to add one (%s): say nothing more about it unless they ask (the note: "
              "python3 %s card voice-key)." % (day, os.path.join(ROOT, "slk.py")))
        return 0
    print(VK.tell_block(root=ROOT))
    VK.mark_told(ROOT)
    return 0


COMMAND = {"name": "voice-key", "help": "the films' voice key in KIT/.env: is there one (and the note for the parent); "
           "--stdin saves one", "args": _add_args, "run": run}
