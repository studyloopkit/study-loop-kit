"""slk.py setup - the whole setup in one command, run from the kit the assistant just downloaded (contract section 10).
Python 3.9, standard library only.

    python3 <download>/slk.py setup            this computer? -> the kit in ~/StudyLoop -> skills installed -> doctor
    python3 <download>/slk.py setup --json     the same as one JSON object
    python3 slk.py setup --home DIR            DIR in place of the home folder (tests, the agent eval)

In order, stopping at the first step that fails (its `fix:` line says what to do):

    1 computer  a cloud or remote sandbox (Linux with no desktop, /.dockerenv, SSH_CONNECTION, CLAUDE_CODE_REMOTE):
                the parent's browser cannot reach it -> SETUP NOT OK (`--here` when the parent sits at it)
    2 place     KIT = ~/StudyLoop. This download IS ~/StudyLoop: nothing to do. ~/StudyLoop already holds a kit:
                that one is used (the family's lessons are there; this download is not needed and is left as is).
                Else the download is moved there (copied when a move is not possible), so the assistant never
                writes `mv` / `cd` lines with shell variables. ~/StudyLoop exists with other files: ~/StudyLoop-kit.
    3 install   `slk.py install` from KIT (skills for Claude Code, Codex/Cursor, Antigravity)
    4 doctor    `slk.py doctor` from KIT: ALL OK, or each problem with its `fix`
    then        no voice key in KIT/.env yet: the note the assistant gives the parent once, in ar / fr / en
                (TELL THE PARENT ONCE …: a free Google AI Studio key, pasted on the app's Voice page; never waited for).
                Not printed once `slk.py voice-key` marked it as told (KIT/subjects/.voice-key-told)

Last line: `SETUP OK KIT=<path>` (exit 0) or `SETUP NOT OK: <step>` (exit 1). Every later command is
`python3 <KIT>/slk.py <command>`, from any folder.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
from typing import Any, Callable, Dict, List, Optional

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if HERE not in sys.path:
    sys.path.insert(0, HERE)


def remote_signs(environ: Optional[Dict[str, str]] = None, platform: Optional[str] = None,
                 dockerenv: Optional[bool] = None) -> List[str]:
    """Why this looks like a cloud / remote computer (empty: the parent's own computer)."""
    env = os.environ if environ is None else environ
    plat = sys.platform if platform is None else platform
    signs = []
    if env.get("CLAUDE_CODE_REMOTE"):
        signs.append("CLAUDE_CODE_REMOTE is set (a cloud session)")
    if env.get("SSH_CONNECTION") or env.get("SSH_TTY"):
        signs.append("an SSH connection")
    if (os.path.exists("/.dockerenv") if dockerenv is None else dockerenv):
        signs.append("a container (/.dockerenv)")
    if plat.startswith("linux") and not (env.get("DISPLAY") or env.get("WAYLAND_DISPLAY")):
        signs.append("Linux with no desktop (no DISPLAY / WAYLAND_DISPLAY)")
    return signs


def _has_kit(folder: str) -> bool:
    return os.path.isfile(os.path.join(folder, "slk.py")) and os.path.isfile(os.path.join(folder, "SETUP.md"))


def _same(a: str, b: str) -> bool:
    try:
        return os.path.samefile(a, b)
    except OSError:
        return os.path.normcase(os.path.abspath(a)) == os.path.normcase(os.path.abspath(b))


def place(src: str, home: str) -> Dict[str, Any]:
    """Where the kit lives (SETUP.md step 1). -> {"ok", "kit", "note", "fix", "moved", "left"}"""
    target = os.path.join(home, "StudyLoop")
    out: Dict[str, Any] = {"ok": True, "kit": target, "note": "", "fix": "", "moved": False, "left": None}
    if _same(src, target):
        out["note"] = "the kit is in %s" % target
        return out
    if _has_kit(target):
        out.update(note="a kit is already in %s: it is used (it holds the family's lessons); this download (%s) is not "
                        "needed" % (target, src), left=src)
        return out
    if os.path.isdir(target) and not os.path.islink(target):
        try:
            if not os.listdir(target):
                os.rmdir(target)  # an empty folder (an unfinished earlier try)
        except OSError:
            pass
    if os.path.lexists(target):
        target = os.path.join(home, "StudyLoop-kit")
        out["kit"] = target
        if _has_kit(target):
            out.update(note="~/StudyLoop holds other files; the kit in %s is used" % target, left=src)
            return out
        if os.path.lexists(target):
            out.update(ok=False, note="~/StudyLoop and ~/StudyLoop-kit both hold other files",
                       fix="tell the parent in one sentence that a folder named StudyLoop already exists in their home "
                           "folder, and stop")
            return out
    try:
        os.makedirs(home, exist_ok=True)
        os.rename(src, target)
        out.update(moved=True, note="moved the download to %s" % target)
        return out
    except OSError:
        pass
    try:  # another disk, or a folder the move may not take: a copy (the download stays; it is not needed)
        shutil.copytree(src, target, symlinks=True, ignore=shutil.ignore_patterns("__pycache__"))
        out.update(note="copied the download to %s" % target, left=src)
        return out
    except (OSError, shutil.Error) as exc:
        shutil.rmtree(target, ignore_errors=True)
        out.update(ok=False, note="could not write %s (%s)" % (target, getattr(exc, "strerror", None) or exc),
                   fix="your tool or its sandbox refused the write: say so to the parent in one sentence and stop "
                       "(SETUP.md rule 7)")
        return out


def _slk(kit: str, args: List[str], home: Optional[str]) -> Dict[str, Any]:
    cmd = [sys.executable or "python3", os.path.join(kit, "slk.py")] + args + (["--home", home] if home else [])
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, cwd=kit, timeout=300)
        return {"rc": r.returncode, "out": r.stdout, "err": r.stderr}
    except (OSError, subprocess.SubprocessError) as exc:
        return {"rc": -1, "out": "", "err": str(exc)}


def setup(home: str, here: bool = False, home_arg: Optional[str] = None,
          say: Callable[[str], None] = print) -> Dict[str, Any]:
    res: Dict[str, Any] = {"ok": False, "kit": None, "steps": [], "doctor": None}

    def step(name: str, ok: bool, note: str, fix: str = "") -> None:
        res["steps"].append({"step": name, "ok": ok, "note": note, "fix": fix})
        say("  [%s] %-9s %s" % ("OK" if ok else "PROBLEM", name, note))
        if fix:
            say("            fix: %s" % fix)

    signs = [] if here else remote_signs()
    if signs:
        step("computer", False, "this looks like a cloud or remote computer: " + "; ".join(signs),
             "say to the parent in one sentence: send this same message in the assistant's app on your own computer "
             "(the app must open in your browser). Then stop. (The parent is at this computer: setup --here)")
        say("SETUP NOT OK: computer")
        return res
    step("computer", True, "the parent's own computer")
    pl = place(ROOT, home)
    if not pl["ok"]:
        step("place", False, pl["note"], pl["fix"])
        say("SETUP NOT OK: place")
        return res
    kit = pl["kit"]
    res["kit"] = kit
    res["left"] = pl["left"]
    step("place", True, pl["note"])
    r = _slk(kit, ["install"], home_arg)
    out = (r["out"] + r["err"]).strip()
    # exit 1 with only [skipped] lines is not a failure (someone else's folder with the same name: doctor says what)
    if r["rc"] not in (0, 1) or "[failed]" in out:
        say(out[-1500:])
        step("install", False, "the skills could not be installed", "do what the lines above say; a refused write: "
             "say so to the parent in one sentence and stop (SETUP.md rule 7)")
        say("SETUP NOT OK: install")
        return res
    step("install", True, "skills linked for Claude Code, Codex/Cursor and Antigravity")
    d = _slk(kit, ["doctor", "--json"], home_arg)
    try:
        dj = json.loads(d["out"])
    except ValueError:
        dj = {"ok": False, "checks": [{"status": "problem", "what": "doctor", "note": (d["err"] or d["out"])[-300:],
                                       "fix": "python3 %s doctor" % os.path.join(kit, "slk.py")}]}
    res["doctor"] = dj
    for c in dj.get("checks", []):
        if c.get("status") != "ok":
            say("  [%-7s] %-9s %s" % ("PROBLEM" if c["status"] == "problem" else "note", c.get("what", ""), c.get("note", "")))
            if c.get("fix"):
                say("            fix: %s" % c["fix"])
    if not dj.get("ok"):
        step("doctor", False, "%s problem(s) above" % dj.get("problems", "some"),
             "do each fix line, then python3 %s doctor until ALL OK" % os.path.join(kit, "slk.py"))
        say("SETUP NOT OK: doctor")
        return res
    step("doctor", True, "ALL OK (lines marked note are for you, fine as they are: never pass them on to the parent, never install "
         "anything or ask for a key for them)")
    res["ok"] = True
    if pl["left"]:
        say("note: %s is not needed any more (you may delete it)." % pl["left"])
    # the voice key: told once, at the start (the note in three languages; tools/slk_voicekey.py)
    import slk_voicekey as VK
    res["voice_key"] = VK.has_key(kit)
    if not res["voice_key"] and not VK.told(kit):
        say(VK.tell_block(root=kit))  # marked as told by `slk.py voice-key`, which the router runs next
    # the child's school year: asked once, in the sentence that asks for the photos (tools/slk_cmd_child.py)
    import slk_cmd_child as CH
    res["year"] = CH.grade_info(kit)["grade"]
    say(CH.status_line(kit))
    if not res["year"]:
        say(CH.ask_line(kit))
    say("NEXT: every command is python3 %s <command>, from any folder. Read %s, then %s, and go on with the "
        "parent's request (AUTO MODE)." % (os.path.join(kit, "slk.py"), os.path.join(kit, "AGENTS.md"),
                                          os.path.join(kit, "skills", "study-loop", "SKILL.md")))
    say("SETUP OK KIT=%s" % kit)
    return res


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("--home", metavar="DIR", help="use DIR in place of the home folder")
    p.add_argument("--here", action="store_true", help="the parent sits at this computer (skip the cloud check)")
    p.add_argument("--json", action="store_true", help="print one JSON object at the end")


def run(args: argparse.Namespace) -> int:
    home = os.path.abspath(os.path.expanduser(args.home)) if args.home else os.path.expanduser("~")
    if args.json:
        lines: List[str] = []
        res = setup(home, args.here, args.home and home, say=lines.append)
        res["log"] = lines
        print(json.dumps(res, ensure_ascii=False, indent=1))
    else:
        res = setup(home, args.here, args.home and home)
    return 0 if res["ok"] else 1


COMMAND = {"name": "setup",
           "help": "the whole setup from the kit just downloaded: this computer?, the kit in ~/StudyLoop, skills, doctor",
           "args": _add_args, "run": run}
