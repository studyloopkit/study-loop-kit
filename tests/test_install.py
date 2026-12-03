"""Stage 4: `slk.py install`, its two shell wrappers, the router skill and the entry docs.

Every install runs with --home / --project inside a temporary folder: never in the real home folder.
"""
from __future__ import annotations

import argparse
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

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
sys.path.insert(0, ROOT)

import slk_cmd_install as I  # noqa: E402
import slk  # noqa: E402

# the default folders, as each assistant's docs name them (SETUP.md): Claude Code, Codex + Cursor, Antigravity
ROOTS = [os.path.join(".claude", "skills"), os.path.join(".agents", "skills"), os.path.join(".gemini", "config", "skills")]
CURSOR = os.path.join(".cursor", "skills")  # only with --only cursor: Cursor already reads the first two


def run(*argv: str) -> "tuple[int, str]":
    p = argparse.ArgumentParser()
    I._add_args(p)
    args = p.parse_args(list(argv))
    buf = io.StringIO()
    with redirect_stdout(buf):
        code = I.run(args)
    return code, buf.getvalue()


class InstallTest(unittest.TestCase):
    def setUp(self) -> None:
        self.home = tempfile.mkdtemp(prefix="slk-install-")
        self.addCleanup(shutil.rmtree, self.home, True)
        self.names = I.skills()

    def dst(self, root: str, name: str, base: "str | None" = None) -> str:
        return os.path.join(base or self.home, root, name)

    def test_skills_found_with_router(self) -> None:
        self.assertIn("study-loop", self.names)
        self.assertIn("mastery-tutor", self.names)

    def test_dry_run_changes_nothing(self) -> None:
        code, out = run("--home", self.home, "--dry-run")
        self.assertEqual(code, 0, out)
        self.assertIn("would link", out)
        self.assertEqual(os.listdir(self.home), [])

    def test_link_then_again_then_uninstall(self) -> None:
        code, out = run("--home", self.home)
        self.assertEqual(code, 0, out)
        for root in ROOTS:
            for name in self.names:
                d = self.dst(root, name)
                self.assertTrue(os.path.isfile(os.path.join(d, "SKILL.md")))
                if root == ROOTS[2]:  # Antigravity: a marked copy (its docs do not say it follows links)
                    self.assertFalse(os.path.islink(d), d)
                    self.assertTrue(os.path.isfile(os.path.join(d, I.MARKER)), d)
                else:
                    self.assertTrue(os.path.islink(d), d)
        self.assertFalse(os.path.exists(os.path.join(self.home, CURSOR)))  # not by default: no third list in Cursor
        code, out = run("--home", self.home)
        self.assertEqual(code, 0)
        self.assertIn("[kept]", out)
        self.assertIn("[copied]", out)  # the copies are refreshed on every run (after an update of the kit)
        code, out = run("--home", self.home, "--uninstall")
        self.assertEqual(code, 0, out)
        for root in ROOTS:
            self.assertEqual(os.listdir(os.path.join(self.home, root)), [])

    def test_install_writes_exactly_the_documented_folders(self) -> None:
        """Where each assistant reads user skills (code.claude.com/docs/en/skills, learn.chatgpt.com/docs/build-skills,
        antigravity.google/docs/skills, cursor.com/docs/skills), checked December 2026: see SETUP.md step 5.
        Checked by what a run writes, not by reading TARGETS back."""
        code, out = run("--home", self.home)
        self.assertEqual(code, 0, out)
        self.assertEqual(sorted(os.listdir(self.home)), [".agents", ".claude", ".gemini"])
        self.assertEqual(os.listdir(os.path.join(self.home, ".gemini")), ["config"])
        self.assertEqual(os.listdir(os.path.join(self.home, ".gemini", "config")), ["skills"])
        for root in ROOTS:
            self.assertEqual(sorted(os.listdir(os.path.join(self.home, root))), self.names, root)
        proj = tempfile.mkdtemp(prefix="slk-proj-")
        self.addCleanup(shutil.rmtree, proj, True)
        home2 = tempfile.mkdtemp(prefix="slk-home-")
        self.addCleanup(shutil.rmtree, home2, True)
        code, out = run("--home", home2, "--project", proj)  # Codex, Cursor and Antigravity share .agents/skills
        self.assertEqual(code, 0, out)
        self.assertEqual(sorted(os.listdir(proj)), [".agents", ".claude"])
        self.assertEqual(os.listdir(home2), [])

    def test_router_finds_the_kit_from_any_installed_copy(self) -> None:
        """A new conversation opened anywhere: the router (skills/study-loop/SKILL.md) finds KIT from its own real
        path (a link) or from the copy's marker `source` (Antigravity, Windows without links)."""
        code, out = run("--home", self.home)
        self.assertEqual(code, 0, out)
        kit = os.path.realpath(os.path.dirname(I.SKILLS_SRC))
        for root in ROOTS:
            d = self.dst(root, "study-loop")
            if os.path.islink(d):
                found = os.path.dirname(os.path.dirname(os.path.dirname(os.path.realpath(os.path.join(d, "SKILL.md")))))
            else:
                with open(os.path.join(d, I.MARKER), encoding="utf-8") as fh:
                    found = os.path.dirname(os.path.dirname(json.load(fh)["source"]))
            self.assertEqual(os.path.realpath(found), kit, root)
            self.assertTrue(os.path.isfile(os.path.join(found, "slk.py")))
            self.assertTrue(os.path.isfile(os.path.join(found, "SETUP.md")))

    def test_an_unfinished_copy_of_ours_is_cleaned_up(self) -> None:
        """A killed run leaves <skill>.slk-new-XXXX (marker first, so it is ours): the next run removes it, so the
        assistant never lists a second study-loop. Someone else's folder with a similar name stays."""
        root = os.path.join(self.home, ROOTS[2])
        os.makedirs(root)
        left = os.path.join(root, "study-loop" + I.TMP_TAG + "abc123")
        shutil.copytree(os.path.join(I.SKILLS_SRC, "study-loop"), left)
        I._write_marker(left, os.path.join(I.SKILLS_SRC, "study-loop"), "study-loop")
        theirs = os.path.join(root, "study-loop" + I.TMP_TAG + "mine")
        os.makedirs(theirs)
        code, out = run("--home", self.home)
        self.assertEqual(code, 0, out)
        self.assertFalse(os.path.exists(left), out)
        self.assertTrue(os.path.isdir(theirs))
        self.assertIn("an unfinished copy", out)

    def test_a_v1_cursor_install_is_reported_not_removed(self) -> None:
        code, out = run("--home", self.home, "--only", "cursor")
        self.assertEqual(code, 0, out)
        code, out = run("--home", self.home)
        self.assertEqual(code, 0, out)
        self.assertIn("--uninstall --only cursor", out)
        self.assertTrue(os.path.islink(self.dst(CURSOR, "study-loop")))
        code, out = run("--home", self.home, "--uninstall", "--only", "cursor")
        self.assertEqual(code, 0, out)
        code, out = run("--home", self.home)
        self.assertNotIn("--only cursor", out)

    def test_cursor_only_when_asked_and_uninstall_finds_it(self) -> None:
        code, out = run("--home", self.home, "--only", "cursor")
        self.assertEqual(code, 0, out)
        self.assertTrue(os.path.islink(self.dst(CURSOR, "study-loop")))
        code, out = run("--home", self.home, "--uninstall")  # with no --only: every folder above, cursor too
        self.assertEqual(code, 0, out)
        self.assertEqual(os.listdir(os.path.join(self.home, CURSOR)), [])

    def test_never_touches_a_folder_that_is_not_ours(self) -> None:
        foreign = self.dst(ROOTS[0], "study-loop")
        os.makedirs(foreign)
        with open(os.path.join(foreign, "SKILL.md"), "w") as fh:
            fh.write("someone else's skill\n")
        other = os.path.join(self.home, "elsewhere")
        os.makedirs(other)
        link = self.dst(ROOTS[1], "mastery-tutor")
        os.makedirs(os.path.dirname(link))
        os.symlink(other, link)
        code, out = run("--home", self.home)
        self.assertEqual(code, 1, out)
        self.assertIn("[skipped]", out)
        with open(os.path.join(foreign, "SKILL.md")) as fh:
            self.assertEqual(fh.read(), "someone else's skill\n")
        self.assertEqual(os.path.realpath(link), os.path.realpath(other))
        for mode in (["--copy"], ["--uninstall"]):
            code, out = run("--home", self.home, *mode)
            self.assertEqual(code, 1, out)
            self.assertTrue(os.path.isfile(os.path.join(foreign, "SKILL.md")))
            self.assertEqual(os.path.realpath(link), os.path.realpath(other))

    def test_copy_has_marker_updates_and_uninstalls(self) -> None:
        code, out = run("--home", self.home, "--copy", "--only", "cursor")
        self.assertEqual(code, 0, out)
        d = self.dst(CURSOR, "study-loop")
        self.assertTrue(os.path.isdir(d) and not os.path.islink(d))
        with open(os.path.join(d, I.MARKER)) as fh:
            self.assertEqual(json.load(fh)["kit"], I.KIT)
        self.assertFalse(os.path.exists(os.path.join(self.home, ROOTS[0])))  # --only cursor
        with open(os.path.join(d, "old.txt"), "w") as fh:
            fh.write("stale")
        code, out = run("--home", self.home, "--copy", "--only", "cursor")
        self.assertEqual(code, 0, out)
        self.assertFalse(os.path.exists(os.path.join(d, "old.txt")))
        self.assertFalse(os.path.exists(d + ".slk-new"))
        code, out = run("--home", self.home, "--only", "cursor")  # back to a link
        self.assertEqual(code, 0, out)
        self.assertTrue(os.path.islink(d))
        code, out = run("--home", self.home, "--uninstall", "--only", "cursor")
        self.assertEqual(code, 0, out)
        self.assertFalse(os.path.lexists(d))

    def test_stale_link_from_a_moved_kit_is_replaced(self) -> None:
        d = self.dst(ROOTS[0], "study-loop")
        os.makedirs(os.path.dirname(d))
        os.symlink(os.path.join(self.home, "old-place", "study-loop-kit", "skills", "study-loop"), d)
        code, out = run("--home", self.home, "--only", "claude")
        self.assertEqual(code, 0, out)
        self.assertTrue(os.path.samefile(d, os.path.join(I.SKILLS_SRC, "study-loop")))

    def test_another_tools_broken_link_is_not_ours(self) -> None:
        # a plugin's skill on an unmounted drive: same skill name, but not this kit's folder
        d = self.dst(ROOTS[0], "mastery-tutor")
        os.makedirs(os.path.dirname(d))
        other = os.path.join(self.home, "elsewhere", "plugins", "cool", "skills", "mastery-tutor")
        os.symlink(other, d)
        code, out = run("--home", self.home, "--uninstall", "--only", "claude")
        self.assertTrue(os.path.islink(d), out)
        self.assertEqual(os.readlink(d), other)
        code, out = run("--home", self.home, "--only", "claude")
        self.assertEqual(code, 1, out)  # skipped: reported, exit 1
        self.assertEqual(os.readlink(d), other)

    def test_copy_never_removes_a_folder_named_like_its_temp(self) -> None:
        d = self.dst(ROOTS[1], "explainer-video")
        os.makedirs(d + ".slk-new")
        with open(os.path.join(d + ".slk-new", "IMPORTANT.txt"), "w") as fh:
            fh.write("mine")
        code, out = run("--home", self.home, "--copy", "--only", "agents")
        self.assertEqual(code, 0, out)
        with open(os.path.join(d + ".slk-new", "IMPORTANT.txt")) as fh:
            self.assertEqual(fh.read(), "mine")
        self.assertTrue(os.path.isfile(os.path.join(d, I.MARKER)))
        leftovers = [f for f in os.listdir(os.path.dirname(d)) if ".slk-new-" in f]
        self.assertEqual(leftovers, [])

    def test_windows_without_links_copies(self) -> None:
        real = I._link

        def refuse(src: str, dst: str) -> None:
            raise OSError(1314, "A required privilege is not held by the client")
        I._link = refuse
        try:
            code, out = run("--home", self.home, "--only", "agents")
        finally:
            I._link = real
        self.assertEqual(code, 0, out)
        self.assertIn("copied instead", out)
        d = self.dst(ROOTS[1], "study-loop")
        self.assertTrue(os.path.isfile(os.path.join(d, I.MARKER)))

    def test_project_folder(self) -> None:
        proj = os.path.join(self.home, "proj")
        code, out = run("--home", self.home, "--project", proj)
        self.assertEqual(code, 0, out)
        self.assertTrue(os.path.islink(self.dst(ROOTS[0], "study-loop", proj)))
        # Codex, Cursor and Antigravity share the project's .agents/skills: one folder, copied (Antigravity)
        self.assertTrue(os.path.isfile(os.path.join(self.dst(ROOTS[1], "study-loop", proj), I.MARKER)))
        self.assertEqual(out.count(os.path.join(proj, ".agents", "skills")), 1)
        self.assertFalse(os.path.exists(os.path.join(proj, ".gemini")))
        self.assertFalse(os.path.exists(os.path.join(self.home, ".claude")))

    def test_unknown_assistant_is_refused(self) -> None:
        code, _ = run("--home", self.home, "--only", "vim")
        self.assertEqual(code, 2)

    def test_shell_wrappers_keep_their_options(self) -> None:
        bash = shutil.which("bash")
        if not bash:
            self.skipTest("bash is not installed")
        env = dict(os.environ, HOME=self.home)
        r = subprocess.run([bash, os.path.join(ROOT, "install.sh"), "--dry-run", "--project", self.home],
                           cwd=ROOT, env=env, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("would link", r.stdout)
        self.assertFalse(any(os.path.exists(os.path.join(self.home, r0)) for r0 in ROOTS))
        r = subprocess.run([bash, os.path.join(ROOT, "install.sh"), "--project", self.home, "--copy"],
                           cwd=ROOT, env=env, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        r = subprocess.run([bash, os.path.join(ROOT, "install.sh"), "--project", self.home, "--uninstall"],
                           cwd=ROOT, env=env, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(os.listdir(os.path.join(self.home, ROOTS[0])), [])
        r = subprocess.run([bash, os.path.join(ROOT, "scripts", "setup.sh")], cwd=ROOT, env=env,
                           capture_output=True, text=True)
        self.assertIn(r.returncode, (0, 1))
        self.assertIn("The app needs nothing", r.stdout)
        r = subprocess.run([bash, os.path.join(ROOT, "scripts", "setup.sh"), "--help"], cwd=ROOT, env=env,
                           capture_output=True, text=True)
        self.assertEqual(r.returncode, 0)
        self.assertIn("--strict", r.stdout)


class DocsTest(unittest.TestCase):
    def read(self, *parts: str) -> str:
        with open(os.path.join(ROOT, *parts), encoding="utf-8") as fh:
            return fh.read()

    def commands(self) -> "set[str]":
        sub = [a for a in slk.build_parser()._actions if isinstance(a, argparse._SubParsersAction)][0]
        return set(sub.choices)

    def test_router_is_short_and_names_real_commands(self) -> None:
        text = self.read("skills", "study-loop", "SKILL.md")
        # 2300 until Stage 7 added Part C (films: outline, storyboard, narration, video), about 110 bytes net;
        # 2450 until Stage 8 added the creative-mode line of Part C (73 bytes);
        # 2525 until Stage 9 added the film / focus_film lines of A.2 (359 bytes);
        # 2875 until B.4 (the computer: `serve subjects/<subject>` in the background, `summary` to print; 220 bytes)
        # 3100 until it named KIT (a new conversation opened in any folder finds the kit), SETUP.md, "open Study
        # Loop" and the no-command fallback of B.4 (about 700 bytes)
        # 3850 until AUTO MODE (the FIRST MATCH table, part B as the complete pack with `make`, part D, the folded
        # description with the parents' words in three languages: about 1,300 bytes, 760 of them the description)
        self.assertLessEqual(len(text.encode("utf-8")), 5600, "the router is read every time: keep it short")
        self.assertTrue(text.startswith("---\nname: study-loop\ndescription: "))
        # the front page and docs/ASSISTANT.md promise that the assistant starts the app and makes the printed page
        for needed in ("card --index", "card --for", "slk.py check", "ONE fenced", "by:\"assistant\"",
                       "slk.py app", "detached", "no `cd … &&`", "slk.py summary"):
            self.assertIn(needed, text)
        # installed skills are used from any folder: the router says where the kit is, and how to set up / update
        head = text[:text.index("## A.")]
        for needed in ("**KIT**", "real path", "KIT/skills/study-loop", ".study-loop-kit.json", "source", "~/StudyLoop",
                       "SETUP.md", "step 6"):
            self.assertIn(needed, head, needed)
        sys.path.insert(0, os.path.join(ROOT, "tests"))
        import test_flow  # the description may be folded YAML (`>-`): read it as YAML would
        desc = test_flow.frontmatter(text)["description"]
        for words in ("open, set up or update Study Loop", "ready lessons"):
            self.assertIn(words, desc)
        self.assertNotIn("or ask the parent to", text)  # never a command for the parent (SETUP.md rule 2)
        self.assertIn("Never ask the parent to run a command", text)
        built = self.commands()
        for cmd in re.findall(r"slk\.py (\w+)", text):
            self.assertIn(cmd, built, "the router names `slk.py %s`, which does not exist" % cmd)
        for link in re.findall(r"\]\(([^)#]+)\)", text):
            self.assertTrue(os.path.exists(os.path.join(ROOT, "skills", "study-loop", link)), link)

    def test_every_skill_points_to_the_router(self) -> None:
        for name in I.skills():
            if name == "study-loop":
                continue
            self.assertIn("skills/study-loop/SKILL.md", self.read("skills", name, "SKILL.md"), name)

    def test_docs_name_only_known_commands(self) -> None:
        known = self.commands()
        for doc in (("README.md",), ("CONTRIBUTING.md",), ("docs", "PARENTS.md"), ("AGENTS.md",), ("CLAUDE.md",),
                    ("skills", "study-loop", "references", "sync.md")):
            for cmd in re.findall(r"slk\.py (\w+(?:-\w+)*)", self.read(*doc)):  # film-gallery: a name with a dash
                self.assertIn(cmd, known, "%s names `slk.py %s`" % ("/".join(doc), cmd))

    def test_D3_reply_examples_in_the_router_are_valid(self) -> None:
        """The examples an assistant copies (references/sync.md) load: the event validates, the patch loads."""
        import slk_evidence
        import slk_lesson
        text = self.read("skills", "study-loop", "references", "sync.md")
        blocks = [json.loads(b) for b in re.findall(r"```json\n(.*?)```", text, re.S)]
        kinds = {b.get("kind") or ("event" if "score" in b else "?"): b for b in blocks}
        self.assertEqual(kinds["sync"]["from"], "assistant")
        self.assertRegex(kinds["sync"]["id"], r"^s-[0-9a-z]{12}$")
        ev = kinds["event"]
        self.assertTrue(slk_evidence.validate(ev)["valid"], slk_evidence.validate(ev))
        self.assertEqual(ev["by"], "assistant")
        patch = dict(kinds["lesson"], title="T")
        reg = slk_lesson.load_registry(os.path.join(ROOT, "components"))
        res = slk_lesson.load(json.dumps(patch, ensure_ascii=False), reg)
        self.assertTrue(res["ok"], res)
        self.assertEqual(res["rejected"], [])

    def test_G1_one_inbox_folder_kept_private(self) -> None:
        self.assertIn("inbox/", self.read("inbox", "README.md"))
        ignore = self.read("inbox", ".gitignore").split()
        self.assertIn("*", ignore)
        self.assertIn("!README.md", ignore)

    def test_setup_md_is_the_assistants_setup_and_names_real_commands(self) -> None:
        """SETUP.md: what a coding assistant follows when a parent pastes the one message (index.html, ASSISTANT.md).
        It names only commands and options that exist, the folders `install` really writes, and the entry docs and
        the README point to it."""
        text = self.read("SETUP.md")
        known = self.commands()
        for cmd in re.findall(r"slk\.py (\w+(?:-\w+)*)", text):
            self.assertIn(cmd, known, "SETUP.md names `slk.py %s`" % cmd)
        for needed in ("slk.py install", "slk.py install --check", "slk.py serve subjects/<subject>", "slk.py check",
                       "BACKGROUND", "slk.py setup", "slk.py app", "skills/study-loop/SKILL.md", "AGENTS.md",
                       "git clone --depth 1 https://github.com/studyloopkit/study-loop-kit",
                       "https://github.com/studyloopkit/study-loop-kit/archive/refs/heads/main.zip",
                       "winget install", "xcode-select", "~/StudyLoop", "Update Study Loop", "Never ask the parent to type",
                       "cloud or remote sandbox", "never download it again", ".study-loop-kit.json", "--port 0",
                       "open Study Loop", "cmd //c start", "curl.exe", "--uninstall --only cursor"):
            self.assertIn(needed, text, needed)
        # KIT in a command is "$KIT", an absolute path: "KIT" or "~/..." in quotes would make a folder named ~
        self.assertNotIn('"KIT', text)
        self.assertNotRegex(text, r'"~/')
        for opt in re.findall(r"slk\.py install (--[a-z-]+)", text):
            self.assertIn(opt, ("--check", "--dry-run", "--copy", "--project", "--uninstall", "--only", "--home"), opt)
        for opt in re.findall(r"slk\.py serve [^`]*?(--[a-z-]+)", text) + re.findall(r"add `(--[a-z-]+)", text):
            self.assertIn(opt, ("--port", "--lan"), opt)
        for _, home_sub, _, _, default, _ in I.TARGETS:  # the folders step 5 names are the ones install writes
            if default:
                self.assertIn("~/" + home_sub.replace(os.sep, "/"), text, home_sub)
        # the update keeps the family's data; privacy rules are there
        for kept in ("subjects/", "inbox/", ".env"):
            self.assertIn(kept, text[text.index("Update Study Loop"):], kept)
        self.assertIn("Never commit, push", text)
        # the entry points: AGENTS.md and CLAUDE.md (first lines), README's quick start
        for doc in ("AGENTS.md", "CLAUDE.md"):
            head = "\n".join(self.read(doc).split("\n")[:4])
            self.assertIn("Asked to set up or update Study Loop? Follow [`SETUP.md`](SETUP.md).", head, doc)
        readme = self.read("README.md")
        self.assertLess(readme.index("](SETUP.md)"), readme.index("## Level 0"))
        self.assertTrue(os.path.isfile(os.path.join(ROOT, "SETUP.md")))

    def test_no_real_child_name_in_docs(self) -> None:
        for doc in (("README.md",), ("docs", "PARENTS.md"), ("CONTRIBUTING.md",), ("SETUP.md",)):
            text = self.read(*doc)
            self.assertNotRegex(text, r"(?i)\b(ابنتي|ابني)\s+[ء-ي]{3,}")  # "my daughter <name>"


if __name__ == "__main__":
    unittest.main()
