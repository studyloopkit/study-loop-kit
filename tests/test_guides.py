"""The guides as web pages (guides/*.html, `python3 slk.py guides`): the Markdown converter escapes hostile text, every
heading is in the table of contents, links are rewritten, the parents' guide has its three languages (Arabic right to
left), the pages are current (--check), and the same strict CSP as the front page (stricter: no inline style)."""
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))

import slk_guides as G  # noqa: E402

PAGES = ("parents.html", "assistant.html", "contribute.html", "modules.html", "films.html")
GUIDE = {g["key"]: g for g in G.GUIDES}
HOSTILE = '<img src=x onerror="alert(1)"><script>alert(2)</script>'
VOID = {"meta", "link", "br", "hr", "img", "input", "source", "wbr", "path", "circle", "rect"}


def md(text, **kw):
    ctx = G.Ctx(G.link_rewriter(kw.pop("src", "CONTRIBUTING.md"), kw.pop("repo", "")), **kw)
    title, body = G.convert(text, ctx)
    return title, body, ctx


def read(name):
    with open(os.path.join(ROOT, "guides", name), encoding="utf-8") as f:
        return f.read()


class Tree(HTMLParser):
    """Tags must balance; collects ids, links, headings inside articles, TOC links, scripts, blocks."""

    def __init__(self):
        super().__init__()
        self.stack, self.errors, self.ids, self.links, self.scripts = [], [], set(), [], []
        self.heads, self.toc, self.blocks, self.styles = [], [], [], 0
        self.in_article = self.in_toc = 0

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if "style" in a:
            self.styles += 1
        if "id" in a:
            self.ids.add(a["id"])
        if tag == "a" and "href" in a:
            self.links.append(a["href"])
            if self.in_toc:
                self.toc.append(a["href"])
        if tag == "script":
            self.scripts.append(a.get("src"))
        if tag == "div" and "data-l" in a:
            self.blocks.append((a["data-l"], a.get("dir"), "hidden" in a))
        if tag == "article":
            self.in_article += 1
        if tag == "nav" and "g-toc" in (a.get("class") or "").split():
            self.in_toc += 1
        if tag in ("h2", "h3") and self.in_article:
            self.heads.append(a.get("id"))
        if tag not in VOID:
            self.stack.append(tag)

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        if not self.stack or self.stack[-1] != tag:
            self.errors.append("unexpected </%s> (open: %s)" % (tag, self.stack[-3:]))
            return
        self.stack.pop()
        if tag == "article":
            self.in_article -= 1
        if tag == "nav" and self.in_toc:
            self.in_toc -= 1


def tree(text):
    t = Tree()
    t.feed(text)
    t.close()
    return t


class Converter(unittest.TestCase):
    def test_hostile_text_never_becomes_markup(self):
        text = "\n".join([
            "# Title " + HOSTILE,
            "", "Para " + HOSTILE + " **bold " + HOSTILE + "** `code " + HOSTILE + "`",
            "", "## Head " + HOSTILE,
            "", "- item " + HOSTILE, "  - nested " + HOSTILE,
            "", "| a | b |", "|---|---|", "| " + HOSTILE + " | `x \\| y` |",
            "", "> quote " + HOSTILE,
            "", "```html", HOSTILE, "```",
            "", "[link " + HOSTILE + "](javascript:alert(3)) [d](data:text/html,x) [v](vbscript:x) [s](//evil.example/x)",
            "", '<div dir="rtl" onclick="alert(4)">', "", "inside", "", "</div>",
            "", '<details open><summary>x</summary></details>', "",
            '<div dir="rtl">', "", "« " + HOSTILE + " »", "", "</div>",
        ])
        title, body, _ = md(text, chips=True)
        self.assertEqual(title, "Title " + HOSTILE)  # plain text: the page escapes it
        page = G.page(GUIDE["contribute"], text)
        out = body + page.split("<body", 1)[1].split('<script src="../app/config.js">')[0]
        self.assertIn('<a href="../index.html#en-guides" aria-current="page">', page)  # the site's bar: Guides
        for bad in ("<img", "<script", "<details open", "<summary>x", "onclick=\"", "javascript:", "data:text", "vbscript:",
                    "//evil"):
            self.assertNotIn(bad, out, bad)
        self.assertIn("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;", body)
        self.assertIn('<div dir="rtl">', body)  # the one raw block the docs use
        self.assertIn('<code class="nw">x | y</code>', body)
        self.assertEqual(tree("<div>" + body + "</div>").errors, [])

    def test_blocks(self):
        text = "\n".join([
            "Intro *it* and **bold** and `a<b>` and \\*not italic\\* and snake_case_name.",
            "", "## Steps", "", "3. three", "4. four", "   - sub a", "   - sub b", "",
            "## Code", "", "1. Run:", "", "   ```bash", "   python3 slk.py ci   # all checks", "   ```", "",
            "   Then read it.", "2. Done", "",
            "- one", "  continued", "next paragraph at the margin", "",
            "> [!NOTE]", "> Mind this.", "", "---", "", "end",
        ])
        _, body, ctx = md(text)
        self.assertIn("<em>it</em>", body)
        self.assertIn("<strong>bold</strong>", body)
        self.assertIn('<code class="nw">a&lt;b&gt;</code>', body)
        self.assertIn("*not italic*", body)
        self.assertIn("snake_case_name", body)
        self.assertIn('<ol class="g-steps" start="3"><li data-n="3">three</li><li data-n="4">four\n<ul><li>sub a</li>'
                      "<li>sub b</li></ul></li></ol>", body)
        self.assertIn('<div class="g-code" data-lang="bash"><pre dir="ltr"><code><span class="ln">python3 slk.py ci   '
                      '<span class="c"># all checks</span></span></code></pre></div>', body)
        self.assertIn("<p>Then read it.</p>", body)  # still inside step 1 (indented)
        self.assertIn("<li>one\ncontinued</li></ul>\n<p>next paragraph at the margin</p>", body)
        self.assertIn('<blockquote class="g-callout note"><p class="g-callout-t">Note</p><p>Mind this.</p></blockquote>',
                      body)
        self.assertIn("<hr>", body)
        self.assertEqual([h[2] for h in ctx.headings], ["Steps", "Code"])
        self.assertEqual(body.count('<section class="g-part">'), 2)
        self.assertEqual(tree("<div>" + body + "</div>").errors, [])

    def test_parents_chips_and_lead_headings(self):
        text = "**Keep a backup:** «Settings» then « Save a copy ».\n\n**Every day**\n- Press **Start**, answer **alone**."
        _, body, ctx = md(text, chips=True, chip_bold=True, lead_heads=True, id_prefix="en-")
        self.assertEqual([(h[1], h[2]) for h in ctx.headings], [("en-keep-a-backup", "Keep a backup"),
                                                                 ("en-every-day", "Every day")])
        self.assertIn('<span class="key">Settings</span>', body)
        self.assertIn('<span class="key">Save a copy</span>', body)
        self.assertIn('<span class="key">Start</span>', body)
        self.assertIn("<strong>alone</strong>", body)  # a stressed word, not a button

    def test_links_are_rewritten(self):
        text = ("[contract](docs/ARCHITECTURE.md) [modules](components/README.md) [films](film/README.md#a-look) "
                "[parents](docs/PARENTS.md) [web](https://example.org/x) [here](#add-a-lesson) [out](../../etc/passwd)")
        _, body, _ = md(text, repo="owner/kit")
        self.assertIn('<a href="https://github.com/owner/kit/blob/main/docs/ARCHITECTURE.md">contract</a>', body)
        self.assertIn('<a href="modules.html">modules</a>', body)
        self.assertIn('<a href="films.html#a-look">films</a>', body)
        self.assertIn('<a href="parents.html">parents</a>', body)
        self.assertIn('<a href="https://example.org/x">web</a>', body)
        self.assertIn('<a href="#add-a-lesson">here</a>', body)
        self.assertNotIn("passwd\"", body)
        _, body, _ = md(text, repo="")
        # no repository: a file the Pages workflow does not publish would be a dead link, so it is text
        self.assertIn("<p>contract <a href=\"modules.html\">", body)
        self.assertNotIn("ARCHITECTURE.md", body)
        _, body, _ = md("[inbox](../inbox/README.md) [readme](../README.md) [me](../CONTRIBUTING.md) [app](../app/index.html)",
                        src="docs/PARENTS.md")
        self.assertNotIn("<a href=\"../inbox/", body)
        self.assertNotIn("<a href=\"../README.md", body)
        self.assertIn("inbox readme", body)
        self.assertIn('<a href="contribute.html">me</a>', body)
        self.assertIn('<a href="../app/index.html">app</a>', body)
        _, body, _ = md("[inbox](../inbox/README.md)", src="docs/PARENTS.md", repo="owner/kit")
        self.assertIn('<a href="https://github.com/owner/kit/blob/main/inbox/README.md">inbox</a>', body)

    def test_long_chips_count_letters_not_vowel_marks(self):
        short = "صُنْعُ دَرْسٍ مَعَ مُساعِدي"  # 17 letters, 27 with the vowel marks
        self.assertEqual(G._key(short), '<span class="key">%s</span>' % short)
        self.assertIn('class="key long"', G._key("A very long button name that runs past the limit"))

    def test_text_after_a_lead_heading_starts_with_a_capital(self):
        _, body, _ = md("**Creative film (optional):** if you ask for scenes.\n\n**Code:** `x` stays.", chips=True,
                        lead_heads=True)
        self.assertIn("<p>If you ask for scenes.</p>", body)
        self.assertIn('<p><code class="nw">x</code> stays.</p>', body)

    def test_split_needs_the_three_language_headings(self):
        with self.assertRaises(ValueError):
            G.split_langs("# x\n\n## In English\n\ntext")
        intro, parts = G.split_langs('# T\n\nIntro\n\n<div dir="rtl">\n\n## بالعربية\n\nنص\n\n</div>\n\n'
                                     "## En français\n\nTexte\n\n## In English\n\nText")
        self.assertNotIn("<div", intro)
        self.assertEqual({k: v.strip() for k, v in parts.items()}, {"ar": "نص", "fr": "Texte", "en": "Text"})

    def test_reading_time_in_western_digits(self):
        self.assertEqual(G.minutes_label(8, "ar"), "مدّة القراءة: 8 دقائق")
        self.assertEqual(G.minutes_label(12, "fr"), "12 min de lecture")
        self.assertEqual(G.reading_minutes("word " * 950), 5)


class Pages(unittest.TestCase):
    def test_pages_are_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "slk.py"), "guides", "--check"], cwd=ROOT,
                           capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_check_finds_a_stale_page(self):
        tmp = tempfile.mkdtemp(prefix="slk-guides-")
        try:
            run = lambda *a: subprocess.run([sys.executable, os.path.join(ROOT, "slk.py"), "guides", "--out", tmp] +
                                            list(a), cwd=ROOT, capture_output=True, text=True)
            self.assertEqual(run("--check").returncode, 1)
            self.assertEqual(os.listdir(tmp), [])  # --check writes nothing
            self.assertEqual(run().returncode, 0)
            self.assertEqual(sorted(os.listdir(tmp)), sorted(PAGES))
            self.assertEqual(run("--check").returncode, 0)
            with open(os.path.join(tmp, "films.html"), "a", encoding="utf-8") as f:
                f.write("<!-- edited by hand -->")
            r = run("--check")
            self.assertEqual(r.returncode, 1)
            self.assertIn("films.html", r.stdout)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    def test_strict_csp_and_no_inline_code(self):
        for name in PAGES:
            text = read(name)
            m = re.search(r'http-equiv="Content-Security-Policy" content="([^"]+)"', text)
            self.assertTrue(m, name)
            csp = m.group(1)
            self.assertIn("default-src 'none'", csp)
            self.assertIn("script-src 'self'", csp)
            self.assertIn("style-src 'self'", csp)
            self.assertNotIn("unsafe", csp)
            t = tree(text)
            self.assertEqual(t.errors, [], name)
            self.assertEqual(t.scripts, ["../assets/home/theme.js", "../app/config.js", "../assets/home/home.js"], name)
            self.assertEqual(t.styles, 0, name)
            self.assertNotIn("<style", text)
            self.assertNotRegex(text, r"<script>")
            self.assertNotRegex(text, r"\son[a-z]+=")
            self.assertNotRegex(text, "[٠-٩۰-۹]", name)  # Western digits

    def test_every_heading_is_in_the_contents(self):
        for name in PAGES:
            t = tree(read(name))
            self.assertTrue(all(t.heads), name)
            self.assertEqual(len(set(t.heads)), len(t.heads), name)
            self.assertEqual(sorted(h[1:] for h in t.toc), sorted(t.heads), name)
            self.assertTrue(t.heads, name)

    def test_a_page_without_contents_has_a_one_column_layout(self):
        """No contents list: the article must not land in the list's narrow column."""
        for name in PAGES:
            text = read(name)
            for m in re.finditer(r'<div class="wrap g-layout( no-toc)?"[^>]*>\n(<nav class="g-toc")?', text):
                self.assertTrue(bool(m.group(1)) != bool(m.group(2)), (name, m.group(0)))
        page = G.page(GUIDE["modules"], "# T\n\nNo sections at all.\n")
        self.assertIn('class="wrap g-layout no-toc"', page)
        self.assertNotIn('class="g-toc"', page)
        with open(os.path.join(ROOT, "assets", "home", "site.css"), encoding="utf-8") as f:
            self.assertIn(".g-layout.no-toc{grid-template-columns:minmax(0,1fr)}", f.read())

    def test_the_top_bar_sticks_to_the_whole_page(self):
        """position:sticky cannot leave its parent: every bar's language block takes no box (display:contents)."""
        with open(os.path.join(ROOT, "assets", "home", "site.css"), encoding="utf-8") as f:
            self.assertIn(".g-page>div[data-l]{display:contents}", f.read())
        for name in PAGES:
            body = read(name).split('<body class="g-page">', 1)[1]
            for m in re.finditer(r'<header class="bar">', body):
                before = body[:m.start()]
                # the bar opens its language block, which sits directly in <body> (not inside <main> or another div)
                self.assertRegex(before, r'(^|\n)<div data-l="[a-z]{2}"[^>]*>\n$', name)
                self.assertEqual(before.count("<main"), before.count("</main>"), name)

    def test_inline_code_has_no_ligatures(self):
        with open(os.path.join(ROOT, "assets", "home", "site.css"), encoding="utf-8") as f:
            css = f.read()
        for sel in (".g-prose :not(pre)>code{", ".g-code pre{"):
            rule = css[css.index(sel):css.index("}", css.index(sel))]
            self.assertLess(rule.index("font:"), rule.index('font-feature-settings:"calt" 0,"liga" 0'), sel)
            self.assertIn("font-variant-ligatures:none", rule, sel)

    def test_no_lowercase_sentence_after_a_heading(self):
        for name in PAGES:
            for m in re.finditer(r"</h2>\s*<p>((?:<[^>]+>)*)([^<]{0,3})", read(name)):
                if "<code" in m.group(1):
                    continue
                first = next((c for c in m.group(2) if c.isalpha()), "")
                self.assertFalse(first.islower(), (name, m.group(0)))

    def test_every_local_link_exists_and_is_published(self):
        with open(os.path.join(ROOT, ".github", "workflows", "pages.yml"), encoding="utf-8") as f:
            wf = f.read()
        self.assertIn("cp -R %s _site/" % " ".join(d.rstrip("/") for d in G.PUBLISHED_DIRS), wf)
        for f in G.PUBLISHED_FILES:  # each single file the guides may link to is copied by the workflow
            self.assertRegex(wf, r"cp [^\n]*\b%s\b" % re.escape(f) if "/" not in f else
                             r"cp %s _site/%s/" % (re.escape(f), re.escape(f.rsplit("/", 1)[0])), f)
        for name in PAGES:
            t = tree(read(name))
            for href in t.links:
                if href == "#":  # the GitHub link, filled by home.js once app/config.js names the repository
                    continue
                if href.startswith("#"):
                    self.assertIn(href[1:], t.ids, (name, href))
                    continue
                if href.startswith(("https://", "mailto:", "?")):
                    continue
                path = os.path.normpath(os.path.join("guides", href.split("#")[0])).replace(os.sep, "/")
                self.assertTrue(os.path.exists(os.path.join(ROOT, path)), (name, href))
                self.assertTrue(path in G.PUBLISHED_FILES or (path + "/").startswith(G.PUBLISHED_DIRS) or path == ".",
                                "not on the published site: %s in %s" % (href, name))

    def test_parents_guide_has_three_languages(self):
        text = read("parents.html")
        t = tree(text)
        self.assertEqual(t.blocks, [("ar", "rtl", False), ("fr", "ltr", True), ("en", "ltr", True)])
        self.assertEqual(text.count('class="g-toc"'), 3)
        self.assertIn('<div class="wrap g-layout" lang="ar" dir="rtl">', text)
        self.assertIn('id="ar-مرة-واحدة-في-البداية"', text)
        self.assertIn('id="fr-une-seule-fois-au-début"', text)
        self.assertIn('id="en-once-at-the-start"', text)
        self.assertIn('<span class="key">لِنَبْدَأ</span>', text)
        self.assertIn('<span class="key">Commencer</span>', text)
        self.assertIn('<span class="key">Start</span>', text)
        self.assertNotIn('href="../inbox/README.md"', text)  # not published: text until a repository is named
        self.assertNotIn("words in quotes", text)  # the hero's tip says how buttons look (framed keys)
        self.assertIn('<code class="nw">#open=…</code>', text.split('data-l="fr"')[0])  # Arabic part: code, like FR / EN

    def test_assistant_guide_has_three_languages(self):
        """docs/ASSISTANT.md -> guides/assistant.html: the quickest start with a coding assistant on a computer, in the
        three languages (Arabic right to left): open the assistant, paste ONE message (SETUP.md does the rest), give it
        the photos. The manual commands come last, for the curious; no ZIP for the parent."""
        text = read("assistant.html")
        t = tree(text)
        self.assertEqual(t.blocks, [("ar", "rtl", False), ("fr", "ltr", True), ("en", "ltr", True)])
        self.assertEqual(text.count('class="g-toc"'), 3)
        self.assertIn('<div class="wrap g-layout" lang="ar" dir="rtl">', text)
        for hid in ("ar-1-افتحوا-مساعدكم", "ar-2-الصقوا-رسالة-واحدة", "fr-1-ouvrez-votre-assistant",
                    "fr-2-collez-un-seul-message", "en-1-open-your-assistant", "en-2-paste-one-message", "ar-الخصوصية",
                    "fr-confidentialité", "en-privacy", "ar-للفضوليين-الخطوات-باليد",
                    "fr-pour-les-curieux-le-faire-à-la-main", "en-for-the-curious-doing-it-by-hand"):
            self.assertIn('id="%s"' % hid, text)
        parts = {lang: text[text.index('<div data-l="%s"' % lang):] for lang in ("ar", "fr", "en")}
        parts = {"ar": parts["ar"][:parts["ar"].index('<div data-l="fr"')],
                 "fr": parts["fr"][:parts["fr"].index('<div data-l="en"')], "en": parts["en"]}
        zip_url = "https://github.com/studyloopkit/study-loop-kit/archive/refs/heads/main.zip"
        repo = "https://github.com/studyloopkit/study-loop-kit"
        for lang, part in parts.items():
            self.assertNotIn(zip_url, part, lang)
            for name in ("Claude Code", "Codex", "Antigravity", "Cursor", "AGENTS.md", "CLAUDE.md", "Python 3.9",
                         "python3 slk.py check", "python3 slk.py serve", "http://127.0.0.1:8765/app/", "SETUP.md",
                         "python3 slk.py install", "~/.claude/skills", "~/.agents/skills", "~/.gemini/config/skills"):
                self.assertIn(name, part, (lang, name))
            self.assertIn('class="g-tip"', part, lang)  # framed words are the app's buttons
            # where to get an assistant, the approval prompts (answer Yes / Allow), "open Study Loop" next time
            for needed in ('href="https://claude.ai/download"', "Allow", "Documents"):
                self.assertIn(needed, part, (lang, needed))
            # commands and private folder names only in the last part, for the curious
            before = part[:part.index('id="%s-%s"' % (lang, {"ar": "للفضوليين-الخطوات-باليد",
                                                             "fr": "pour-les-curieux-le-faire-à-la-main",
                                                             "en": "for-the-curious-doing-it-by-hand"}[lang]))]
            for bad in ("slk.py", "127.0.0.1", "subjects/", "inbox/"):
                self.assertNotIn(bad, before, (lang, bad))
            # git clone only in the last part, for the curious (the parent never needs it)
            self.assertEqual(part.count("git clone"), 1, lang)
            curious = part[part.index('id="%s-%s"' % (lang, {"ar": "للفضوليين-الخطوات-باليد",
                                                             "fr": "pour-les-curieux-le-faire-à-la-main",
                                                             "en": "for-the-curious-doing-it-by-hand"}[lang])):]
            self.assertIn("git clone %s ~/StudyLoop" % repo, curious, lang)
            self.assertNotIn("inbox/</code> and say", part)
        self.assertIn('href="%s/blob/main/SETUP.md"' % repo, text)
        # the app's own button names, as keys, in each language (app/ui/i18n.js)
        self.assertIn('<span class="key">دُروسٌ في هذا المُجَلَّد</span>', parts["ar"])
        self.assertIn('<span class="key">حِفْظٌ في مِلَفّ</span>', parts["ar"])
        self.assertIn('<span class="key">Leçons de ce dossier</span>', parts["fr"])
        self.assertIn('<span class="key">Enregistrer dans un fichier</span>', parts["fr"])
        self.assertIn('<span class="key">Lessons in this folder</span>', parts["en"])
        self.assertIn('<span class="key">Save as a file</span>', parts["en"])
        # the one message, as the front page gives it, with the same Copy button (home.js button[data-copy])
        says = {"ar": ("ثبّتْ لي حلقة المراجعة من", "واتّبعْ ملفّ", "نُسخ ✓", "نسخ"),
                "fr": ("Installe-moi Study Loop depuis", "et suis son fichier", "Copié ✓", "Copier"),
                "en": ("Install Study Loop for me from", "and follow its", "Copied ✓", "Copy")}
        for lang, (say, mid, done, label) in says.items():
            self.assertIn('<div class="say g-say"><q id="%s-say">%s <code>%s</code> %s <code class="nw">SETUP.md</code>'
                          % (lang, say, repo, mid), parts[lang], lang)
            self.assertIn('</q><button type="button" class="copy" data-copy="%s-say" data-done="%s">%s</button></div>'
                          % (lang, done, label), parts[lang], lang)
            self.assertEqual(parts[lang].count('class="say g-say"'), 1, lang)
        self.assertIn('<script src="../assets/home/home.js"></script>', text)
        # the message on the front page and in the guide is the same text (what the copy buttons copy)
        with open(os.path.join(ROOT, "index.html"), encoding="utf-8") as fh:
            home = fh.read()
        for lang in ("ar", "fr", "en"):
            q_home = re.sub(r"<[^>]+>", "", re.search(r'<q id="%s-say">(.*?)</q>' % lang, home, re.S).group(1))
            q_guide = re.sub(r"<[^>]+>", "", re.search(r'<q id="%s-say">(.*?)</q>' % lang, parts[lang], re.S).group(1))
            self.assertEqual(q_home, q_guide, lang)
        # sentences to say are dashed keys, not English quotes in Arabic and French (m6, F5)
        self.assertIn('<span class="key say">اصنع فيلم الدرس</span>', parts["ar"])
        self.assertIn('<span class="key say">fais le film de la leçon</span>', parts["fr"])
        self.assertIn('<span class="key say">update Study Loop</span>', parts["en"])
        self.assertIn("<li>Open Study Loop</li>", parts["en"])
        self.assertIn("<li>افتح حلقة المراجعة</li>", parts["ar"])
        self.assertIn("<li>Ouvre Study Loop</li>", parts["fr"])
        for lang in ("ar", "fr"):
            self.assertNotRegex(parts[lang], "[“”]", lang)
        # the serve command names its folder (answers in the private subjects/, never at the kit's root: F3)
        for lang, folder in (("ar", "&lt;المادّة&gt;"), ("fr", "&lt;matière&gt;"), ("en", "&lt;subject&gt;")):
            self.assertIn("python3 slk.py serve subjects/%s" % folder, parts[lang], lang)
            self.assertIn('id="%s"' % G.ready_anchor(lang), parts[lang], lang)  # the gallery cards link here
        # French spacing: a narrow no-break space before the colon, inside « »
        self.assertIn("Ce qu’il faut", parts["fr"])
        self.assertNotRegex(re.sub(r"<(code|pre)\b.*?</\1>", "", parts["fr"], flags=re.S), r"[^\S\u202f][:;?!»]|«[^\S\u202f]")
        # "it opens the app in your browser" is a promise SETUP.md keeps (F2 was: the kit alone never opened it)
        with open(os.path.join(ROOT, "SETUP.md"), encoding="utf-8") as fh:
            setup = fh.read()
        for opener in ("macOS `open <url>`", "Start-Process <url>", "xdg-open <url>"):
            self.assertIn(opener, setup)

    def test_assistant_guide_matches_the_kit(self):
        """What the guide tells a parent to run exists: the commands, the install options, the folders."""
        with open(os.path.join(ROOT, "docs", "ASSISTANT.md"), encoding="utf-8") as f:
            md_text = f.read()
        import slk_cmd_install as I
        import slk_cmd_serve as SV
        self.assertEqual([t[0] for t in I.TARGETS], ["claude", "agents", "antigravity", "cursor"])
        # the folders the guide names are the ones `install` writes by default (home folder)
        for _, home_sub, _, _, default, _ in I.TARGETS:
            if default:
                self.assertEqual(md_text.count("`~/%s`" % home_sub.replace(os.sep, "/")), 3, home_sub)
        with tempfile.TemporaryDirectory() as tmp:
            r = subprocess.run([sys.executable, os.path.join(ROOT, "slk.py"), "install", "--home", tmp, "--dry-run"],
                               cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        for sub in ((".claude", "skills"), (".agents", "skills"), (".gemini", "config", "skills")):
            self.assertIn(os.path.join(*sub), r.stdout)
        self.assertIn("study-loop", r.stdout)
        for f in ("AGENTS.md", "CLAUDE.md", "skills/study-loop/SKILL.md", "inbox/README.md"):
            self.assertTrue(os.path.isfile(os.path.join(ROOT, f)), f)
        for f in ("AGENTS.md", "CLAUDE.md"):
            with open(os.path.join(ROOT, f), encoding="utf-8") as fh:
                self.assertIn("skills/study-loop/SKILL.md", fh.read(), f)
        self.assertIn("inbox", SV.SKIP_DIRS)  # photos in inbox/ are never listed as lessons
        with open(os.path.join(ROOT, "tools", "slk_cmd_serve.py"), encoding="utf-8") as fh:
            serve = fh.read()
        # what `serve` prints, by running it (port 0: any free port), and its default port
        with tempfile.TemporaryDirectory() as tmp:
            p = subprocess.Popen([sys.executable, os.path.join(ROOT, "slk.py"), "serve", tmp, "--port", "0"], cwd=ROOT,
                                 stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
            try:
                line = p.stdout.readline().strip()
            finally:
                p.terminate()
                p.wait(timeout=10)
                p.stdout.close()
                p.stderr.close()
        self.assertRegex(line, r"^Study Loop app: http://127\.0\.0\.1:\d+/app/$")
        import argparse
        ap = argparse.ArgumentParser()
        SV._add_args(ap)
        self.assertEqual(ap.parse_args([]).port, 8765)
        # the kit's private folders are ignored by git, also in a clone the assistant writes into (F3, F7)
        r = subprocess.run(["git", "check-ignore", "--no-index", "subjects/history/page1.jpg",
                            "subjects/history/t1/lesson.json", "subjects/history/ROUND-NOTES.md", "evidence.jsonl",
                            "inbox/page1.jpg", ".agents/skills/study-loop/SKILL.md"], cwd=ROOT, capture_output=True, text=True)
        if r.returncode in (0, 1):  # 128: git is missing, or this copy is not a repository
            self.assertEqual(sorted(r.stdout.split()), sorted([
                "subjects/history/page1.jpg", "subjects/history/t1/lesson.json", "subjects/history/ROUND-NOTES.md",
                "evidence.jsonl", "inbox/page1.jpg", ".agents/skills/study-loop/SKILL.md"]))
            r = subprocess.run(["git", "check-ignore", "--no-index", "subjects/_template/sources/book/.gitkeep"],
                               cwd=ROOT, capture_output=True, text=True)
            self.assertEqual(r.returncode, 1, "the template stays tracked")
        with open(os.path.join(ROOT, "app", "ui", "i18n.js"), encoding="utf-8") as fh:
            i18n = fh.read()
        for label in ("دُروسٌ في هذا المُجَلَّد", "Leçons de ce dossier", "Lessons in this folder", "حِفْظٌ في مِلَفّ",
                      "Enregistrer dans un fichier", "Save as a file", "فَتْحُ مِلَفّ", "Ouvrir un fichier", "Open a file"):
            self.assertIn('"%s"' % label, i18n, label)
        self.assertTrue(os.path.isfile(os.path.join(ROOT, "inbox", ".gitignore")))

    def test_code_chips_read_in_order(self):
        """A code chip is right to left only for Arabic words alone: a path or a command with an Arabic part stays left
        to right, or `subjects/<المادّة>/` would show as `/<المادّة>/subjects` (M2). Short ones never break (m5)."""
        for name in ("parents.html", "assistant.html", "contribute.html", "modules.html", "films.html"):
            text = read(name)
            for body in re.findall(r'<code dir="rtl"[^>]*>(.*?)</code>', text):
                self.assertNotRegex(body, "[A-Za-z/]", (name, body))
        ctx = G.Ctx(lambda u: u)
        self.assertEqual(G.inline("`subjects/<المادّة>/`", ctx), '<code dir="ltr" class="nw">subjects/&lt;المادّة&gt;/</code>')
        self.assertEqual(G.inline("`الأَعْداد`", ctx), '<code dir="rtl" class="nw">الأَعْداد</code>')
        long_cmd = "python3 slk.py install --project . --only agents --copy"
        self.assertEqual(G.inline("`%s`" % long_cmd, ctx), "<code>%s</code>" % long_cmd)

    def test_guides_share_the_site_bar_and_footer(self):
        """The guides' top bar and footer are the lesson pages' (tools/slk_registry.py): the same five pages, the
        same footer links (m10); the language links work without JavaScript (#<lang>-top)."""
        import slk_registry as R
        text = read("assistant.html")
        for lang in ("ar", "fr", "en"):
            for href, _, _ in R.site_menu(lang):
                self.assertIn('href="%s"' % href, text, (lang, href))
            for href, _ in R.footer_links(lang):
                self.assertIn('href="%s"' % href, text, (lang, href))
            self.assertIn('href="#%s-top" data-set-lang="%s"' % (lang, lang), text)
            self.assertIn('id="%s-top"' % lang, text)
        self.assertNotIn("Generated by", text)
        with open(os.path.join(ROOT, "assets", "home", "noscript.css"), encoding="utf-8") as fh:
            self.assertIn(".theme{display:none!important}", fh.read())  # no dead switch without JavaScript (m12)

    def test_english_guides_say_so_in_arabic_and_french(self):
        for name in ("contribute.html", "modules.html", "films.html"):
            text = read(name)
            self.assertIn('<div class="wrap g-layout" lang="en" dir="ltr">', text)
            self.assertIn("هذا الدليل بالإنجليزية فقط", text)
            self.assertIn("Ce guide n’existe qu’en anglais", text)
            self.assertEqual(text.count("data-theme-toggle"), 3)
            self.assertEqual(text.count('href="../index.html"'), 9)  # brand + menu + back, in each language
        self.assertIn('href="modules.html"', read("contribute.html"))
        self.assertIn('href="films.html"', read("contribute.html"))


if __name__ == "__main__":
    unittest.main()
