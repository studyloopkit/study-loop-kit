"""slk.py voice - make the read-aloud clips of a lesson (plan section 7.2; the twin of Settings -> Voice). Python 3.9 stdlib.

    python3 slk.py voice <lesson.json> [--dry-run] [--env FILE] [--model M] [--voice V] [--batch N] [--max-requests N]

The same clips as the app: every line SLK.voice reads aloud (numbers said as words), key = hash of (spoken text, voice,
language), one WAV per line in <lesson folder>/assets/audio/<key>.wav. A line that already has a clip (in any of the
offered voices) is never asked for again. Several lines go in one request and are cut at the pauses; when the pieces
do not match the lines, that batch is asked again one line per request. The key comes from $GEMINI_API_KEY (or
GEMINI_API_KEY_1, _2 ... ) in the environment or in the --env file; it is only sent in the x-goog-api-key header and
is never printed. --dry-run prints what it would cost and calls nothing. `slk.py pack <lesson> --with-audio` then puts
the clips in the lesson file.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from typing import Any, Dict, List, Optional, Tuple

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_lesson as L  # noqa: E402
import slk_voice as V  # noqa: E402

ROOT = os.path.dirname(HERE)
FREE_PER_DAY = 10  # about 10 requests a day per model per key on the free tier (check the current limits)


def read_env(path: Optional[str], environ: bool = True) -> Dict[str, str]:
    """KEY=value lines of a .env file (`export KEY=…` too); environ: the shell's GEMINI_API_KEY* also count."""
    out: Dict[str, str] = {}
    if path:
        try:
            with open(path, encoding="utf-8") as fh:
                for line in fh:
                    m = re.match(r"\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$", line)
                    if m:
                        out[m.group(1)] = m.group(2).strip().strip("'\"")
        except OSError:
            pass
    if environ:
        out.update({k: v for k, v in os.environ.items() if k.startswith("GEMINI_API_KEY")})
    return out


def keys_from(env: Dict[str, str]) -> List[str]:
    keys = []
    if env.get("GEMINI_API_KEY"):
        keys.append(env["GEMINI_API_KEY"])
    numbered = sorted((k for k in env if re.match(r"^GEMINI_API_KEY_[0-9]+$", k)), key=lambda k: int(k.rsplit("_", 1)[1]))
    for k in numbered:
        if env[k] and env[k] not in keys:
            keys.append(env[k])
    return keys


RETRY_WAIT = (3, 8)  # seconds before the 2nd and the 3rd try of a request the network dropped


def poster(key: str, timeout: Any = 180):
    """timeout: seconds, or a function giving the seconds left for this request (a time budget: slk.py make)."""
    def post(url: str, body: Dict[str, Any]) -> Tuple[int, str]:
        req = urllib.request.Request(url, data=json.dumps(body).encode("utf-8"), method="POST",
                                     headers={"x-goog-api-key": key, "content-type": "application/json"})
        # a home Wi-Fi drops a name lookup or a connection now and then: two more tries, a few seconds apart, before
        # the line goes to the device voice (an answer from the service, even an error, is never asked again here)
        for attempt in range(3):
            secs = timeout() if callable(timeout) else timeout
            if secs is not None and secs <= 0:
                return 0, ""  # no time left: the line is read by the device voice
            try:
                with urllib.request.urlopen(req, timeout=secs) as r:
                    return r.status, r.read().decode("utf-8", "replace")
            except urllib.error.HTTPError as e:
                try:
                    text = e.read().decode("utf-8", "replace")
                except Exception:  # pragma: no cover
                    text = ""
                return e.code, text.replace(key, "<key>")
            except ValueError:
                return 0, ""
            except (urllib.error.URLError, OSError):
                if attempt == 2:
                    return 0, ""
                time.sleep(RETRY_WAIT[attempt])
        return 0, ""  # pragma: no cover
    return post


def registry(path: Optional[str]) -> Dict[str, Any]:
    if path:
        return L.load_registry(path)
    reg = L.load_registry(os.path.join(ROOT, "components"))
    return reg or L.load_registry(os.path.join(ROOT, "tests", "fixtures", "components"))


def present(adir: str, line: Dict[str, Any]) -> Optional[str]:
    for v in list(dict.fromkeys(V.VOICES + [V.DEFAULT_VOICE])):
        k = V.clip_key(line["spoken"], v, line["lang"])
        if os.path.isfile(os.path.join(adir, k + ".wav")):
            return k
    return None


WORDS = {
    "daily": "{n} of {m} ready. The rest continue tomorrow (the free limit of the day is reached on every model).",
    "key": "The key was refused. Check that it was copied whole.",
    "offline": "No connection to the voice service.",
    "busy": "The voice service is busy. Try again later.",
    "quota": "The disk is full: no room for more clips.",
    "budget": "{n} of {m} ready. Stopped at --max-requests; run again to continue.",
}


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("lesson", help="the lesson file (lesson.json or <unit>.lesson.json); clips go next to it in assets/audio/")
    p.add_argument("--dry-run", action="store_true", help="print how many requests it will cost; call nothing")
    p.add_argument("--env", metavar="FILE", default=None, help="a .env file with GEMINI_API_KEY (or GEMINI_API_KEY_1, _2 ...)")
    p.add_argument("--model", default=None, help="the speech model to try first (default: %s, then the others)" % V.MODELS[0])
    p.add_argument("--voice", default=V.DEFAULT_VOICE, help="a Gemini voice (default %s; offered: %s)" % (V.DEFAULT_VOICE, ", ".join(V.VOICES)))
    p.add_argument("--batch", type=int, default=5, help="lines per request (default 5; 1 = one line per request)")
    p.add_argument("--max-requests", type=int, default=None, help="stop after this many requests")
    p.add_argument("--gap", type=float, default=22.0, help="seconds between requests (free tier: 3 a minute; default 22)")
    p.add_argument("--components", default=None, help="component folder (default: components/)")


def run(args: argparse.Namespace) -> int:
    try:
        with open(args.lesson, encoding="utf-8") as fh:
            text = fh.read()
    except OSError as exc:
        print("NOT OK: cannot read %s: %s" % (args.lesson, exc.strerror or exc))
        return 1
    r = L.load(text, registry(args.components))
    if not r.get("lesson"):
        print("NOT OK: the lesson does not load (run: python3 slk.py check %s)" % args.lesson)
        return 1
    lesson = r["lesson"]
    folder = os.path.dirname(os.path.abspath(args.lesson))
    adir = os.path.join(folder, "assets", "audio")
    lines = V.lesson_lines(lesson)
    todo = [l for l in lines if not present(adir, l)]
    chain = V.MODELS[:]
    if args.model:
        chain = [args.model] + [m for m in chain if m != args.model]
    reqs = len(V.batches(todo, args.batch))
    print("Lesson %s: %d lines to read aloud, %d already have a clip, %d to make." % (
        lesson.get("id") or "(no id)", len(lines), len(lines) - len(todo), len(todo)))
    if args.dry_run:
        print("Cost: %d request(s) of up to %d lines (voice %s; models in order: %s)." % (reqs, args.batch, args.voice, ", ".join(chain)))
        print("A batch that does not split cleanly costs one more request per line. Free keys allow about %d requests "
              "a day per model." % FREE_PER_DAY)
        return 0
    if not todo:
        print("%d of %d ready." % (len(lines), len(lines)))
        return 0
    keys = keys_from(read_env(args.env))
    if not keys:
        print("NOT OK: no key. Set GEMINI_API_KEY in the environment, or pass --env FILE (a .env with GEMINI_API_KEY=...).")
        return 1
    if args.voice not in V.VOICES:
        print("note: %s is not one of the offered voices; clips made with it are found only with --voice %s" % (args.voice, args.voice))

    def have(k: str) -> bool:
        return os.path.isfile(os.path.join(adir, k + ".wav"))

    def save(k: str, data: bytes, meta: Dict[str, Any]) -> Dict[str, Any]:
        try:
            os.makedirs(adir, exist_ok=True)
            tmp = os.path.join(adir, ".%s.tmp" % k)
            with open(tmp, "wb") as fh:
                fh.write(data)
            os.replace(tmp, os.path.join(adir, k + ".wav"))
            return {"ok": True}
        except OSError as exc:
            return {"ok": False, "code": "quota" if getattr(exc, "errno", 0) == 28 else "denied"}

    def on_request(info: Dict[str, Any]) -> None:
        print("  request %d: %d line(s) on %s" % (info["n"], info["lines"], info["model"]), flush=True)

    total_req, res = 0, None
    for i, key in enumerate(keys):
        budget = None if args.max_requests is None else max(0, args.max_requests - total_req)
        if budget == 0:
            break
        res = V.make_clips(todo, args.voice, have, save, poster(key), time.sleep, models=chain,
                           gap_ms=int(args.gap * 1000), batch=args.batch, max_requests=budget, on_request=on_request)
        total_req += res["requests"]
        for s in res["splits"]:
            if not s["ok"]:
                print("  a batch of %d lines did not split (%s, %d pieces heard): asked again line by line" % (
                    s["lines"], s["reason"], s["found"]))
        if res["stop"] != "daily" or i == len(keys) - 1:
            break
        print("  key %d is out for today; trying the next key" % (i + 1))
        time.sleep(args.gap)
    ready = len([l for l in lines if present(adir, l)])
    stop = res["stop"] if res else None
    if stop in WORDS:
        print(WORDS[stop].format(n=ready, m=len(lines)))
    else:
        print("%d of %d ready." % (ready, len(lines)))
    if res and res["failed"]:
        print("  %d line(s) could not be made this time." % len(res["failed"]))
    print("Clips in %s. Put them in the lesson file: python3 slk.py pack %s --with-audio" % (adir, args.lesson))
    return 0 if stop in (None, "daily", "budget") else 1


COMMAND = {"name": "voice", "help": "make the read-aloud clips of a lesson with a Gemini key (--dry-run: the cost)",
           "args": _add_args, "run": run}
