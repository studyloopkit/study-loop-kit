"""`slk.py component new <name> [--display]` (tools/slk_cmd_component.py): a new module that passes the tests at once.

In a scratch copy of the kit (app/, components/, tools/, curricula/, film/, slk.py and the two component test files),
it makes a question component and a display-only one, then: the component tests (contract shape, the example, the
goldens it wrote, determinism, the hostile-text test of paper / key / summary view) and the film-slide tests pass;
`slk.py check` takes a lesson that uses both; `slk.py card` prints both cards within 15 lines; a taken name, an alias
of another component and a bad name are refused. Nothing is written in the real kit.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NODE = shutil.which("node")


def kit_copy(tmp: str) -> str:
    kit = os.path.join(tmp, "kit")
    os.makedirs(os.path.join(kit, "tests"))
    for d in ("app", "components", "tools", "curricula", "film"):
        shutil.copytree(os.path.join(ROOT, d), os.path.join(kit, d), ignore=shutil.ignore_patterns("__pycache__"))
    shutil.copy(os.path.join(ROOT, "slk.py"), kit)
    for f in ("components.test.mjs", "film_slides.test.mjs"):
        shutil.copy(os.path.join(ROOT, "tests", f), os.path.join(kit, "tests", f))
    return kit


def slk(kit: str, *args: str) -> subprocess.CompletedProcess:
    return subprocess.run([sys.executable, os.path.join(kit, "slk.py")] + list(args), cwd=kit, capture_output=True,
                          text=True, timeout=300)


class ComponentNewTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.tmp = tempfile.mkdtemp()
        cls.kit = kit_copy(cls.tmp)
        cls.made = {name: slk(cls.kit, "component", "new", name, *extra)
                    for name, extra in (("star_note", ["--display"]), ("my_quiz", []))}

    @classmethod
    def tearDownClass(cls) -> None:
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def test_writes_every_file_the_contract_asks(self) -> None:
        for name, r in self.made.items():
            self.assertEqual(r.returncode, 0, r.stderr + r.stdout)
            folder = os.path.join(self.kit, "components", name)
            for f in ("component.json", "draw.js", "paper.js", "play.js", "slide.js", "summary.js", "style.css",
                      "summary.css", "golden/ar-example.json", "golden/fr-example.json"):
                self.assertTrue(os.path.isfile(os.path.join(folder, f)), name + "/" + f)
            with open(os.path.join(folder, "component.json"), encoding="utf-8") as fh:
                spec = json.load(fh)
            self.assertEqual(spec["name"], name)
            self.assertEqual(spec["example"]["type"], name)
            display = name == "star_note"
            self.assertEqual((spec["answer"], spec["marking"]) == ("none", "none"), display)
            self.assertEqual(os.path.isfile(os.path.join(folder, "sample.js")), not display)
            if NODE:  # the golden outputs were written (and are not empty for the summary view)
                for case in ("ar-example", "fr-example"):
                    for ext in ("paper.html", "key.html", "variant.json", "summary.html"):
                        self.assertTrue(os.path.isfile(os.path.join(folder, "golden", case + "." + ext)), case + ext)
                    with open(os.path.join(folder, "golden", case + ".summary.html"), encoding="utf-8") as fh:
                        self.assertTrue(fh.read().startswith('<div class="sm-view '))
        # the real kit is untouched
        self.assertFalse(os.path.exists(os.path.join(ROOT, "components", "star_note")))

    def test_the_front_page_test_still_passes(self) -> None:
        """A new module is the author's own until they give it a front-page picture: tests/test_home.py must pass."""
        for f in ("index.html", os.path.join("tests", "test_home.py")):
            shutil.copy(os.path.join(ROOT, f), os.path.join(self.kit, f))
        shutil.copytree(os.path.join(ROOT, "assets", "home", "modules"), os.path.join(self.kit, "assets", "home", "modules"),
                        dirs_exist_ok=True)
        r = subprocess.run([sys.executable, "-m", "unittest", "tests.test_home.HomePage.test_every_module_is_shown"],
                           cwd=self.kit, capture_output=True, text=True, timeout=120)
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])

    @unittest.skipUnless(NODE, "Node.js is needed for the component tests")
    def test_the_new_components_pass_the_component_and_slide_tests(self) -> None:
        r = subprocess.run([NODE, "--test", "tests/components.test.mjs", "tests/film_slides.test.mjs"], cwd=self.kit,
                           capture_output=True, text=True, timeout=300)
        bad = [ln for ln in r.stdout.splitlines() if ln.startswith("not ok") and ("star_note" in ln or "my_quiz" in ln or "slides:" in ln)]
        self.assertEqual(bad, [], r.stdout[-3000:])
        ours = [ln for ln in r.stdout.splitlines() if ln.startswith("ok ") and ("star_note:" in ln or "my_quiz:" in ln)]
        self.assertGreaterEqual(len(ours), 16, "the per-component tests ran for both")

    @unittest.skipUnless(NODE, "Node.js is needed for the app's own item checks")
    def test_a_lesson_using_them_is_checked_ok_and_their_cards_print(self) -> None:
        def example(name: str) -> dict:
            with open(os.path.join(self.kit, "components", name, "component.json"), encoding="utf-8") as fh:
                return json.load(fh)["example"]
        q, n = example("my_quiz"), example("star_note")
        lesson = {"slk": 1, "kind": "lesson", "id": "dz/3ap/test/new-module", "version": "1.0.0", "title": "وَحْدَةٌ جَديدَة",
                  "lang": "ar", "dir": "rtl", "digits": "western", "skills": [{"id": "S1", "name": "مَهارَة"}], "items": [n, q]}
        path = os.path.join(self.tmp, "lesson.json")
        with open(path, "w", encoding="utf-8") as fh:
            json.dump(lesson, fh, ensure_ascii=False)
        r = slk(self.kit, "check", path)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        r = slk(self.kit, "card", "my_quiz", "star_note")
        self.assertEqual(r.returncode, 0, r.stderr)
        for block in r.stdout.strip().split("\n\n"):
            self.assertLessEqual(len(block.strip().split("\n")), 15, block)

    def test_refuses_a_taken_name_an_alias_and_a_bad_name(self) -> None:
        for name, why in (("star_note", "already exists"), ("classify", "already exists"), ("sorting", "alias"),
                          ("Bad-Name", "[a-z]"), ("x", "[a-z]")):
            r = slk(self.kit, "component", "new", name, "--no-goldens")
            self.assertEqual(r.returncode, 2, name)
            self.assertIn(why, r.stderr, name)


if __name__ == "__main__":
    unittest.main()
