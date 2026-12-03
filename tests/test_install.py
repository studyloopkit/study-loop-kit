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

ROOTS = [os.path.join(".claude", "skills"), os.path.join(".agents", "skills"), os.path.join(".cursor", "skills")]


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
                self.assertTrue(os.path.islink(d), d)
                self.assertTrue(os.path.isfile(os.path.join(d, "SKILL.md")))
        code, out = run("--home", self.home)
        self.assertEqual(code, 0)
        self.assertIn("[kept]", out)
        code, out = run("--home", self.home, "--uninstall")
        self.assertEqual(code, 0, out)
        for root in ROOTS:
            self.assertEqual(os.listdir(os.path.join(self.home, root)), [])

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
        d = self.dst(ROOTS[2], "study-loop")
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
        self.assertLessEqual(len(text.encode("utf-8")), 3100, "the router is read every time: keep it ~2 KB")
        self.assertTrue(text.startswith("---\nname: study-loop\ndescription: "))
        # the front page and docs/ASSISTANT.md promise that the assistant starts the app and makes the printed page
        for needed in ("card --index", "card --for", "slk.py check", "ONE fenced", "by:\"assistant\"",
                       "slk.py serve subjects/<subject>", "BACKGROUND", "slk.py summary"):
            self.assertIn(needed, text)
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

    def test_no_real_child_name_in_docs(self) -> None:
        for doc in (("README.md",), ("docs", "PARENTS.md"), ("CONTRIBUTING.md",)):
            text = self.read(*doc)
            self.assertNotRegex(text, r"(?i)\b(ابنتي|ابني)\s+[ء-ي]{3,}")  # "my daughter <name>"


if __name__ == "__main__":
    unittest.main()
