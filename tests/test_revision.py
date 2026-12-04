"""Study Loop Kit - the revision page (library/index.html, contract section 8.15) and the plan's flow: `plan check`
writes it, `plan page` opens it, `plan next` finishes a lesson being made first, `make` refreshes it after a lesson
of the plan and opens it in place of the unit's page, with a PLAN n/m … NEXT line; the router's folder path."""
from __future__ import annotations

import argparse
import datetime
import io
import json
import os
import re
import shutil
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
sys.path.insert(0, os.path.join(ROOT, "tests"))

import slk_library as LB  # noqa: E402
import slk_revision as RV  # noqa: E402
import test_library as TL  # noqa: E402


def write_json(path, v):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(v, fh, ensure_ascii=False)


class RevisionCase(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="slk-rev-")
        self.folder, self.kit = os.path.join(self.tmp, "m"), os.path.join(self.tmp, "kit")
        TL.materials(self.folder)
        with mock.patch.dict(os.environ, {"SLK_PDF_BACKENDS": "jpeg"}):
            LB.digest(self.folder, kit=self.kit, say=lambda s: None)
        self.plan = TL.good_plan()
        write_json(os.path.join(self.kit, "library", "plan.json"), self.plan)

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def unit(self, sub, unit, stage, files=None, app=None):
        d = os.path.join(self.kit, "subjects", sub, unit)
        st = {"stage": stage}
        if files:
            st["files"] = files
        if app:
            st["app"] = app
        write_json(os.path.join(d, "state.json"), st)
        if stage == "pack":
            with open(os.path.join(d, "index.html"), "w") as fh:
                fh.write("<!doctype html>")
        return d


class PageTest(RevisionCase):
    def test_the_page_lists_subjects_lessons_status_and_links(self):
        self.unit("history", "t1-time", "pack", {"film": "film.html", "summary": "summary.pdf", "check": "check.pdf",
                                                  "check_key": "check-key.pdf"}, app="http://127.0.0.1:8765/app/")
        self.unit("arabic", "u1-brothers", "sources")
        r = RV.build(self.kit, just=("history", "t1-time"), today=datetime.date(2026, 12, 4))
        self.assertTrue(r["ok"])
        self.assertEqual(r["path"], os.path.join(self.kit, "library", "index.html"))
        self.assertEqual((r["ready"], r["total"]), (1, 3))
        self.assertEqual(r["next"]["path"], "subjects/arabic/u1-brothers", "the lesson being made comes first")
        with open(r["path"], encoding="utf-8") as fh:
            page = fh.read()
        self.assertIn('<html lang="ar" dir="rtl">', page)
        for want in ("التاريخ", "اللغة العربية", "الزمن", "الخط الزمني", "الأخوان", "1 من 3 دروس جاهزة",
                     'الاختبار يوم <bdi dir="ltr">2026-12-14</bdi> · بعد 10 أيام', "ما طلبه المعلّم", "«مكتوبة»", 'class="req"',
                     "قيد الإعداد", "لم يبدأ بعد", "جاهز", "جديد", "تابع المراجعة",
                     'href="../subjects/history/t1-time/film.html"', 'href="../subjects/history/t1-time/summary.pdf"',
                     'href="../subjects/history/t1-time/check.pdf"', 'href="../subjects/history/t1-time/check-key.pdf"',
                     'href="../subjects/history/t1-time/index.html"', 'href="http://127.0.0.1:8765/app/"'):
            self.assertIn(want, page, want)
        # the subjects in the plan's order; inside a subject, the plan's order
        body = page[page.index('<section class="subject">'):]
        self.assertLess(body.index("التاريخ"), body.index("اللغة العربية"))
        self.assertLess(body.index("الزمن"), body.index("الخط الزمني"))
        # the work order (the next lesson and the two after it), the teacher's notes isolated, the bullet on the
        # page's side
        self.assertIn("الدرس التالي: «الأخوان»", page)
        self.assertIn("ثمّ: «الخط الزمني»", page)
        self.assertIn('<li><bdi dir="rtl">«مكتوبة»</bdi></li>', page)
        # a note in English that starts with the teacher's Arabic word stays left to right (a bare <bdi> would take
        # the first letter's direction and turn it around)
        self.assertEqual(RV.text_dir("«مكتوبة» (written): the lesson is a written question in the exam"), "ltr")
        self.assertEqual(RV.text_dir("سورة التكاثر سؤال كتابي (written)"), "rtl")
        # the quoted Arabic word of an English note is isolated, so its » is not drawn mirrored
        self.assertEqual(RV.note_html("«مكتوبة» (written): a written question"),
                         '<bdi dir="ltr"><bdi dir="rtl">«مكتوبة»</bdi> (written): a written question</bdi>')
        self.assertEqual(RV.note_html("«مكتوبة»: سؤال <كتابي>"), '<bdi dir="rtl">«مكتوبة»: سؤال &lt;كتابي&gt;</bdi>')
        # links only for a ready lesson; nothing from outside the kit; no script; the brand mark
        self.assertNotIn("../subjects/arabic/u1-brothers/", page)
        self.assertNotIn("<script", page)
        import slk_registry as R
        if R.brand():
            self.assertIn('<footer class="brand">', page)
            self.assertIn(R.brand(), page)
        self.assertNotIn(self.folder, page, "the parent's folder is never shown")

    def test_languages_escape_and_done(self):
        p = dict(self.plan, lang="fr")
        p["subjects"][0]["lessons"][0]["title"] = "<script>alert(1)</script>"
        p["teacher"] = {"notes": ["<b>x</b>"]}
        write_json(os.path.join(self.kit, "library", "plan.json"), p)
        for sub, unit in (("history", "t1-time"), ("history", "t1-line"), ("arabic", "u1-brothers")):
            self.unit(sub, unit, "pack", {"film": "film.html", "summary": "summary.html", "check": "check.html",
                                          "check_key": "check.html?part=key", "evil": "../../x.html"})
        r = RV.build(self.kit, today=datetime.date(2026, 12, 20))
        self.assertIsNone(r["next"])
        self.assertEqual(RV.progress_line(r), "PLAN DONE 3/3 ready: every lesson of the plan has its pack")
        with open(r["path"], encoding="utf-8") as fh:
            page = fh.read()
        self.assertIn('<html lang="fr" dir="ltr">', page)
        self.assertNotIn("<script>alert", page)
        self.assertIn("&lt;script&gt;", page)
        self.assertNotIn("<b>x</b>", page)
        self.assertIn("Toutes les leçons de la révision sont prêtes.", page)
        self.assertIn('Examen le <bdi dir="ltr">2026-12-14</bdi> · passé', page)
        self.assertIn('check.html?part=key', page)
        self.assertNotIn("../../x.html", page)
        self.assertNotIn("continue la révision", page, "nothing left to continue")

    def test_unknown_exam_fold_date_hint_and_a_malformed_plan(self):
        p = TL.good_plan()
        del p["exam_date"]
        p["subjects"][1]["on_list"] = False  # the teacher's list does not name Arabic
        p["subjects"][0]["lessons"] += [{"unit": "t%d-x" % k, "title": "درس %d" % k, "pages": ["history-book:%d" % k]}
                                        for k in (1, 2, 3)]
        write_json(os.path.join(self.kit, "library", "plan.json"), p)
        r = RV.build(self.kit, today=datetime.date(2026, 12, 4))
        with open(r["path"], encoding="utf-8") as fh:
            page = fh.read()
        self.assertNotIn("ليس في الاختبار", page, "a subject the list does not name is not 'not on the exam'")
        self.assertIn("تاريخ الاختبار غير معروف", page)
        self.assertIn("<details><summary>دروس أخرى لم تبدأ بعد: 4</summary>", page, "to-do lessons fold per subject")
        rows = RV.lesson_rows(p, self.kit)
        self.assertEqual([x["on_exam"] for x in rows if x["subject"] == "arabic"], [None])
        # the exam's lessons before the lessons whose place on the exam is not known
        self.assertEqual(RV.next_lesson(rows)["subject"], "history")
        for sub in ("history",):
            for l in p["subjects"][0]["lessons"]:
                self.unit(sub, l["unit"], "pack")
        self.assertEqual(RV.next_lesson(RV.lesson_rows(p, self.kit))["path"], "subjects/arabic/u1-brothers")
        # a plan being written (wrong types everywhere) never breaks the page
        for bad in ({"lang": [], "subjects": 3}, {"lang": "ar", "teacher": {"notes": 5}, "subjects": [
                {"id": "history", "lessons": 1}, {"id": "arabic", "lessons": [{"unit": "u", "pages": 12,
                                                                              "requirements": 3, "title": []}]}]}):
            write_json(os.path.join(self.kit, "library", "plan.json"), bad)
            self.assertTrue(RV.build(self.kit)["ok"], bad)

    def test_no_plan_no_page(self):
        os.unlink(os.path.join(self.kit, "library", "plan.json"))
        r = RV.build(self.kit)
        self.assertFalse(r["ok"])
        self.assertFalse(os.path.exists(RV.page_path(self.kit)))

    def test_next_lesson_order(self):
        rows = [{"status": "todo", "on_exam": False, "n": 1}, {"status": "todo", "on_exam": True, "n": 2},
                {"status": "making", "on_exam": False, "n": 3}, {"status": "ready", "on_exam": True, "n": 4}]
        self.assertEqual(RV.next_lesson(rows)["n"], 3)
        rows[2]["status"] = "ready"
        self.assertEqual(RV.next_lesson(rows)["n"], 2)
        rows[1]["status"] = "ready"
        self.assertEqual(RV.next_lesson(rows)["n"], 1)
        rows[0]["status"] = "ready"
        self.assertIsNone(RV.next_lesson(rows))


class PlanCommandTest(RevisionCase):
    def plan_cmd(self, *argv):
        import slk_cmd_plan as PC
        p = argparse.ArgumentParser()
        PC._add_args(p)
        buf = io.StringIO()
        man, plan = LB.read_manifest(self.kit), LB.read_plan(self.kit)
        opened = []
        import slk_cmd_make as MK
        with mock.patch.object(PC, "ROOT", self.kit), mock.patch.object(LB, "read_manifest", lambda kit=None: man), \
                mock.patch.object(LB, "read_plan", lambda kit=None: plan if kit in (None, self.kit) else None), \
                mock.patch.object(MK, "open_in_browser", lambda p: opened.append(p) or True), redirect_stdout(buf):
            code = PC.run(p.parse_args(list(argv)))
        return code, buf.getvalue(), opened

    def test_check_writes_the_page_and_page_opens_it(self):
        code, out, _ = self.plan_cmd("check")
        self.assertEqual(code, 0, out)
        self.assertTrue(out.strip().endswith("PLAN OK 2 subjects, 3 lessons (3 on the exam), every exam topic prepared (2)"), out)
        self.assertIn("the revision page", out)
        self.assertTrue(os.path.isfile(RV.page_path(self.kit)))
        code, out, opened = self.plan_cmd("page")
        self.assertEqual(code, 0)
        self.assertEqual(opened, [RV.page_path(self.kit)])
        self.assertIn("PAGE OK", out)
        code, out, opened = self.plan_cmd("page", "--no-open")
        self.assertEqual(opened, [])

    def test_next_finishes_the_lesson_being_made(self):
        code, out, _ = self.plan_cmd("next")
        self.assertIn("NEXT subjects/arabic/u1-brothers", out)
        self.assertIn("(0/3 ready)", out)
        self.unit("history", "t1-line", "sources")
        code, out, _ = self.plan_cmd("next")
        self.assertIn("NEXT subjects/history/t1-line", out)
        self.assertIn("being made", out)
        code, out, _ = self.plan_cmd("status", "--json")
        rows = json.loads(out)
        self.assertEqual([r["status"] for r in rows], ["todo", "todo", "making"])


class MakeTest(RevisionCase):
    def test_make_refreshes_and_opens_the_revision_page(self):
        sys.path.insert(0, os.path.join(ROOT, "tests"))
        import slk_cmd_make as MK
        import test_auto_pack as AP
        p = TL.good_plan()
        p["subjects"][0]["lessons"].append({"unit": "t1-d1", "title": "الحدث", "pages": ["history-book:1"]})
        write_json(os.path.join(self.kit, "library", "plan.json"), p)
        unit = AP.unit_with(self.kit)  # kit/subjects/history/t1-d1 with a lesson, a picture and a script
        opened = []
        with mock.patch.object(MK, "open_in_browser", lambda q: opened.append(q) or True):
            r, text = AP.quiet(MK.make, AP.make_args(unit, no_open=False))
        self.assertTrue(r["ok"], text)
        page = os.path.join(self.kit, "library", "index.html")
        self.assertEqual(opened, [page], "the revision page opens, not the unit's page")
        self.assertEqual(r["revision"], page)
        self.assertIn("READY revision page:", text)
        self.assertRegex(text, r"PLAN 1/4 ready; NEXT subjects/arabic/u1-brothers «الأخوان»")
        self.assertTrue(text.strip().endswith("index.html"), "PACK OK stays the last line")
        self.assertIn("PACK OK", text.strip().splitlines()[-1])
        with open(page, encoding="utf-8") as fh:
            html = fh.read()
        self.assertIn('class="lesson ready new"', html)
        self.assertIn("../subjects/history/t1-d1/film.html", html)

    def test_a_unit_outside_the_plan_opens_its_own_page(self):
        import slk_cmd_make as MK
        import test_auto_pack as AP
        unit = AP.unit_with(self.kit)
        opened = []
        with mock.patch.object(MK, "open_in_browser", lambda q: opened.append(q) or True):
            r, text = AP.quiet(MK.make, AP.make_args(unit, no_open=False))
        self.assertTrue(r["ok"], text)
        self.assertEqual(opened, [os.path.join(unit, "index.html")])
        self.assertNotIn("PLAN ", text)


class IngestWrapTest(unittest.TestCase):
    def test_the_older_ingest_uses_the_kits_pdf_reader(self):
        from pathlib import Path
        import ingest_sources as IS
        tmp = tempfile.mkdtemp(prefix="slk-ingest-")
        try:
            pdf = os.path.join(tmp, "book.pdf")
            TL.write(pdf, TL.scanned_pdf())
            with mock.patch.dict(os.environ, {"SLK_PDF_BACKENDS": "jpeg"}):
                pages, backend = IS.rasterize_pdf(Path(pdf), Path(tmp) / "pages", force=True)
            self.assertEqual(backend, "slk-pdf")
            self.assertEqual([p.name for p in pages], ["p001.jpg", "p002.jpg", "p003.jpg"])
            with open(pages[0], "rb") as fh:
                self.assertEqual(fh.read(), TL.JPEG, "a scanned page is its own JPEG")
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


class RouterFolderTest(unittest.TestCase):
    def read(self, *parts):
        with open(os.path.join(ROOT, *parts), encoding="utf-8") as fh:
            return fh.read()

    def test_the_router_sends_a_folder_to_the_library_path(self):
        text = self.read("skills", "study-loop", "SKILL.md")
        table = text[text.index("## FIRST MATCH"):text.index("## B.")]
        rows = [r for r in table.split("\n") if r.startswith("| ") and "---" not in r][1:]
        folder = [i for i, r in enumerate(rows) if "folder of" in r and "[references/folder.md](references/folder.md)" in r]
        self.assertEqual(len(folder), 1, rows)
        book = [i for i, r in enumerate(rows) if "B from 1" in r][0]
        answered = [i for i, r in enumerate(rows) if r.rstrip().endswith("| D |")][0]
        self.assertLess(folder[0], answered, "a folder of exams is not the child's answered test")
        self.assertLess(folder[0], book)
        self.assertIn("plan.json", rows[folder[0]])
        desc = text[:text.index("\n---\n", 4)]
        for words in ("folder of books", "continue the revision"):
            self.assertIn(words, desc)
        self.assertLessEqual(len(text.encode("utf-8")), 5600)

    def test_the_folder_reference_names_real_commands_and_the_loop(self):
        text = self.read("skills", "study-loop", "references", "folder.md")
        import slk
        sub = [a for a in slk.build_parser()._actions if isinstance(a, argparse._SubParsersAction)][0]
        for cmd in re.findall(r"slk\.py (\w+(?:-\w+)*)", text):
            self.assertIn(cmd, sub.choices, cmd)
        for want in ("slk.py digest", "--look", "card plan", "plan.json", "plan check", "PLAN OK", "plan next",
                     "slk.py make", "PACK OK", "LOOK", "ONE line", "by yourself", "Never ask", "PLAN DONE",
                     "library/index.html", "exam_formats", "requirements", "continue", "B from 2", "timeout 600000"):
            self.assertIn(want, text, want)
        for link in re.findall(r"\]\(([^)#]+)\)", text):
            self.assertTrue(os.path.exists(os.path.join(ROOT, "skills", "study-loop", "references", link)), link)

    def test_source_curator_never_competes(self):
        sys.path.insert(0, os.path.join(ROOT, "tests"))
        import test_flow
        fm = test_flow.frontmatter(self.read("skills", "source-curator", "SKILL.md"))
        self.assertRegex(fm["description"], r"Used only when")
        self.assertIn("slk.py digest", fm["description"])
        body = self.read("skills", "source-curator", "SKILL.md")
        self.assertIn("references/folder.md", body)


if __name__ == "__main__":
    unittest.main()
