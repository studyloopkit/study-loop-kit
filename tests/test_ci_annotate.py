"""slk.py ci on GitHub: a failing step's lines become an annotation anyone can read (the full log needs a sign-in)."""
import io
import os
import sys
import unittest
from contextlib import redirect_stdout

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "tools"))
import slk_cmd_ci as C  # noqa: E402


class AnnotateTest(unittest.TestCase):
    def test_failure_lines_keep_the_failures(self):
        lines = ["ok 1 - a", "not ok 2 - b", "  error: x", "ok 3 - c", "=" * 70, "FAIL: test_x (m.T)", "-" * 70,
                 "Traceback (most recent call last):", "AssertionError: 2 != 1", "", "-" * 70, "Ran 3 tests"]
        got = C.failure_lines(lines)
        self.assertEqual(got[:2], ["not ok 2 - b", "  error: x"])
        self.assertIn("FAIL: test_x (m.T)", got)
        self.assertIn("AssertionError: 2 != 1", got)
        self.assertNotIn("ok 3 - c", got)
        self.assertNotIn("Ran 3 tests", got)

    def test_no_marker_gives_the_last_lines(self):
        self.assertEqual(C.failure_lines(["x%d" % i for i in range(100)]), ["x%d" % i for i in range(60, 100)])

    def test_one_annotation_line(self):
        buf = io.StringIO()
        with redirect_stdout(buf):
            C._annotate("python tests", ["FAIL: t", "100% wrong", "AssertionError: a"])
        out = buf.getvalue()
        self.assertEqual(out.count("\n"), 1)
        self.assertTrue(out.startswith("::error title=ci python tests failed::FAIL: t%0A100%25 wrong%0A"))


if __name__ == "__main__":
    unittest.main()
