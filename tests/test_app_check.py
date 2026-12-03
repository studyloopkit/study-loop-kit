"""`slk.py check` runs the app's own item checks (F2/F12 of the Stage 7 review): an item the app's loader refuses
(a component's sample() problem, or a label picture that is not next to the lesson) is never reported OK."""
import json
import os
import shutil
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIX = os.path.join(ROOT, "tests", "fixtures", "app_check", "parity.lesson.json")


@unittest.skipUnless(shutil.which("node"), "Node.js is needed for the app's checks")
class AppCheck(unittest.TestCase):
    def run_check(self, *extra):
        return subprocess.run([sys.executable, os.path.join(ROOT, "slk.py"), "check", FIX] + list(extra),
                              capture_output=True, text=True, cwd=ROOT)

    def test_app_only_problems_are_rejected(self):
        r = self.run_check("--json")
        self.assertEqual(r.returncode, 1)
        res = json.loads(r.stdout)
        rejected = {x["id"]: x for x in res["rejected"]}
        for bad in ["p1", "p2", "p3", "p4", "p5", "p6", "p7", "p12", "p13"]:
            self.assertIn(bad, rejected, bad)
        self.assertEqual(sorted(res["accepted"]), sorted(["p8", "p9", "p10", "p11"]))
        self.assertEqual(rejected["p12"]["errors"][0]["rule"], "asset")
        self.assertEqual(rejected["p6"]["errors"][0]["rule"], "component")
        self.assertNotIn(ROOT, rejected["p12"]["errors"][0]["got"], "no folder names in the fix request")
        self.assertEqual(sorted(it["id"] for it in res["lesson"]["items"]), sorted(res["accepted"]))

    def test_fix_request_lists_them(self):
        r = self.run_check("--fix-request")
        self.assertIn('"p5"', r.stdout)
        self.assertIn("whole number", r.stdout)

    def test_shared_packs_still_ok(self):
        for p in ["packs/dz/3ap/history/t1-d1/lesson.json", "packs/dz/3ap/mathematics/b2/lesson.json"]:
            r = subprocess.run([sys.executable, "slk.py", "check", p], capture_output=True, text=True, cwd=ROOT)
            self.assertEqual(r.returncode, 0, r.stdout)
            self.assertTrue(r.stdout.strip().endswith("OK"), r.stdout)


if __name__ == "__main__":
    unittest.main()
