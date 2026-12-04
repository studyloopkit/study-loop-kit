"""Study Loop Kit - the plan from the exams (contract section 8.16): what each subject's real exams assess
(`exams.topics`), every topic prepared by a lesson (`exam_topics`), the teacher's list first then ONE question
(`scope`), lessons written from the book's pages (each skill's "pages"; `check` warns, `make` stops), several page
ranges per lesson, and the eval grader's new checks (no_photo_ask, book_pages, short_final)."""
from __future__ import annotations

import argparse
import copy
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
sys.path.insert(0, os.path.join(ROOT, "tests"))
sys.path.insert(0, os.path.join(ROOT, "tests", "agent_eval"))

import slk_library as LB  # noqa: E402
import slk_revision as RV  # noqa: E402
import test_library as TL  # noqa: E402
import test_revision as TR  # noqa: E402

HISTORY = os.path.join(ROOT, "packs", "dz", "3ap", "history", "t1-d1", "lesson.json")


def problems(r):
    return "\n".join("%s: %s | %s" % (p["path"], p["note"], p["fix"]) for p in r["problems"])


def warnings(r):
    return "\n".join("%s: %s" % (w["path"], w["note"]) for w in r["warnings"])


class Case(TR.RevisionCase):
    def check(self, plan):
        return LB.check_plan(plan, LB.read_manifest(self.kit), kit=ROOT)

    def save(self, plan):
        TR.write_json(os.path.join(self.kit, "library", "plan.json"), plan)
        self.plan = plan

    def plan_cmd(self, *argv):
        import slk_cmd_plan as PC
        import slk_cmd_make as MK
        p = argparse.ArgumentParser()
        PC._add_args(p)
        buf = io.StringIO()
        man, plan = LB.read_manifest(self.kit), LB.read_plan(self.kit)
        with mock.patch.object(PC, "ROOT", self.kit), mock.patch.object(LB, "read_manifest", lambda kit=None: man), \
                mock.patch.object(LB, "read_plan", lambda kit=None: plan if kit in (None, self.kit) else None), \
                mock.patch.object(MK, "open_in_browser", lambda p: True), redirect_stdout(buf):
            code = PC.run(p.parse_args(list(argv)))
        return code, buf.getvalue()


class PlanFromExamsTest(Case):
    def test_a_subject_with_exams_says_what_they_assess(self):
        p = TL.good_plan()
        del p["subjects"][0]["exams"]
        r = self.check(p)
        self.assertFalse(r["ok"])
        text = problems(r)
        self.assertIn("(history).exams: the library has this subject's exams (history-exams)", text)
        self.assertIn("digest --look history-exams", text)
        self.assertIn('"topics": []', text, "photos that are not real exams: a note, not invented topics")
        p["subjects"][0]["exams"] = {"topics": [], "note": "only handwritten lesson summaries"}
        for l in p["subjects"][0]["lessons"]:
            del l["exam_topics"]
        self.assertTrue(self.check(p)["ok"], problems(self.check(p)))

    def test_no_exams_is_normal_never_a_problem_or_a_warning(self):
        r = self.check(TL.good_plan())
        self.assertTrue(r["ok"], problems(r))
        self.assertNotIn("arabic).exam", warnings(r), "Arabic has no exams here: planned from the book's content")
        self.assertEqual(r["exam_topics"], 2)

    def test_every_exam_topic_is_prepared_by_a_lesson(self):
        p = TL.good_plan()
        p["subjects"][0]["exams"]["topics"].append({"id": "dates", "title": "التواريخ الوطنية",
                                                    "skills": ["أربط الحدث بتاريخه"], "formats": ["match"]})
        r = self.check(p)
        self.assertFalse(r["ok"])
        self.assertIn("exams.topics (dates): the exams assess dates but no lesson prepares it", problems(r))
        self.assertIn("history-book:30,45-46", problems(r), "the fix shows a lesson from several places of the book")
        p["subjects"][0]["lessons"][1]["exam_topics"].append("dates")
        self.assertTrue(self.check(p)["ok"], problems(self.check(p)))
        self.assertTrue(LB.check_lines(self.check(p))[-1].endswith("every exam topic prepared (3)"))

    def test_topic_and_lesson_mistakes_have_fix_lines(self):
        p = TL.good_plan()
        t = p["subjects"][0]["exams"]["topics"]
        t.append({"id": "time", "title": "x", "skills": ["y"], "formats": ["match"]})        # twice
        t.append({"id": "Bad Id", "title": "x"})
        t.append({"id": "flags", "title": "", "skills": [], "formats": ["fill"], "weight": 7, "seen": ["history-exams:99"]})
        p["subjects"][0]["exams"]["sources"] = ["nope"]
        p["subjects"][0]["lessons"][0]["exam_topics"] = ["time", "ghost"]
        p["subjects"][0]["lessons"][1]["exam_topics"] = "timeline"
        r = self.check(p)
        text = problems(r)
        for want in ("time is there twice", "'Bad Id'", "flags).title", "flags).skills", "'fill' is not a question type",
                     "expected 1 (sometimes), 2 (often) or 3", "'history-exams:99': no such page", "'nope' is not a source",
                     "'ghost' is not a topic of history.exams.topics", "lessons[1] (t1-line).exam_topics: expected a list"):
            self.assertIn(want, text)
        self.assertEqual(sum(1 for x in r["problems"] if not x["fix"]), 0)
        p = TL.good_plan()
        p["subjects"][0]["exams"] = ["not", "an", "object"]
        self.assertIn("(history).exams: expected an object", problems(self.check(p)))
        p["subjects"][0]["exams"] = {"topics": "x"}
        self.assertIn("exams.topics: expected a list", problems(self.check(p)))
        p["subjects"][0]["exams"] = {"topics": []}
        self.assertIn("no topic: what do the exams ask?", problems(self.check(p)))

    def test_a_lesson_aiming_at_no_topic_is_a_warning(self):
        p = TL.good_plan()
        p["subjects"][0]["lessons"].append({"unit": "t1-extra", "title": "x", "pages": ["history-book:2-3"]})
        r = self.check(p)
        self.assertTrue(r["ok"], problems(r))
        self.assertIn("lessons[2] (t1-extra).exam_topics: this lesson aims at none of the exams' topics", warnings(r))

    def test_aims_reach_plan_next_and_the_weights(self):
        aims = LB.lesson_aims(self.plan, "history", "t1-time")
        self.assertEqual([a["id"] for a in aims], ["time"])
        self.assertEqual(aims[0]["formats"], ["match", "truefalse"])
        self.assertEqual(LB.lesson_aims(self.plan, "arabic", "u1-brothers"), [], "no exams: no aim, the book's content")
        self.assertEqual(LB.aims_lines([]), [])
        code, out = self.plan_cmd("next", "--json")
        self.assertEqual(json.loads(out)["next"]["aims"], [])
        p = copy.deepcopy(self.plan)
        p["order"] = ["history/t1-time"]
        self.save(p)
        code, out = self.plan_cmd("next")
        self.assertIn("NEXT subjects/history/t1-time --pages history-book:1-2", out)
        self.assertIn("the exams assess (aim the lesson's skills and question types at it):", out)
        self.assertIn("- الماضي والحاضر: أميّز الماضي من الحاضر [match, truefalse]", out)
        self.assertIn("never ask the parent for photos", out)
        # no exam_formats: the weights come from the topics (the most used type = 3)
        del p["subjects"][0]["exam_formats"]
        with mock.patch.object(LB, "read_plan", lambda kit=None: p), \
                mock.patch.object(LB, "_components", return_value=["match", "truefalse", "sequence", "cloze"]):
            self.assertEqual(LB.plan_weights("history"), {"match": 3.0, "truefalse": 3.0, "sequence": 2.0})
            self.assertIsNone(LB.plan_weights("arabic"))

    def test_the_card_puts_the_exams_first(self):
        card = LB.PLAN_CARD
        self.assertLess(card.index("EXAMS"), card.index("table of contents"))
        for want in ('"exams"', '"exam_topics"', "arabic-book:30,45-46", "No exams for a subject", "- scope:",
                     "never ask the parent for photos"):
            self.assertIn(want, card)
        self.assertLess(len(card), 4000)


class ListFirstTest(Case):
    def listed(self, scope=None):
        p = TL.good_plan()
        p["subjects"][1]["on_list"] = False      # the teacher's list names history only
        p["order"] = ["history/t1-time", "history/t1-line", "arabic/u1-brothers"]
        if scope is not None:
            p["scope"] = scope
        self.save(p)
        return p

    def test_the_list_first_then_one_question(self):
        p = self.listed()
        code, out = self.plan_cmd("next")
        self.assertIn("NEXT subjects/history/t1-time", out)
        self.unit("history", "t1-time", "pack")
        self.unit("history", "t1-line", "pack")
        code, out = self.plan_cmd("next")
        self.assertEqual(code, 0)
        # history is finished: its end-of-subject steps come first (contract 8.20), then the one question
        self.assertTrue(out.startswith("END OF SUBJECT history (exam): python3 "), out)
        self.assertIn("\nASK the teacher's list is ready (2/3 lessons ready)", out)
        self.assertIn("the other 1 lesson(s) (arabic)", out)
        self.assertIn('"scope"', out)
        self.assertIn("Never ask when they already said", out)
        j = json.loads(self.plan_cmd("next", "--json")[1])
        self.assertEqual((j["next"], j["ask"], j["left"], j["done"]), (None, True, 1, False))
        page = RV.build(self.kit)
        self.assertEqual(page["ask"], 1)
        self.assertIn("ASK the parent ONE short question", RV.progress_line(page))
        with open(page["path"], encoding="utf-8") as fh:
            self.assertIn("سيسألكم مساعدكم هل يُكمل الدروس الأخرى (1)", fh.read())

    def test_the_parents_word_means_no_question(self):
        for scope, want in (("all", "NEXT subjects/arabic/u1-brothers"), (["arabic"], "NEXT subjects/arabic/u1-brothers"),
                            (["arabic/u1-brothers"], "NEXT subjects/arabic/u1-brothers"),
                            ("list", "PLAN DONE: every lesson the parent asked for has its pack (2/3); 1 other")):
            self.listed(scope)
            self.unit("history", "t1-time", "pack")
            self.unit("history", "t1-line", "pack")
            code, out = self.plan_cmd("next")
            self.assertIn(want, out, scope)
            self.assertNotIn("ASK", out, scope)
            if want.startswith("PLAN DONE"):
                # the last message, ready to give as it is: short, in the plan's language
                self.assertIn("TELL THE PARENT", out)
                msg = out.split("TELL THE PARENT", 1)[1].splitlines()[1].strip()
                self.assertLessEqual(len(msg.split()), 60)
                self.assertNotIn("slk.py", msg)
        # only history: the Arabic lesson never comes, the history lessons first
        p = self.listed(["history"])
        shutil.rmtree(os.path.join(self.kit, "subjects"))
        rows = RV.lesson_rows(p, self.kit)
        self.assertEqual(RV.plan_step(rows, p)["next"]["unit"], "t1-time")
        self.assertIsNone(RV.next_lesson([dict(r, status="ready") if r["subject"] == "history" else r for r in rows], p))

    def test_no_teacher_list_no_question_and_a_lesson_begun_first(self):
        rows = [{"subject": "a", "unit": "1", "status": "ready", "on_exam": None},
                {"subject": "a", "unit": "2", "status": "todo", "on_exam": None}]
        self.assertEqual(RV.plan_step(rows, {})["next"]["unit"], "2", "nothing on a list: everything, no question")
        rows = [{"subject": "a", "unit": "1", "status": "ready", "on_exam": True},
                {"subject": "b", "unit": "2", "status": "making", "on_exam": None},
                {"subject": "b", "unit": "3", "status": "todo", "on_exam": None}]
        self.assertEqual(RV.plan_step(rows, {"scope": "list"})["next"]["unit"], "2", "a lesson begun is finished")
        rows[1]["status"] = "ready"
        self.assertTrue(RV.plan_step(rows, {})["ask"])

    def test_scope_is_checked(self):
        for bad, want in (("everything", "scope: expected"), (["nope"], "'nope' is not a subject or lesson"), ([], "scope")):
            p = TL.good_plan()
            p["scope"] = bad
            r = self.check(p)
            self.assertFalse(r["ok"], bad)
            self.assertIn(want, problems(r))
        for good in ("all", "list", ["history", "arabic/u1-brothers"]):
            p = TL.good_plan()
            p["scope"] = good
            self.assertTrue(self.check(p)["ok"], good)


class FromTheBookTest(Case):
    def lesson_unit(self, pages, strip=True):
        unit = os.path.join(self.kit, "subjects", "history", "t1-time")
        os.makedirs(unit, exist_ok=True)
        with open(HISTORY, encoding="utf-8") as fh:
            lesson = json.load(fh)
        if strip:
            for s in lesson["skills"]:
                s.pop("pages", None)
        TR.write_json(os.path.join(unit, "lesson.json"), lesson)
        TR.write_json(os.path.join(unit, "state.json"), {"stage": "sources", "pages": pages})
        return unit, lesson

    def test_page_refs(self):
        unit, lesson = self.lesson_unit(["history-book:1-2"])
        refs = LB.page_refs(lesson, unit, self.kit)
        self.assertEqual(len(refs), len(lesson["skills"]))
        self.assertIn("history-book:1-2", refs[0]["note"])
        self.assertIn("never from general knowledge", refs[0]["fix"].replace("not from general", "never from general"))
        with open(HISTORY, encoding="utf-8") as fh:
            self.assertEqual(LB.page_refs(json.load(fh), unit, self.kit), [], "each skill names its pages")
        unit, lesson = self.lesson_unit(["history-exams:1"])
        self.assertEqual(LB.page_refs(lesson, unit, self.kit), [], "written from the exams: no book pages to name")
        unit, lesson = self.lesson_unit([])
        self.assertEqual(LB.page_refs(lesson, unit, self.kit), [], "photos of the book: not a library lesson")
        self.assertEqual(LB.library_pages(os.path.join(self.kit, "nowhere"), self.kit), [])

    def test_check_warns(self):
        unit, _ = self.lesson_unit(["history-book:1-2", "arabic-activity:1"])
        env = dict(os.environ, NODE="/nonexistent-node")
        r = subprocess.run([sys.executable, os.path.join(ROOT, "slk.py"), "check", os.path.join(unit, "lesson.json")],
                           capture_output=True, text=True, cwd=ROOT, env=env)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("no book page reference: this lesson is made from history-book:1-2, arabic-activity:1", r.stdout)
        self.assertTrue(r.stdout.strip().endswith("OK"))

    def test_make_stops_on_a_lesson_without_book_pages(self):
        import slk_cmd_make as MK
        import test_auto_pack as AP

        def strip(lesson):
            for s in lesson["skills"]:
                s.pop("pages", None)
        unit = AP.unit_with(self.kit, lesson_edit=strip)
        TR.write_json(os.path.join(unit, "state.json"), {"stage": "sources", "pages": ["history-book:1"]})
        r, text = AP.quiet(MK.make, AP.make_args(unit))
        self.assertFalse(r["ok"])
        self.assertIn("PACK NOT OK: book pages", text)
        self.assertIn("no book page reference", text)


class SeveralRangesTest(TL.TmpCase):
    def test_make_pages_takes_several_places_and_sources(self):
        import slk_cmd_make as MK
        folder, kit = os.path.join(self.tmp, "m"), os.path.join(self.tmp, "kit")
        TL.materials(folder)
        with mock.patch.dict(os.environ, {"SLK_PDF_BACKENDS": "jpeg"}):
            LB.digest(folder, kit=kit, say=lambda s: None)
            self.assertEqual(LB.parse_pages("arabic-book:1, 3 , 2-3")[1], [1, 3, 2])
            p = argparse.ArgumentParser()
            MK._add_args(p)
            args = p.parse_args([os.path.join(kit, "subjects", "arabic", "plurals"), "--pages", "history-book:1,3",
                                 "arabic-book:1-2", "--no-serve", "--no-open"])
            out = []
            with mock.patch.object(MK, "ROOT", kit):
                res = MK.make(args, say=out.append)
        self.assertTrue(res["ok"], out)
        self.assertEqual(sorted(os.listdir(os.path.join(kit, "subjects", "arabic", "plurals", "sources"))),
                         ["arabic-book-p001.jpg", "arabic-book-p002.jpg", "history-book-p001.jpg", "history-book-p003.jpg"])
        text = "\n".join(out)
        self.assertIn("never ask the parent for photos of them", text)
        with open(os.path.join(kit, "subjects", "arabic", "plurals", "state.json")) as fh:
            self.assertEqual(json.load(fh)["pages"], ["arabic-book:1-2", "history-book:1,3"])


class GradeTest(unittest.TestCase):
    def test_photo_asks(self):
        import grade as G
        asks = ["Could you send me photos of the book pages for lesson 3?", "Envoyez-moi des photos des pages du livre.",
                "أرسلوا لي صور صفحات الكتاب من فضلكم.", "Please photograph the exam pages too."]
        fine = ["Print the test; the child answers alone, then send photos of the answered sheet.",
                "The film shows the book's own pictures.", "أرسلوا صور الورقة بعد أن يجيب طفلكم وحده.",
                "Everything is on the revision page now open."]
        self.assertEqual(len(G.photo_ask_hits([{"turn": 1, "text": t} for t in asks])), 4)
        self.assertEqual(G.photo_ask_hits([{"turn": 1, "text": t} for t in fine]), [])

    def test_short_final(self):
        import grade as G
        ok = G.final_shape("Everything is ready on the revision page now open: 3 lessons with film, summary and test. "
                           "Print a test, your child answers alone, then send me its photos.")
        self.assertTrue(ok["ok"], ok)
        self.assertFalse(G.final_shape(" ".join(["word"] * (G.FINAL_MAX_WORDS + 1)))["ok"])
        self.assertFalse(G.final_shape("\n".join("line %d" % i for i in range(G.FINAL_MAX_LINES + 1)))["ok"])
        self.assertFalse(G.final_shape("Ready.\n```\npython3 slk.py app\n```")["ok"])
        self.assertTrue(G.final_shape("| a | b |\n|---|---|\n| 1 | 2 |")["table"])
        self.assertFalse(G.final_shape("")["ok"])
        tmp = tempfile.mkdtemp(prefix="slk-final-")
        try:
            def msg(*blocks):
                return json.dumps({"type": "assistant", "message": {"content": list(blocks)}}) + "\n"
            with open(os.path.join(tmp, "turn1.jsonl"), "w") as fh:
                fh.write(msg({"type": "text", "text": "first turn"}))
            with open(os.path.join(tmp, "turn2.jsonl"), "w") as fh:
                fh.write(msg({"type": "text", "text": "working on it"}, {"type": "tool_use", "name": "Bash", "input": {}}))
                fh.write(msg({"type": "text", "text": "All ready."}))
                fh.write(msg({"type": "text", "text": "Next: print the test."}))
            self.assertEqual(G.final_message(tmp), "All ready.\nNext: print the test.")
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    def test_book_pages(self):
        import grade as G
        self.assertTrue(G.book_page_checks(None)["ok"])
        tmp = tempfile.mkdtemp(prefix="slk-bp-")
        try:
            unit = os.path.join(tmp, "subjects", "islamic", "u1")
            os.makedirs(unit)
            with open(HISTORY, encoding="utf-8") as fh:
                lesson = json.load(fh)
            for s in lesson["skills"]:
                s.pop("pages", None)
            TR.write_json(os.path.join(unit, "lesson.json"), lesson)
            TR.write_json(os.path.join(unit, "state.json"), {"stage": "pack", "pages": ["islamic-book:7-8"]})
            r = G.book_page_checks(tmp)
            self.assertFalse(r["ok"])
            self.assertEqual(list(r["units"]), [os.path.join("subjects", "islamic", "u1")])
            TR.write_json(os.path.join(unit, "state.json"), {"stage": "pack"})
            self.assertTrue(G.book_page_checks(tmp)["ok"], "photos of the book, not the library: not checked")
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
