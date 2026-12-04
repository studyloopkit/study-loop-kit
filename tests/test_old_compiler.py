"""The older film compiler (tools/build_video.py) is retired (the owner's decision `old-compiler`): it only prints
what replaces it, nothing tells a model to run it, and the blocks it drew live on as film effects."""
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# what a model reads: the instructions, the skills, the guides (feedback/ is history, docs/TOKENS.md measurements)
READ = ["CLAUDE.md", "AGENTS.md", "README.md", "SETUP.md", "skills", "guides", "docs/ARCHITECTURE.md", "film/README.md"]


class OldCompiler(unittest.TestCase):
    def test_notice(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "build_video.py"), "plan.json", "--out", "x.html"],
                           capture_output=True, text=True, timeout=30)
        self.assertEqual(r.returncode, 2)
        self.assertIn("retired", r.stderr)
        self.assertIn("slk.py make", r.stderr)
        self.assertEqual(r.stdout, "")
        self.assertLess(os.path.getsize(os.path.join(ROOT, "tools", "build_video.py")), 2000)

    def test_nothing_runs_it(self):
        bad = []
        for rel in READ:
            full = os.path.join(ROOT, rel)
            files = [full] if os.path.isfile(full) else [os.path.join(d, n) for d, _, ns in os.walk(full) for n in ns
                                                       if n.endswith((".md", ".html"))]
            for f in files:
                with open(f, encoding="utf-8") as fh:
                    for i, line in enumerate(fh, 1):
                        if "build_video.py" in line and "retired" not in line:
                            bad.append("%s:%d" % (os.path.relpath(f, ROOT), i))
        self.assertEqual(bad, [], "build_video.py is retired: say so, or point to slk.py make")

    def test_its_blocks_are_effects(self):
        have = set(os.listdir(os.path.join(ROOT, "film", "effects")))
        # compass_intro, cards_zoom_tour, highlight_extract, kashida_compare, timeline_train, flip_quiz, finale_medal
        for name in ("parts_map", "ken_burns", "push_in", "stamp", "highlight", "kashida", "balance", "timeline_train",
                     "countdown_ring", "answer_reveal", "star_reward", "page_turn", "wipe", "boxed"):
            self.assertIn(name, have)


if __name__ == "__main__":
    unittest.main()
