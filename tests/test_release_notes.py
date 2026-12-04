"""tools/release_notes.py: the Android release's notes (three languages, both fingerprints) and the release workflow."""
import os
import re
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import release_notes as RN  # noqa: E402

SHA = "f6a0cfb8993ca0fa87209617db7bfd0f0afafa7cfffc0a4612c485f2a1178a9a"
CERT = "ee4bdac92970470349f8ebb9c0edc70ee486e416330792b12ca56cf37ff5ffd3"


class NotesTest(unittest.TestCase):
    def test_three_languages_and_both_fingerprints(self):
        t = RN.notes("0.2.0", SHA, CERT, "4.1 MB")
        for s in ("**العربية**", "**Français**", "**English**", "study-loop-0.2.0.apk", SHA,
                  "EE:4B:DA:C9", "(4.1 MB)", "https://studyloopkit.org/app/"):
            self.assertIn(s, t)

    def test_colon_form_of_the_certificate_is_accepted(self):
        self.assertIn(SHA, RN.notes("0.2.0", SHA, RN.colons(CERT)))

    def test_bad_input_is_refused(self):
        for args in (("v0.2", SHA, CERT), ("0.2.0", "abc", CERT), ("0.2.0", SHA, "<b>x</b>")):
            with self.assertRaises(ValueError):
                RN.notes(*args)


class WorkflowTest(unittest.TestCase):
    def test_release_workflow(self):
        with open(os.path.join(ROOT, ".github", "workflows", "release.yml"), encoding="utf-8") as fh:
            w = fh.read()
        self.assertIn('tags: ["v*"]', w)
        self.assertIn("contents: write", w)
        self.assertIn("python3 slk.py ci", w)
        self.assertIn("slk.py apk --release", w)
        self.assertIn("secrets.SLK_KEYSTORE_B64", w)
        self.assertIn('rm -f "$RUNNER_TEMP/release.jks"', w)
        # every action pinned to a commit, as in the other workflows
        for use in re.findall(r"uses:\s*(\S+)", w):
            self.assertRegex(use, r"@[0-9a-f]{40}$", use)
        # the key never reaches the repository
        with open(os.path.join(ROOT, ".gitignore"), encoding="utf-8") as fh:
            ign = fh.read()
        self.assertIn("*.jks", ign)


if __name__ == "__main__":
    unittest.main()
