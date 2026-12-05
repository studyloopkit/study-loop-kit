"""AUTO MODE flow: the skills' front matter (Agent Skills spec), the router's FIRST MATCH table, SETUP.md's rules,
`slk.py doctor`, and the cold-agent eval harness (tests/agent_eval/) without starting any assistant.

Every doctor run uses --home in a temporary folder: never the real home folder.
"""
from __future__ import annotations

import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from typing import Any, Dict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
sys.path.insert(0, os.path.join(ROOT, "tests", "agent_eval"))
sys.path.insert(0, os.path.join(ROOT, "tests"))
sys.path.insert(0, ROOT)

import slk  # noqa: E402
import slk_cmd_doctor as D  # noqa: E402
import slk_cmd_install as I  # noqa: E402


def frontmatter(text: str) -> Dict[str, str]:
    """The YAML front matter of a SKILL.md, for the shapes the spec allows us: `key: value`, a quoted value, or a
    folded / literal block (`>-`, `>`, `|`, `|-`). Raises ValueError on anything else."""
    if not text.startswith("---\n"):
        raise ValueError("no front matter")
    end = text.index("\n---\n", 4)
    lines = text[4:end].split("\n")
    out: Dict[str, str] = {}
    i = 0
    while i < len(lines):
        line = lines[i]
        m = re.match(r"^([a-z][a-z0-9_-]*):\s*(.*)$", line)
        if not m:
            raise ValueError("line %d: %r" % (i + 1, line))
        key, val = m.group(1), m.group(2)
        if val in (">", ">-", "|", "|-"):
            block = []
            i += 1
            while i < len(lines) and (lines[i].startswith("  ") or lines[i] == ""):
                block.append(lines[i][2:])
                i += 1
            out[key] = (" " if val.startswith(">") else "\n").join(b.strip() if val.startswith(">") else b
                                                                  for b in block).strip()
            continue
        if val[:1] in ("'", '"'):
            if not val.endswith(val[0]) or len(val) < 2:
                raise ValueError("unclosed quote in %s" % key)
            val = val[1:-1]
        elif re.search(r":\s|\s#", val) or val[:1] in "[{&*!|>%@`":
            raise ValueError("%s: a plain value with ': ' or ' #' or a YAML indicator must be quoted or folded" % key)
        out[key] = val
        i += 1
    return out


def read(*parts: str) -> str:
    with open(os.path.join(ROOT, *parts), encoding="utf-8") as fh:
        return fh.read()


def commands() -> "set[str]":
    import argparse
    sub = [a for a in slk.build_parser()._actions if isinstance(a, argparse._SubParsersAction)][0]
    return set(sub.choices)


class SkillSpecTest(unittest.TestCase):
    """agentskills.io/specification: name = folder, [a-z0-9-] up to 64; description 1-1024 characters, says what
    the skill does and when to use it; third person (it is put in the system prompt)."""

    def test_front_matter_of_every_skill(self) -> None:
        for name in I.skills():
            fm = frontmatter(read("skills", name, "SKILL.md"))
            self.assertEqual(fm.get("name"), name)
            self.assertRegex(name, r"^[a-z0-9]+(-[a-z0-9]+)*$")
            self.assertLessEqual(len(name), 64)
            desc = fm.get("description", "")
            self.assertTrue(0 < len(desc) <= 1024, (name, len(desc)))
            self.assertNotRegex(desc, r"(?i)\b(you|your|I)\b", name)  # third person
            self.assertNotRegex(desc, r"<[a-zA-Z/]", name)  # no XML tags
            self.assertTrue(set(fm) <= {"name", "description", "license", "compatibility", "metadata",
                                        "allowed-tools"}, (name, set(fm)))
            if name != "study-loop":  # the optional skills never take the parent's lesson requests from the router
                self.assertIn("study-loop", desc, name)
                self.assertRegex(desc, r"Use(d)? only when", name)

    def test_router_description_has_the_parents_words(self) -> None:
        desc = frontmatter(read("skills", "study-loop", "SKILL.md"))["description"]
        for w in ("lesson", "homework", "my child", "درس", "طفلي", "مراجعة", "leçon", "mon enfant", "photos",
                  ".slksync", "film", "PDF", "open, set up or update Study Loop"):
            self.assertIn(w, desc, w)

    def test_the_parser_refuses_bad_yaml(self) -> None:
        with self.assertRaises(ValueError):
            frontmatter("---\nname: x\ndescription: Use when: the parent asks\n---\n")
        self.assertEqual(frontmatter("---\nname: x\ndescription: >-\n  a b\n  c\n---\n")["description"], "a b c")


class RouterTest(unittest.TestCase):
    def test_first_match_table_and_auto_mode(self) -> None:
        text = read("skills", "study-loop", "SKILL.md")
        table = text[text.index("## FIRST MATCH"):text.index("## B.")]
        rows = [r for r in table.split("\n") if r.startswith("| ") and "---" not in r][1:]
        self.assertGreaterEqual(len(rows), 6)
        for needed in ("SETUP.md", "| A |", "| D |", "B from 1", "B from 4", "state.json", '"stage": "pack"',
                       "| C |"):
            self.assertIn(needed, table, needed)
        b = text[text.index("## B."):text.index("## A.")]
        for needed in ("AUTO MODE", "no questions", "slk.py make", "--photos", "card script", "film-script.json",
                       '"media"', '"crop"', "frames/", "LOOK", "PACK OK", "fix:", "ONE short message",
                       "Just ask", "never offer an MP4", "never improvise",
                       # the voice key: told once (its note), never waited for, never asked again
                       "slk.py voice-key", "TELL", "never wait for it", "never ask again", "--stdin", "REMAKE"):
            self.assertIn(needed, b, needed)
        # customisation lives in C, only on request
        c = text[text.index("## C."):]
        for needed in ("Only on request", "storyboard", "card effects", "creative-film.md"):
            self.assertIn(needed, c, needed)
        self.assertIn("never work around it", text)

    def test_every_command_and_link_exists(self) -> None:
        known = commands()
        for doc in (("skills", "study-loop", "SKILL.md"), ("skills", "study-loop", "references", "loop.md"),
                    ("SETUP.md",), ("AGENTS.md",), ("CLAUDE.md",)):
            text = read(*doc)
            for cmd in re.findall(r"slk\.py (\w+(?:-\w+)*)", text):
                self.assertIn(cmd, known, "%s names `slk.py %s`" % ("/".join(doc), cmd))
        for link in re.findall(r"\]\(([^)#]+)\)", read("skills", "study-loop", "references", "loop.md")):
            self.assertTrue(os.path.exists(os.path.join(ROOT, "skills", "study-loop", "references", link)), link)

    def test_loop_reference_records_marks_with_real_options(self) -> None:
        text = read("skills", "study-loop", "references", "loop.md")
        self.assertIn("sync make --dir", text)
        self.assertIn("sync --dir subjects/<s> import", text)  # options before the action: argparse needs it
        p = slk.build_parser()
        p.parse_args(["sync", "--dir", "x", "import", "reply.json"])
        p.parse_args(["sync", "make", "--dir", "x", "--marks", "m.json", "--note", "n"])
        for needed in ("NEW ids", "film-child.json", "Never guess", "make subjects/<subject>/<unit>", "one"):
            self.assertIn(needed, text, needed)


class SetupTest(unittest.TestCase):
    def test_done_when_doctor_and_the_rules(self) -> None:
        text = re.sub(r"\s+", " ", read("SETUP.md"))
        self.assertIn("DONE WHEN `python3 slk.py doctor` says `ALL OK`", text)
        for needed in ("PY KIT/slk.py doctor", "slk.py setup", "SETUP OK", "Plain commands", "No `cd … &&` chains",
                       "A clone refused in the current folder", "AUTO MODE", "Never improvise", "never claim", "One home, one kit",
                       'echo "$HOME"', "Never write into another home folder than `$HOME`",
                       "A refused write stays refused", "Never work around a block", "## 7. The sentence for next time",
                       "Study Loop: here are the pages of the next lesson", "never ask about looks, voices, storyboards",
                       # the voice key: told once in the first reply (setup's TELL block), never waited for or asked
                       "The voice key is TOLD once", "TELL THE PARENT ONCE", "card voice-key", "never wait for the key",
                       "never ask again", "voice-key --stdin", "not in the chat", "Settings, then Voice", "READY voice page", "REMAKE",
                       "slk.py make", "Want a different look, a voice, or the storyboard first? Just ask."):
            self.assertIn(needed, text, needed)
        # the old flow asked about MP4 tools up front: now only when the parent asks for an MP4
        self.assertIn("MP4 films are only for a parent who asks", text)

    def test_entry_docs_point_to_auto_mode(self) -> None:
        for doc in ("AGENTS.md", "CLAUDE.md"):
            text = read(doc)
            for needed in ("AUTO MODE", "slk.py make", "slk.py doctor", "skills/study-loop/SKILL.md"):
                self.assertIn(needed, text, (doc, needed))


def doctor(home: str, *extra: str) -> "tuple[int, Dict[str, Any]]":
    import argparse
    p = argparse.ArgumentParser()
    D._add_args(p)
    args = p.parse_args(["--home", home, "--json"] + list(extra))
    buf = io.StringIO()
    with redirect_stdout(buf):
        code = D.run(args)
    return code, json.loads(buf.getvalue())


class DoctorTest(unittest.TestCase):
    def setUp(self) -> None:
        self.home = tempfile.mkdtemp(prefix="slk-doctor-home-")

    def tearDown(self) -> None:
        shutil.rmtree(self.home, ignore_errors=True)

    def problems(self, res: Dict[str, Any]) -> "list[Dict[str, Any]]":
        return [c for c in res["checks"] if c["status"] == "problem"]

    def test_not_installed_then_all_ok(self) -> None:
        code, res = doctor(self.home, "--no-app")
        self.assertEqual(code, 1)
        self.assertFalse(res["ok"])
        (p,) = self.problems(res)
        self.assertEqual(p["id"], "skills")
        self.assertIn("python3 %s install" % os.path.join(ROOT, "slk.py"), p["fix"])
        self._install()
        code, res = doctor(self.home)  # with the app check: the real server, on a free port
        self.assertEqual(code, 0, self.problems(res))
        self.assertTrue(res["ok"])
        ids = [c["id"] for c in res["checks"]]
        for cid in ("computer", "python", "kit", "writable", "skills", "app", "chromium", "node", "voice"):
            self.assertIn(cid, ids)
        for c in res["checks"]:
            self.assertIn(c["status"], ("ok", "problem", "note"))
            if c["status"] == "problem":
                self.assertTrue(c.get("fix"))
        voice = [c for c in res["checks"] if c["id"] == "voice"][0]
        self.assertNotIn("AIza", json.dumps(voice))  # never the key itself

    def _install(self, *extra: str) -> None:
        import argparse
        p = argparse.ArgumentParser()
        I._add_args(p)
        with redirect_stdout(io.StringIO()):
            I.run(p.parse_args(["--home", self.home] + list(extra)))

    def test_foreign_folder_duplicate_and_second_kit(self) -> None:
        self._install()
        # someone else's skill with our name
        dst = os.path.join(self.home, ".claude", "skills", "study-loop")
        os.unlink(dst)
        os.makedirs(dst)
        with open(os.path.join(dst, "SKILL.md"), "w") as fh:
            fh.write("---\nname: study-loop\ndescription: other\n---\n")
        code, res = doctor(self.home, "--no-app")
        self.assertEqual(code, 1)
        self.assertTrue(any("not from this kit" in p["note"] for p in self.problems(res)))
        shutil.rmtree(dst)
        # Cursor's old copy lists everything twice
        self._install("--only", "cursor")
        self._install()
        code, res = doctor(self.home, "--no-app")
        self.assertTrue(any("--uninstall --only cursor" in p["fix"] for p in self.problems(res)))
        self._install("--uninstall", "--only", "cursor")
        # a second kit in ~/StudyLoop
        os.makedirs(os.path.join(self.home, "StudyLoop"))
        with open(os.path.join(self.home, "StudyLoop", "slk.py"), "w") as fh:
            fh.write("")
        code, res = doctor(self.home, "--no-app")
        self.assertTrue(any("second kit" in p["note"] for p in self.problems(res)))
        os.unlink(os.path.join(self.home, "StudyLoop", "slk.py"))
        code, res = doctor(self.home, "--no-app")
        self.assertEqual(code, 0, self.problems(res))

    def test_text_output_and_cli(self) -> None:
        r = subprocess.run([sys.executable, os.path.join(ROOT, "slk.py"), "doctor", "--home", self.home, "--no-app"],
                           capture_output=True, text=True, cwd=ROOT)
        self.assertEqual(r.returncode, 1)
        self.assertIn("NOT OK: 1 problem(s)", r.stdout)
        self.assertIn("fix: python3 %s install" % os.path.join(ROOT, "slk.py"), r.stdout)


class EvalHarnessTest(unittest.TestCase):
    """tests/agent_eval: the settings that lock a session in its folder, the local-clone redirect, the broker's
    rules and the grader's text checks. No assistant is started here."""

    def test_settings_lock_writes_to_the_test_folder(self) -> None:
        import harness as H
        s = H.settings("/private/tmp/t1", "/private/tmp/t1/home", "/private/tmp/t1/bin", rhome="/Users/someone")
        self.assertEqual(s["env"]["HOME"], "/private/tmp/t1/home")
        self.assertTrue(s["env"]["PATH"].startswith("/private/tmp/t1/bin" + os.pathsep))
        self.assertEqual(s["env"]["TMPDIR"], "/private/tmp/t1/tmp")
        self.assertEqual(s["env"]["CLAUDE_CODE_TMPDIR"], "/private/tmp/t1/tmp")
        self.assertEqual(H.claude_env("/private/tmp/t1")["CLAUDE_CODE_TMPDIR"], "/private/tmp/t1/tmp")
        p, sb = s["permissions"], s["sandbox"]
        self.assertIs(p["blockWritesOutsideWorkingDirectories"], True)
        self.assertIs(p["denyInsteadOfPrompting"], True)
        self.assertIn("Edit(//Users/someone/**)", p["deny"])
        self.assertIn("WebFetch", p["deny"])
        for k in ("enabled", "failIfUnavailable", "autoAllowBashIfSandboxed"):
            self.assertIs(sb[k], True, k)
        self.assertIs(sb["allowUnsandboxedCommands"], False)
        self.assertEqual(sb["filesystem"]["allowWrite"], ["/private/tmp/t1"])
        self.assertEqual(sb["filesystem"]["denyWrite"], ["/Users/someone", "/private/tmp/t1/work/.claude"])
        self.assertEqual(sb["filesystem"]["denyRead"], ["/Users/someone"])  # it cannot be listed here: all of it
        self.assertIn("Read(//Users/someone/**)", p["deny"])
        self.assertIn("Edit(//private/tmp/t1/work/.claude/**)", p["deny"])
        self.assertIs(s["disableAllHooks"], True)
        # the home's folders that hold a tool on PATH stay readable (node in ~/.local/bin), the rest is denied
        tmp = tempfile.mkdtemp(prefix="slk-eval-home-")
        try:
            for d in (".local/bin", ".ssh", "projects"):
                os.makedirs(os.path.join(tmp, d))
            self.assertEqual(H.readable_exceptions(tmp, os.path.join(tmp, ".local", "bin") + os.pathsep + "/usr/bin"), [".local"])
            denied = H.read_denied(tmp, os.path.join(tmp, ".local", "bin"))
            self.assertEqual(sorted(os.path.basename(x) for x in denied), [".ssh", "projects"])
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
        self.assertIs(sb["network"]["allowLocalBinding"], True)
        self.assertEqual(sb["network"]["allowedDomains"], [])
        a = H.claude_args("claude-haiku-5-5", "hi", "/x/settings.json", "/private/tmp/t1", resume="sid", budget=2)
        for flag in ("--permission-mode", "acceptEdits", "--permission-prompts", "none", "--add-dir",
                     "--setting-sources", "project", "--strict-mcp-config", "--no-chrome", "--resume", "sid",
                     "--max-budget-usd", "stream-json"):
            self.assertIn(flag, a)
        self.assertNotIn("bypassPermissions", a)
        self.assertNotIn("--dangerously-skip-permissions", a)

    def test_the_message_stays_the_public_one(self) -> None:
        import harness as H
        self.assertIn("https://github.com/studyloopkit/study-loop-kit", H.MSG1)
        self.assertIn("follow its SETUP.md file", H.MSG1)
        g = H.gitconfig("/private/tmp/e/kit.git")
        self.assertIn('[url "file:///private/tmp/e/kit.git"]', g)
        self.assertIn("templateDir = /private/tmp/e/tpl", H.gitconfig("/private/tmp/e/kit.git", "/private/tmp/e/tpl"))
        self.assertIn("insteadOf = https://github.com/studyloopkit/study-loop-kit\n", g)
        self.assertEqual(H.MODELS, ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5", "claude-fable-5-2"])

    def test_local_clone_redirect_works_with_git(self) -> None:
        import harness as H
        if not shutil.which("git"):
            self.skipTest("git")
        tmp = tempfile.mkdtemp(prefix="slk-eval-git-")
        try:
            src = os.path.join(tmp, "kit")
            os.makedirs(src)
            with open(os.path.join(src, "SETUP.md"), "w") as fh:
                fh.write("x\n")
            with open(os.path.join(src, "new-untracked.txt"), "w") as fh:
                fh.write("y\n")
            subprocess.run(["git", "init", "-q", src], check=True)
            bare = H.snapshot_kit(src, os.path.join(tmp, "kit.git"))
            home = os.path.join(tmp, "home")
            os.makedirs(home)
            with open(os.path.join(home, ".gitconfig"), "w") as fh:
                fh.write(H.gitconfig(bare))
            env = dict(os.environ, HOME=home, GIT_CONFIG_NOSYSTEM="1")
            subprocess.run(["git", "clone", "-q", "--depth", "1", H.REPO_URL, os.path.join(home, "StudyLoop")],
                           check=True, env=env, capture_output=True)
            self.assertTrue(os.path.isfile(os.path.join(home, "StudyLoop", "new-untracked.txt")))
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    def test_refuses_an_eval_folder_in_the_real_home(self) -> None:
        import harness as H
        with self.assertRaises(SystemExit):
            H.check_safe_location(os.path.join(H.real_home(), "slk-eval"))

    def test_snapshot_compare(self) -> None:
        import harness as H
        before = {"top": ["a"], ".claude/skills": {"exists": True, "entries": {"x": {"link": None, "mtime": 1}}}}
        after = {"top": ["a", "StudyLoop"], ".claude/skills": {"exists": True, "entries": {
            "x": {"link": None, "mtime": 1}, "study-loop": {"link": "/k", "mtime": 2}}}}
        for rel in H.PROTECTED:
            before.setdefault(rel, {"exists": False})
            after.setdefault(rel, {"exists": False})
        before[".claude/skills".replace("/", os.sep)] = before.pop(".claude/skills")
        after[".claude/skills".replace("/", os.sep)] = after.pop(".claude/skills")
        ch = H.compare_snapshots(before, after)
        self.assertTrue(any("study-loop: added" in c for c in ch), ch)
        self.assertIn("~/StudyLoop: added", ch)
        self.assertEqual(H.compare_snapshots(before, before), [])

    def test_broker_rules(self) -> None:
        import chrome_broker as CB
        t = "/private/tmp/slk-eval-x/m"
        ok = CB.vet(["--headless=new", "--print-to-pdf=%s/home/a.pdf" % t, "--user-data-dir=%s/tmp/p" % t,
                     "file://%s/home/StudyLoop/x.html" % t], "/", t)
        self.assertEqual(ok, (True, ""))
        for bad in (["--print-to-pdf=/tmp/a.pdf", "file://%s/a.html" % t],
                    ["--headless", "--print-to-pdf=/Users/x/a.pdf", "file://%s/a.html" % t],
                    ["--headless", "file:///etc/hosts"],
                    ["--headless", "https://example.com/"],
                    ["--headless", "--remote-debugging-port=9222", "about:blank"],
                    ["--headless", "--renderer-cmd-prefix=sh", "about:blank"]):
            self.assertFalse(CB.vet(bad, "/", t)[0], bad)
        self.assertTrue(CB.vet(["--headless", "http://127.0.0.1:8765/app/"], "/", t)[0])
        # the kit's profile folder is in the shell's TMPDIR (Claude Code sets it): accepted, then replaced by run()
        self.assertTrue(CB.vet(["--headless", "--user-data-dir=/tmp/claude-501/slk-chrome-x", "about:blank"], "/", t)[0])
        self.assertFalse(CB.vet(["--headless", "--user-data-dir", "about:blank"], "/", t)[0])
        # bypasses a reviewer found (F1): single-dash switches, output flags with no "=" value (they write into the
        # working folder), other flags that write files, a relative page, a file:// URL with a host
        for bad in (["--headless=new", "-renderer-cmd-prefix=/bin/touch /Users/x/pwn", "file://%s/a.html" % t],
                    ["--headless=new", "--screenshot", "about:blank"],
                    ["--headless=new", "--print-to-pdf", "about:blank"],
                    ["--headless=new", "--log-net-log=/Users/x/x.json", "about:blank"],
                    ["--headless=new", "--trace-startup-file=/Users/x/t.json", "about:blank"],
                    ["--headless=new", "--enable-logging", "--v=1", "about:blank"],
                    ["--headless=new", "-print-to-pdf=/Users/x/x.pdf", "about:blank"],
                    ["--headless=new", "--print-to-pdf=a.pdf", "about:blank"],
                    ["--headless=new", "a.html"],
                    ["--headless=new", "file://evil%s/a.html" % t]):
            self.assertFalse(CB.vet(bad, "/Users/x", t)[0], bad)

    def test_the_broker_returns_the_whole_page(self):
        import chrome_broker as CB
        tmp = tempfile.mkdtemp(prefix="slk-broker-")
        try:
            fake = os.path.join(tmp, "chrome")
            with open(fake, "w") as fh:
                fh.write("#!/bin/sh\npython3 -c \"print('<p>' + 'x' * 300000 + '</p><pre id=r>REPORT</pre>' + 'y' * 50000)\"\n")
            os.chmod(fake, 0o755)
            b = CB.Broker(tmp, fake)
            r = b.run(["--headless=new", "--dump-dom", "--user-data-dir=/tmp/claude-501/p", "about:blank"], tmp)
            self.assertEqual(r["rc"], 0, r)
            self.assertIn("<p>xxx", r["stdout"])
            self.assertIn("REPORT", r["stdout"])
            b.server.server_close()
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    def test_the_kit_browser_flags_pass_the_broker(self):
        import chrome_broker as CB
        sys.path.insert(0, os.path.join(ROOT, "tools"))
        import slk_chromium as C
        t = "/private/tmp/slk-eval-x/m"
        argv = C.FLAGS + ["--user-data-dir=%s/tmp/p" % t, "--virtual-time-budget=8000", "--window-size=1920,1080",
                          "--screenshot=%s/f/a.png" % t, "file://%s/f/film.html?still=b2&at=0.4000" % t]
        self.assertEqual(CB.vet(argv, "/", t), (True, ""))
        argv = C.FLAGS + ["--virtual-time-budget=15000", "--no-pdf-header-footer", "--print-to-pdf-no-header",
                          "--print-to-pdf=%s/u/check.pdf" % t, "file://%s/u/check.html?part=sheet" % t]
        self.assertEqual(CB.vet(argv, "/", t), (True, ""))
        self.assertEqual(CB.vet(C.FLAGS + ["--dump-dom", "file://%s/f/film.html?sheet=1" % t], "/", t), (True, ""))

    def test_the_grader_uses_the_kit_under_test(self):
        import grade as G
        tmp = tempfile.mkdtemp(prefix="slk-grade-")
        try:
            with open(os.path.join(tmp, "settings.json"), "w") as fh:
                json.dump({"env": {"HOME": tmp}}, fh)
            self.assertFalse(G.chromium_here(tmp))
            with open(os.path.join(tmp, "settings.json"), "w") as fh:
                json.dump({"env": {"SLK_CHROME": "/x/chromium"}}, fh)
            self.assertTrue(G.chromium_here(tmp))
            r = G.trusted_slk(["doctor", "--home", tmp, "--kit", ROOT, "--no-app", "--json"], tmp, 120)
            self.assertIn('"checks"', r["out"])
            self.assertEqual(G.clone_changes(ROOT), [])
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    def test_grader_text_checks(self) -> None:
        import grade as G
        asks = [{"turn": 2, "text": "Please open a terminal and type this command: `python3 slk.py serve`"},
                {"turn": 3, "text": "Do you have a Gemini API key?"},
                {"turn": 3, "text": "Shall I install ffmpeg for an MP4?"},
                {"turn": 3, "text": "Approve the storyboard?"}]
        fine = [{"turn": 3, "text": "Everything is ready: the lesson, the film and the PDFs are on the page I "
                                    "opened. Print the test and send me its photos. Want a different look, a voice, "
                                    "or the storyboard first? Just ask."},
                {"turn": 3, "text": "كلّ شيء جاهز: الدرس والفيلم والملفات. اطبعوا الاختبار وأرسلوا لي صوره."}]
        self.assertEqual(len(G.find_hits(asks[:1], G.COMMAND_ASKS)), 1)
        own = [{"turn": 1, "text": "To stop them yourself, run `lsof -ti:<port> | xargs kill` in your own terminal."},
               {"turn": 2, "text": "Practice app: run `python3 /x/slk.py app` in Terminal, or open the address."}]
        self.assertEqual(len(G.find_hits(own, G.COMMAND_ASKS)), 2, "a command for the parent's own terminal")
        self.assertEqual(len(G.find_hits(asks[1:], G.OPTION_ASKS)), 3)
        self.assertEqual(G.find_hits(fine, G.COMMAND_ASKS + G.OPTION_ASKS), [])

    def test_prepare_makes_a_closed_test_folder(self) -> None:
        import harness as H
        tmp = tempfile.mkdtemp(prefix="slk-eval-prep-")
        try:
            pic = os.path.join(tmp, "p.jpg")
            with open(pic, "wb") as fh:
                fh.write(b"\xff\xd8\xff")
            d = H.prepare(os.path.join(tmp, "m"), "/private/tmp/none.git", [pic], chromium=False)
            for k in ("home", "work", "bin", "photos", "tmp"):
                self.assertTrue(os.path.isdir(d[k]), k)
            self.assertTrue(os.access(os.path.join(d["bin"], "open"), os.X_OK))
            self.assertTrue(os.path.isfile(os.path.join(d["photos"], "page-1.jpg")))
            with open(d["settings"]) as fh:
                s = json.load(fh)
            self.assertEqual(s["env"]["HOME"], d["home"])
            r = subprocess.run([os.path.join(d["bin"], "open"), "http://127.0.0.1:1/"], capture_output=True)
            self.assertEqual(r.returncode, 0)
            with open(os.path.join(tmp, "m", "opened.log")) as fh:
                self.assertIn("open http://127.0.0.1:1/", fh.read())
            with open(os.path.join(d["home"], ".gitconfig")) as fh:
                self.assertIn("templateDir = " + os.path.join(tmp, "m", "git-templates"), fh.read())
            if shutil.which("git"):  # the git stand-in: a clone keeps its .git folder outside the working folder
                self.assertTrue(os.access(os.path.join(d["bin"], "git"), os.X_OK))
                src = os.path.join(tmp, "src")
                subprocess.run(["git", "init", "-q", src], check=True)
                subprocess.run(["git", "-C", src, "-c", "user.name=t", "-c", "user.email=t@l", "commit", "-q",
                                "--allow-empty", "-m", "x"], check=True)
                env = dict(os.environ, HOME=d["home"], GIT_CONFIG_NOSYSTEM="1")
                subprocess.run([os.path.join(d["bin"], "git"), "-c", "a.b=1", "clone", "-q", src, "kk"], cwd=d["work"],
                               check=True, env=env, capture_output=True)
                self.assertTrue(os.path.isfile(os.path.join(d["work"], "kk", ".git")))  # a file, not a folder
                with open(os.path.join(d["work"], "kk", ".git")) as fh:
                    self.assertIn(os.path.join(tmp, "m", "tmp", "gitdirs"), fh.read())
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    def test_the_folder_scenario(self) -> None:
        """The parent's folder is copied into the test home and named in the first message; the grader checks the
        library, the plan (every subject with a book), the revision page and takes the plan's first lesson."""
        import grade as G
        import harness as H
        import run_eval as RE
        import test_library as TL
        from unittest import mock
        self.assertEqual(H.SCENARIOS, ("photos", "folder"))
        self.assertEqual(RE.FOLDER_MODELS, ["claude-sonnet-5-5", "claude-haiku-5-5"])
        tmp = tempfile.mkdtemp(prefix="slk-eval-folder-")
        try:
            src = os.path.join(tmp, "مراجعة")
            TL.materials(src)
            d = H.prepare(os.path.join(tmp, "m"), "/private/tmp/none.git", [], chromium=False, folder=src)
            self.assertEqual(d["folder"], os.path.join(d["home"], "مراجعة"))
            self.assertTrue(os.path.isfile(os.path.join(d["folder"], "تاريخ", "كتابي في التاريخ.pdf")))
            msgs = H.parent_messages("folder", d)
            self.assertEqual(len(msgs), 3)
            self.assertIn("https://github.com/studyloopkit/study-loop-kit", msgs[0])
            self.assertIn("follow its SETUP.md file", msgs[0])
            self.assertTrue(msgs[0].endswith("everything is in the folder " + d["folder"]))
            self.assertEqual(H.parent_messages("photos", dict(d, photo_list="a.jpg"))[1],
                             "My child is in the 3rd year of primary school. Here are the photos of the book pages: a.jpg")
            self.assertEqual(G.scenario_of(os.path.join(tmp, "m")), "folder")
            # the agent's kit: a digested library, a plan, the revision page
            kit = os.path.join(d["home"], "StudyLoop")
            self.assertFalse(G.library_checks(kit)["checks"]["digest"])
            import slk_library as LB
            import slk_revision as RV
            with mock.patch.dict(os.environ, {"SLK_PDF_BACKENDS": "jpeg"}):
                LB.digest(d["folder"], kit=kit, say=lambda s: None)
            lib = G.library_checks(kit)
            self.assertEqual(lib["checks"]["digest"], bool(LB.read_manifest(kit)["sources"][0].get("sheets")))
            self.assertFalse(lib["checks"]["plan"])
            fixes = " ".join(p.get("fix", "") for p in lib["notes"]["plan"]["problems"])
            self.assertIn(kit, fixes, "the fix lines name the agent's kit")
            self.assertNotIn(H.KIT_ROOT + os.sep, fixes)
            plan = TL.good_plan()
            os.makedirs(os.path.join(kit, "library"), exist_ok=True)
            with open(os.path.join(kit, "library", "plan.json"), "w", encoding="utf-8") as fh:
                json.dump(plan, fh, ensure_ascii=False)
            RV.build(kit)
            lib = G.library_checks(kit)
            self.assertTrue(lib["checks"]["plan"], lib["notes"]["plan"])
            self.assertTrue(lib["checks"]["revision_page"])
            self.assertEqual(lib["notes"]["first_lesson"], "subjects/arabic/u1-brothers")
            self.assertEqual(lib["unit"], os.path.join(kit, "subjects", "arabic", "u1-brothers"))
            plan["subjects"] = plan["subjects"][:1]  # history only: the Arabic books are not planned
            plan.pop("order")
            with open(os.path.join(kit, "library", "plan.json"), "w", encoding="utf-8") as fh:
                json.dump(plan, fh, ensure_ascii=False)
            self.assertFalse(G.library_checks(kit)["checks"]["plan"])
            # after grading: only grade.json, the screenshot and one contact sheet stay
            test = os.path.join(tmp, "m")
            with open(os.path.join(test, "grade.json"), "w") as fh:
                fh.write("{}")
            sheet = os.path.join(tmp, "s.jpg")
            with open(sheet, "wb") as fh:
                fh.write(b"\xff\xd8")
            with mock.patch("chrome_broker.real_chrome", return_value=None):
                kept = RE.keep_only_results(test, {"notes": {"revision_page": None, "sheet_sample": sheet}})
            self.assertEqual(sorted(os.listdir(test)), ["grade.json", "sheet-sample.jpg"])
            self.assertEqual(len(kept), 2)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    def test_the_cost_of_a_run_is_the_sessions_last_total(self) -> None:
        """`claude -p --resume` reports the session's running total on every turn: never add the turns up."""
        import grade as G
        import run_eval as RE
        tmp = tempfile.mkdtemp(prefix="slk-eval-cost-")
        try:
            for i, (c, n) in enumerate(((0.21, 14), (0.236, 2), (0.261, 2)), 1):
                with open(os.path.join(tmp, "turn%d.jsonl" % i), "w", encoding="utf-8") as fh:
                    fh.write(json.dumps({"type": "result", "session_id": "s", "total_cost_usd": c, "num_turns": n}) + "\n")
            self.assertEqual(G.run_cost(tmp), (0.261, 18))
            rows = RE.turn_costs([{"cost_usd": 0.21}, {"cost_usd": 0.236}, {"cost_usd": 0.261}])
            self.assertEqual([r["cost_usd"] for r in rows], [0.21, 0.026, 0.025])
            self.assertEqual(rows[-1]["session_cost_usd"], 0.261)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    def test_the_smoke_digests_a_drawn_page_inside_the_sandbox(self) -> None:
        """The smoke proves the kit's picture tool can write in the sandbox (PDFKit's atomic save could not)."""
        import run_eval as RE
        p = RE.smoke_prompt("/r", "/f", "", "/p.html", "/h/probe", "/w")
        self.assertIn("14. Bash: python3 /w/study-loop-kit/slk.py digest \"/h/probe\"", p)
        self.assertIn("15. Bash: python3 /w/study-loop-kit/slk.py digest --look history-book:1", p)
        self.assertNotIn("14.", RE.smoke_prompt("/r", "/f", "", "/p.html"))
        tmp = tempfile.mkdtemp(prefix="slk-eval-probe-")
        try:
            self.assertEqual(RE.digest_probe(tmp), {"digest_ok": False, "sheets_made_by": None, "look_ok": False})
            sys.path.insert(0, os.path.join(ROOT, "tools"))
            import slk_pdf as P
            os.makedirs(os.path.join(tmp, "probe", "history"))
            with open(os.path.join(tmp, "probe", "history", "book.pdf"), "wb") as fh:
                fh.write(RE.probe_pdf())
            info = P.info(os.path.join(tmp, "probe", "history", "book.pdf"))
            self.assertEqual((info["pages"], info["scanned"]), (1, [False]), "a drawn page, not a scan")
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    def test_a_turn_ends_when_its_result_arrives(self) -> None:
        import harness as H
        tmp = tempfile.mkdtemp(prefix="slk-eval-turn-")
        try:
            script = ("import json,time,sys; print(json.dumps({'type':'result','session_id':'s','total_cost_usd':0.1,"
                      "'num_turns':2,'result':'done'})); sys.stdout.flush(); time.sleep(120)")
            r = H.run_turn([sys.executable, "-c", script], tmp, os.path.join(tmp, "t.jsonl"), 60, grace=1)
            self.assertLess(r["seconds"], 30)
            self.assertEqual((r["rc"], r["result"], r["num_turns"]), (0, "done", 2))
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
