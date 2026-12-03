"""The project's front page (index.html at the root): three full languages, strict CSP, every link and picture real,
and published by the Pages workflow."""
import os
import re
import struct
import unittest
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGE = os.path.join(ROOT, "index.html")
SECTIONS = ["top", "why", "how", "inside", "modules", "ai", "privacy", "join", "support", "status", "faq", "guides"]
# what .github/workflows/pages.yml publishes (folders copied whole, single files)
PUBLISHED_DIRS = ("app/", "site/", "assets/", "guides/")
PUBLISHED_FILES = ("CONTRIBUTING.md", "LICENSE", "docs/PARENTS.md", "index.html")
# the demo film in each hero (demo/README.md builds it): what the page and the published files must hold
DEMO = os.path.join(ROOT, "assets", "home", "demo")
DEMO_MAX_MP4 = 6 * 1024 * 1024
DEMO_MAX_POSTER = 80 * 1024


class Scan(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids, self.links, self.imgs, self.scripts, self.blocks = set(), [], [], [], []
        self.videos, self.tracks = [], []
        self.block = None
        self.depth = 0
        self.per = {}

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "div" and "data-l" in a and self.block is None:
            self.block, self.depth = a["data-l"], 0
            self.blocks.append((a["data-l"], a.get("lang"), a.get("dir")))
            self.per[self.block] = {"ids": set(), "links": [], "imgs": [], "videos": [], "tracks": []}
        if self.block is not None and tag == "div":
            self.depth += 1
        if "id" in a:
            self.ids.add(a["id"])
            if self.block:
                self.per[self.block]["ids"].add(a["id"])
        if tag == "a" and "href" in a:
            self.links.append(a)
            if self.block:
                self.per[self.block]["links"].append(a)
        if tag == "img":
            self.imgs.append(a)
            if self.block:
                self.per[self.block]["imgs"].append(a)
        if tag == "script":
            self.scripts.append(a)
        if tag in ("video", "track"):
            (self.videos if tag == "video" else self.tracks).append(a)
            if self.block:
                self.per[self.block][tag + "s"].append(a)

    def handle_endtag(self, tag):
        if self.block is not None and tag == "div":
            self.depth -= 1
            if self.depth == 0:
                self.block = None


def scan():
    with open(PAGE, encoding="utf-8") as f:
        text = f.read()
    s = Scan()
    s.feed(text)
    return text, s


def same_in_every_language(path, lang):
    """A per-language file (assets/home/demo/demo-ar.mp4) compared across the three blocks as one name."""
    return re.sub(r"-%s\." % lang, "-xx.", path)


def mp4_boxes(data, start=0, end=None):
    """[(type, payload start, payload end)] of the ISO-BMFF boxes in data[start:end]."""
    out, i, end = [], start, len(data) if end is None else end
    while i + 8 <= end:
        size, kind = struct.unpack(">I4s", data[i:i + 8])
        head = 8
        if size == 1:
            size, head = struct.unpack(">Q", data[i + 8:i + 16])[0], 16
        elif size == 0:
            size = end - i
        if size < head:
            break
        out.append((kind.decode("latin-1"), i + head, i + size))
        i += size
    return out


def mp4_info(path):
    """{order, duration, tracks: [(handler, codec, width, height)]} from the file's own boxes (stdlib only)."""
    with open(path, "rb") as f:
        data = f.read()
    top = mp4_boxes(data)
    info = {"order": [b[0] for b in top], "tracks": []}
    moov = [b for b in top if b[0] == "moov"][0]

    def child(box, kind):
        found = [b for b in mp4_boxes(data, box[1], box[2]) if b[0] == kind]
        return found[0] if found else None
    for b in mp4_boxes(data, moov[1], moov[2]):
        if b[0] == "mvhd":
            v = data[b[1]]
            scale, dur = (struct.unpack(">IQ", data[b[1] + 20:b[1] + 32]) if v == 1
                          else struct.unpack(">II", data[b[1] + 12:b[1] + 20]))
            info["duration"] = dur / float(scale)
        if b[0] == "trak":
            tkhd = child(b, "tkhd")
            w, h = struct.unpack(">II", data[tkhd[2] - 8:tkhd[2]])
            mdia = child(b, "mdia")
            hdlr = child(mdia, "hdlr")
            stsd = child(child(child(mdia, "minf"), "stbl"), "stsd")
            info["tracks"].append((data[hdlr[1] + 8:hdlr[1] + 12].decode("latin-1"),
                                   data[stsd[1] + 12:stsd[1] + 16].decode("latin-1"), w >> 16, h >> 16))
    return info


def webp_size(path):
    with open(path, "rb") as f:
        head = f.read(30)
    assert head[:4] == b"RIFF" and head[8:12] == b"WEBP", path
    if head[12:16] == b"VP8 ":
        w, h = struct.unpack("<HH", head[26:30])
        return w & 0x3FFF, h & 0x3FFF
    if head[12:16] == b"VP8X":
        return 1 + int.from_bytes(head[24:27], "little"), 1 + int.from_bytes(head[27:30], "little")
    raise AssertionError("unexpected WebP chunk in " + path)


def vtt_cues(path):
    with open(path, encoding="utf-8") as f:
        text = f.read()
    cues = re.findall(r"(\d\d):(\d\d):(\d\d)\.(\d{3}) --> (\d\d):(\d\d):(\d\d)\.(\d{3})", text)
    sec = lambda h, m, s, ms: int(h) * 3600 + int(m) * 60 + int(s) + int(ms) / 1000.0
    return text, [(sec(*c[:4]), sec(*c[4:])) for c in cues]


def local_target(href):
    if href.startswith(("http://", "https://", "#", "?", "mailto:")):
        return None
    return href.split("#")[0].split("?")[0]


class HomePage(unittest.TestCase):
    def test_three_languages_with_the_same_sections(self):
        _, s = scan()
        self.assertEqual([b[0] for b in s.blocks], ["ar", "fr", "en"])
        self.assertEqual(s.blocks[0][1:], ("ar", "rtl"))
        self.assertEqual(s.blocks[1][1:], ("fr", "ltr"))
        self.assertEqual(s.blocks[2][1:], ("en", "ltr"))
        for lang in ("ar", "fr", "en"):
            want = {lang + "-" + x for x in SECTIONS}
            self.assertEqual(want - s.per[lang]["ids"], set(), lang)
            self.assertEqual(len(s.per[lang]["imgs"]), len(s.per["ar"]["imgs"]), lang)
            self.assertEqual(sorted(same_in_every_language(local_target(a["href"]) or "", lang) for a in s.per[lang]["links"]),
                             sorted(same_in_every_language(local_target(a["href"]) or "", "ar") for a in s.per["ar"]["links"]), lang)

    def test_strict_csp_and_no_inline_script(self):
        text, s = scan()
        m = re.search(r'http-equiv="Content-Security-Policy" content="([^"]+)"', text)
        self.assertTrue(m)
        csp = m.group(1)
        self.assertIn("default-src 'none'", csp)
        self.assertIn("script-src 'self'", csp)
        self.assertNotIn("unsafe-eval", csp)
        self.assertIn("media-src 'self'", csp)  # the demo films and their captions
        self.assertNotRegex(csp, r"script-src[^;]*unsafe-inline")
        self.assertEqual([x.get("src") for x in s.scripts], ["assets/home/theme.js", "app/config.js", "assets/home/home.js"])
        self.assertIn('<link rel="stylesheet" href="assets/home/site.css">', text)
        self.assertNotRegex(text, r"<style>(?!div\[data-l\])")  # the look lives in assets/home/site.css
        self.assertNotRegex(text, r"\son[a-z]+=\"")  # no inline handlers
        self.assertNotIn("data:image", text)  # img-src 'self' only

    def test_every_link_and_picture_exists_and_is_published(self):
        _, s = scan()
        for a in s.links:
            href = a["href"]
            if href.startswith("#") and len(href) > 1:
                self.assertIn(href[1:], s.ids, href)
                continue
            path = local_target(href)
            if not path:
                continue
            self.assertTrue(os.path.isfile(os.path.join(ROOT, path)), href)
            self.assertTrue(path.startswith(PUBLISHED_DIRS) or path in PUBLISHED_FILES, "not published: " + href)
        for img in s.imgs:
            path = os.path.join(ROOT, img["src"])
            self.assertTrue(os.path.isfile(path), img["src"])
            self.assertLess(os.path.getsize(path), 80 * 1024, img["src"])
            self.assertTrue(img.get("alt"), img["src"])
            self.assertTrue(img.get("width") and img.get("height"), img["src"])

    def test_demo_film_in_every_hero(self):
        """Each language's hero: a watch button (a plain link, so it works without JS) to its own demo film, with
        captions on by default, a poster, nothing loaded before the click, and a download link."""
        text, s = scan()
        self.assertEqual(len(s.videos), 3)
        for lang in ("ar", "fr", "en"):
            part = text[text.index('<div data-l="%s"' % lang):]
            hero = part[part.index('<section class="hero">'):part.index("</section>")]
            base = "assets/home/demo/"
            self.assertIn('id="%s-demo"' % lang, hero, lang)
            self.assertEqual(hero.count('href="#%s-demo" data-demo' % lang), 1, lang)
            self.assertIn('class="btn primary"', hero[:hero.index("data-demo")], "the app stays the first button")
            (v,), (tr,) = s.per[lang]["videos"], s.per[lang]["tracks"]
            self.assertIn("controls", v)
            self.assertIn("playsinline", v)
            self.assertEqual(v.get("preload"), "none", lang)
            self.assertEqual(v.get("src"), base + "demo-%s.mp4" % lang)
            self.assertEqual(v.get("poster"), base + "poster-%s.webp" % lang)
            self.assertEqual((v.get("width"), v.get("height")), ("1280", "720"))
            self.assertIn(v.get("aria-labelledby"), s.per[lang]["ids"])
            self.assertEqual((tr.get("kind"), tr.get("srclang"), tr.get("src")), ("captions", lang, base + "demo-%s.vtt" % lang))
            self.assertIn("default", tr)
            self.assertTrue(tr.get("label"))
            dl = [a for a in s.per[lang]["links"] if a["href"] == base + "demo-%s.mp4" % lang]
            self.assertEqual(len(dl), 1, lang)
            self.assertIn("download", dl[0])

            mp4 = os.path.join(ROOT, v["src"])
            info = mp4_info(mp4)
            self.assertLessEqual(os.path.getsize(mp4), DEMO_MAX_MP4, mp4)
            self.assertLess(info["order"].index("moov"), info["order"].index("mdat"), "faststart: " + mp4)
            kinds = sorted((t[0], t[1]) for t in info["tracks"])
            self.assertEqual(kinds, [("soun", "mp4a"), ("vide", "avc1")], mp4)
            self.assertIn(("vide", "avc1", 1280, 720), info["tracks"], mp4)
            # the button and the caption say the film's real length (within 5 s)
            label = re.search(r'data-demo>.*?</svg>([^<]*)</a>', hero).group(1)
            said = int(re.search(r"(\d+)", label).group(1))
            self.assertLessEqual(abs(said - info["duration"]), 5, (lang, label, info["duration"]))
            self.assertIn(str(said), part[part.index('id="%s-demo-t"' % lang):][:80], lang)
            # the download link says the file's size
            mb = re.search(r'demo-%s\.mp4" download>[^<]*?(\d+[.,]\d)' % lang, hero).group(1)
            self.assertAlmostEqual(float(mb.replace(",", ".")), os.path.getsize(mp4) / 1e6, delta=0.06, msg=lang)

            poster = os.path.join(ROOT, v["poster"])
            self.assertLessEqual(os.path.getsize(poster), DEMO_MAX_POSTER, poster)
            self.assertEqual(webp_size(poster), (1280, 720), poster)

            vtt, cues = vtt_cues(os.path.join(ROOT, tr["src"]))
            self.assertTrue(vtt.startswith("WEBVTT"), lang)
            self.assertGreaterEqual(len(cues), 10, lang)
            self.assertNotRegex(vtt, "[٠-٩]")  # Western digits on screen
            for a, b in cues:
                self.assertLess(a, b, lang)
            self.assertLessEqual(cues[-1][1], info["duration"] + 0.5, lang)
            for f in (v["src"], v["poster"], tr["src"]):
                self.assertTrue(f.startswith(PUBLISHED_DIRS), f)
        self.assertEqual(sorted(os.listdir(DEMO)), sorted("%s-%s.%s" % (k, l, e) for l in ("ar", "fr", "en")
                                                           for k, e in (("demo", "mp4"), ("demo", "vtt"), ("poster", "webp"))))

    def test_demo_films_are_not_git_ignored(self):
        """.gitignore drops *.mp4 (renders); the published demo films are the exception, or Pages would not have them."""
        with open(os.path.join(ROOT, ".gitignore"), encoding="utf-8") as f:
            lines = [x.strip() for x in f.read().splitlines()]
        self.assertIn("!assets/home/demo/*.mp4", lines)
        self.assertGreater(lines.index("!assets/home/demo/*.mp4"), lines.index("*.mp4"))

    def test_github_links_wait_for_the_config(self):
        _, s = scan()
        gh = [a for a in s.links if "data-gh" in a]
        self.assertTrue(gh)
        for a in gh:
            self.assertIn("hidden", a, "a GitHub link stays hidden until app/config.js names the repository")

    def test_every_module_is_shown(self):
        text, _ = scan()
        comps = sorted(d for d in os.listdir(os.path.join(ROOT, "components"))
                       if os.path.isfile(os.path.join(ROOT, "components", d, "component.json")))
        for c in comps:
            self.assertEqual(text.count('src="assets/home/modules/%s.webp"' % c), 3, c)
        for d in os.listdir(os.path.join(ROOT, "film", "styles")):
            self.assertEqual(text.count('src="assets/home/film/look-%s.webp"' % d), 3, d)

    def test_theme_switch(self):
        text, _ = scan()
        self.assertEqual(text.count("data-theme-toggle"), 3)
        with open(os.path.join(ROOT, "assets", "home", "site.css"), encoding="utf-8") as f:
            css = f.read()
        self.assertIn(':root[data-theme="dark"]{', css)
        self.assertIn(':root:not([data-theme="light"])', css)

    def test_shared_stylesheet_fonts_exist(self):
        with open(os.path.join(ROOT, "assets", "home", "site.css"), encoding="utf-8") as f:
            css = f.read()
        urls = re.findall(r'url\("([^"]+)"\)', css)
        self.assertTrue(urls)
        for u in urls:
            self.assertTrue(os.path.isfile(os.path.join(ROOT, "assets", "home", u)), u)

    def test_guides_are_web_pages(self):
        """The front page's guide buttons open the guides/ pages (not raw Markdown, served as plain text)."""
        text, s = scan()
        self.assertNotIn("data-md", text)
        hrefs = [a["href"] for a in s.links]
        for page, n in (("guides/parents.html", 9), ("guides/contribute.html", 9), ("guides/modules.html", 6),
                        ("guides/films.html", 6)):
            self.assertEqual(hrefs.count(page), n, page)
        self.assertNotIn("CONTRIBUTING.md", hrefs)
        self.assertNotIn("docs/PARENTS.md", hrefs)

    def test_guides_section_presents_every_guide(self):
        """#<lang>-guides: a card per guide (written by `slk.py guides` from tools/slk_guides.py GUIDES) and a menu link."""
        import sys
        sys.path.insert(0, os.path.join(ROOT, "tools"))
        import slk_guides as G
        text, _ = scan()
        for lang in ("ar", "fr", "en"):
            part = text[text.index('<div data-l="%s"' % lang):]
            menu = part[part.index('class="menu"'):part.index("</nav>")]
            self.assertIn('href="#%s-guides"' % lang, menu, lang)
            sec = part[part.index('id="%s-guides"' % lang):part.index("<!-- /GUIDES %s -->" % lang)]
            for g in G.GUIDES:
                self.assertIn('href="guides/%s"' % g["out"], sec, (lang, g["key"]))
                self.assertIn("<b>%s</b>" % G.esc(g["menu"][lang]), sec, (lang, g["key"]))
                self.assertIn(G.esc(g["purpose"][lang]), sec, (lang, g["key"]))
        self.assertEqual(text.count('class="hguides"'), 3)
        self.assertNotRegex(text, "[٠-٩]")  # Western digits in the reading times

    def test_pages_workflow_publishes_the_front_page(self):
        with open(os.path.join(ROOT, ".github", "workflows", "pages.yml"), encoding="utf-8") as f:
            wf = f.read()
        self.assertIn("cp index.html _site/index.html", wf)
        self.assertIn("cp docs/PARENTS.md _site/docs/", wf)
        self.assertIn("cp -R app site assets guides _site/", wf)
        self.assertIn("python3 slk.py guides --check", wf)
        self.assertNotIn("http-equiv=\"refresh\"", wf)

    def test_gallery_pages_link_back_to_the_project(self):
        for name in ("index.html", "coverage.html"):
            with open(os.path.join(ROOT, "site", name), encoding="utf-8") as f:
                self.assertIn('href="../index.html"', f.read(), name)


if __name__ == "__main__":
    unittest.main()
