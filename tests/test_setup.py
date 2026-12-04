"""Study Loop Kit - the one-command setup (`slk.py setup`), "open Study Loop" (`slk.py app`), commands run from any
folder, and the doctor's computer and browser checks. Python 3.9 stdlib only; no real home folder is touched."""
from __future__ import annotations

import argparse
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stdout

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
sys.path.insert(0, ROOT)

import slk  # noqa: E402
import slk_cmd_doctor as D  # noqa: E402
import slk_cmd_setup as SU  # noqa: E402


def fake_kit(folder: str) -> str:
    os.makedirs(os.path.join(folder, "subjects"), exist_ok=True)
    for name in ("slk.py", "SETUP.md"):
        with open(os.path.join(folder, name), "w") as fh:
            fh.write("x\n")
    return folder


class RemoteSignsTest(unittest.TestCase):
    def test_signs(self) -> None:
        self.assertEqual(SU.remote_signs({}, "darwin", False), [])
        self.assertEqual(SU.remote_signs({"DISPLAY": ":0"}, "linux", False), [])
        self.assertTrue(SU.remote_signs({}, "linux", False))  # no desktop
        self.assertTrue(SU.remote_signs({"CLAUDE_CODE_REMOTE": "1"}, "darwin", False))
        self.assertTrue(SU.remote_signs({"SSH_CONNECTION": "1 2 3 4"}, "darwin", False))
        self.assertTrue(SU.remote_signs({}, "darwin", True))  # /.dockerenv


class PlaceTest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.mkdtemp(prefix="slk-setup-")
        self.home = os.path.join(self.tmp, "home")
        os.makedirs(self.home)

    def tearDown(self) -> None:
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_the_download_moves_to_studyloop(self) -> None:
        src = fake_kit(os.path.join(self.tmp, "work", "study-loop-kit"))
        r = SU.place(src, self.home)
        self.assertTrue(r["ok"] and r["moved"], r)
        self.assertEqual(r["kit"], os.path.join(self.home, "StudyLoop"))
        self.assertTrue(os.path.isfile(os.path.join(self.home, "StudyLoop", "slk.py")))
        self.assertFalse(os.path.exists(src))
        again = SU.place(os.path.join(self.home, "StudyLoop"), self.home)  # run again from the kit: nothing to do
        self.assertTrue(again["ok"] and not again["moved"] and not again["left"], again)

    def test_an_existing_kit_is_kept_and_used(self) -> None:
        old = fake_kit(os.path.join(self.home, "StudyLoop"))
        with open(os.path.join(old, "subjects", "family.txt"), "w") as fh:
            fh.write("lessons\n")
        src = fake_kit(os.path.join(self.tmp, "dl"))
        r = SU.place(src, self.home)
        self.assertEqual((r["ok"], r["kit"], r["left"]), (True, old, src))
        self.assertTrue(os.path.isfile(os.path.join(old, "subjects", "family.txt")))
        self.assertTrue(os.path.isdir(src))

    def test_an_empty_folder_is_replaced_and_a_foreign_one_kept(self) -> None:
        os.makedirs(os.path.join(self.home, "StudyLoop"))
        r = SU.place(fake_kit(os.path.join(self.tmp, "a")), self.home)
        self.assertEqual(r["kit"], os.path.join(self.home, "StudyLoop"))
        home2 = os.path.join(self.tmp, "home2")
        os.makedirs(os.path.join(home2, "StudyLoop"))
        with open(os.path.join(home2, "StudyLoop", "notes.txt"), "w") as fh:
            fh.write("the parent's own folder\n")
        r = SU.place(fake_kit(os.path.join(self.tmp, "b")), home2)
        self.assertEqual(r["kit"], os.path.join(home2, "StudyLoop-kit"))
        self.assertTrue(os.path.isfile(os.path.join(home2, "StudyLoop", "notes.txt")))


class SetupEndToEndTest(unittest.TestCase):
    """The real kit, already in place (home/StudyLoop is a link to this repository): install + doctor in a scratch
    home. Nothing is moved and the real home is not used."""

    def test_setup_ok_in_a_scratch_home(self) -> None:
        home = tempfile.mkdtemp(prefix="slk-setup-home-")
        try:
            os.symlink(ROOT, os.path.join(home, "StudyLoop"))
            r = subprocess.run([sys.executable, os.path.join(ROOT, "slk.py"), "setup", "--home", home, "--here", "--json"],
                               capture_output=True, text=True, cwd=home, timeout=300)
            res = json.loads(r.stdout)
            self.assertEqual(r.returncode, 0, res.get("log"))
            self.assertTrue(res["ok"])
            self.assertIn("SETUP OK KIT=%s" % os.path.join(home, "StudyLoop"), res["log"][-1])
            self.assertTrue(any(l.startswith("NEXT: every command is python3 ") for l in res["log"]))
            # no voice key yet: the note for the parent, once, in three languages, before SETUP OK
            import slk_voicekey as VK
            kit = os.path.join(home, "StudyLoop")
            if not VK.has_key(kit) and not VK.told(kit):
                log = "\n".join(res["log"])
                self.assertIn("TELL THE PARENT ONCE", log)
                for lang in ("ar", "fr", "en"):
                    self.assertIn(VK.tell_text(lang), log)
                self.assertIs(res["voice_key"], False)
            self.assertTrue(os.path.islink(os.path.join(home, ".claude", "skills", "study-loop")))
        finally:
            shutil.rmtree(home, ignore_errors=True)

    def test_a_remote_computer_stops_before_anything(self) -> None:
        home = tempfile.mkdtemp(prefix="slk-setup-home-")
        try:
            env = dict(os.environ, CLAUDE_CODE_REMOTE="1")
            r = subprocess.run([sys.executable, os.path.join(ROOT, "slk.py"), "setup", "--home", home],
                               capture_output=True, text=True, cwd=home, timeout=120, env=env)
            self.assertEqual(r.returncode, 1)
            self.assertIn("SETUP NOT OK: computer", r.stdout)
            self.assertIn("fix: say to the parent", r.stdout)
            self.assertEqual(os.listdir(home), [])
        finally:
            shutil.rmtree(home, ignore_errors=True)


class AnyFolderTest(unittest.TestCase):
    def test_kit_paths_are_read_from_the_kit(self) -> None:
        here = os.getcwd()
        tmp = tempfile.mkdtemp(prefix="slk-cwd-")
        try:
            os.chdir(tmp)
            ns = argparse.Namespace(lesson="inbox/README.md", photos=["subjects/x"], other="notes/a.txt", n=3)
            slk._kit_relative(ns)
            self.assertEqual(ns.lesson, os.path.join(ROOT, "inbox", "README.md"))
            self.assertEqual(ns.photos, [os.path.join(ROOT, "subjects", "x")])
            self.assertEqual((ns.other, ns.n), ("notes/a.txt", 3))
            os.makedirs(os.path.join(tmp, "subjects", "here"))
            ns = argparse.Namespace(unit="subjects/here")
            slk._kit_relative(ns)
            self.assertEqual(ns.unit, "subjects/here")  # it exists from the current folder: left alone
        finally:
            os.chdir(here)
            shutil.rmtree(tmp, ignore_errors=True)


class AppCommandTest(unittest.TestCase):
    def test_served_folder(self) -> None:
        import slk_cmd_app as A
        self.assertEqual(A.served_folder(None), os.path.join(ROOT, "subjects"))
        self.assertEqual(A.served_folder("subjects/history"), os.path.join(ROOT, "subjects", "history"))

    def test_app_starts_detached_and_is_reused(self) -> None:
        import slk_cmd_app as A
        import slk_cmd_make as MK
        import slk_cmd_serve as SV
        tmp = tempfile.mkdtemp(prefix="slk-app-")
        folder = os.path.join(tmp, "subjects", "history")
        os.makedirs(folder)
        try:
            r = A.start_app(folder, 0)
            self.assertTrue(r["ok"], r)
            port = int(r["url"].rsplit(":", 1)[1].split("/")[0])
            j = MK._get_json("http://127.0.0.1:%d/api/lessons" % port)
            self.assertEqual(j["root_id"], SV.root_id(folder))
            r2 = A.start_app(folder, port)
            self.assertEqual((r2["url"], r2["note"]), (r["url"], "already running"))
            # another kit's folder with the same names never reuses this server
            other = os.path.join(tmp, "other", "subjects", "history")
            os.makedirs(other)
            self.assertNotEqual(SV.root_id(other), j["root_id"])
        finally:
            subprocess.run(["pkill", "-f", tmp], capture_output=True)
            shutil.rmtree(tmp, ignore_errors=True)


class DoctorChecksTest(unittest.TestCase):
    def test_computer_note_and_a_browser_that_cannot_print(self) -> None:
        saved = dict(os.environ)
        try:
            os.environ["CLAUDE_CODE_REMOTE"] = "1"
            c = D.check_computer()
            self.assertEqual(c["status"], "note")
            self.assertTrue(c["fix"])
        finally:
            os.environ.clear()
            os.environ.update(saved)
        tmp = tempfile.mkdtemp(prefix="slk-doctor-chrome-")
        try:
            fake = os.path.join(tmp, "chrome")
            with open(fake, "w") as fh:
                fh.write("#!/bin/sh\necho 'eval chromium broker: refused' >&2\nexit 97\n")
            os.chmod(fake, 0o755)
            os.environ["SLK_CHROME"] = fake
            c = D.check_chromium()
            self.assertEqual(c["status"], "note")
            self.assertIn("could not print a test page", c["note"])
            self.assertIn("exit code 97", c["note"])
            self.assertEqual(D.check_chromium(probe=False)["status"], "ok")
        finally:
            os.environ.clear()
            os.environ.update(saved)
            shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
