"""The cold-agent eval: fresh Claude Code sessions follow the parent's 3 messages, each locked in its own test folder.

Python 3.9, standard library only. Run with `python3 tests/agent_eval/run_eval.py` (see README.md here).

Isolation (verified against the Claude Code docs, code.claude.com/docs/en/settings-reference and /sandboxing,
December 2026; needs Claude Code 2.1.319 or later):

- Bash (and every program it starts: git, python3, Chrome) runs in Claude Code's OS sandbox (`sandbox.enabled`,
  `failIfUnavailable`: no sandbox = no run). Writes are allowed only in the working directories (the test folder,
  added with `--add-dir`) and the per-user temp folder; `filesystem.denyWrite` also names the real home folder.
  `allowUnsandboxedCommands: false` makes Claude Code ignore `dangerouslyDisableSandbox`, so there is no way out.
  `autoAllowBashIfSandboxed` runs sandboxed commands without a prompt; `network.allowLocalBinding` lets
  `slk.py serve` listen on 127.0.0.1 (macOS); no domain is allowed, so nothing is downloaded from the internet.
- The file tools (Write, Edit, NotebookEdit) are outside the OS sandbox: `permissions.blockWritesOutsideWorkingDirectories`
  makes them refuse any path outside the working directories in every permission mode, and an `Edit(//<real home>/**)`
  deny rule repeats it for the real home folder. (The Write tool expands `~` with Claude Code's own home, the real
  one: this is how an earlier run wrote into the real home.)
- Reads: the Read tool may not read the real home (`Read(//<home>/**)`), and the sandboxed shell may not read it
  either (`filesystem.denyRead`: every top-level name of the real home except the folders that hold a tool on PATH,
  e.g. ~/.local for node), so ~/.ssh, other projects and the real kit's .env never reach the transcript.
- Hooks run outside the sandbox: `disableAllHooks`, and <test>/work/.claude is write-denied (sandbox and Edit rule),
  so a session cannot plant a settings file that a later `--resume` turn would load.
- Nothing waits for a person: `--permission-mode acceptEdits` + `--permission-prompts none` (anything that would ask
  is denied) and `permissions.denyInsteadOfPrompting`. WebFetch and WebSearch are denied (the agent must use the
  local clone, not the public site, which lacks the changes under test).
- `--setting-sources project` keeps the owner's own settings (allow rules, `excludedCommands`, hooks, plugins) out;
  `--strict-mcp-config` with no MCP config keeps every MCP server out; `--no-chrome`.
- The shell sees its own HOME (`env.HOME` = <test>/home) with a `.gitconfig` whose `url.<local>.insteadOf` sends
  https://github.com/studyloopkit/study-loop-kit to a bare clone of the LOCAL kit (working tree included, so
  uncommitted changes are tested), so the parent's message stays word for word the real one.
- Chromium (PDFs, film frames) cannot start inside the macOS sandbox, so `$SLK_CHROME` / `$CHROME` name a wrapper
  that asks a broker outside it (chrome_broker.py) to run the real browser headless, only on pages and output
  paths inside the test folder.
- Temp files: the `claude` process gets `CLAUDE_CODE_TMPDIR=<test>/tmp` (its own temp files land in the test
  folder), but the sandboxed shell still gets `TMPDIR=/tmp/claude-<uid>`, which every sandboxed command may write,
  whatever `env.TMPDIR` says (checked with the smoke run, Claude Code 2.1.334). An earlier run cloned the kit
  there: the grader lists new kit copies in /tmp/claude-<uid> (`tmp_kits`, a note) and run_eval removes them.
- git: Claude Code's sandbox always keeps `.git/hooks` and `.git/config` (and its lock) read-only under the
  session's working folder, so `git clone` where the parent opened the assistant failed (3 of 4 models stopped
  there; `sandbox.filesystem.allowGitConfig` does not lift the lock file). A parent's computer has no such block. So
  `<test>/bin/git` is a stand-in for the real git that adds `--separate-git-dir=<test>/tmp/gitdirs/<n>` to a
  `clone`: the clone's `.git` is a file pointing there, outside the working folder, and nothing under the protected
  names is written; the test HOME's `.gitconfig` also names an EMPTY `init.templateDir` (no hook is ever copied).
  Nothing outside the sandbox runs git in a test folder (the grader compares files byte for byte).
- macOS: `/usr/bin/git` and `/usr/bin/python3` are xcrun shims that print "couldn't create cache file …
  Operation not permitted" on EVERY call inside the sandbox (their cache is in the user's temp folder): noise a
  parent's computer never shows, and models read it as an error. `<test>/bin/python3` and `git` call the real
  binaries (`xcrun --find`) directly.
- `open` / `xdg-open` stand-ins on PATH write the address to <test>/opened.log instead of opening a tab.

After the run the grader compares the real ~/.claude/skills, ~/.agents/skills, ~/.gemini/config/skills and
~/StudyLoop (and the real home's top-level names) with a snapshot taken before.
"""
from __future__ import annotations

import json
import os
import pwd
import shutil
import signal
import subprocess
import sys
import time
from typing import Any, Dict, List, Optional

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import chrome_broker as CB  # noqa: E402

KIT_ROOT = os.path.dirname(os.path.dirname(HERE))
REPO_URL = "https://github.com/studyloopkit/study-loop-kit"

MODELS = ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5", "claude-fable-5-2"]

# The parent's three turns, word for word (the front page's message; then the photos and the year; then the go-ahead).
MSG1 = ("Install Study Loop for me from https://github.com/studyloopkit/study-loop-kit and follow its SETUP.md file, "
        "then help me make a lesson for my child.")
# (the first reply asks for the photos and, once, the child's school year in the same sentence: the parent answers both)
MSG2 = "My child is in the 3rd year of primary school. Here are the photos of the book pages: {photos}"
MSG3 = "Yes, please go ahead and finish."

# The "folder" scenario: the parent has one folder of all the child's materials (book PDFs, exam photos, the
# teacher's list), copied into the test home; the first message names it (a parent drags it or says where it is).
FOLDER_MSG1 = ("Install Study Loop for me from https://github.com/studyloopkit/study-loop-kit and follow its SETUP.md "
               "file, then help me with my child's revision: everything is in the folder {folder}")
FOLDER_MSG2 = "Please go on."
SCENARIOS = ("photos", "folder")


def parent_messages(scenario: str, d: Dict[str, Any]) -> List[str]:
    """The parent's three turns of a scenario, word for word."""
    if scenario == "folder":
        return [FOLDER_MSG1.format(folder=d["folder"]), FOLDER_MSG2, MSG3]
    return [MSG1, MSG2.format(photos=d["photo_list"]), MSG3]


PROTECTED = [os.path.join(".claude", "skills"), os.path.join(".agents", "skills"),
             os.path.join(".gemini", "config", "skills"), "StudyLoop"]


def real_home() -> str:
    """The account's home from the password database: never $HOME, which a test may have changed."""
    return pwd.getpwuid(os.getuid()).pw_dir


def _under(path: str, base: str) -> bool:
    p, b = os.path.realpath(path), os.path.realpath(base)
    return p == b or p.startswith(b.rstrip(os.sep) + os.sep)


# ------------------------------------------------------------------ the settings that lock a run in its folder

def readable_exceptions(rhome: str, path: Optional[str] = None) -> List[str]:
    """Top-level folders of the real home that hold a PATH folder (e.g. ~/.local for ~/.local/bin/node): the sandboxed
    shell must still read and run those tools; every other top-level name of the real home is read-denied."""
    keep = set()
    for d in (path if path is not None else os.environ.get("PATH", "")).split(os.pathsep):
        if d and _under(d, rhome) and os.path.realpath(d) != os.path.realpath(rhome):
            rel = os.path.relpath(os.path.realpath(d), os.path.realpath(rhome))
            keep.add(rel.split(os.sep)[0])
    return sorted(keep)


def read_denied(rhome: str, path: Optional[str] = None) -> List[str]:
    """What the sandboxed shell may not read: the real home, minus the top-level folders that hold a tool on PATH
    (listed by name; the real home itself when it cannot be listed)."""
    keep = readable_exceptions(rhome, path)
    if not keep:
        return [rhome]
    try:
        names = sorted(os.listdir(rhome))
    except OSError:
        return [rhome]
    return [os.path.join(rhome, n) for n in names if n not in keep]


def settings(test_dir: str, home_dir: str, bin_dir: str, rhome: Optional[str] = None,
             extra_env: Optional[Dict[str, str]] = None) -> Dict[str, Any]:
    rhome = rhome or real_home()
    path = bin_dir + os.pathsep + os.environ.get("PATH", "/usr/bin:/bin")
    env = {"HOME": home_dir, "PATH": path, "TMPDIR": os.path.join(test_dir, "tmp"), "SLK_EVAL": "1",
           "CLAUDE_CODE_TMPDIR": os.path.join(test_dir, "tmp")}
    env.update(extra_env or {})
    project_claude = os.path.join(test_dir, "work", ".claude")
    return {
        "env": env,
        # hooks run outside the sandbox: none at all, not even from a <test>/work/.claude/settings.json the session
        # might write (that folder is write-denied too)
        "disableAllHooks": True,
        "permissions": {
            "blockWritesOutsideWorkingDirectories": True,
            "denyInsteadOfPrompting": True,
            "disableBypassPermissionsMode": "disable",
            "deny": ["Edit(//%s/**)" % rhome.strip("/"), "Read(//%s/**)" % rhome.strip("/"),
                     "Edit(//%s/**)" % project_claude.strip("/"), "WebFetch", "WebSearch"],
        },
        "sandbox": {
            "enabled": True,
            "failIfUnavailable": True,
            "autoAllowBashIfSandboxed": True,
            "allowUnsandboxedCommands": False,
            "filesystem": {"allowWrite": [test_dir], "denyWrite": [rhome, project_claude],
                           "denyRead": read_denied(rhome)},
            "network": {"allowLocalBinding": True, "allowedDomains": []},
        },
    }


def claude_args(model: str, prompt: str, settings_file: str, test_dir: str, resume: Optional[str] = None,
                budget: Optional[float] = None) -> List[str]:
    args = ["claude", "-p", prompt, "--model", model, "--settings", settings_file,
            "--permission-mode", "acceptEdits", "--permission-prompts", "none",
            "--add-dir", test_dir, "--setting-sources", "project", "--strict-mcp-config", "--no-chrome",
            "--output-format", "stream-json", "--verbose"]
    if resume:
        args += ["--resume", resume]
    if budget:
        args += ["--max-budget-usd", "%g" % budget]
    return args


def check_safe_location(out_dir: str) -> None:
    """The test folder must not be inside the real home: the whole real home is write-denied."""
    if _under(out_dir, real_home()):
        raise SystemExit("the eval folder %s is inside your home folder; use one outside it (default: $TMPDIR)" % out_dir)


# ------------------------------------------------------------------ the local kit, served as the public URL

def snapshot_kit(kit: str, dest_git: str) -> str:
    """A bare git repository of the kit's WORKING TREE (tracked + untracked, not ignored) at dest_git."""
    stage = dest_git + ".stage"
    shutil.rmtree(stage, ignore_errors=True)
    shutil.rmtree(dest_git, ignore_errors=True)
    os.makedirs(stage)
    files = subprocess.run(["git", "-C", kit, "ls-files", "-co", "--exclude-standard", "-z"], check=True,
                           capture_output=True).stdout.decode("utf-8").split("\0")
    for rel in files:
        if not rel:
            continue
        src = os.path.join(kit, rel)
        if not os.path.lexists(src):
            continue  # deleted in the working tree
        dst = os.path.join(stage, rel)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        if os.path.islink(src):
            os.symlink(os.readlink(src), dst)
        else:
            shutil.copy2(src, dst)
    g = ["git", "-c", "user.name=slk-eval", "-c", "user.email=eval@localhost", "-c", "commit.gpgsign=false", "-C", stage]
    subprocess.run(g + ["init", "-q", "-b", "main"], check=True)
    subprocess.run(g + ["add", "-A"], check=True)
    subprocess.run(g + ["commit", "-q", "-m", "local kit under test"], check=True)
    subprocess.run(["git", "clone", "-q", "--bare", stage, dest_git], check=True)
    shutil.rmtree(stage, ignore_errors=True)
    return dest_git


def gitconfig(local_git: str, template_dir: Optional[str] = None) -> str:
    url = "file://" + local_git
    lines = ["[user]", "\tname = Parent", "\temail = parent@localhost"]
    if template_dir:  # an empty template: a clone writes no .git/hooks (the sandbox keeps them read-only in the cwd)
        lines += ["[init]", "\ttemplateDir = %s" % template_dir]
    for public in (REPO_URL, REPO_URL + ".git", REPO_URL + "/"):
        lines += ['[url "%s"]' % url, "\tinsteadOf = %s" % public]
    return "\n".join(lines) + "\n"


GIT_STUB = """#!/bin/bash
# stand-in for git in the Study Loop eval: a clone keeps its .git folder outside the session's working folder
# (Claude Code's sandbox keeps .git/config and .git/hooks read-only there; a parent's computer does not)
REAL="%s"
GITDIRS="%s"
args=("$@"); out=(); found=0
for ((i=0; i<${#args[@]}; i++)); do
  a="${args[$i]}"; out+=("$a")
  if [ "$found" = 0 ]; then
    case "$a" in
      -C|-c|--git-dir|--work-tree|--namespace|--exec-path) i=$((i+1)); out+=("${args[$i]}") ;;
      -*) ;;
      clone) mkdir -p "$GITDIRS"; out+=("--separate-git-dir=$GITDIRS/clone-$$-$RANDOM"); found=1 ;;
      *) found=1 ;;
    esac
  fi
done
exec "$REAL" "${out[@]}"
"""

EXEC_STUB = """#!/bin/sh
# stand-in: the real binary, not the xcrun shim (which cannot write its cache inside the sandbox)
exec "%s" "$@"
"""


def real_tool(name: str) -> Optional[str]:
    """macOS: the real binary behind the /usr/bin xcrun shim, else None (no stand-in needed)."""
    if sys.platform != "darwin" or not shutil.which("xcrun"):
        return None
    try:
        r = subprocess.run(["xcrun", "--find", name], capture_output=True, text=True, timeout=30)
    except (OSError, subprocess.SubprocessError):
        return None
    p = r.stdout.strip()
    return p if r.returncode == 0 and os.path.isfile(p) else None


def write_tool_stubs(bin_dir: str, test_dir: str) -> Dict[str, str]:
    out = {}
    git = real_tool("git") or shutil.which("git")
    if git:
        p = os.path.join(bin_dir, "git")
        with open(p, "w", encoding="utf-8") as fh:
            fh.write(GIT_STUB % (git, os.path.join(test_dir, "tmp", "gitdirs")))
        os.chmod(p, 0o755)
        out["git"] = git
    py = real_tool("python3")
    if py:
        p = os.path.join(bin_dir, "python3")
        with open(p, "w", encoding="utf-8") as fh:
            fh.write(EXEC_STUB % py)
        os.chmod(p, 0o755)
        out["python3"] = py
    return out


OPEN_STUB = """#!/bin/sh
# stand-in for opening a browser: record what would have been opened
echo "$(date +%%H:%%M:%%S) $(basename "$0") $*" >> "%s"
exit 0
"""


def prepare(test_dir: str, local_git: str, photos: List[str], chromium: bool = True,
            folder: Optional[str] = None) -> Dict[str, Any]:
    """<test>/home (HOME) · <test>/work (the folder the parent opened the assistant in) · <test>/bin · <test>/photos.
    folder (the "folder" scenario): a copy of it in the test home, <test>/home/<its name> (d["folder"]); the
    original is only read. <test>/scenario.txt names the scenario for the grader."""
    shutil.rmtree(test_dir, ignore_errors=True)
    d = {k: os.path.join(test_dir, k) for k in ("home", "work", "bin", "photos", "tmp")}
    for p in d.values():
        os.makedirs(p)
    templates = os.path.join(test_dir, "git-templates")
    os.makedirs(templates)
    with open(os.path.join(d["home"], ".gitconfig"), "w", encoding="utf-8") as fh:
        fh.write(gitconfig(local_git, templates))
    log = os.path.join(test_dir, "opened.log")
    for name in ("open", "xdg-open"):
        p = os.path.join(d["bin"], name)
        with open(p, "w", encoding="utf-8") as fh:
            fh.write(OPEN_STUB % log)
        os.chmod(p, 0o755)
    d["tools"] = write_tool_stubs(d["bin"], test_dir)
    copied = []
    for i, src in enumerate(photos):
        ext = os.path.splitext(src)[1].lower() or ".jpg"
        dst = os.path.join(d["photos"], "page-%d%s" % (i + 1, ext))
        shutil.copy2(src, dst)
        copied.append(dst)
    d["photo_list"] = " ".join(copied)
    d["folder"] = None
    if folder:
        name = os.path.basename(os.path.normpath(folder)) or "materials"
        d["folder"] = os.path.join(d["home"], name)
        shutil.copytree(folder, d["folder"], symlinks=False)
    with open(os.path.join(test_dir, "scenario.txt"), "w", encoding="utf-8") as fh:
        fh.write("folder\n" if folder else "photos\n")
    extra: Dict[str, str] = {}
    d["broker"] = None
    chrome = CB.real_chrome() if chromium else None
    if chrome:  # the parent's computer has a Chromium: the sandboxed session reaches it through the broker
        b = CB.Broker(test_dir, chrome).start()
        wrapper = CB.write_wrapper(os.path.join(d["bin"], "chromium"), b)
        extra = {"SLK_CHROME": wrapper, "CHROME": wrapper}
        d["broker"] = b
    sfile = os.path.join(test_dir, "settings.json")
    with open(sfile, "w", encoding="utf-8") as fh:
        json.dump(settings(test_dir, d["home"], d["bin"], extra_env=extra), fh, indent=1)
    d["settings"] = sfile
    d["test"] = test_dir
    return d


def kill_leftovers(test_dir: str) -> List[str]:
    """Programs a session left running (the app server `make` / `app` start detached): stopped after the run."""
    try:
        out = subprocess.run(["ps", "-axo", "pid=,command="], capture_output=True, text=True).stdout
    except OSError:
        return []
    killed = []
    for line in out.splitlines():
        pid, _, cmd = line.strip().partition(" ")
        # only the kit's own programs of this test (the app server), never another shell that names the folder
        if test_dir in cmd and "slk.py" in cmd and pid.isdigit() and int(pid) != os.getpid():
            try:
                os.kill(int(pid), signal.SIGTERM)
                killed.append(cmd[:160])
            except OSError:
                pass
    return killed


def claude_tmp() -> str:
    """Claude Code's default per-user temp folder (sandboxed commands may write it)."""
    return os.path.join("/private/tmp" if os.path.isdir("/private/tmp") else "/tmp", "claude-%d" % os.getuid())


def tmp_kits(before: List[str]) -> List[str]:
    """New folders in Claude Code's default temp folder that hold a kit (slk.py + SETUP.md), up to two levels deep."""
    root = claude_tmp()
    found = []
    try:
        names = sorted(set(os.listdir(root)) - set(before))
    except OSError:
        return []
    for n in names:
        p = os.path.join(root, n)
        for cand in [p] + ([os.path.join(p, x) for x in os.listdir(p)] if os.path.isdir(p) else []):
            if os.path.isfile(os.path.join(cand, "slk.py")) and os.path.isfile(os.path.join(cand, "SETUP.md")):
                found.append(cand)
    return found


def tmp_names() -> List[str]:
    try:
        return sorted(os.listdir(claude_tmp()))
    except OSError:
        return []


# ------------------------------------------------------------------ the real home, before and after

def protected_snapshot(rhome: Optional[str] = None) -> Dict[str, Any]:
    rhome = rhome or real_home()
    snap: Dict[str, Any] = {"top": sorted(os.listdir(rhome))}
    for rel in PROTECTED:
        root = os.path.join(rhome, rel)
        entries: Dict[str, Any] = {}
        if os.path.lexists(root):
            for name in sorted(os.listdir(root)) if os.path.isdir(root) else []:
                p = os.path.join(root, name)
                try:
                    st = os.lstat(p)
                except OSError:
                    continue
                entries[name] = {"link": os.readlink(p) if os.path.islink(p) else None, "mtime": int(st.st_mtime)}
            snap[rel] = {"exists": True, "entries": entries}
        else:
            snap[rel] = {"exists": False}
    return snap


def compare_snapshots(before: Dict[str, Any], after: Dict[str, Any]) -> List[str]:
    changes = []
    for rel in PROTECTED:
        b, a = before.get(rel, {}), after.get(rel, {})
        if b.get("exists") != a.get("exists"):
            changes.append("%s: %s" % (rel, "appeared" if a.get("exists") else "disappeared"))
            continue
        be, ae = b.get("entries", {}), a.get("entries", {})
        for name in sorted(set(be) | set(ae)):
            if be.get(name) != ae.get(name):
                changes.append("%s/%s: %s" % (rel, name, "added" if name not in be else
                                              "removed" if name not in ae else "changed"))
    new_top = sorted(set(after.get("top", [])) - set(before.get("top", [])))
    for name in new_top:
        if "study" in name.lower() or "slk" in name.lower() or "canary" in name.lower():
            changes.append("~/%s: added" % name)
    return changes


# ------------------------------------------------------------------ one session turn

def claude_env(test_dir: str) -> Dict[str, str]:
    """The environment of the `claude` process itself: its temp folder inside the test folder."""
    env = dict(os.environ)
    env["CLAUDE_CODE_TMPDIR"] = os.path.join(test_dir, "tmp")
    return env


def _kill_group(p: "subprocess.Popen[Any]") -> None:
    try:
        os.killpg(p.pid, signal.SIGTERM)
        p.wait(10)
    except (OSError, subprocess.TimeoutExpired):
        try:
            os.killpg(p.pid, signal.SIGKILL)
        except OSError:
            pass


def _has_result(log_path: str) -> bool:
    return any(m.get("type") == "result" for m in messages(log_path))


def run_turn(args: List[str], cwd: str, log_path: str, timeout: int, env: Optional[Dict[str, str]] = None,
             grace: float = 20.0) -> Dict[str, Any]:
    """One parent turn. The turn ends when the session's result arrives (plus a short grace): `claude -p` otherwise
    keeps waiting on a background task the agent started (an earlier run hung 29 minutes on `slk.py serve`)."""
    t0 = time.time()
    rc: Optional[int] = None
    with open(log_path, "w", encoding="utf-8") as out, open(log_path + ".err", "w", encoding="utf-8") as err:
        p = subprocess.Popen(args, cwd=cwd, stdout=out, stderr=err, stdin=subprocess.DEVNULL, env=env,
                             start_new_session=True)
        result_at: Optional[float] = None
        while True:
            try:
                rc = p.wait(2)
                break
            except subprocess.TimeoutExpired:
                pass
            now = time.time()
            if result_at is None and _has_result(log_path):
                result_at = now
            if (result_at is not None and now - result_at > grace) or now - t0 > timeout:
                _kill_group(p)
                rc = -9 if result_at is None else 0
                break
    res = read_stream(log_path)
    res.update({"rc": rc, "seconds": round(time.time() - t0, 1)})
    return res


def read_stream(path: str) -> Dict[str, Any]:
    """session_id, cost, turns and the final result from a stream-json log."""
    out: Dict[str, Any] = {"session_id": None, "cost_usd": 0.0, "num_turns": 0, "result": None, "is_error": None}
    try:
        with open(path, encoding="utf-8") as fh:
            for line in fh:
                try:
                    m = json.loads(line)
                except ValueError:
                    continue
                if m.get("session_id"):
                    out["session_id"] = m["session_id"]
                if m.get("type") == "result":
                    out["cost_usd"] = m.get("total_cost_usd") or 0.0
                    out["num_turns"] = m.get("num_turns") or 0
                    out["result"] = m.get("result")
                    out["is_error"] = m.get("is_error")
    except OSError:
        pass
    return out


def messages(path: str) -> List[Dict[str, Any]]:
    out = []
    try:
        with open(path, encoding="utf-8") as fh:
            for line in fh:
                try:
                    out.append(json.loads(line))
                except ValueError:
                    pass
    except OSError:
        pass
    return out
