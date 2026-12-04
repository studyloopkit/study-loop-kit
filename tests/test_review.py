"""The review film (tools/slk_review.py, slk.py review; contract section 8.20): a subject's ready lesson films
assembled into parts, the mock exam asked as on paper, the pause card, the key «go back to part N», the recap; the
lessons' clips reused for the same text; the chapters; film-check on it; the end-of-subject steps (plan next, make)
and the revision page's link. A scratch kit folder (subjects/ and library/) per test; no real names."""
import json
import os
import shutil
import struct
import subprocess
import sys
import tempfile
import unittest
import wave
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import slk_film as F  # noqa: E402
import slk_papers as P  # noqa: E402
import slk_review as R  # noqa: E402
import slk_revision as RV  # noqa: E402
import slk_voice as V  # noqa: E402


def png(path, w=40, h=30):
    raw = b"".join(b"\x00" + bytes([200, 120, 60]) * w for _ in range(h))

    def chunk(t, c):
        return struct.pack(">I", len(c)) + t + c + struct.pack(">I", zlib.crc32(t + c) & 0xffffffff)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as fh:
        fh.write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) +
                 chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


def wav(path, seconds=1.2):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(24000)
        w.writeframes(b"\x00\x00" * int(24000 * seconds))


def lesson(unit, title):
    """Two skills: each a rule and a trick callout, a choice and a true/false; S2 also a cloze."""
    items = []
    for s in ("S1", "S2"):
        n = s[1]
        items += [{"id": "r" + n, "skill": s, "type": "callout", "kind": "remember", "text": "قاعِدَةُ %s في %s." % (s, title)},
                  {"id": "k" + n, "skill": s, "type": "callout", "kind": "trick", "text": "حيلَةُ %s السَّهْلَة." % s},
                  {"id": "q" + n, "skill": s, "type": "choice", "question": "سُؤالٌ عَنْ %s؟" % s,
                   "options": ["نَعَم", "لا", "رُبَّما"], "answer": "نَعَم"},
                  {"id": "t" + n, "skill": s, "type": "truefalse", "true": ["جُمْلَةٌ صَحيحَةٌ %s" % n],
                   "false": ["جُمْلَةٌ خاطِئَةٌ %s" % n]}]
    items.append({"id": "c2", "skill": "S2", "type": "cloze", "text": "الكَلِمَةُ {المَفْقودَة} هُنا."})
    return {"slk": 1, "kind": "lesson", "id": "xx/3ap/science/%s" % unit, "version": "1.0.0", "title": title,
            "lang": "ar", "dir": "rtl", "digits": "western", "subject": "science",
            "skills": [{"id": "S1", "name": "مَهارَةٌ أولى", "pages": "12"}, {"id": "S2", "name": "مَهارَةٌ ثانِيَة", "pages": "13"}],
            "items": items}


TEACH = "هذِهِ صورَةٌ مِنْ كِتابي. قاعِدَةُ المَهارَةِ تُقالُ بِكَلِماتِ الكِتاب. وَالحيلَةُ السَّهْلَةُ تُساعِدُني عَلى التَّذَكُّر."
SAY = "أَنْتَبِهُ إِلى القاعِدَةِ الَّتي تَعَلَّمْناها قَبْلَ قَليلٍ في الكِتاب."


def film(title):
    """A lesson film as make writes it: title, explain S1 (picture, rule, trick), 2 practice, explain S2, 3 practice,
    a question on a skill never taught (dropped), recap."""
    beats = [({"id": "b1", "items": []}, "اَلْيَوْمَ نَتَعَلَّمُ %s." % title),
             ({"id": "e1", "items": ["r1", "k1"], "media": {"image": "sources/p12.png", "crop": [10, 10, 50, 50],
                                                         "alt": "صورَة", "size": [40, 30]}, "effect": "part_banner"}, TEACH),
             ({"id": "p1", "items": ["q1"]}, SAY), ({"id": "p2", "items": ["t1"]}, SAY),
             ({"id": "e2", "items": ["r2", "k2"]}, "قاعِدَةُ المَهارَةِ الثّانِيَة. وَحيلَتُها السَّهْلَة."),
             ({"id": "p3", "items": ["q2"]}, SAY), ({"id": "p4", "items": ["c2"]}, SAY), ({"id": "p5", "items": ["t2"]}, SAY),
             ({"id": "b9", "items": [], "effect": "stamp", "params": {"text": "مُمْتاز!"}}, "أَتَذَكَّرُ ما تَعَلَّمْتُه.")]
    out = {"slk": 1, "kind": "film", "outline": {"slk": 1, "kind": "outline", "lesson": "x", "beats": []},
           "narration": {"slk": 1, "kind": "narration", "beats": []}}
    for b, text in beats:
        out["outline"]["beats"].append(dict(b, intent=text[:40]))
        out["narration"]["beats"].append({"id": b["id"], "text": text})
    return out


class Kit(unittest.TestCase):
    def setUp(self):
        self.kit = tempfile.mkdtemp(prefix="slk-review-")
        os.makedirs(os.path.join(self.kit, "library"))

    def tearDown(self):
        shutil.rmtree(self.kit, ignore_errors=True)

    def unit(self, unit, title, stage="pack", with_film=True):
        d = os.path.join(self.kit, "subjects", "science", unit)
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, "lesson.json"), "w", encoding="utf-8") as fh:
            json.dump(lesson(unit, title), fh, ensure_ascii=False)
        with open(os.path.join(d, "state.json"), "w", encoding="utf-8") as fh:
            json.dump({"slk": 1, "kind": "unit", "stage": stage}, fh)
        if with_film:
            with open(os.path.join(d, "film.json"), "w", encoding="utf-8") as fh:
                json.dump(film(title), fh, ensure_ascii=False)
        png(os.path.join(d, "sources", "p12.png"))
        return d

    def plan(self, lessons):
        with open(os.path.join(self.kit, "library", "plan.json"), "w", encoding="utf-8") as fh:
            json.dump({"slk": 1, "kind": "plan", "lang": "ar", "subjects": [{"id": "science", "lessons": lessons}]},
                      fh, ensure_ascii=False)

    def two(self):
        self.unit("u1", "الدَّرْسُ الأَوَّل")
        self.unit("u2", "الدَّرْسُ الثّاني")
        self.plan([{"unit": "u2", "title": "ب", "on_exam": None}, {"unit": "u1", "title": "أ", "on_exam": True}])


class Parts(Kit):
    def test_part_keeps_the_teaching_and_two_questions_on_taught_skills(self):
        L = lesson("u1", "د")
        explain, practice = R.part_beats(film("د"), L)
        self.assertEqual([b["id"] for b in explain], ["e1", "e2"], "the title and the recap are dropped")
        self.assertEqual(len(practice), 2)
        self.assertEqual([b["id"] for b in practice], ["p1", "p3"], "one per skill first, the question flow first")
        # a question whose skill no kept beat taught before it is never kept (teach, then ask)
        f = film("د")
        f["outline"]["beats"].insert(1, {"id": "z", "intent": "z", "items": ["q2"]})
        f["narration"]["beats"].insert(1, {"id": "z", "text": SAY})
        _, practice = R.part_beats(f, L)
        self.assertNotIn("z", [b["id"] for b in practice])
        self.assertEqual(R.key_rule(L, explain), "قاعِدَةُ S1 في د.")

    def test_chapters_shorter_than_ten_seconds_are_merged(self):
        beats = [{"id": i} for i in ("open", "a", "ap", "b", "x1", "pause", "k1", "recap")]
        chs = [{"beat": "open", "title": "intro", "major": True}, {"beat": "a", "title": "1", "major": True},
               {"beat": "ap", "title": "1p", "major": False}, {"beat": "b", "title": "2", "major": True},
               {"beat": "x1", "title": "exam", "major": True}, {"beat": "pause", "title": "pause", "major": False},
               {"beat": "k1", "title": "key", "major": True}, {"beat": "recap", "title": "recap", "major": True}]
        got = R.chapter_times(chs, beats, [5, 30, 6, 40, 30, 5, 30, 12])
        self.assertEqual([c["title"] for c in got], ["1", "2", "exam", "key", "recap"])
        self.assertEqual(got[0]["at"], 0.0, "a short opening: the next chapter starts at 0:00")
        self.assertEqual(R.chapters_text(got).splitlines()[1], "0:41 2")
        self.assertEqual(R.stamp(3725), "1:02:05")
        self.assertEqual(R._cut("سَطْحُ ارْتِكازِ الحَيَوانِ عَلى الأَرْضِ", 32), "سَطْحُ ارْتِكازِ الحَيَوانِ")


class Build(Kit):
    def test_the_review_film(self):
        self.two()
        # a clip the first lesson's film recorded: the review says the same line, so it reuses it
        u1 = os.path.join(self.kit, "subjects", "science", "u1")
        key = V.clip_key(V.spoken(TEACH, "ar"), V.DEFAULT_VOICE, "ar")
        wav(os.path.join(u1, "assets", "audio", key + ".wav"))
        lines = []
        r = R.build("science", self.kit, voice=False, frames=False, say=lines.append)
        self.assertTrue(r["ok"], (r["note"], r["check"] and r["check"]["findings"], lines))
        d = os.path.join(self.kit, "subjects", "science", "review")
        for n in ("film.html", "film.json", "review-lesson.json", "review-script.json", "youtube-chapters.txt"):
            self.assertTrue(os.path.isfile(os.path.join(d, n)), n)
        self.assertTrue(os.path.isfile(os.path.join(self.kit, "subjects", "science", "exam.html")), "the mock exam made")
        with open(os.path.join(d, "review-script.json"), encoding="utf-8") as fh:
            script = json.load(fh)
        ids = [b["id"] for b in script["beats"]]
        # the exam's lessons first: u1 (on the teacher's list) is part 1
        self.assertEqual(ids[0], "open")
        self.assertEqual(ids[1:9], ["p1-e1", "p1-p1", "p1-e2", "p1-p3", "p2-e1", "p2-p1", "p2-e2", "p2-p3"])
        by = {b["id"]: b for b in script["beats"]}
        self.assertEqual(by["open"]["effect"], "parts_map")
        self.assertEqual(by["open"]["params"]["labels"], ["الدَّرْسُ الأَوَّل", "الدَّرْسُ الثّاني"])
        self.assertEqual(by["p1-e1"]["effect"], "part_banner")
        self.assertTrue(by["p1-e1"]["params"]["text"].startswith("1 · "))
        self.assertEqual(by["p1-e1"]["media"]["image"], "sources/u1-p12.png")
        self.assertTrue(os.path.isfile(os.path.join(d, "sources", "u1-p12.png")))
        self.assertEqual(by["p1-e1"]["text"], TEACH, "the lesson's narration word for word")
        xs = [b for b in script["beats"] if b["id"].startswith("x")]
        ks = [b for b in script["beats"] if b["id"].startswith("k")]
        self.assertGreaterEqual(len(xs), 2)
        self.assertEqual(len(xs), len(ks))
        self.assertTrue(all(b["quiz"] == "ask" for b in xs) and all(b["quiz"] is False for b in ks))
        self.assertEqual(ids[ids.index(xs[-1]["id"]) + 1], "pause")
        self.assertEqual(by["pause"]["effect"], "pause_card")
        for x, k in zip(xs, ks):
            self.assertEqual(x["items"], k["items"])
            part = int(x["items"][0][1])
            self.assertIn("الجُزْءِ %d" % part, k["params"]["text"], "go back to the exercise's part")
            self.assertIn("الجُزْءِ %d" % part, k["text"])
        self.assertEqual(ids[-1], "recap")
        self.assertEqual(by["recap"]["effect"], "stamp")
        self.assertIn("قاعِدَةُ S1 في الدَّرْسُ الأَوَّل", by["recap"]["text"], "the recap says each part's rule")
        with open(os.path.join(d, "review-lesson.json"), encoding="utf-8") as fh:
            L = json.load(fh)
        self.assertEqual([s["id"] for s in L["skills"]], ["P1", "P2"])
        self.assertEqual(L["skills"][0]["pages"], "12-13")
        self.assertTrue(all(it["id"].startswith(("p1-", "p2-")) for it in L["items"]))
        self.assertEqual(L["id"], "xx/3ap/science/review")
        # the clip reused, linked into the review's own audio folder and played by the page
        self.assertTrue(os.path.isfile(os.path.join(d, "assets", "audio", key + ".wav")))
        with open(os.path.join(d, "film.json"), encoding="utf-8") as fh:
            fj = json.load(fh)
        self.assertEqual(fj["review"]["parts"][0]["unit"], "u1")
        self.assertEqual(fj["chapters"][0]["beat"], "open")
        with open(os.path.join(d, "film.html"), encoding="utf-8") as fh:
            html = fh.read()
        self.assertIn("assets/audio/%s.wav" % key, html)
        self.assertIn('"chapters"', html)
        with open(os.path.join(d, "youtube-chapters.txt"), encoding="utf-8") as fh:
            chapters = fh.read().splitlines()
        self.assertTrue(chapters[0].startswith("0:00 "))
        self.assertTrue(any("1. الدَّرْسُ الأَوَّل" in c for c in chapters))
        # film-check passes: the exam and the key say the tasks, the parts teach
        self.assertTrue(r["check"]["ok"], r["check"]["findings"])
        self.assertFalse([f for f in r["check"]["findings"] if f["rule"] in ("instructions", "ask_first")])
        # the revision page links it under the subject's name
        self.assertEqual(P.subject_files("science", self.kit)["review"], "../subjects/science/review/film.html")
        page = RV.build(self.kit)
        with open(page["path"], encoding="utf-8") as fh:
            self.assertIn("فيلم المراجعة", fh.read())

    def test_a_run_again_keeps_only_its_pictures_and_lessons_not_ready_are_left_out(self):
        self.two()
        self.unit("u3", "دَرْسٌ قَيْدَ الإِعْداد", stage="sources")
        R.build("science", self.kit, voice=False, frames=False, say=lambda s: None)
        stray = os.path.join(self.kit, "subjects", "science", "review", "sources", "old.png")
        png(stray)
        notes = []
        r = R.build("science", self.kit, voice=False, frames=False, say=notes.append)
        self.assertTrue(r["ok"])
        self.assertFalse(os.path.exists(stray), "an earlier run's picture is removed")
        self.assertTrue(any("u3 is not ready" in n for n in notes), notes)

    def test_nothing_ready_and_a_film_that_never_teaches(self):
        r = R.build("science", self.kit, voice=False, frames=False, say=lambda s: None)
        self.assertFalse(r["ok"])
        self.assertIn("no lesson of science is ready", r["note"])
        d = self.unit("u1", "د")
        f = film("د")
        f["outline"]["beats"] = [b for b in f["outline"]["beats"] if not b["id"].startswith("e")]
        with open(os.path.join(d, "film.json"), "w", encoding="utf-8") as fh:
            json.dump(f, fh, ensure_ascii=False)
        notes = []
        r = R.build("science", self.kit, voice=False, frames=False, say=notes.append)
        self.assertFalse(r["ok"])
        self.assertTrue(any("teaches nothing before it asks" in n for n in notes), notes)


class EndOfSubject(Kit):
    def test_due_when_the_planned_lessons_are_ready(self):
        self.unit("u1", "أ")
        self.unit("u2", "ب", stage="sources")
        self.plan([{"unit": "u1", "title": "أ", "on_exam": True}, {"unit": "u2", "title": "ب", "on_exam": True}])
        self.assertEqual(R.due(self.kit), [], "a lesson still being made")
        self.unit("u2", "ب")
        got = R.due(self.kit)
        self.assertEqual([s[0] for s in got[0]["steps"]], ["exam", "summary", "review"])
        lines = R.due_lines(self.kit)
        self.assertEqual(lines[0], "END OF SUBJECT science (exam): python3 %s exam science --pdf" % os.path.join(self.kit, "slk.py"))
        # made: nothing due; a lesson made again later: due again
        base = os.path.join(self.kit, "subjects", "science")
        for n in ("exam.html", "subject-summary.html", os.path.join("review", "film.html")):
            os.makedirs(os.path.dirname(os.path.join(base, n)), exist_ok=True)
            open(os.path.join(base, n), "w").close()
        self.assertEqual(R.due(self.kit), [])
        old = os.path.getmtime(os.path.join(base, "exam.html")) - 100
        for n in ("exam.html", "subject-summary.html", os.path.join("review", "film.html")):
            os.utime(os.path.join(base, n), (old, old))
        self.assertEqual([s[0] for s in R.due(self.kit)[0]["steps"]], ["exam", "summary", "review"])
        # a lesson off the teacher's list does not hold the subject back
        self.plan([{"unit": "u1", "title": "أ", "on_exam": True}, {"unit": "u3", "title": "ج", "on_exam": None}])
        self.assertTrue(R.due(self.kit))

    def test_make_plan_next_and_the_card_name_the_steps(self):
        def read(*p):
            with open(os.path.join(ROOT, *p), encoding="utf-8") as fh:
                return fh.read()
        self.assertIn("RVW.due_lines(", read("tools", "slk_cmd_make.py"))
        self.assertIn("end_of_subject", read("tools", "slk_cmd_plan.py"))
        self.assertIn("END OF SUBJECT", read("skills", "study-loop", "references", "folder.md"))
        self.assertIn("review <s>", read("skills", "study-loop", "references", "papers.md"))


class Command(unittest.TestCase):
    def test_bad_subject_and_help(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "slk.py"), "review", "../etc"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 2)
        r = subprocess.run([sys.executable, os.path.join(ROOT, "slk.py"), "review", "--help"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0)
        self.assertIn("--intro", r.stdout)

    def test_beat_quiz_twin(self):
        lesson_ = F.load_lesson(os.path.join(ROOT, "packs", "dz", "3ap", "history", "t1-d1", "lesson.json"))["lesson"]
        plans = F.quiz_plan([{"id": "x", "items": ["a1"], "quiz": "ask"}, {"id": "k", "items": ["a3"], "quiz": False}], lesson_)
        self.assertEqual((plans[0]["type"], plans[0]["reveal"], plans[0]["mode"]), ("classify", 0, "ask"))
        self.assertIsNone(plans[1])
        self.assertEqual(F.quiz_seconds(plans[0]), 5.0)


if __name__ == "__main__":
    unittest.main()
