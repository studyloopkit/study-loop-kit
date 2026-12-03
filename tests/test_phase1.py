"""Study Loop Kit - Phase 1 tests: honest scoring in mark_exam.py and the "Tonight" panel in build_hub.py.

    python3 -m unittest discover tests

Covers: the solo score on the demo marking sample (points alone and points with help kept apart), the pen ->
support mapping, --events-out writing contract section 5 events that never duplicate on a re-run, and the hub's
"Tonight" panel being present with an evidence log and absent without one. Nothing is written into examples/.
"""
from __future__ import annotations

import copy
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOOLS = os.path.join(ROOT, "tools")
DEMO = os.path.join(ROOT, "examples", "history-3ap-demo")
SAMPLE = os.path.join(DEMO, "marking-sample.json")
sys.path.insert(0, TOOLS)

import mark_exam as M  # noqa: E402
import slk_evidence as E  # noqa: E402

PY = sys.executable or "python3"
NOW = "2026-12-02"


def read_json(path):
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def line_count(path):
    with open(path, encoding="utf-8") as fh:
        return sum(1 for line in fh if line.strip())


def run(args):
    return subprocess.run([PY] + args, cwd=ROOT, capture_output=True, text=True)


def visible_text(html):
    html = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", html, flags=re.S)
    return re.sub(r"<[^>]+>", " ", html)


class TestSoloScore(unittest.TestCase):
    def setUp(self):
        self.spec = read_json(SAMPLE)

    def test_sample_totals(self):
        sp = M.score_split(self.spec["items"])
        self.assertAlmostEqual(sp["max"], 20)
        self.assertAlmostEqual(sp["got"], 18)
        self.assertAlmostEqual(sp["alone"], 15.5)
        self.assertAlmostEqual(sp["help"], 2.5)
        self.assertAlmostEqual(sp["unknown"], 0)
        self.assertTrue(sp["recorded"])
        self.assertAlmostEqual(sp["alone"] + sp["help"] + sp["unknown"], sp["got"])

    def test_every_sample_item_has_skill_and_support(self):
        known = {s["id"] for s in read_json(os.path.join(DEMO, "exam.json"))["skills"]}
        self.assertEqual(known, {s["id"] for s in read_json(os.path.join(DEMO, "app.json"))["skills"]})
        for it in self.spec["items"]:
            self.assertIn(it.get("skill"), known, it["id"])
            self.assertIn(it.get("support"), M.SUPPORT_VALUES, it["id"])
            if it["support"] != "none":
                self.assertEqual(it.get("score_alone"), 0, it["id"])
                self.assertGreater(it["got"], 0, it["id"])  # points after help are recorded, not hidden

    def test_per_skill(self):
        by = {}
        for it in self.spec["items"]:
            by.setdefault(it["skill"], []).append(it)
        want = {"S1": (2.75, 1.5, 5), "S2": (4.5, 0.5, 5), "S3": (3, 0, 4), "S4": (5.25, 0.5, 6)}
        for sid, (alone, helped, mx) in want.items():
            sp = M.score_split(by[sid])
            self.assertAlmostEqual(sp["alone"], alone, msg=sid)
            self.assertAlmostEqual(sp["help"], helped, msg=sid)
            self.assertAlmostEqual(sp["max"], mx, msg=sid)

    def test_score_alone_counts_only_alone_points(self):
        items = [
            {"got": 2, "max": 2, "support": "none"},
            {"got": 1, "max": 1, "support": "read_aloud", "score_alone": 0.5},
            {"got": 1, "max": 2, "support": "hint"},
            {"got": 1, "max": 1, "support": "unknown"},
        ]
        sp = M.score_split(items)
        self.assertAlmostEqual(sp["alone"], 2.5)
        self.assertAlmostEqual(sp["help"], 1.5)
        self.assertAlmostEqual(sp["unknown"], 1)
        self.assertAlmostEqual(sp["got"], 5)

    def test_report_html_ar(self):
        html = M.build_marking_html(self.spec, [], M.Path(DEMO))
        text = visible_text(html)
        self.assertIn("15.5 / 20", text)
        self.assertIn("+2.5", text)
        self.assertIn("دونَ مُساعَدَة", text)
        self.assertIn("بِمُساعَدَة", text)
        self.assertNotIn("100%", text)
        for sid in ("S1", "S2", "S3", "S4"):
            self.assertIn(sid, text)

    def test_report_words_follow_gender(self):
        spec = copy.deepcopy(self.spec)
        spec["gender"] = "m"
        self.assertIn("وَحْدَه", visible_text(M.build_marking_html(spec, [])))
        spec["gender"] = "f"
        self.assertIn("وَحْدَها", visible_text(M.build_marking_html(spec, [])))

    def test_report_html_en(self):
        spec = copy.deepcopy(self.spec)
        spec.update({"lang": "en", "dir": "ltr"})
        text = visible_text(M.build_marking_html(spec, []))
        self.assertIn("Alone: 15.5 / 20", re.sub(r"\s+", " ", text))
        self.assertIn("With help: +2.5", re.sub(r"\s+", " ", text))

    def test_old_marking_without_help_still_renders(self):
        spec = copy.deepcopy(self.spec)
        for it in spec["items"]:
            for k in ("support", "pen", "score_alone", "skill"):
                it.pop(k, None)
        spec.pop("skills", None)
        text = visible_text(M.build_marking_html(spec, []))
        self.assertIn("18 / 20", text)
        self.assertIn("لَمْ تُسَجَّلِ المُساعَدَة", text)


class TestPenMapping(unittest.TestCase):
    def test_pens(self):
        want = {"blue": "none", "green": "read_aloud", "oral": "oral_only"}
        for pen, sup in want.items():
            self.assertEqual(M.item_support({"pen": pen}), (sup, True), pen)
            self.assertEqual(M.item_support({"pen": pen.upper()}), (sup, True), pen)
        # pens that do not tell whether help was given do not count as "help recorded"
        for pen in ("miss", "single", "SINGLE"):
            self.assertEqual(M.item_support({"pen": pen}), ("unknown", False), pen)
        self.assertEqual(M.item_support({"support": "unknown"}), ("unknown", False))

    def test_single_pen_file_shows_plain_total(self):
        # An old file where every item was marked with one pen: help was never recorded, so the report must
        # show the plain total and the "not recorded" line, not "alone: 0 / 20".
        spec = read_json(SAMPLE)
        for it in spec["items"]:
            for k in ("support", "score_alone"):
                it.pop(k, None)
            it["pen"] = "single"
        split = M.score_split(spec["items"])
        self.assertFalse(split["recorded"])
        text = visible_text(M.build_marking_html(spec, []))
        self.assertIn("لَمْ تُسَجَّلِ المُساعَدَة", text)
        self.assertIn("18 / 20", text)
        self.assertNotIn("0 / 20", text)

    def test_alone_never_above_final_points(self):
        sp = M.item_split({"got": 1, "max": 2, "support": "read_aloud", "score_alone": 2})
        self.assertEqual((sp["alone"], sp["help"]), (1.0, 0.0))
        sp = M.item_split({"got": 2, "max": 2, "support": "read_aloud", "score_alone": 0.5})
        self.assertEqual((sp["alone"], sp["help"]), (0.5, 1.5))

    def test_explicit_support_wins(self):
        self.assertEqual(M.item_support({"pen": "green", "support": "none"}), ("none", True))
        self.assertEqual(M.item_support({"pen": "miss", "support": "oral_only"}), ("oral_only", True))

    def test_nothing_recorded(self):
        self.assertEqual(M.item_support({}), ("unknown", False))
        self.assertEqual(M.item_support({"pen": "purple"}), ("unknown", False))
        self.assertEqual(M.item_support({"support": "aloud"}), ("unknown", False))


class TestEventsOut(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="slk-p1-")
        self.log = os.path.join(self.tmp, "evidence.jsonl")

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_idempotent(self):
        r1 = run(["tools/mark_exam.py", SAMPLE, "--events-out", self.log])
        self.assertEqual(r1.returncode, 0, r1.stderr)
        n = line_count(self.log)
        self.assertEqual(n, len(read_json(SAMPLE)["items"]))
        r2 = run(["tools/mark_exam.py", SAMPLE, "--events-out", self.log])
        self.assertEqual(r2.returncode, 0, r2.stderr)
        self.assertEqual(line_count(self.log), n)
        self.assertIn("0 added", r2.stdout)

    def test_events_follow_the_contract(self):
        spec = read_json(SAMPLE)
        res = M.write_events(spec, M.Path(self.log), M.Path(DEMO))
        self.assertEqual(res["warnings"], [])
        evs = E.read_jsonl(self.log)
        self.assertEqual(len({e["id"] for e in evs}), len(evs))
        for ev, it in zip(evs, spec["items"]):
            self.assertTrue(E.validate(ev)["valid"], (ev, E.validate(ev)["errors"]))
            self.assertEqual(ev["where"], "paper")
            self.assertEqual(ev["by"], spec.get("by", "assistant"))
            self.assertEqual(ev["lesson"], spec["lesson"])
            self.assertEqual(ev["item"], it["id"])
            self.assertEqual(ev["skill"], it["skill"])
            self.assertEqual(ev["support"], it["support"])
            self.assertEqual(ev["score"], it["got"])
        times = [E.parse_time(e["t"]) for e in evs]
        self.assertEqual(times, sorted(times))  # sheet order is kept

    def test_ids_are_stable_and_lesson_falls_back_to_subject(self):
        spec = read_json(SAMPLE)
        a, _ = M.marking_events(spec, now="2026-12-01")
        b, _ = M.marking_events(spec, now="2027-01-01")
        self.assertEqual([e["id"] for e in a], [e["id"] for e in b])
        spec.pop("lesson")
        spec.pop("by")
        c, _ = M.marking_events(spec)
        self.assertTrue(all(e["lesson"] == spec["subject"] and e["by"] == "assistant" for e in c))
        spec.pop("subject")
        d, warn = M.marking_events(spec)
        self.assertEqual(d, [])
        self.assertTrue(warn)

    def test_changed_mark_is_a_correction(self):
        spec = read_json(SAMPLE)
        M.write_events(spec, M.Path(self.log))
        spec["items"][7]["got"] = 1  # 4ج re-marked
        res = M.write_events(spec, M.Path(self.log))
        self.assertEqual((res["added"], res["corrections"]), (1, 1))
        evs = E.read_jsonl(self.log)
        corr = evs[-1]
        self.assertEqual(corr["item"], spec["items"][7]["id"])
        self.assertIn(corr["replaces"], {e["id"] for e in evs[:-1]})
        res = M.write_events(spec, M.Path(self.log))
        self.assertEqual(res["added"], 0)
        eff = [e for e in E.effective(evs) if e["item"] == spec["items"][7]["id"]]
        self.assertEqual([e["score"] for e in eff], [1])

    def test_new_sitting_adds_attempts(self):
        # The same sheet sat again on another day is new evidence, never a correction of the first sitting.
        spec = read_json(SAMPLE)
        n = len(spec["items"])
        M.write_events(spec, M.Path(self.log))
        retake = copy.deepcopy(spec)
        retake["date"] = "2026-12-20"
        for it in retake["items"]:
            it["got"] = it["max"]
            it["support"] = "none"
            it.pop("score_alone", None)
        res = M.write_events(retake, M.Path(self.log))
        self.assertEqual((res["added"], res["corrections"]), (n, 0))
        evs = E.read_jsonl(self.log)
        self.assertEqual(len(evs), 2 * n)
        self.assertEqual(len(E.effective(evs)), 2 * n)
        self.assertFalse(any("replaces" in e for e in evs))
        # the first sitting's wrong answers alone are still there
        first = [e for e in E.effective(evs) if e["t"].startswith("2026-11-26")]
        self.assertEqual(len(first), n)

    def test_mark_changed_back_and_forth_is_recorded(self):
        # 1أ re-marked 2 -> 0 -> 2 -> 0: every change is a new correction and the last mark wins.
        spec = read_json(SAMPLE)
        idx = 0
        item = spec["items"][idx]["id"]
        spec["items"][idx]["max"] = 2
        added = []
        for got in (2, 0, 2, 0):
            spec["items"][idx]["got"] = got
            res = M.write_events(spec, M.Path(self.log))
            added.append(res["added"])
            eff = [e for e in E.effective(E.read_jsonl(self.log)) if e["item"] == item]
            self.assertEqual([e["score"] for e in eff], [got], got)
        self.assertEqual(added, [len(spec["items"]), 1, 1, 1])
        res = M.write_events(spec, M.Path(self.log))
        self.assertEqual(res["added"], 0)

    def test_items_without_skill_id_are_skipped(self):
        spec = read_json(SAMPLE)
        spec.pop("skills")
        spec["items"][0]["skill"] = "تَصْنيفُ الأَحْداث"
        evs, warn = M.marking_events(spec)
        self.assertEqual(len(evs), len(spec["items"]) - 1)
        self.assertTrue(any("skill" in w for w in warn))


class TestHubTonight(unittest.TestCase):
    FORBIDDEN = ("evidence", "barrier", "support", "JSON", "json")

    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="slk-hub-")
        self.subject = os.path.join(self.tmp, "history")
        self.folder = os.path.join(self.subject, "t1")
        os.makedirs(self.folder)
        for f in os.listdir(DEMO):
            if f.endswith(".json"):
                shutil.copy(os.path.join(DEMO, f), self.folder)

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def build(self, now=NOW):
        out = os.path.join(self.tmp, "index.html")
        r = run(["tools/build_hub.py", self.folder, "--out", out, "--now", now])
        self.assertEqual(r.returncode, 0, r.stderr)
        with open(out, encoding="utf-8") as fh:
            return fh.read()

    def panel(self, html):
        m = re.search(r'<section class="section-card tonight-card" id="tonight">(.*?)</section>', html, re.S)
        return m.group(1) if m else None

    def test_absent_without_evidence(self):
        html = self.build()
        self.assertIsNone(self.panel(html))
        self.assertNotIn('id="tonight"', html)
        self.assertNotIn("اللَّيْلَة", html)

    def test_present_with_evidence(self):
        M.write_events(read_json(SAMPLE), M.Path(os.path.join(self.folder, "evidence.jsonl")))
        html = self.build()
        panel = self.panel(html)
        self.assertIsNotNone(panel)
        text = visible_text(panel)
        self.assertIn("اللَّيْلَة: 10 دَقائِق", text)
        for w in self.FORBIDDEN:
            self.assertNotIn(w, text)
        self.assertEqual(panel.count('class="tn-item'), 3)
        # Contract section 6 order: due checks first (S2 and S4, secure since 2026-11-26, due 2026-11-27), then
        # open gaps (S1, concept: 1ب wrong alone); S3 does not fit in the 3 lines tonight.
        kinds = re.findall(r'class="tn-item tn-([a-z]+)"', panel)
        self.assertEqual(kinds, ["check", "check", "concept"])
        self.assertIn("إِعادَةُ قِراءَةِ بِطاقَةِ المُلَخَّص", text)

    def test_gaps_when_no_check_is_due(self):
        # On the sitting day no check is due yet: the gaps come first, and the secure skills show as chips.
        M.write_events(read_json(SAMPLE), M.Path(os.path.join(self.folder, "evidence.jsonl")))
        panel = self.panel(self.build("2026-11-26T20:00:00Z"))
        text = visible_text(panel)
        kinds = re.findall(r'class="tn-item tn-([a-z]+)"', panel)
        self.assertEqual(kinds, ["concept", "recall"])
        self.assertIn("كِتابَةُ الجَوابِ مِنَ الذّاكِرَة", text)
        self.assertIn("tn-chip", panel)  # a skill already done alone

    def test_parent_subject_folder_and_other_lessons(self):
        M.write_events(read_json(SAMPLE), M.Path(os.path.join(self.subject, "evidence.jsonl")))
        self.assertIsNotNone(self.panel(self.build()))
        # Events of another lesson only: nothing to show for this folder.
        log = os.path.join(self.subject, "evidence.jsonl")
        evs = E.read_jsonl(log)
        for e in evs:
            e["lesson"] = "dz/3ap/history/t2-d1"
        with open(log, "w", encoding="utf-8") as fh:
            fh.write("".join(json.dumps(e, ensure_ascii=False) + "\n" for e in evs))
        self.assertIsNone(self.panel(self.build()))

    def test_score_ring_shows_points_alone(self):
        html = self.build()
        text = visible_text(html)
        self.assertIn("15.5 / 20", text)
        self.assertIn("+2.5", text)
        self.assertNotIn("الإتقان 100%", text)
        self.assertNotIn("100% Mastery", text)


class TestValidatorOnSample(unittest.TestCase):
    def test_sample_passes(self):
        r = run(["tools/validate_plan.py", SAMPLE])
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("errors=0", r.stdout)


if __name__ == "__main__":
    unittest.main()
