"""Teach, then ask (contract section 8.19; the owner's decisions teach-then-ask, gender, trick-trap, picture-hygiene,
religious-rules, auto-pick, look-per-subject): film-check's teaching rules, the child's gender at make time (ar and
fr), the rule table and the look per subject, the religious rules, the marked pages and the cut-text report, the
recitation hook and the plan's "marks". Scratch kits in temporary folders; no real names; no browser."""
import json
import os
import shutil
import struct
import sys
import tempfile
import unittest
import wave
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import slk_cmd_film as CF  # noqa: E402
import slk_cmd_film_check as FC  # noqa: E402
import slk_film as F  # noqa: E402
import slk_filmauto as A  # noqa: E402
import slk_library as LB  # noqa: E402


def png(w, h):
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
    raw = b"".join(b"\x00" + bytes([200, 180, 150]) * w for _ in range(h))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


PULSE = {"slk": 1, "kind": "lesson", "id": "xx/3ap/science/pulse", "version": "1.0.0", "title": "النَّبْضُ", "lang": "ar",
         "dir": "rtl", "subject": "science", "license": "CC-BY-SA-4.0", "authors": ["tests"],
         "skills": [{"id": "S1", "name": "أَعْرِفُ النَّبْضَ", "pages": "18"}, {"id": "S2", "name": "أَحْسُبُ الدَّقّاتِ", "pages": "19"}],
         "items": [
             {"id": "k1", "skill": "S1", "type": "callout", "kind": "remember", "text": "النَّبْضُ هُوَ عَدَدُ دَقّاتِ القَلْبِ في الدَّقيقَةِ."},
             {"id": "k2", "skill": "S1", "type": "callout", "kind": "trick", "text": "إِصْبَعانِ عَلى المِعْصَمِ: أَعُدُّ وَلا أَضْغَطُ."},
             {"id": "t1", "skill": "S1", "type": "truefalse", "prompt": "أَضَعُ عَلامَةً", "true": ["النَّبْضُ يُجَسُّ عِنْدَ المِعْصَمِ"],
              "false": ["النَّبْضُ يُجَسُّ عِنْدَ الأُذُنِ"]},
             {"id": "k3", "skill": "S2", "type": "callout", "kind": "remember", "title": "30 ثانِيَةً",
              "text": "أَعُدُّ الدَّقّاتِ في 30 ثانِيَةً ثُمَّ أَضْرِبُ في 2."},
             {"id": "c1", "skill": "S2", "type": "choice", "question": "30 دَقَّةً في 30 ثانِيَةً: كَمْ في الدَّقيقَةِ؟",
              "options": ["60", "30", "90"], "answer": "60"}]}

ASK_FIRST = [{"id": "b1", "items": [], "text": "اَلْيَوْمَ نَتَعَلَّمُ النَّبْضَ."},
             {"id": "b2", "items": ["t1"], "text": "أَضَعُ عَلامَةً عَلى الجُمْلَةِ الصَّحيحَةِ."},
             {"id": "b3", "items": ["c1"], "text": "أَخْتارُ الجَوابَ."},
             {"id": "b4", "items": ["k1"], "text": "أَقْرَأُ القاعِدَةَ."},
             {"id": "b5", "items": [], "text": "{تَذَكَّري|تَذَكَّرْ}: النَّبْضُ عَدَدُ الدَّقّاتِ."}]

TAUGHT = [{"id": "b1", "items": [], "text": "اَلْيَوْمَ نَتَعَلَّمُ النَّبْضَ."},
          {"id": "b2", "items": ["k1", "k2"], "media": {"image": "sources/p19.png", "crop": [10, 10, 60, 40], "alt": "جَسُّ النَّبْضِ"},
           # the host talks to the child and never reads the cards word for word (contract section 8.22)
           "text": "{اُنْظُري|اُنْظُرْ|لِنَنْظُرْ} إِلى هذا الطِّفْلِ: يَضَعُ إِصْبَعَيْهِ عَلى مِعْصَمِهِ. قَلْبُهُ يَدُقُّ، وَلِعَدَدِ دَقّاتِهِ في دَقيقَةٍ "
                   "اسْمٌ جَميل: النَّبْض، مِثْلًا 80 دَقَّةً. وَالحيلَة؟ إِصْبَعانِ فَقَط، وَبِلُطْف: نَعُدُّ وَلا نَضْغَط."},
          {"id": "b3", "items": ["t1"], "text": "النَّبْضُ يُجَسُّ عِنْدَ المِعْصَمِ أَوِ العُنُقِ، لا عِنْدَ الأُذُنِ."},
          {"id": "b4", "items": ["k3", "c1"], "text": "نَعُدُّ في 30 ثانِيَةً ثُمَّ نَضْرِبُ في 2. فَـ 30 دَقَّةً تَصيرُ 60 في الدَّقيقَةِ."},
          {"id": "b5", "items": [], "text": "{أَحْسَنْتِ|أَحْسَنْتَ|مُمْتاز}! النَّبْضُ عَدَدُ الدَّقّاتِ."}]


class Kit(unittest.TestCase):
    def setUp(self):
        self.kit = tempfile.mkdtemp(prefix="slk-teach-")
        self.addCleanup(shutil.rmtree, self.kit, True)

    def unit(self, beats, lesson=PULSE, subject="science", gender=None):
        unit = os.path.join(self.kit, "subjects", subject, "u1")
        os.makedirs(os.path.join(unit, "sources"), exist_ok=True)
        with open(os.path.join(unit, "sources", "p19.png"), "wb") as fh:
            fh.write(png(120, 160))
        with open(os.path.join(unit, "lesson.json"), "w", encoding="utf-8") as fh:
            json.dump(lesson, fh, ensure_ascii=False)
        with open(os.path.join(unit, "film-script.json"), "w", encoding="utf-8") as fh:
            json.dump({"slk": 1, "kind": "script", "lesson": lesson["id"], "beats": beats}, fh, ensure_ascii=False)
        if gender:
            with open(os.path.join(self.kit, "subjects", "child.json"), "w", encoding="utf-8") as fh:
                json.dump({"gender": gender}, fh)
        return unit

    def build(self, unit, name="film-script.json"):
        said = []
        r = CF.build(os.path.join(unit, name), voice=False, say=said.append)
        return r, "\n".join(said)

    def film(self, unit):
        with open(os.path.join(unit, "film.json"), encoding="utf-8") as fh:
            return json.load(fh)


class TeachThenAsk(Kit):
    def test_asking_before_teaching_and_instructions_fail(self):
        unit = self.unit(ASK_FIRST)
        self.build(unit)
        r = FC.run_check(unit, stills=False)
        fails = sorted(set(f["rule"] for f in r["findings"] if f["level"] == "fail") - {"no_picture"})
        self.assertEqual(fails, ["ask_first", "instructions"], r["findings"])
        self.assertFalse(r["ok"])
        ask = [f for f in r["findings"] if f["rule"] == "ask_first"]
        self.assertEqual([f["beat"] for f in ask], ["b2", "b3"], "once per skill, where it is first asked")
        self.assertTrue(all("callout" in f["fix"] and "trick" in f["fix"] for f in ask))

    def test_a_film_that_teaches_first_passes(self):
        unit = self.unit(TAUGHT)
        r, out = self.build(unit)
        self.assertTrue(r["ok"], out)
        c = FC.run_check(unit, stills=False)
        self.assertTrue(c["ok"], c["findings"])
        rules = [f["rule"] for f in c["findings"]]
        self.assertNotIn("ask_first", rules)
        self.assertNotIn("instructions", rules)
        # S2's explain beat has no picture and no trick: a warning, never a failure
        tp = [f for f in c["findings"] if f["rule"] == "teach_parts"]
        self.assertEqual([(f["beat"], f["level"]) for f in tp], [("b4", "warn")])

    def test_a_focus_film_only_warns(self):
        unit = self.unit(ASK_FIRST)
        os.rename(os.path.join(unit, "film-script.json"), os.path.join(unit, "focus-script.json"))
        self.build(unit, "focus-script.json")
        r = FC.check(os.path.join(unit, "focus.json"))
        self.assertTrue(all(f["level"] == "warn" for f in r["findings"] if f["rule"] in ("ask_first", "instructions")))

    def test_instructions_in_french(self):
        lesson = dict(PULSE, lang="fr", dir="ltr", items=[dict(PULSE["items"][2], prompt="Je coche")])
        beats = [{"id": "b1", "items": [], "text": "Le pouls."},
                 {"id": "b2", "items": ["t1"], "text": "Je coche la bonne phrase. Je lis puis je réponds."},
                 {"id": "b3", "items": ["t1"], "text": "Je coche."}, {"id": "b4", "items": [], "text": "Bravo."}]
        f = A.instruction_findings(beats, lesson)
        self.assertEqual([x["rule"] for x in f], ["instructions"])
        ok = [{"id": "b2", "items": ["t1"], "text": "Le pouls se prend au poignet, avec deux doigts, jamais à l'oreille. "
                                                   "Le cœur bat environ 80 fois par minute au repos. Je compte les battements pendant trente secondes."}]
        self.assertEqual(A.instruction_findings(ok, lesson), [])
        self.assertFalse(A.is_instruction("أَعُدُّ الدَّقّاتِ في 30 ثانِيَةً ثُمَّ أَضْرِبُ العَدَدَ في 2 لِأَعْرِفَ النَّبْضَ", "ar"),
                         "a rule said in the first person is not an instruction")
        self.assertTrue(A.is_instruction("وَأُكْمِلُ الجُمْلَةَ", "ar"))


class Gender(Kit):
    def test_child_gender_is_found_up_to_subjects(self):
        unit = self.unit(TAUGHT, gender="f")
        self.assertEqual(A.child_gender(unit), "f")
        with open(os.path.join(self.kit, "subjects", "science", "child.json"), "w", encoding="utf-8") as fh:
            json.dump({"gender": "m", "notes": "no name"}, fh)
        self.assertEqual(A.child_gender(os.path.join(unit, "film.json")), "m", "the subject's file comes first")
        self.assertIsNone(A.child_gender(tempfile.gettempdir()))

    def test_arabic_forms_follow_the_child(self):
        for g, want, gap in (("f", "أَحْسَنْتِ!", False), ("m", "أَحْسَنْتَ!", False), (None, "مُمْتاز!", False)):
            with self.subTest(g=g):
                kit = tempfile.mkdtemp(prefix="slk-teach-g-")
                self.addCleanup(shutil.rmtree, kit, True)
                self.kit = kit
                unit = self.unit(TAUGHT, gender=g)
                r, out = self.build(unit)
                n = self.film(unit)["narration"]["beats"]
                self.assertTrue(n[-1]["text"].startswith(want), n[-1]["text"])
                self.assertNotIn("|", json.dumps(n, ensure_ascii=False))
                with open(os.path.join(unit, "film.html"), encoding="utf-8") as fh:
                    self.assertIn('"gender":%s' % json.dumps(g), fh.read(), "the page knows the child for its labels")
                with open(os.path.join(unit, "film-script.json"), encoding="utf-8") as fh:
                    self.assertIn("{أَحْسَنْتِ|أَحْسَنْتَ|مُمْتاز}", fh.read(), "the script keeps both forms")

    def test_a_pair_without_its_third_form_warns_when_the_child_is_unknown(self):
        unit = self.unit(ASK_FIRST)
        r, out = self.build(unit)
        self.assertIn("warning gender", out)
        self.assertIn("تَذَكَّرْ:", self.film(unit)["narration"]["beats"][-1]["text"], "the boy's form, then")
        g = A.gender_findings(F.film(self.film(unit)["outline"], self.film(unit)["narration"]), None)
        self.assertEqual([x["rule"] for x in g], ["gender"])
        self.assertEqual(A.gender_findings([{"id": "b", "text": "تَذَكَّري: الأَقْدَمُ أَوَّلًا."}], "f"), [])
        self.assertEqual(len(A.gender_findings([{"id": "b", "text": "تَذَكَّري: الأَقْدَمُ أَوَّلًا."}], "m")), 1)

    def test_french_forms(self):
        lesson = dict(PULSE, lang="fr", dir="ltr", id="xx/3ap/science/pouls")
        beats = [{"id": "b1", "items": [], "text": "Tu es {prête|prêt|prêt(e)} ?"},
                 {"id": "b2", "items": ["k1"], "text": "Le pouls.", "effect": "stamp", "params": {"text": "{Bravo, championne|Bravo, champion|Bravo}"}},
                 {"id": "b3", "items": [], "text": "Fin."}]
        unit = self.unit(beats, lesson=lesson, gender="f")
        self.build(unit)
        f = self.film(unit)
        # the host's own greeting comes first (the script had none), in the child's form too
        self.assertEqual(f["narration"]["beats"][0]["text"], "Cui-cui ! Bonjour mon amie ! C’est Zaza. Tu es prête ?")
        self.assertEqual(f["outline"]["host"], "finch", "the film names the character that speaks")
        self.assertEqual(f["outline"]["beats"][1]["params"]["text"], "Bravo, championne")


class RuleTable(Kit):
    def test_look_per_subject(self):
        for sub, look in (("history", "museum"), ("arabic", "notebook"), ("math", "chalkboard"), ("science", "clean"),
                          ("islamic", "clean")):
            self.assertEqual(A.look_for({"id": "dz/3ap/%s/u" % sub}), look, sub)
        self.assertEqual(A.look_for({"subject": "histoire"}), "museum")

    def test_make_picks_the_look_and_the_effects(self):
        lesson = dict(PULSE, id="xx/3ap/history/pulse", subject="history")
        unit = self.unit(TAUGHT, lesson=lesson, subject="history")
        r, out = self.build(unit)
        o = self.film(unit)["outline"]
        self.assertEqual(o["style"], "museum")
        fx = {b["id"]: b.get("effect") for b in o["beats"]}
        self.assertEqual(fx["b2"], "part_banner", "the first beat of a part names it and its page")
        self.assertEqual(fx["b5"], "stamp", "the recap")
        self.assertIsNone(fx["b3"], "never a question beat")
        self.assertLessEqual(sum(1 for v in fx.values() if v), len(fx) // 2)
        self.assertIn("effects picked by the rule table", out)
        stamp = next(b for b in o["beats"] if b["id"] == "b5")
        self.assertEqual(stamp["params"]["text"], "صَحيح!", "the host's own praise, for a child the kit does not know")

    def test_a_script_that_names_an_effect_keeps_its_choice(self):
        beats = [dict(b) for b in TAUGHT]
        beats[1]["effect"] = "push_in"
        unit = self.unit(beats)
        self.build(unit)
        o = self.film(unit)["outline"]
        self.assertEqual([b.get("effect") for b in o["beats"]], [None, "push_in", None, None, None])
        self.assertEqual(o["style"], "clean")

    def test_topic_effects(self):
        o = {"beats": [{"id": "b1", "items": []},
                       {"id": "b2", "items": ["k1"], "text": "يَنْبِضُ القَلْبُ 90 دَقَّةً في الدَّقيقَةِ بَعْدَ الجَرْيِ."},
                       {"id": "b3", "items": ["k3"], "text": "الأَرْنَبُ يَقْفِزُ."},
                       {"id": "b4", "items": []}]}
        lesson = dict(PULSE, skills=PULSE["skills"][:1], items=[dict(PULSE["items"][0]), dict(PULSE["items"][3], skill="S1")])
        A.auto_pick(o, lesson)
        fx = [(b.get("effect"), b.get("params")) for b in o["beats"]]
        self.assertEqual(fx[1], ("heartbeat", {"bpm": 90}))
        self.assertEqual(fx[2], ("walk_trail", {"mode": "hop", "icon": "🐇"}))

    def test_the_dated_train_only_on_a_timeline_with_dates(self):
        def pick(steps):
            lesson = dict(PULSE, skills=PULSE["skills"][:1],
                          items=[dict(PULSE["items"][0]), {"id": "q9", "skill": "S1", "type": "sequence", "steps": steps}])
            o = {"beats": [{"id": "b1", "items": []}, {"id": "b2", "items": ["k1"], "text": "القاعِدَة."},
                           {"id": "b3", "items": ["q9"], "text": "نُرَتِّب."}, {"id": "b4", "items": []}]}
            A.auto_pick(o, lesson)
            return o["beats"][2].get("effect")
        self.assertEqual(pick(["الاِسْتِقْلال 1962", "مَوْلِدي 2017"]), "timeline_train")
        self.assertIsNone(pick(["الاِنْشِغالُ بِالأَمْوال", "المَوْت", "الحِساب"]), "a plain order has no dated cars")


class Religious(Kit):
    LESSON = os.path.join(ROOT, "tests", "fixtures", "teach", "islamic.lesson.json")

    def lesson(self):
        return F.load_lesson(self.LESSON)["lesson"]

    def test_quran_only_through_its_item(self):
        L = self.lesson()
        pic = [{"id": "b2", "items": ["k1"], "media": {"image": "sources/p74.jpg", "crop": [12, 26, 79, 18], "alt": "آيات سورة التكاثر"}, "text": "x"}]
        self.assertEqual([f["rule"] for f in A.faith_findings(pic, L)], ["quran_picture"])
        onq = [{"id": "b2", "items": ["q1"], "media": {"image": "sources/p74.jpg", "crop": [12, 26, 79, 18], "alt": "صفحة"}, "text": "x"}]
        self.assertEqual([f["rule"] for f in A.faith_findings(onq, L)], ["quran_picture"])
        typed = [{"id": "b3", "items": ["k1"], "text": "أَلْهاكُمُ التَّكاثُرُ حَتّى زُرْتُمُ المَقابِرَ"}]
        self.assertEqual([f["rule"] for f in A.faith_findings(typed, L)], ["quran_typed"])
        fine = [{"id": "b4", "items": ["q1"], "text": "نَسْتَمِعُ إِلى سورَةِ التَّكاثُرِ، آياتُها ثَمانٍ."}]
        self.assertEqual(A.faith_findings(fine, L), [])

    def test_no_picture_of_the_prophet_or_angels(self):
        L = self.lesson()
        for alt, n in (("رسم النبي", 1), ("ملاك بجناحين", 1), ("un ange", 1), ("المسجد النبوي", 0), ("Mosquée du Prophète", 0)):
            with self.subTest(alt=alt):
                b = [{"id": "b", "items": [], "media": {"image": "sources/x.jpg", "crop": [1, 1, 50, 50], "alt": alt}, "text": "x"}]
                self.assertEqual(len([f for f in A.faith_findings(b, L) if f["rule"] == "sacred_picture"]), n)
        icon = [{"id": "b", "items": [], "effect": "walk_trail", "params": {"icon": "👼"}, "text": "x"}]
        self.assertEqual([f["rule"] for f in A.faith_findings(icon, L)], ["sacred_picture"])

    def test_recitation_hook(self):
        L = json.load(open(self.LESSON, encoding="utf-8"))
        beats = [{"id": "b1", "items": [], "text": "سورَةُ التَّكاثُرِ."},
                 {"id": "b2", "items": ["k1"], "text": "سورَةٌ مَكِّيَّةٌ آياتُها ثَمانٍ."},
                 {"id": "b3", "items": ["q1"], "text": "نَسْتَمِعُ إِلى السّورَةِ."},
                 {"id": "b4", "items": [], "text": "خُلاصَة."}]
        unit = self.unit(beats, lesson=L, subject="islamic")
        rdir = os.path.join(unit, "assets", "recitation")
        os.makedirs(rdir)
        with wave.open(os.path.join(rdir, "102-1-8.wav"), "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(8000); w.writeframes(b"\x00\x00" * 16000)
        r, out = self.build(unit)
        self.assertIn("no credit", out, "a recording with no credit is never played")
        with open(os.path.join(rdir, "credits.json"), "w", encoding="utf-8") as fh:
            json.dump({"102-1-8.wav": "A reciter — a source, a licence"}, fh)
        r, out = self.build(unit)
        with open(os.path.join(unit, "film.html"), encoding="utf-8") as fh:
            page = fh.read()
        self.assertIn('"credit":"A reciter — a source, a licence"', page)
        self.assertIn("assets/recitation/102-1-8.wav", page)


class PictureHygiene(Kit):
    def test_a_marked_page_warns_near_its_mark(self):
        os.makedirs(os.path.join(self.kit, "library"))
        with open(os.path.join(self.kit, "library", "plan.json"), "w", encoding="utf-8") as fh:
            json.dump({"marks": [{"pages": "science-book:15-20", "where": "bottom"}]}, fh)
        base = os.path.join(self.kit, "subjects", "science", "u1")
        os.makedirs(base)
        shown = [("b2", {"image": "sources/science-book-p019.jpg", "crop": [10, 60, 50, 35]}),
                 ("b3", {"image": "sources/science-book-p019.jpg", "crop": [10, 10, 50, 30]}),
                 ("b4", {"image": "sources/science-book-p021.jpg", "crop": [10, 60, 50, 35]})]
        f = FC.marked_findings(shown, base)
        self.assertEqual([(x["beat"], x["rule"], x["level"]) for x in f], [("b2", "marked_page", "warn")])

    def test_the_page_report_of_cut_text(self):
        rows = [{"beat": "b2", "part": 1, "cut": {"top": 0, "bottom": 2, "left": 2, "right": 0}},
                {"beat": "b3", "part": 1, "cut": {"top": 1, "bottom": 0, "left": 0, "right": 0}},
                {"beat": "b4", "part": 1, "cut": {"top": 0, "bottom": 0, "left": 0, "right": 0}}, {"beat": "b5", "part": 1}]
        f = FC.cut_findings(rows)
        self.assertEqual([(x["beat"], x["rule"], x["level"]) for x in f], [("b2", "cut_text", "fail"), ("b3", "cut_text_maybe", "warn")])
        self.assertIn("bottom and left", f[0]["note"])

    def test_plan_check_reads_marks(self):
        good = {"marks": [{"pages": "science-book:1-120", "where": "across"}]}
        bad = {"marks": [{"pages": "p19", "where": "middle"}]}
        problems = lambda p: [x for x in LB.check_plan(dict(p, slk=1, kind="plan", lang="ar", subjects=[]), {"sources": []}, self.kit)["problems"]
                              if "marks" in json.dumps(x)]
        self.assertEqual(problems(good), [])
        self.assertEqual(len(problems(bad)), 1)


if __name__ == "__main__":
    unittest.main()
