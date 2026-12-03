"""Stage 5 (plan section 8, phase 4b): the curriculum profile, `slk registry build|check`, the gallery and coverage
board, the issue forms, `slk ci` and the workflows. The pure part of tools/slk_registry.py runs the same fixtures as
app/core/registry.js (tests/fixtures/registry/), and a parity test runs the JavaScript on the real index."""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import unittest
import http.client

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_registry as R  # noqa: E402

FIX = os.path.join(ROOT, "tests", "fixtures", "registry")
HISTORY = os.path.join(ROOT, "packs", "dz", "3ap", "history", "t1-d1", "lesson.json")


def fx(name):
    with open(os.path.join(FIX, name), encoding="utf-8") as fh:
        return json.load(fh)


def read(path):
    with open(path, encoding="utf-8") as fh:
        return fh.read()


def slk(*args, cwd=ROOT):
    return subprocess.run([sys.executable, os.path.join(ROOT, "slk.py")] + list(args), capture_output=True,
                          text=True, cwd=cwd, timeout=300)


class TestRegistryFixtures(unittest.TestCase):
    def test_validate_and_parse(self):
        for c in fx("validate.json")["cases"]:
            if "value" in c:
                self.assertEqual(R.validate(c["value"]), c["errors"], c["name"])
            got = R.parse(c["text"] if "text" in c else c["value"])
            self.assertEqual(json.loads(json.dumps(got)), c["parse"], c["name"])

    def test_select_and_find(self):
        s = fx("select.json")
        for c in s["cases"]:
            self.assertEqual([p["id"] for p in R.select(s["index"], c["opts"])], c["ids"], c["name"])
        for c in s["find"]:
            self.assertEqual(R.find(s["index"], c["id"]) is not None, c["found"])

    def test_issue_urls_H1(self):
        f = fx("issue.json")
        for c in f["normalize"]:
            self.assertEqual(R.normalize_repo(c["repo"]), c["out"], c["repo"])
        for c in f["cases"]:
            url = R.issue_url(c["repo"], c["kind"], c["facts"])
            self.assertEqual(url, c["url"], c["name"])
            if url:
                self.assertLessEqual(len(url), R.URL_MAX)
        # never a child's data: facts other than the lesson's own are dropped
        url = R.issue_url("o/k", "report", {"lesson_id": "a/b/c/d", "version": "1.0.0", "item": "a1", "seed": "s",
                                             "child": "x", "answers": "y", "name": "z"})
        self.assertNotIn("child", url)
        self.assertNotIn("answers", url)
        self.assertNotIn("name=", url)


NODE = r"""
const vm = require("node:vm"), fs = require("node:fs"), path = require("node:path");
const root = process.argv[1], input = JSON.parse(fs.readFileSync(0, "utf8"));
const ctx = vm.createContext({});
for (const f of ["slk.js", "registry.js"]) {
  const file = path.join(root, "app", "core", f);
  vm.runInContext(fs.readFileSync(file, "utf8"), ctx, { filename: file });
}
const R = ctx.SLK.registry, J = (v) => JSON.parse(JSON.stringify(v));
const cfg = vm.createContext({});
cfg.globalThis = cfg;
vm.runInContext(fs.readFileSync(path.join(root, "app", "config.js"), "utf8"), cfg);
const p = R.parse(input.text);
process.stdout.write(JSON.stringify({
  parse: J(p),
  select: input.opts.map((o) => R.select(p.index, o).map((e) => e.id)),
  issues: input.issues.map((c) => R.issueUrl(c.repo, c.kind, c.facts)),
  config: J(cfg.SLK.config)
}));
"""


class TestParityWithJavaScript(unittest.TestCase):
    def test_the_real_index_reads_the_same_in_both(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("node is not installed")
        built = R.build(ROOT)
        text = built["texts"]["packs/index.json"]
        opts = [{}, {"grade": "3ap"}, {"subject": "history"}, {"curriculum": "dz-primary", "grade": "3ap", "subject": "arabic"}]
        issues = [{"repo": "o/kit", "kind": k, "facts": f} for k in ("offer", "report", "new")
                  for f in [dict(lesson_id=p["id"], version=p["version"], lesson_title=p["title"], subject=p["subject"],
                                 grade=p["grade"], unit=p["unit"], item="a1", seed="k7") for p in built["index"]["packs"]]]
        out = subprocess.run([node, "-e", NODE, ROOT], input=json.dumps({"text": text, "opts": opts, "issues": issues}),
                             capture_output=True, text=True, timeout=120)
        self.assertEqual(out.returncode, 0, out.stderr)
        js = json.loads(out.stdout)
        self.assertEqual(js["parse"], json.loads(json.dumps(R.parse(text))))
        self.assertEqual(js["select"], [[p["id"] for p in R.select(R.parse(text)["index"], o)] for o in opts])
        self.assertEqual(js["issues"], [R.issue_url(c["repo"], c["kind"], c["facts"]) for c in issues])
        cfg = R.read_config(ROOT)
        self.assertEqual(R.normalize_repo(js["config"]["repo"]), cfg["repo"], "one place holds the repository")
        self.assertEqual(js["config"]["pages"].rstrip("/"), cfg["pages"].rstrip("/"))


class TestCurriculumProfile(unittest.TestCase):
    def setUp(self):
        self.prof = json.loads(read(os.path.join(ROOT, "curricula", "dz-primary.json")))

    def test_profile_is_valid_and_holds_the_language_rules(self):
        profiles, probs = R.load_profiles(ROOT)
        self.assertEqual(probs, [])
        self.assertIn("dz-primary", profiles)
        p = self.prof
        self.assertEqual((p["country"], p["digits"], p["number_words"], p["timeline_dir"]), ("dz", "western", "ar", "rtl"))
        self.assertTrue(all(v["verb"] and v["action"] for v in p["instruction_verbs"]))

    def test_units_are_confirmed_or_the_subject_says_why(self):
        subjects = self.prof["grades"]["3ap"]["subjects"]
        for name in ("arabic", "islamic", "science", "history"):
            self.assertTrue(subjects[name]["units"], name)
        for name, s in subjects.items():
            self.assertIsInstance(s.get("note"), str, name)
            self.assertTrue(s["title"]["ar"] and s["title"]["fr"] and s["title"]["en"], name)
            for u in s["units"]:
                self.assertTrue(u.get("source"), "%s/%s names its source" % (name, u["id"]))
                for src in u["source"]:
                    self.assertTrue(src == "book" or src in self.prof["sources"], src)
                if u.get("source") and "book" in u["source"]:
                    self.assertTrue(s["books"], name)
                if isinstance(u.get("pages"), str):
                    self.assertRegex(u["pages"], r"^[0-9]+(-[0-9]+)?(, [0-9]+(-[0-9]+)?)*$")

    def test_the_history_lesson_maps_to_a_unit(self):
        lesson = json.loads(read(HISTORY))
        u = R._unit_of(R.load_profiles(ROOT)[0], lesson["curriculum"], lesson["grade"], lesson["subject"], lesson["unit"])
        self.assertIsNotNone(u)
        self.assertEqual(u["term"], 1)
        self.assertEqual(u["pages"], "8-19")

    def test_profile_rules_find_problems(self):
        bad = {"id": "x", "country": "DZ", "digits": "roman", "grades": {"3ap": {"subjects": {
            "a": {"units": [{"id": "u1", "title": "t"}, {"id": "u1", "title": "t"}, {"id": "Bad Id"}]},
            "b": {"units": []}}}}}
        codes = [p["detail"] for p in R.profile_problems(bad, "y", "curricula/y.json")]
        self.assertTrue(any("id must be" in d for d in codes))
        self.assertTrue(any("country" in d for d in codes))
        self.assertTrue(any("digits" in d for d in codes))
        self.assertTrue(any("listed twice" in d for d in codes))
        self.assertTrue(any("a-z 0-9" in d for d in codes))
        self.assertTrue(any("say why in a note" in d for d in codes))


HOSTILE = "<script>alert(1)</script>\"'><img src=x onerror=alert(1)> & ‏"


def part(page, lang):
    """One language's block of a generated page."""
    start = page.index('<div data-l="%s"' % lang)
    nxt = [page.find('<div data-l="%s"' % l, start + 1) for l in ("ar", "fr", "en")]
    nxt = [n for n in nxt if n > start]
    return page[start:min(nxt)] if nxt else page[start:]


class TestBuild(unittest.TestCase):
    """`registry build|check` on a copy of the kit's data in a temporary folder (--root)."""

    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="slk-reg-")
        shutil.copytree(os.path.join(ROOT, "curricula"), os.path.join(self.tmp, "curricula"))
        os.makedirs(os.path.join(self.tmp, "app"))
        # these tests start from a copy with no repository or site set (the kit's own config.js names the project's)
        with open(os.path.join(self.tmp, "app", "config.js"), "w", encoding="utf-8") as fh:
            fh.write('(function(r){ var S = r.SLK = r.SLK || {}; S.config = { repo: "", pages: "" }; })(this);\n')
        self.lesson = json.loads(read(HISTORY))
        self.put("dz/3ap/history/t1-d1", self.lesson)

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def put(self, where, lesson, name="lesson.json", crlf=False):
        d = os.path.join(self.tmp, "packs", *where.split("/"))
        os.makedirs(d, exist_ok=True)
        text = json.dumps(lesson, ensure_ascii=False, indent=1)
        with open(os.path.join(d, name), "w", encoding="utf-8", newline="\r\n" if crlf else "\n") as fh:
            fh.write(text)

    def variant(self, unit, **kw):
        L = json.loads(json.dumps(self.lesson))
        L["id"] = "dz/3ap/history/" + unit
        L["unit"] = unit
        L.update(kw)
        return L

    def test_deterministic_and_complete(self):
        a = R.build(self.tmp)
        b = R.build(self.tmp)
        self.assertEqual(a["texts"], b["texts"])
        self.assertEqual(a["errors"], [])
        e = a["index"]["packs"][0]
        self.assertEqual(e["id"], "dz/3ap/history/t1-d1")
        self.assertEqual(e["path"], "dz/3ap/history/t1-d1/lesson.json")
        self.assertEqual(e["license"], "CC-BY-SA-4.0")
        self.assertIsInstance(e["unit_title"], str)
        self.assertEqual(sum(e["types"].values()), e["items"])
        self.assertEqual(e["skills"], len(self.lesson["skills"]))
        self.assertFalse(e["link"], "the history lesson is too long for a link (H1)")
        self.assertEqual(R.validate(a["index"]), [])
        self.assertIsNone(re.search(r"\d{4}-\d\d-\d\dT\d\d", a["texts"]["packs/index.json"]), "no time stamp")

    def test_only_data_under_packs(self):
        # F30: a page, a script or an SVG next to the app could read the device's storage; a link could publish any
        # file of the machine that builds the site. Each is an error, and `registry files` never lists it.
        base = os.path.join(self.tmp, "packs")
        unit = os.path.join(base, "dz", "3ap", "history", "t1-d1")
        os.makedirs(os.path.join(unit, "assets", "img"))
        with open(os.path.join(unit, "assets", "img", "map.png"), "wb") as fh:
            fh.write(b"\x89PNG\r\n\x1a\n")
        bad = [os.path.join(base, "dz", "steal.html"), os.path.join(unit, "assets", "note.html"),
               os.path.join(unit, "assets", "img", "x.svg"), os.path.join(unit, "notes.js")]
        for f in bad:
            with open(f, "w") as fh:
                fh.write("<script>alert(1)</script>")
        os.symlink("/etc/hosts", os.path.join(unit, "assets", "img", "hosts.png"))
        os.symlink(os.path.join(self.tmp, "curricula"), os.path.join(unit, "assets", "more"))
        with open(os.path.join(base, ".DS_Store"), "w") as fh:
            fh.write("x")
        res = R.build(self.tmp)
        where = sorted((e["where"], e["code"]) for e in res["errors"])
        self.assertEqual(where, [
            ("packs/dz/3ap/history/t1-d1/assets/img/hosts.png", "link"),
            ("packs/dz/3ap/history/t1-d1/assets/img/x.svg", "not_allowed"),
            ("packs/dz/3ap/history/t1-d1/assets/more", "link"),
            ("packs/dz/3ap/history/t1-d1/assets/note.html", "not_allowed"),
            ("packs/dz/3ap/history/t1-d1/notes.js", "not_allowed"),
            ("packs/dz/steal.html", "not_allowed")])
        self.assertEqual(R.publish_files(self.tmp), ["packs/dz/3ap/history/t1-d1/assets/img/map.png",
                                                      "packs/dz/3ap/history/t1-d1/lesson.json"])
        r = slk("registry", "check", "--root", self.tmp)
        self.assertEqual(r.returncode, 1)
        self.assertIn("not_allowed", r.stdout)

    def test_shared_js_carries_the_lessons_for_the_folder(self):
        # F2: the app opened from the folder (file://) may load a classic script but never fetch a file: site/shared.js
        # holds the index and every lesson as JSON texts, a hostile title included, and nothing else
        self.put("dz/3ap/history/d2", self.variant("d2", title=HOSTILE + "\u2028\u2029"))
        res = R.build(self.tmp)
        js = res["texts"]["site/shared.js"]
        self.assertNotIn("\u2028", js)
        node = shutil.which("node")
        if not node:
            self.skipTest("node is not installed")
        out = subprocess.run([node, "-e", "const vm=require('vm');const c={};vm.createContext(c);vm.runInContext(require('fs')"
                              ".readFileSync(0,'utf8'),c);process.stdout.write(JSON.stringify(c.SLK.sharedFiles))"],
                             input=js, capture_output=True, text=True, timeout=30)
        self.assertEqual(out.returncode, 0, out.stderr)
        files = json.loads(out.stdout)
        self.assertEqual(sorted(files), ["dz/3ap/history/d2", "dz/3ap/history/t1-d1", "index"])
        self.assertEqual(files["index"], res["texts"]["packs/index.json"])
        self.assertEqual(json.loads(files["dz/3ap/history/d2"])["title"], HOSTILE + "\u2028\u2029")

    def test_a_broken_profile_is_reported_not_a_crash(self):
        # F43: "grades" as a list used to crash `registry check` with a traceback
        with open(os.path.join(self.tmp, "curricula", "bad.json"), "w", encoding="utf-8") as fh:
            json.dump({"id": "bad", "country": "dz", "digits": "western", "grades": ["3ap"]}, fh)
        res = R.build(self.tmp)
        self.assertIn(("curricula/bad.json", "profile"), [(e["where"], e["code"]) for e in res["errors"]])
        r = slk("registry", "check", "--root", self.tmp)
        self.assertEqual(r.returncode, 1)
        self.assertNotIn("Traceback", r.stderr)

    def test_line_ends_do_not_change_the_index(self):
        a = R.build(self.tmp)["texts"]["packs/index.json"]
        self.put("dz/3ap/history/t1-d1", self.lesson, crlf=True)
        self.assertEqual(R.build(self.tmp)["texts"]["packs/index.json"], a)

    def test_check_finds_a_stale_index_and_build_fixes_it(self):
        r = slk("registry", "build", "--root", self.tmp)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        for rel in R.GENERATED:
            self.assertTrue(os.path.isfile(os.path.join(self.tmp, *rel.split("/"))), rel)
        self.assertEqual(slk("registry", "check", "--root", self.tmp).returncode, 0)
        self.put("dz/3ap/history/d2", self.variant("d2", title="درس آخر"))
        r = slk("registry", "check", "--root", self.tmp)
        self.assertEqual(r.returncode, 1)
        self.assertIn("STALE", r.stdout)
        self.assertIn("registry build", r.stdout)
        self.assertEqual(slk("registry", "build", "--root", self.tmp).returncode, 0)
        self.assertEqual(slk("registry", "check", "--root", self.tmp).returncode, 0)
        ids = [p["id"] for p in json.loads(read(os.path.join(self.tmp, "packs", "index.json")))["packs"]]
        self.assertEqual(ids, sorted(ids))
        self.assertEqual(len(ids), 2)

    def test_a_failing_lesson_fails_and_stays_out(self):
        bad = self.variant("d2", license="All rights reserved")
        self.put("dz/3ap/history/d2", bad)
        wrong = self.variant("d3")
        wrong["id"] = "dz/3ap/history/elsewhere"
        self.put("dz/3ap/history/d3", wrong)
        kid = self.variant("t2-x")
        kid["items"][0]["child_name"] = "التلميذ(ة)"
        self.put("dz/3ap/history/t2-x", kid)
        self.put("dz/3ap/history", self.lesson)                      # one folder short
        self.put("dz/3ap/history/t1-d1", self.lesson, name="extra.lesson.json")
        res = R.build(self.tmp)
        codes = sorted({(e["where"], e["code"]) for e in res["errors"]})
        self.assertIn(("packs/dz/3ap/history/d2/lesson.json", "license"), codes)
        self.assertIn(("packs/dz/3ap/history/d3/lesson.json", "place"), codes)
        self.assertIn(("packs/dz/3ap/history/t2-x/lesson.json", "child_data"), codes)
        self.assertIn(("packs/dz/3ap/history/lesson.json", "misplaced"), codes)
        self.assertIn(("packs/dz/3ap/history/t1-d1/extra.lesson.json", "misplaced"), codes)
        self.assertEqual([p["id"] for p in res["index"]["packs"]], ["dz/3ap/history/t1-d1"])
        r = slk("registry", "build", "--root", self.tmp)
        self.assertEqual(r.returncode, 1)
        self.assertIn("NOT OK", r.stdout)

    def test_a_unit_missing_from_the_profile_is_a_warning(self):
        self.put("dz/3ap/history/zz-new", self.variant("zz-new"))
        res = R.build(self.tmp)
        self.assertEqual(res["errors"], [])
        self.assertTrue(any(w["code"] == "unit" for w in res["warnings"]))
        e = R.find(res["index"], "dz/3ap/history/zz-new")
        self.assertIsNone(e["unit_title"])
        self.assertIn("zz-new", res["texts"]["site/coverage.html"])

    def test_pages_escape_strangers_text_and_load_nothing_from_outside(self):
        self.put("dz/3ap/history/d2", self.variant("d2", title=HOSTILE, unit_title=HOSTILE))
        res = R.build(self.tmp)
        self.assertEqual(res["errors"], [])
        for rel in ("site/index.html", "site/coverage.html"):
            page = res["texts"][rel]
            # scripts only from the site itself, never inline (CSP script-src 'self')
            self.assertEqual(re.findall(r"<script[^>]*>", page.lower()),
                             ['<script src="../assets/home/theme.js">', '<script src="../assets/home/home.js">',
                              '<script src="../assets/home/pages.js">'], rel)
            self.assertNotRegex(page, r"<script[^>]*>[^<]", rel + ": no inline script")
            self.assertNotIn("<img", page.lower(), rel)
            self.assertNotIn("onerror=alert", page.replace("onerror=alert(1)&gt;", ""), rel)
            self.assertNotRegex(page, r"(src|href)=\"(https?:)?//", rel + ": nothing external (no repository set)")
            self.assertNotIn("@import", page)
            self.assertNotRegex(page, r"\sstyle=\"", rel + ": no style attributes (CSP style-src)")
            self.assertNotRegex(page, r"<[a-z][^>]*\son[a-z]+=", rel + ": no inline handlers")
            self.assertIn('lang="ar" dir="rtl"', page)
            self.assertIn('name="viewport"', page)
            csp = re.search(r'http-equiv="Content-Security-Policy" content="([^"]+)"', page).group(1)
            self.assertIn("default-src 'none'", csp)
            self.assertIn("script-src 'self'", csp)
            self.assertNotIn("unsafe-inline", csp)
            # the one <style> (the gallery's subject filter) is allowed by its hash, nothing else inline
            styles = re.findall(r"<style>(.*?)</style>", page, re.S)
            self.assertLessEqual(len(styles), 1, rel)
            for css in styles:
                self.assertIn(R._style_hash(css), csp, rel)
        self.assertIn("&lt;script&gt;", res["texts"]["site/index.html"])

    def test_one_language_at_a_time(self):
        """Three blocks (ar, fr, en) like the front page: the page's words in one language each, the lesson's own text
        in its language in every block."""
        res = R.build(self.tmp)
        for rel in ("site/index.html", "site/coverage.html"):
            page = res["texts"][rel]
            blocks = re.findall(r'<div data-l="(ar|fr|en)" lang="\1" dir="(rtl|ltr)"( hidden)? data-title="[^"]+"', page)
            self.assertEqual([(b[0], b[1], bool(b[2])) for b in blocks],
                             [("ar", "rtl", False), ("fr", "ltr", True), ("en", "ltr", True)], rel)
            self.assertIn('class="p-page"', page)
            self.assertIn('<link rel="stylesheet" href="../assets/home/site.css">', page)
            self.assertIn('<link rel="stylesheet" href="../assets/home/pages.css">', page)
            parts = {l: part(page, l) for l in R.LANGS}
            for l, text in parts.items():
                self.assertEqual(text.count('<header class="bar">'), 1, (rel, l))
                self.assertEqual(text.count("<footer>"), 1, (rel, l))
                self.assertIn('href="../index.html"', text, "the logo and menu go back to the project (%s)" % l)
                for h in ("../site/index.html", "../site/coverage.html", "../site/film.html", "../index.html#%s-guides" % l):
                    self.assertIn('href="%s"' % h, text.split("</header>")[0], (rel, l, h))
                # the language links work without JavaScript: anchors to each language's main (m12)
                for o in R.LANGS:
                    self.assertIn('href="#%s-top" data-set-lang="%s"' % (o, o), text.split("</header>")[0])
                self.assertIn('<main id="%s-top">' % l, text)
                # the footer: the site's links, no note for developers (m10, m11)
                foot = text[text.index("<footer>"):]
                for h, _ in R.footer_links(l):
                    self.assertIn('href="%s"' % h, foot, (rel, l, h))
                self.assertNotIn("slk.py registry build", foot)
                self.assertIn('aria-current="page"', text.split("</header>")[0])
                self.assertNotIn(" · Download", text, "no more three languages on one line")
            self.assertNotIn("Télécharger", parts["ar"] + parts["en"])
            self.assertNotIn("تحميل", parts["fr"] + parts["en"])
            self.assertNotRegex(parts["en"], "Leçon|Unité")
            self.assertNotRegex(page, "[٠-٩]", "Western digits")
        g = res["texts"]["site/index.html"]
        for l in R.LANGS:
            self.assertIn("الحَدَثُ وَالمَكانُ وَالزَّمان", part(g, l), "the lesson title stays Arabic (%s)" % l)
        self.assertIn("in Arabic", part(g, "en"))
        self.assertIn("en arabe", part(g, "fr"))

    def test_gallery_cards_and_coverage_cells(self):
        res = R.build(self.tmp)
        g = res["texts"]["site/index.html"]
        self.assertIn('href="../app/index.html#open=dz/3ap/history/t1-d1"', g)
        self.assertNotIn('href="../app/#', g, "a folder address shows a file list on file:// (F17)")
        self.assertIn("السَّنَةُ الثّالِثَةُ ابْتِدائي", g, "the class is named (F14)")
        self.assertIn("Year 3 primary", part(g, "en"))
        self.assertIn('href="../packs/dz/3ap/history/t1-d1/lesson.json"', g)
        self.assertIn('download="dz-3ap-history-t1-d1.lesson.json"', g)
        self.assertIn('href="../guides/assistant.html"', g, "Use with my assistant: the guide for the computer")
        self.assertIn("لم يراجعه معلّم بعد", part(g, "ar"), "honest: not reviewed by a teacher")
        self.assertIn("Not reviewed by a teacher yet", part(g, "en"))
        self.assertIn("التّاريخ", g)
        # the grid: one card per lesson and language, in a 3-column grid, with the kinds of exercise in each language
        en = part(g, "en")
        self.assertEqual(en.count('<article class="lcard s-history"'), 1)
        self.assertIn('id="en-dz/3ap/history/t1-d1"', en)
        self.assertIn('<div class="p-grid">', en)
        self.assertIn("Kinds of exercise", en)
        kinds = en[en.index('<div class="lc-kinds">'):]
        kinds = kinds[:kinds.index("</div>")]
        self.assertIn("I put in order", kinds)
        self.assertIn("أُرَتِّبُ", part(g, "ar"))
        # at most four kinds on a card: past four, three and "+N" (the rest in its title), never a line for "+N" (m13)
        for box in re.findall(r'<div class="lc-kinds">.*?</div>', g):
            items = re.findall(r"<li[ >]", box)
            self.assertLessEqual(len(items), R.KINDS_SHOWN, box)
            if 'class="more"' in box:
                self.assertEqual(len(items), R.KINDS_SHOWN - 1, box)
                self.assertRegex(box, r'<span class="more" title="[^"]+"><bdi dir="ltr">\+\d+</bdi></span></li></ul>')
        # "With my assistant": the guide in the page's language, at its part on a ready lesson (m1, F8)
        import slk_guides as G
        for l in R.LANGS:
            self.assertIn('href="../guides/assistant.html?lang=%s#%s"' % (l, G.ready_anchor(l)), part(g, l))
        self.assertIn(">With my assistant</a>", en)
        self.assertIn(">Avec l’assistant</a>", part(g, "fr"))
        # it starts the app; it does not open the browser by itself (F2)
        self.assertNotRegex(g, "opens it in the browser|l’ouvre dans le navigateur|ويفتحه في المتصفّح")
        self.assertIn("36 questions", en)
        self.assertIn("36 سؤالًا", part(g, "ar"))
        # the subject filter: links to markers, no JavaScript
        self.assertIn('<span class="p-mark" id="en-f-history" data-f="history"></span>', en)
        self.assertIn('href="#en-f-history"', en)
        self.assertIn('.p-mark[data-f="history"]:target~.p-grid .lcard:not([data-subject="history"]){display:none}', g)
        # the two ways to make a lesson: the computer's assistant guide and the app
        self.assertIn('href="../guides/assistant.html"', en.split('class="p-make"')[1])
        self.assertIn('href="../app/index.html#make"', en.split('class="p-make"')[1])
        c = res["texts"]["site/coverage.html"]
        self.assertIn('data-unit="t1-d1"', c)
        self.assertIn('class="p-u full"', c)
        # a unit with a lesson: the status is a label, "Open" is the one link (m9)
        self.assertRegex(c, r'<span class="pill ok"><svg[^>]*>.*?</svg>Leçon prête</span><a class="pill go" '
                            r'href="\.\./app/index\.html#open=dz/3ap/history/t1-d1">')
        self.assertNotIn('<a class="pill ok" href="index.html?lang=fr#fr-dz/3ap/history/t1-d1"', c)
        self.assertIn("Make it with your assistant", part(c, "en"))
        self.assertIn("No lesson yet", part(c, "en"))
        self.assertIn("../CONTRIBUTING.md#add-a-lesson", c)
        self.assertIn('class="pill make" href="../app/index.html#make"', c, "a parent makes a lesson in the app, not on GitHub (F8)")
        self.assertIn('<progress class="p-bar"', c)
        self.assertRegex(part(c, "en"), r"1 of \d+ units have a ready lesson")
        self.assertRegex(part(c, "ar"), r"وحدة واحدة من \d+ لها درس جاهز")
        # the contributors' ids: folded, in a table, copyable; never in the parents' cells (F9)
        for l in R.LANGS:
            text = part(c, l)
            self.assertIn("<code>dz/3ap/islamic/t1-adhan</code>", text)
            self.assertIn('data-copy-text="dz/3ap/islamic/t1-adhan"', text)
            self.assertNotIn("<code>", text.split('class="helpers p-ids"')[0].split("</header>")[1],
                             "no code-like ids in the parents' cells (F9)")
            self.assertIn("<details>", text.split('class="helpers p-ids"')[1])
        for s in ("arabic", "islamic", "science", "history", "mathematics", "civic", "geography", "french"):
            self.assertIn('data-subject="%s"' % s, c)
        self.assertRegex(c, r'<div class="p-big"><bdi dir="ltr"><b>1</b><span> / \d+</span>')

    def test_numbers_keep_their_digit_groups(self):
        """'9 999' in a right-to-left title: a no-break space between the groups (one number, never '999 9' or split
        across lines) (M3)."""
        self.assertEqual(R.text("الأَعْدادُ إِلى 9 999"), "الأَعْدادُ إِلى 9\u00a0999")
        self.assertEqual(R.text("12 345 678 et 3 4 <b>"), "12\u00a0345\u00a0678 et 3 4 &lt;b&gt;")
        res = R.build(self.tmp)
        c = res["texts"]["site/coverage.html"]
        self.assertIn("9\u00a0999", c)
        self.assertNotRegex(c, r"\d \d{3}(?!\d)")

    def test_kind_names_come_from_the_tree_built(self):
        """The kinds of exercise are named from the built tree's components/ (the kit's when it has none), read on
        every build: never another tree's, never stale (F10)."""
        names = R.component_names(self.tmp)  # no components/ here: the kit's own
        self.assertEqual(names["sequence"]["en"], "I put in order")
        comp = os.path.join(self.tmp, "components", "sequence")
        os.makedirs(comp)
        with open(os.path.join(comp, "component.json"), "w", encoding="utf-8") as fh:
            json.dump({"verb": {"ar": "أ", "fr": "f", "en": "Line them up"}}, fh)
        self.assertEqual(R.component_names(self.tmp), {"sequence": {"ar": "أ", "fr": "f", "en": "Line them up"}})
        with open(os.path.join(comp, "component.json"), "w", encoding="utf-8") as fh:
            json.dump({"verb": {"en": "Changed"}}, fh)
        self.assertEqual(R.component_names(self.tmp)["sequence"]["en"], "Changed")
        self.assertEqual(R.component_names(ROOT)["sequence"]["en"], "I put in order")

    def test_french_spacing(self):
        """French text: a narrow no-break space before : ; ? ! and inside « », never in code (m6)."""
        self.assertEqual(R.fr_text("Prête ? « Oui » : non ; si !"), "Prête\u202f? «\u202fOui\u202f»\u202f: non\u202f; si\u202f!")
        self.assertEqual(R.fr_typography('<p title="a : b">x : y <code>a : b</code></p>'),
                         '<p title="a\u202f: b">x\u202f: y <code>a : b</code></p>')
        res = R.build(self.tmp)
        fr = part(res["texts"]["site/index.html"], "fr")
        self.assertNotRegex(re.sub(r"<(code|pre)\b.*?</\1>", "", fr, flags=re.S), r" [:;?!»]|« ")

    def test_empty_gallery(self):
        shutil.rmtree(os.path.join(self.tmp, "packs"))
        res = R.build(self.tmp)
        g = res["texts"]["site/index.html"]
        self.assertIn('class="p-empty"', g)
        self.assertIn("No shared lessons yet", part(g, "en"))
        self.assertNotIn('class="p-grid"', g)
        self.assertIn('href="../guides/assistant.html"', g)

    def test_counts_in_arabic(self):
        self.assertEqual([R.count(n, "ar", "q") for n in (1, 2, 3, 10, 11, 36, 100, 103, 111)],
                         ["سؤال واحد", "سؤالان", "3 أسئلة", "10 أسئلة", "11 سؤالًا", "36 سؤالًا", "100 سؤال",
                          "103 أسئلة", "111 سؤالًا"])
        self.assertEqual((R.count(1, "en", "q"), R.count(2, "en", "q"), R.count(0, "fr", "unit")),
                         ("1 question", "2 questions", "0 unité"))

    def test_with_a_repository_the_pages_link_to_the_offer_form(self):
        with open(os.path.join(self.tmp, "app", "config.js"), "w", encoding="utf-8") as fh:
            fh.write('(function(r){ var S = r.SLK = r.SLK || {}; S.config = { repo: "my-org/kit", '
                     'pages: "https://my-org.github.io/kit" }; })(this);\n')
        cfg = R.read_config(self.tmp)
        self.assertEqual(cfg, {"repo": "my-org/kit", "pages": "https://my-org.github.io/kit/"})
        res = R.build(self.tmp)
        self.assertIn("https://github.com/my-org/kit/issues/new?template=offer-lesson.yml", res["texts"]["site/index.html"])
        self.assertIn("https://github.com/my-org/kit/blob/main/CONTRIBUTING.md#add-a-lesson", res["texts"]["site/coverage.html"])


class TestRepoState(unittest.TestCase):
    def test_the_generated_files_are_current(self):
        r = slk("registry", "check")
        self.assertEqual(r.returncode, 0, "run: python3 slk.py registry build\n" + r.stdout)

    def test_config_is_the_one_place_for_the_repository(self):
        cfg = R.read_config(ROOT)
        self.assertEqual(set(cfg), {"repo", "pages"})
        text = read(os.path.join(ROOT, "app", "config.js"))
        self.assertIn("SLK.config = {", text)
        for f in ("README.md", "CONTRIBUTING.md"):
            self.assertIn("app/config.js", read(os.path.join(ROOT, f)), f + " says where to set the repository")

    def test_contributing_has_a_short_add_a_lesson_path(self):
        text = read(os.path.join(ROOT, "CONTRIBUTING.md"))
        m = re.search(r"## Add a lesson\n(.*?)\n## ", text, re.S)
        self.assertIsNotNone(m)
        part = m.group(1)
        for need in ("packs/<country>/<grade>/<subject>/<unit>/lesson.json", "card --lesson", "slk.py check",
                     "slk.py pack check", "slk.py registry build", "CC BY-SA 4.0", "pull request", "Offer",
                     "first person", "curricula/"):
            self.assertIn(need, part, need)
        self.assertIn("MIT", text)
        self.assertIn("MIT", read(os.path.join(ROOT, "LICENSE")))
        self.assertLess(len(part), 5000, "short enough for a cheap model")


# third-party actions are pinned to a full commit, with the tag it was taken from in a comment (F47)
PINNED = r"^actions/[a-z-]+@[0-9a-f]{40} # v\d+$"


class TestGithubFiles(unittest.TestCase):
    """No YAML parser in the standard library: plain text checks of what matters."""

    def wf(self, name):
        return read(os.path.join(ROOT, ".github", "workflows", name))

    def test_ci_workflow(self):
        t = self.wf("ci.yml")
        self.assertRegex(t, r"(?m)^  pull_request:")
        self.assertNotRegex(t, r"(?m)^[^#]*pull_request_target", "never pull_request_target (only in a comment)")
        self.assertRegex(t, r"(?m)^permissions:\n  contents: read\s*$")
        self.assertIn("run: python3 slk.py ci", t)
        self.assertIn('python-version: "3.9"', t)
        self.assertIn('node-version: "20"', t)
        self.assertNotIn("secrets.", t)
        for use in re.findall(r"uses: (\S+.*)", t):
            self.assertRegex(use, PINNED, use)

    def test_pages_workflow(self):
        t = self.wf("pages.yml")
        self.assertRegex(t, r"(?m)^  push:\n    branches: \[main\]")
        self.assertNotIn("pull_request", t)
        self.assertIn("run: python3 slk.py registry build", t)
        # packs/ is copied file by file from `registry files` (data only: F30), never whole
        self.assertIn("cp -R app site assets guides _site/", t)
        self.assertNotRegex(t, r"cp -R[^\n]*\bpacks\b")
        self.assertIn("python3 slk.py registry files |", t)
        self.assertIn("run: python3 slk.py registry check", t)
        self.assertRegex(t, r"(?m)^permissions: \{\}$")
        self.assertIn("pages: write", t)
        self.assertIn("id-token: write", t)
        uses = re.findall(r"uses: (\S+.*)", t)
        for need in ("actions/configure-pages", "actions/upload-pages-artifact", "actions/deploy-pages"):
            self.assertTrue(any(u.startswith(need + "@") for u in uses), need)
        for use in uses:
            self.assertRegex(use, PINNED, use)

    def test_issue_forms_hold_the_fields_the_app_fills(self):
        d = os.path.join(ROOT, ".github", "ISSUE_TEMPLATE")
        for kind, spec in R.ISSUE.items():
            form = read(os.path.join(d, spec["template"]))
            for field in spec["fields"]:
                self.assertRegex(form, r"(?m)^    id: %s$" % field, "%s: %s" % (spec["template"], field))
        offer = read(os.path.join(d, "offer-lesson.yml"))
        self.assertIn("CC BY-SA 4.0", offer)
        self.assertIn("no child data", offer)
        self.assertRegex(offer, r"(?m)^    id: lesson$")
        report = read(os.path.join(d, "report-mistake.yml"))
        self.assertRegex(report, r"(?m)^    id: wrong$")
        self.assertIn("no child data", report)
        for f in (offer, report):
            self.assertRegex(f, r"(?m)^name: ")
            self.assertRegex(f, r"(?m)^body:$")


class TestCiCommand(unittest.TestCase):
    def test_ci_lists_every_check(self):
        r = slk("ci", "--list")
        self.assertEqual(r.returncode, 0, r.stderr)
        for step in ("node tests", "python tests", "bundle --check", "registry check", "guides --check",
                     "check packs/dz/3ap/history/t1-d1/lesson.json", "pack check packs/dz/3ap/history/t1-d1/lesson.json"):
            self.assertIn(step + ":", r.stdout)


class TestServeSharesLessons(unittest.TestCase):
    def test_serve_gives_packs_and_site_but_nothing_hidden(self):
        import slk_cmd_serve as SV
        tmp = tempfile.mkdtemp(prefix="slk-serve-")
        srv = SV.make_server(tmp, 0)
        th = threading.Thread(target=srv.serve_forever, daemon=True)
        th.start()
        port = srv.server_address[1]
        try:
            def get(path, host=None):
                c = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
                c.request("GET", path, headers={"Host": host or "127.0.0.1:%d" % port})
                r = c.getresponse()
                body = r.read()
                c.close()
                return r.status, body
            st, body = get("/packs/index.json")
            self.assertEqual(st, 200)
            self.assertEqual(json.loads(body.decode("utf-8"))["kind"], "index")
            self.assertEqual(get("/packs/dz/3ap/history/t1-d1/lesson.json")[0], 200)
            self.assertEqual(get("/site/index.html")[0], 200)
            self.assertEqual(get("/site/coverage.html")[0], 200)
            self.assertEqual(get("/packs/../slk.py")[0], 404)
            self.assertEqual(get("/curricula/dz-primary.json")[0], 404)
            self.assertEqual(get("/packs/.hidden")[0], 404)
            # F30: only data from packs/: a page, a script, an SVG or a link placed there is never served
            fake = tempfile.mkdtemp(prefix="slk-packs-")
            real = SV.STATIC["packs"]
            try:
                unit = os.path.join(fake, "dz", "3ap", "history", "t1-d1", "assets")
                os.makedirs(unit)
                for name in ("note.html", "x.svg", "ok.png"):
                    with open(os.path.join(unit, name), "w") as fh:
                        fh.write("<script>alert(1)</script>")
                with open(os.path.join(fake, "steal.html"), "w") as fh:
                    fh.write("<script>alert(1)</script>")
                os.symlink("/etc/hosts", os.path.join(unit, "hosts.png"))
                SV.STATIC["packs"] = fake
                for bad in ("/packs/steal.html", "/packs/dz/3ap/history/t1-d1/assets/note.html",
                            "/packs/dz/3ap/history/t1-d1/assets/x.svg", "/packs/dz/3ap/history/t1-d1/assets/hosts.png"):
                    self.assertEqual(get(bad)[0], 404, bad)
                self.assertEqual(get("/packs/dz/3ap/history/t1-d1/assets/ok.png")[0], 200)
            finally:
                SV.STATIC["packs"] = real
                shutil.rmtree(fake, ignore_errors=True)
            self.assertEqual(get("/packs/index.json", host="evil.example:%d" % port)[0], 403)
        finally:
            srv.shutdown()
            srv.server_close()
            shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
