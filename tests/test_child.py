"""slk.py child: the child's school year, asked once with the photos and kept in subjects/child.json."""
import json
import os
import shutil
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_cmd_child as CH  # noqa: E402


class ChildYearTest(unittest.TestCase):
    def setUp(self) -> None:
        self.kit = tempfile.mkdtemp(prefix="slk-child-")
        shutil.copytree(os.path.join(ROOT, "curricula"), os.path.join(self.kit, "curricula"))

    def tearDown(self) -> None:
        shutil.rmtree(self.kit, ignore_errors=True)

    def test_not_known_asks_once_with_the_photos(self) -> None:
        self.assertEqual(CH.status_line(self.kit), "year: not known")
        ask = CH.ask_line(self.kit)
        self.assertIn("SAME sentence that asks for the book pages", ask)
        self.assertIn("child --grade", ask)
        self.assertIn("3ap = Year 3 primary (dz-primary)", ask, "the years the curricula know")
        self.assertIn("guess", ask)

    def test_save_merges_and_finds_the_curriculum(self) -> None:
        os.makedirs(os.path.join(self.kit, "subjects"))
        with open(CH.child_path(self.kit), "w", encoding="utf-8") as fh:
            json.dump({"kind": "child", "gender": "f"}, fh)
        r = CH.save(self.kit, "3AP")
        self.assertTrue(r["ok"], r)
        d = CH.read(self.kit)
        self.assertEqual((d["gender"], d["grade"], d["curriculum"]), ("f", "3ap", "dz-primary"), "merged, never replaced")
        self.assertNotIn("name", d)
        i = CH.grade_info(self.kit)
        self.assertEqual((i["grade"], i["known"], i["title"]), ("3ap", True, "Year 3 primary"))
        self.assertIn('"grade": "3ap"', CH.status_line(self.kit))

    def test_a_year_no_curriculum_lists_yet_is_kept(self) -> None:
        self.assertTrue(CH.save(self.kit, "5ap")["ok"])
        self.assertEqual(CH.grade_info(self.kit)["grade"], "5ap")
        self.assertNotIn("curriculum", CH.read(self.kit))

    def test_refused(self) -> None:
        self.assertFalse(CH.save(self.kit, "Year 3!")["ok"])
        self.assertFalse(CH.save(self.kit, "3ap", "nowhere")["ok"])
        self.assertFalse(os.path.exists(CH.child_path(self.kit)))


if __name__ == "__main__":
    unittest.main()
