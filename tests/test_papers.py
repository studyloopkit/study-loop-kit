"""The subject's papers (tools/slk_papers.py): the mock exam assembled from the lessons' items with the plan's exam
settings, the exam file, the writing sheet's items and when make writes it, the subject summary, and their links on
the revision page. A scratch kit folder (subjects/ and library/) is made for each test; no real names."""
import json
import os
import shutil
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import slk_papers as P  # noqa: E402
import slk_revision as RV  # noqa: E402


def lesson(unit, items, subject="history", lang="ar"):
    return {"slk": 1, "kind": "lesson", "id": "xx/3ap/%s/%s" % (subject, unit), "version": "1.0.0", "title": "درس " + unit,
            "lang": lang, "dir": "rtl" if lang == "ar" else "ltr", "skills": [{"id": "S1", "name": "مهارة"}], "items": items}


MATCH = {"id": "m1", "skill": "S1", "type": "match", "pairs": [["المدرسة", "الدراسة"], ["الملعب", "الرياضة"], ["السوق", "الشراء"]]}
TF = {"id": "t1", "skill": "S1", "type": "truefalse", "true": ["الماضي زمن مضى"], "false": ["الحاضر زمن مضى"]}
CLOZE = {"id": "c1", "skill": "S1", "type": "cloze", "text": "الزَّمَنُ هُوَ الوَقْتُ {القَصيرُ}."}
FACT = {"id": "f1", "skill": "S1", "type": "fact", "front": "الزَّمان", "back": "الزَّمانُ هُوَ الفَتْرَةُ الطَّويلَةُ الَّتي تَمْتَدُّ مِنَ الماضي إِلى الحاضِر."}


class Kit(unittest.TestCase):
    def setUp(self):
        self.kit = tempfile.mkdtemp(prefix="slk-papers-")
        os.makedirs(os.path.join(self.kit, "library"))

    def tearDown(self):
        shutil.rmtree(self.kit, ignore_errors=True)

    def add(self, subject, unit, items, **kw):
        d = os.path.join(self.kit, "subjects", subject, unit)
        os.makedirs(d, exist_ok=True)
        p = os.path.join(d, "lesson.json")
        with open(p, "w", encoding="utf-8") as fh:
            json.dump(lesson(unit, items, subject, **kw), fh, ensure_ascii=False)
        return p

    def plan(self, subjects):
        with open(os.path.join(self.kit, "library", "plan.json"), "w", encoding="utf-8") as fh:
            json.dump({"slk": 1, "kind": "plan", "lang": "ar", "subjects": subjects}, fh, ensure_ascii=False)


class Exam(Kit):
    def test_settings_from_the_plan(self):
        self.plan([{"id": "history", "exam": {"formats": {"match": 3}, "minutes": 30, "points": 20, "exercises": 4, "level": "3"}},
                   {"id": "science", "exam_formats": {"cloze": 2}}])
        s = P.exam_settings("history", self.kit)
        self.assertEqual((s["formats"], s["minutes"], s["points"], s["exercises"], s["level"]), ({"match": 3.0}, 30, 20.0, 4, "3"))
        self.assertEqual(P.exam_settings("science", self.kit)["formats"], {"cloze": 2.0})
        d = P.exam_settings("islamic", self.kit)
        self.assertEqual((d["formats"], d["minutes"], d["points"]), ({}, 45, 10.0))

    def test_pick_covers_every_lesson_varies_kinds_and_is_deterministic(self):
        A = lesson("a", [MATCH, TF, CLOZE])
        B = lesson("b", [dict(MATCH, id="m2"), dict(TF, id="t2")])
        one = P.pick([A, B], {}, 4, "s1")
        self.assertEqual(one, P.pick([A, B], {}, 4, "s1"))
        self.assertEqual(sorted(set(k for k, _ in one)), [0, 1], "every lesson")
        self.assertGreaterEqual(len(set(it["type"] for _, it in one)), 3, "kinds vary")
        self.assertEqual([k for k, _ in one], sorted(k for k, _ in one), "in lesson order")
        only = P.pick([A, B], {"match": 3}, 3, "s1")
        self.assertEqual(set(it["type"] for _, it in only), {"match"}, "the plan's formats only")

    def test_exam_page_from_lessons_and_exam_file(self):
        self.add("history", "u1", [MATCH, TF])
        self.add("history", "u2", [CLOZE, FACT])
        self.plan([{"id": "history", "exam": {"minutes": 40}, "lessons": [{"unit": "u2"}, {"unit": "u1"}, {"unit": "u3", "on_exam": False}]}])
        self.add("history", "u3", [dict(MATCH, id="zz")])
        with open(os.path.join(self.kit, "subjects", "history", "exam.json"), "w", encoding="utf-8") as fh:
            json.dump({"title": "اِخْتِبارٌ", "items": [
                {"type": "order_write", "events": ["أَسْتَيْقِظُ", "أَذْهَبُ إِلى المَدْرَسَة", "أَعودُ"], "write": "أَكْتُبُ فِقْرَة."},
                {"type": "cloze", "text": "أَلْهاكُمُ {التَّكاثُرُ} حَتَّى زُرْتُمُ {الْمَقابِرَ}."}]}, fh, ensure_ascii=False)
        r = P.exam("history", kit=self.kit, seed="t1")
        self.assertTrue(r["ok"], r)
        self.assertEqual(r["minutes"], 40)
        self.assertEqual(len(r["problems"]), 1, "the typed verse in exam.json is refused")
        self.assertIn("quran", r["problems"][0])
        with open(r["html"], encoding="utf-8") as fh:
            html = fh.read()
        data = json.loads(html.split("window.SLK_PAPERS_PAGE = ", 1)[1].split(";</script>", 1)[0])
        self.assertEqual(data["kind"], "exam")
        units = [data["lessons"][e["lesson"]]["id"].split("/")[-1] for e in data["exercises"] if e["lesson"] is not None]
        self.assertNotIn("u3", units, "a lesson not on the exam is left out")
        self.assertEqual(units[0], "u2", "the plan's order")
        self.assertEqual(data["exercises"][-1]["item"]["type"], "order_write", "the exam file's items come last")
        self.assertIn("SLK.papers", html)
        self.assertEqual(r["html"], os.path.join(self.kit, "subjects", "history", "exam.html"))
        # the footer names the subject in the sheet's language, never its id
        self.assertTrue(data["code"].startswith(data["subject"] + " · "), data["code"])
        self.assertNotIn("history", data["code"])

    def test_no_lesson(self):
        r = P.exam("history", kit=self.kit)
        self.assertFalse(r["ok"])
        self.assertIn("make the lessons first", r["note"])


class Writing(Kit):
    def test_items(self):
        L = lesson("u", [{"id": "w1", "skill": "S1", "type": "copy_text", "quran": True, "text": "أَلْهاكُمُ التَّكاثُرُ\nحَتَّى زُرْتُمُ الْمَقابِرَ"},
                         {"id": "q1", "skill": "S1", "type": "quran", "surah": 78}, FACT])
        it = P.writing_items(L)
        self.assertEqual([(x["type"], x.get("surah"), x.get("from"), x.get("to")) for x in it],
                         [("quran", 102, 1, 2), ("quran", 78, 1, 10), ("quran", 78, 11, 20), ("quran", 78, 21, 30),
                          ("quran", 78, 31, 40)])
        self.assertTrue(all(x["task"] == "write" for x in it), "the verified text, never the typed one")
        f = P.writing_items(lesson("u", [FACT]))
        self.assertEqual(f[0]["type"], "trace_write")
        self.assertTrue(all(len(l) <= 60 for l in f[0]["text"].split("\n")))
        self.assertEqual(f[0]["text"].replace("\n", " "), FACT["back"], "the words are never changed")

    def test_wants_writing_from_the_plan(self):
        p = self.add("islamic", "takathur", [{"id": "q1", "skill": "S1", "type": "quran", "surah": 102}])
        self.assertFalse(P.wants_writing(p, self.kit))
        self.plan([{"id": "islamic", "lessons": [{"unit": "takathur", "requirements": ["مكتوبة"]}]}])
        self.assertTrue(P.wants_writing(p, self.kit))
        r = P.writing(p)
        self.assertTrue(r["ok"], r)
        self.assertEqual(r["kinds"], ["quran"])


class SubjectAndRevision(Kit):
    def test_subject_summary_and_links(self):
        self.add("history", "u1", [MATCH, FACT])
        self.add("history", "u2", [TF])
        self.plan([{"id": "history", "lessons": [{"unit": "u1", "title": "u1", "pages": []}, {"unit": "u2", "title": "u2", "pages": []}]}])
        r = P.subject("history", kit=self.kit)
        self.assertTrue(r["ok"], r)
        self.assertEqual(r["lessons"], 2)
        self.assertTrue(r["html"].endswith(os.path.join("history", "subject-summary.html")))
        P.exam("history", kit=self.kit, seed="t2")
        f = P.subject_files("history", self.kit)
        self.assertEqual(f, {"exam": "../subjects/history/exam.html", "exam_key": "../subjects/history/exam.html?part=key",
                             "subject_summary": "../subjects/history/subject-summary.html"})
        with open(os.path.join(self.kit, "library", "plan.json"), encoding="utf-8") as fh:
            plan = json.load(fh)
        rows = RV.lesson_rows(plan, self.kit)
        html = RV.page_html(plan, rows, None, kit=self.kit)
        self.assertIn('href="../subjects/history/exam.html"', html)
        self.assertIn("اختبار تجريبي", html)
        self.assertIn("ملخّص المادّة", html)


if __name__ == "__main__":
    unittest.main()
