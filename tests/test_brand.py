"""The kit's brand mark (contract section 8.9 printing, 8.10 frames): slk_registry.brand / brand_url, the twin of
SLK.kit.brand / brandUrl, on the shared cases (tests/fixtures/brand/cases.json) and against the JavaScript itself;
the unit page's footer link (`slk.py make`); app/config.js inlined in the summary, sheet and film pages; and, with a
Chromium browser, the marks in a laid-out summary and a film's stills, with the same pages and breaks as without them
(app/config.js "pages" set to "" in the same page: no mark anywhere)."""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_chromium as C  # noqa: E402
import slk_cmd_make as MK  # noqa: E402
import slk_cmd_summary as SUM  # noqa: E402
import slk_film as F  # noqa: E402
import slk_registry as R  # noqa: E402

CASES = os.path.join(ROOT, "tests", "fixtures", "brand", "cases.json")
LESSON = os.path.join(ROOT, "packs", "dz", "3ap", "history", "t1-d1", "lesson.json")
SITE = "https://studyloopkit.org/"


def cases():
    with open(CASES, encoding="utf-8") as fh:
        return json.load(fh)["cases"]


class TestBrandHelper(unittest.TestCase):
    def test_shared_cases(self):
        self.assertGreaterEqual(len(cases()), 20)
        for c in cases():
            self.assertEqual(R.brand(c["pages"]), c["host"], c["pages"])
            self.assertEqual(R.brand_url(c["pages"]), c["url"], c["pages"])

    @unittest.skipUnless(shutil.which("node"), "no node")
    def test_same_answers_as_the_javascript(self):
        js = ("const vm=require('vm'),fs=require('fs'),p=require('path'),c=vm.createContext({});"
              "for(const f of ['slk.js','kit.js'])vm.runInContext(fs.readFileSync(p.join(%s,'app','core',f),'utf8'),c);"
              "const k=c.SLK.kit;process.stdout.write(JSON.stringify(JSON.parse(fs.readFileSync(%s,'utf8')).cases"
              ".map(x=>[k.brand(x.pages),k.brandUrl(x.pages)])));") % (json.dumps(ROOT), json.dumps(CASES))
        r = subprocess.run(["node", "-e", js], capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(json.loads(r.stdout), [[R.brand(c["pages"]), R.brand_url(c["pages"])] for c in cases()])

    def test_reads_app_config_by_default(self):
        with tempfile.TemporaryDirectory() as tmp:
            os.makedirs(os.path.join(tmp, "app"))
            conf = os.path.join(tmp, "app", "config.js")
            for pages, host in ((SITE, "studyloopkit.org"), ("", ""), ("https://my-org.github.io/kit/", "my-org.github.io")):
                with open(conf, "w", encoding="utf-8") as fh:
                    fh.write('SLK.config = { repo: "", pages: "%s" };\n' % pages)
                self.assertEqual(R.brand(root=tmp), host)
                self.assertEqual(R.brand_url(root=tmp), pages if host else "")
            os.remove(conf)
            self.assertEqual(R.brand(root=tmp), "", "no config.js: no mark")
        # the kit's own config gives a plain host (or "" in a fork without a site)
        self.assertRegex(R.brand(), r"^[a-z0-9.-]*$")


class TestPagesCarryTheMark(unittest.TestCase):
    def test_unit_page_footer_link(self):
        lesson = {"id": "dz/3ap/history/t1-d1", "title": "عنوان", "lang": "ar"}
        files = {"film": "film.html", "summary": "summary.pdf"}
        with mock.patch.object(R, "read_config", return_value={"repo": "", "pages": SITE}):
            page = MK.index_html(lesson, files, None, "/x")
        self.assertIn('<footer class="brand"><a href="https://studyloopkit.org/" dir="ltr" target="_blank" '
                      'rel="noopener">studyloopkit.org</a></footer>', page)
        with mock.patch.object(R, "read_config", return_value={"repo": "", "pages": ""}):
            page = MK.index_html(lesson, files, None, "/x")
        self.assertNotIn('class="brand"', page)
        self.assertNotIn("studyloopkit", page)

    def test_config_inlined_in_every_page_that_draws_a_mark(self):
        self.assertIn("app/config.js", SUM.PAGE_SCRIPTS)
        self.assertIn("app/config.js", F.PAGE_SCRIPTS)
        # before the scripts that call SLK.kit.brand() when the page lays itself out
        self.assertLess(SUM.PAGE_SCRIPTS.index("app/config.js"), SUM.PAGE_SCRIPTS.index("app/ui/paper.js"))
        self.assertLess(F.PAGE_SCRIPTS.index("app/config.js"), F.PAGE_SCRIPTS.index("app/ui/film.js"))


def _browser_works() -> bool:
    if not C.find() or os.environ.get("SLK_BROWSER_TESTS", "1") == "0":
        return False
    with tempfile.TemporaryDirectory() as tmp:
        page = os.path.join(tmp, "p.html")
        with open(page, "w") as fh:
            fh.write("<!doctype html><p>ok</p>")
        return C.pdf(page, os.path.join(tmp, "p.pdf"), budget_ms=1000)["ok"]


def with_pages(html: str, pages: str) -> str:
    """The same page with app/config.js's "pages" set to `pages` (the inlined config script only)."""
    head, sep, rest = html.partition("<script>/* app/config.js */")
    assert sep, "app/config.js is inlined"
    body, end, tail = rest.partition("</script>")
    body, n = re.subn(r'\bpages\s*:\s*"[^"]*"', 'pages: "%s"' % pages, body)
    assert n == 1
    return head + sep + body + end + tail


def flows(dom: str):
    """Every page's flow (what the layout measured and cut), and the footers' page numbers."""
    return (re.findall(r'<div class="page-flow">(.*?)</div><div class="page-foot', dom, re.S),
            re.findall(r'<span class="p-pnum"[^>]*>(.*?)</span>', dom))


@unittest.skipUnless(_browser_works(), "no Chromium browser that prints here")
class TestMarksInTheBrowser(unittest.TestCase):
    def test_summary_pages_marked_and_laid_out_the_same(self):
        with tempfile.TemporaryDirectory() as tmp:
            w = SUM.write_page(LESSON, os.path.join(tmp, "summary.html"), "pdf-brand1")
            self.assertTrue(w["ok"], w)
            with open(w["html"], encoding="utf-8") as fh:
                html = fh.read()
            doms = {}
            for name, pages in (("site", SITE), ("none", "")):
                p = os.path.join(tmp, name + ".html")
                with open(p, "w", encoding="utf-8") as fh:
                    fh.write(with_pages(html, pages))
                doms[name] = C.dom(p)["html"] or ""
            site, none = doms["site"], doms["none"]
            n = len(re.findall(r'<div class="page page-', site))
            self.assertGreaterEqual(n, 2)
            # every page: the host in its footer only, nothing over the content (no watermark)
            self.assertNotIn("p-wm", site)
            self.assertEqual(site.count('<span class="p-brand" dir="ltr">studyloopkit.org</span>'), n)
            self.assertEqual(site.count('<div class="page-foot p-branded">'), n)
            self.assertFalse(re.search(r'class="(p-brand|page-foot p-branded)"', none), "no mark without a site")
            # the same pages, the same breaks, the same numbers: the marks are never measured
            self.assertEqual(flows(site), flows(none))
            self.assertEqual(len(flows(site)[0]), n)
            # the phone view (under 700 px) ends with the link to the site
            self.assertIn('<p class="sm-brand"><a href="https://studyloopkit.org/" target="_blank" rel="noopener" '
                          'dir="ltr">studyloopkit.org</a></p>', site)
            self.assertFalse('class="sm-brand"' in none, "no link without a site")

    def test_film_stills_marked(self):
        import slk_cmd_film as CF
        with tempfile.TemporaryDirectory() as tmp:
            unit = os.path.join(tmp, "subjects", "history", "t1-d1")
            os.makedirs(unit)
            shutil.copy(LESSON, os.path.join(unit, "lesson.json"))
            with open(LESSON, encoding="utf-8") as fh:
                lid = json.load(fh)["id"]
            with open(os.path.join(unit, "film-script.json"), "w", encoding="utf-8") as fh:
                json.dump({"slk": 1, "kind": "script", "lesson": lid, "style": "chalkboard", "beats": [
                    {"id": "b1", "items": [], "text": "اليَوْمَ نَتَعَلَّمُ الحَدَث."},
                    {"id": "b2", "items": ["a1"], "text": "نُصَنِّفُ الأَحْداث."}]}, fh, ensure_ascii=False)
            import io
            from contextlib import redirect_stdout
            with redirect_stdout(io.StringIO()):
                CF.build(os.path.join(unit, "film-script.json"), voice=False)
            with open(os.path.join(unit, "film.html"), encoding="utf-8") as fh:
                html = fh.read()
            for pages, want in (("", False), (SITE, True)):
                p = os.path.join(unit, "f.html")
                with open(p, "w", encoding="utf-8") as fh:
                    fh.write(with_pages(html, pages))
                dom = C.dom(p, "sheet=1")["html"] or ""
                cells = len(re.findall(r'<figure class="fu-cell"', dom))
                self.assertGreaterEqual(cells, 2)
                marks = dom.count('<div class="fs-mark"><span class="fs-mark-in fs-mark-l" dir="ltr">studyloopkit.org</span></div>')
                self.assertEqual(marks, cells if want else 0, pages)
                # the stills' report counts the slide's letters only: the mark never makes a blank part look drawn
                rep = json.loads(re.search(r'<pre[^>]*id="fu-sheet-report"[^>]*>(.*?)</pre>', dom, re.S).group(1)
                                 .replace("&quot;", '"').replace("&amp;", "&"))
                if want:
                    self.assertEqual([r["letters"] for r in rep], [r["letters"] for r in self._last])
                self._last = rep


if __name__ == "__main__":
    unittest.main()
