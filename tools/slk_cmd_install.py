"""slk.py install - make this kit's skills available to coding assistants (contract section 10).

Python 3.9, standard library only. Works on Windows, macOS and Linux; `install.sh` and `scripts/setup.sh` are thin
wrappers around it. The folders are the ones each assistant's own documentation names (checked December 2026):

    claude       ~/.claude/skills          Claude Code (Cursor reads it too)
    agents       ~/.agents/skills          Codex, Cursor and other agents (Antigravity reads .agents/skills in a project)
    antigravity  ~/.gemini/config/skills   Google Antigravity (copied: its docs do not say that it follows links)
    cursor       ~/.cursor/skills          only with --only cursor: Cursor already reads ~/.agents/skills and
                                           ~/.claude/skills, so a third copy would list every skill again

    python3 slk.py install                     the default folders above (claude, agents, antigravity)
    python3 slk.py install --project DIR       the same, into DIR/.claude/skills and DIR/.agents/skills
    python3 slk.py install --copy              copy the folders instead of linking them
    python3 slk.py install --only claude,agents  only these assistants (claude, agents, antigravity, cursor)
    python3 slk.py install --dry-run           say what would happen; change nothing
    python3 slk.py install --uninstall         remove what this command installed (in every folder above), nothing else
    python3 slk.py install --check [--strict]  check the optional tools (Python, Chrome, Node, ffmpeg, ...)

An assistant with no skills folder still works: opened in the kit's folder it reads AGENTS.md (SETUP.md says so).

Safety rules:
- A folder is "ours" when it is a link to this kit's skills/<name> (or a broken link to <folder named like this
  kit>/skills/<name>, left behind when the kit moved), or a copy holding the marker file MARKER. Only "ours" is ever replaced or
  removed. Anything else with the same name is left alone and reported.
- A copy is first written next to its final place (marker first), then swapped in, so an interrupted copy never
  leaves half a skill; an unfinished `<name>.slk-new-XXXX` copy of ours is removed by the next run.
- A default install that finds this kit's skills in ~/.cursor/skills (v1.0 wrote them there) says so; it does not
  remove them (`--uninstall --only cursor` does).
- Windows without the right to make links (Developer Mode off): the skill is copied instead, with the marker.
- `--home DIR` uses DIR in place of your home folder (for tests and for people who keep tools elsewhere).
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import sys
import tempfile
import time
from typing import Any, Dict, List, Optional, Tuple

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SKILLS_SRC = os.path.join(ROOT, "skills")
MARKER = ".study-loop-kit.json"
KIT = "study-loop-kit"

# assistant key -> (folder under the home folder, folder under a project, who reads it, installed by default,
# links allowed). Sources: code.claude.com/docs/en/skills, learn.chatgpt.com/docs/build-skills (Codex),
# antigravity.google/docs/skills, cursor.com/docs/skills.
TARGETS: List[Tuple[str, str, str, str, bool, bool]] = [
    ("claude", os.path.join(".claude", "skills"), os.path.join(".claude", "skills"), "Claude Code", True, True),
    ("agents", os.path.join(".agents", "skills"), os.path.join(".agents", "skills"),
     "Codex, Cursor and other agents", True, True),
    ("antigravity", os.path.join(".gemini", "config", "skills"), os.path.join(".agents", "skills"), "Antigravity",
     True, False),
    ("cursor", os.path.join(".cursor", "skills"), os.path.join(".cursor", "skills"), "Cursor (also reads the two above)",
     False, True),
]


def _out(line: str = "") -> None:
    print(line)


# ------------------------------------------------------------------ what we install

def skills(src: str = SKILLS_SRC) -> List[str]:
    """Every skills/<name>/ folder that holds a SKILL.md, sorted."""
    if not os.path.isdir(src):
        return []
    return sorted(n for n in os.listdir(src)
                  if not n.startswith(".") and os.path.isfile(os.path.join(src, n, "SKILL.md")))


def target_roots(home: str, project: Optional[str], only: Optional[List[str]],
                 every: bool = False) -> List[Tuple[str, str, str, bool]]:
    """[(key, folder, who, links allowed)]: the default assistants, those named with --only, or every one (--uninstall).
    Two assistants that read the same folder (Codex and Antigravity in a project) share one entry; a copy wins."""
    base = os.path.abspath(os.path.expanduser(project)) if project else home
    keep = set(only) if only else None
    out: List[Tuple[str, str, str, bool]] = []
    for key, home_sub, proj_sub, who, default, links in TARGETS:
        if not (every or (key in keep if keep is not None else default)):
            continue
        root = os.path.join(base, proj_sub if project else home_sub)
        same = [k for k, r in enumerate(out) if _same_path(r[1], root)]
        if same:
            k0, r0, w0, l0 = out[same[0]]
            out[same[0]] = (k0, r0, w0 + ", " + who.split(" (")[0], l0 and links)
        else:
            out.append((key, root, who, links))
    return out


def _same_path(a: str, b: str) -> bool:
    return os.path.normcase(os.path.abspath(a)) == os.path.normcase(os.path.abspath(b))


# ------------------------------------------------------------------ is it ours?

def _same(a: str, b: str) -> bool:
    try:
        return os.path.samefile(a, b)
    except OSError:
        return os.path.normcase(os.path.abspath(a)) == os.path.normcase(os.path.abspath(b))


def _link_target(path: str) -> Optional[str]:
    try:
        t = os.readlink(path)
    except (OSError, ValueError):
        return None
    if t.startswith("\\\\?\\"):  # Windows long-path prefix
        t = t[4:]
    if not os.path.isabs(t):
        t = os.path.join(os.path.dirname(path), t)
    return os.path.normpath(t)


def _marker(path: str) -> Optional[Dict[str, Any]]:
    try:
        with open(os.path.join(path, MARKER), encoding="utf-8") as fh:
            data = json.load(fh)
    except (OSError, ValueError):
        return None
    return data if isinstance(data, dict) and data.get("kit") == KIT else None


def ownership(dst: str, src: str, name: str) -> str:
    """'absent' | 'link' (our link) | 'stale-link' | 'copy' (our marked copy) | 'foreign'."""
    if os.path.islink(dst):
        target = _link_target(dst)
        if target is None:
            return "foreign"
        if os.path.exists(dst):
            return "link" if _same(target, src) else "foreign"
        # broken link: ours only if it pointed to <a kit folder>/skills/<name> (the kit was moved or deleted) - a kit
        # folder has this kit's folder name. Another tool's broken link (a plugin on an unmounted drive) is not ours.
        parts = os.path.normpath(target).replace("\\", "/").rstrip("/").split("/")
        kits = {KIT, os.path.basename(os.path.dirname(os.path.abspath(src)))}
        return "stale-link" if len(parts) >= 3 and parts[-1] == name and parts[-2] == "skills" and parts[-3] in kits \
            else "foreign"
    if not os.path.lexists(dst):
        return "absent"
    if os.path.isdir(dst) and _marker(dst) is not None:
        return "copy"
    return "foreign"


# ------------------------------------------------------------------ actions

def _remove(path: str) -> None:
    if os.path.islink(path) or os.path.isfile(path):
        os.unlink(path)
    elif os.path.isdir(path):
        shutil.rmtree(path)


TMP_TAG = ".slk-new-"  # <skill>.slk-new-XXXX: a copy being written (mkdtemp), swapped in when complete


def _write_marker(folder: str, src: str, name: str) -> None:
    with open(os.path.join(folder, MARKER), "w", encoding="utf-8") as fh:
        json.dump({"kit": KIT, "skill": name, "source": src,
                   "installed": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                   "note": "Made by `python3 slk.py install --copy`. Run it again to update, or with --uninstall "
                           "to remove. Edits here are lost on update: edit the kit's skills/ folder instead."},
                  fh, indent=1)
        fh.write("\n")


def _copy(src: str, dst: str, name: str) -> None:
    # a fresh folder of our own next to the final place (never a name someone else may be using), then swapped in.
    # The marker goes in FIRST: if the run is killed half-way, the leftover is recognisably ours and the next run
    # removes it (leftovers(): an assistant would otherwise list it as a second skill).
    tmp = tempfile.mkdtemp(prefix=os.path.basename(dst) + TMP_TAG, dir=os.path.dirname(dst))
    try:
        _write_marker(tmp, src, name)
        shutil.copytree(src, tmp, ignore=shutil.ignore_patterns("__pycache__", ".DS_Store", MARKER), dirs_exist_ok=True)
    except BaseException:
        shutil.rmtree(tmp, ignore_errors=True)
        raise
    if os.path.lexists(dst):
        _remove(dst)
    os.replace(tmp, dst)


def leftovers(root: str, names: List[str]) -> List[str]:
    """Unfinished copies of ours in root: <skill>.slk-new-XXXX folders (not links) that hold our marker."""
    try:
        entries = os.listdir(root)
    except OSError:
        return []
    out = []
    for e in sorted(entries):
        base, sep, rest = e.partition(TMP_TAG)
        path = os.path.join(root, e)
        if sep and rest and base in names and not os.path.islink(path) and os.path.isdir(path) \
                and _marker(path) is not None:
            out.append(path)
    return out


def _link(src: str, dst: str) -> None:
    os.symlink(src, dst, target_is_directory=True)


def install_one(src: str, dst: str, name: str, copy: bool, dry: bool) -> Tuple[str, str]:
    """Returns (tag, message). Tags: linked, copied, kept, skipped, failed (+ 'would ' in a dry run)."""
    state = ownership(dst, src, name)
    if state == "foreign":
        return "skipped", "%s is not from this kit; left alone (rename or remove it, then run again)" % dst
    if state == "link" and not copy:
        return "kept", "%s already links to %s" % (dst, src)
    if dry:
        verb = "copy" if copy else "link"
        extra = " (replacing our %s)" % state.replace("-", " ") if state != "absent" else ""
        return "would " + verb, "%s -> %s%s" % (dst, src, extra)
    try:
        if copy:
            _copy(src, dst, name)
            return "copied", "%s (from %s)" % (dst, src)
        if state in ("stale-link", "copy"):
            _remove(dst)
        try:
            _link(src, dst)
            return "linked", "%s -> %s" % (dst, src)
        except (OSError, NotImplementedError) as exc:
            # Windows without Developer Mode, or a file system without links: copy instead
            _copy(src, dst, name)
            return "copied", "%s (links are not allowed here: %s; copied instead)" % (dst, _why(exc))
    except OSError as exc:
        return "failed", "%s: %s" % (dst, _why(exc))


def uninstall_one(src: str, dst: str, name: str, dry: bool) -> Tuple[str, str]:
    state = ownership(dst, src, name)
    if state == "absent":
        return "absent", dst
    if state == "foreign":
        return "skipped", "%s is not from this kit; left alone" % dst
    if dry:
        return "would remove", "%s (our %s)" % (dst, state.replace("-", " "))
    try:
        _remove(dst)
        return "removed", dst
    except OSError as exc:
        return "failed", "%s: %s" % (dst, _why(exc))


def _why(exc: BaseException) -> str:
    return getattr(exc, "strerror", None) or str(exc) or exc.__class__.__name__


def run_install(args: argparse.Namespace) -> int:
    home = os.path.abspath(os.path.expanduser(args.home)) if args.home else os.path.expanduser("~")
    only = None
    if args.only:
        only = [k.strip().lower() for k in args.only.split(",") if k.strip()]
        known = {t[0] for t in TARGETS}
        bad = [k for k in only if k not in known]
        if bad:
            sys.stderr.write("unknown assistant(s) in --only: %s (use %s)\n" % (", ".join(bad), ", ".join(sorted(known))))
            return 2
    names = skills()
    if not names:
        sys.stderr.write("no skills found under %s (expected skills/<name>/SKILL.md)\n" % SKILLS_SRC)
        return 2
    roots = target_roots(home, args.project, only, every=bool(args.uninstall and not only))
    mode = "remove" if args.uninstall else ("copy" if args.copy else "link")
    _out("Study Loop Kit skills - %s%s" % (mode, " (dry run: nothing changes)" if args.dry_run else ""))
    _out("Skills (%d) from %s: %s" % (len(names), SKILLS_SRC, ", ".join(names)))
    counts: Dict[str, int] = {}
    for key, root, who, links in roots:
        if args.uninstall and not os.path.isdir(root):
            continue  # nothing of ours can be there
        _out("")
        _out("%s  [%s]%s" % (root, who, "" if links or args.copy or args.uninstall else "  (copied: no links here)"))
        if not args.uninstall and not args.dry_run:
            try:
                os.makedirs(root, exist_ok=True)
            except OSError as exc:
                _out("  [failed]  cannot create %s: %s" % (root, _why(exc)))
                counts["failed"] = counts.get("failed", 0) + len(names)
                continue
        if not args.dry_run:
            for left in leftovers(root, names):  # an interrupted copy of ours (killed run): never a second skill
                shutil.rmtree(left, ignore_errors=True)
                _out("  [removed] %s (an unfinished copy)" % os.path.basename(left))
        for name in names:
            src = os.path.join(SKILLS_SRC, name)
            dst = os.path.join(root, name)
            if args.uninstall:
                tag, msg = uninstall_one(src, dst, name, args.dry_run)
                if tag == "absent":
                    continue
            else:
                tag, msg = install_one(src, dst, name, args.copy or not links, args.dry_run)
            counts[tag] = counts.get(tag, 0) + 1
            # short lines: the folder is printed above, the source once at the top
            _out("  [%s] %s" % (tag, msg.replace(src, "skills/" + name).replace(dst, name)))
    old = _older_cursor(home, args, roots, names)
    _out("")
    summary = ", ".join("%d %s" % (n, t) for t, n in sorted(counts.items())) or "nothing to do"
    _out("Done: " + summary + ".")
    if args.dry_run:
        _out("Run again without --dry-run to apply.")
    elif not args.uninstall:
        _out("Restart your assistant so it sees the skills (no need in this session: read skills/study-loop/SKILL.md). "
             "After an update of the kit, run this again: copies are refreshed, links follow by themselves.")
    if old:
        _out("Note: %s still holds this kit's skills from an older install (%d); Cursor also reads ~/.agents/skills, "
             "so it lists them twice. Remove them: python3 slk.py install --uninstall --only cursor"
             % (os.path.dirname(old[0]), len(old)))
    return 1 if counts.get("skipped") or counts.get("failed") else 0


def _older_cursor(home: str, args: argparse.Namespace, roots: List[Tuple[str, str, str, bool]],
                  names: List[str]) -> List[str]:
    """A default home install (v1.0 also wrote ~/.cursor/skills): our entries left there. Never removed silently:
    someone may have asked for --only cursor on purpose; the run only says so."""
    if args.uninstall or args.project or args.only or any(k == "cursor" for k, _, _, _ in roots):
        return []
    root = os.path.join(home, dict((t[0], t[1]) for t in TARGETS)["cursor"])
    return [os.path.join(root, n) for n in names
            if ownership(os.path.join(root, n), os.path.join(SKILLS_SRC, n), n) in ("link", "stale-link", "copy")]


# ------------------------------------------------------------------ --check (was scripts/setup.sh)

def run_check(args: argparse.Namespace) -> int:
    """Report the optional tools. The app itself needs none of them (open app/index.html)."""
    import platform
    import importlib.util
    sys.path.insert(0, HERE)
    try:
        import common  # tools/common.py: cross-platform finders
    except Exception as exc:  # pragma: no cover - common.py is part of the kit
        common = None
        sys.stderr.write("note: tools/common.py could not be loaded (%s)\n" % exc)

    missing_required = 0
    missing_optional = 0

    def row(tag: str, what: str, note: str) -> None:
        _out("  [%-4s] %-16s %s" % (tag, what, note))

    _out("Study Loop Kit - what this computer has")
    _out("Kit: %s" % ROOT)
    _out("The app needs nothing: open app/index.html (or the hosted page). The lines below are for extras.")
    _out("")
    v = sys.version_info
    if v >= (3, 9):
        row("OK", "Python", "%d.%d.%d (%s): every `slk` command works" % (v[0], v[1], v[2], sys.executable))
    else:
        row("MISS", "Python", "%d.%d is too old: install Python 3.9 or newer" % (v[0], v[1]))
        missing_required += 1

    def module(name: str, label: str, why: str, fix: str) -> bool:
        nonlocal missing_optional
        if importlib.util.find_spec(name) is not None:
            row("OK", label, "installed")
            return True
        row("OPT", label, "not installed (%s) -> %s" % (why, fix))
        missing_optional += 1
        return False

    module("numpy", "numpy", "music and sound effects for films", "pip install numpy")
    module("PIL", "Pillow", "cropping book pictures, stamped marking sheets", "pip install Pillow")
    if importlib.util.find_spec("fitz") is not None:
        row("OK", "PDF pages", "PyMuPDF installed")
    elif shutil.which("pdftoppm"):
        row("OK", "PDF pages", "pdftoppm (%s)" % shutil.which("pdftoppm"))
    elif platform.system() == "Darwin" and shutil.which("swift"):
        row("OK", "PDF pages", "macOS PDFKit (swift)")
    else:
        row("OPT", "PDF pages", "no PDF reader for book pages -> pip install pymupdf (or poppler)")
        missing_optional += 1

    def finder(fn: str) -> Optional[str]:
        if common is None:
            return None
        try:
            return getattr(common, fn)()
        except Exception:
            return None

    for fn, label, why, fix in (
            ("find_chrome", "Chrome", "PDF export and film rendering", "install Chrome or set CHROME=..."),
            ("find_node", "Node.js", "the app's tests, film check and render", "install Node 18+ or set NODE=..."),
            ("find_playwright_core", "playwright-core", "film check and render", "set PLAYWRIGHT_CORE=... to an "
             "existing copy"),
            ("find_ffmpeg", "ffmpeg", "MP4 films and audio mastering", "brew/apt install ffmpeg, or set FFMPEG=...")):
        found = finder(fn)
        if found:
            row("OK", label, found)
        else:
            row("OPT", label, "not found (%s) -> %s" % (why, fix))
            missing_optional += 1

    fonts_dir = os.path.join(ROOT, "assets", "fonts")
    try:
        nfonts = len([f for f in os.listdir(fonts_dir) if f.endswith((".woff2", ".ttf"))])
    except OSError:
        nfonts = 0
    if nfonts >= 10:
        row("OK", "Fonts", "%d font files in assets/fonts/" % nfonts)
    else:
        row("MISS", "Fonts", "expected font files in %s (found %d)" % (fonts_dir, nfonts))
        missing_required += 1

    # Voice key: only say whether one is set, never print it.
    has_key = bool(os.environ.get("GEMINI_API_KEY"))
    env_path = os.path.join(ROOT, ".env")
    if not has_key and os.path.isfile(env_path):
        try:
            with open(env_path, encoding="utf-8", errors="replace") as fh:
                has_key = any(line.strip().startswith("GEMINI_API_KEY=") and line.strip()[15:].strip()
                              for line in fh)
        except OSError:
            pass
    row("INFO", "Voice key", "set (command-line voice tools ready)" if has_key else
        "not set (optional: the app takes a key in Settings -> Voice; the command-line voice tools read "
        "GEMINI_API_KEY from .env)")

    _out("")
    if missing_required:
        _out("Status: %d needed item(s) missing, %d optional item(s) missing." % (missing_required, missing_optional))
        return 1
    if args.strict and missing_optional:
        _out("Status: %d optional item(s) missing (--strict)." % missing_optional)
        return 1
    _out("Status: ready (%d optional item(s) not found)." % missing_optional)
    _out("Tip: `python3 slk.py install --dry-run` shows where the skills would go.")
    return 0


# ------------------------------------------------------------------ command

def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("--project", metavar="DIR", help="install into DIR/.claude/skills and DIR/.agents/skills "
                                                    "instead of your home folder")
    p.add_argument("--copy", action="store_true", help="copy the skill folders instead of linking them "
                                                       "(automatic where links are not allowed)")
    p.add_argument("--uninstall", action="store_true", help="remove what this command installed; nothing else")
    p.add_argument("--dry-run", action="store_true", help="say what would happen; change nothing")
    p.add_argument("--only", metavar="LIST", help="comma-separated: claude, agents, antigravity, cursor (default: "
                                                  "claude, agents, antigravity)")
    p.add_argument("--home", metavar="DIR", help="use DIR in place of your home folder")
    p.add_argument("--check", action="store_true", help="check the optional tools instead of installing "
                                                        "(what scripts/setup.sh did)")
    p.add_argument("--strict", action="store_true", help="with --check: exit 1 when an optional tool is missing")


def run(args: argparse.Namespace) -> int:
    if args.check:
        return run_check(args)
    if args.strict:
        sys.stderr.write("--strict goes with --check\n")
        return 2
    return run_install(args)


COMMAND = {"name": "install",
           "help": "link or copy the skills for Claude Code, Codex, Cursor and Antigravity; --check lists optional "
                   "tools",
           "args": _add_args, "run": run}
