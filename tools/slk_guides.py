"""The project's guides as web pages (guides/*.html), written from the Markdown the repository keeps. Python 3.9 stdlib.

    python3 slk.py guides            write guides/parents.html, assistant.html, contribute.html, modules.html, films.html
    python3 slk.py guides --check    exit 1 when a page is stale (nothing written)

The published site served the guides as raw Markdown (plain text). These pages have the front page's look
(assets/home/site.css, the same top bar, light / dark, the ع / FR / EN switch from assets/home/home.js), a table of
contents, and the same strict CSP: no inline script, no inline style.

The converter reads a careful subset of Markdown and escapes everything else:
headings, paragraphs, ordered / unordered lists (nested by indentation), **bold**, *italic*, `code`, fenced code,
[links](url), tables, > blockquotes (and > [!NOTE] callouts), --- rules, and the raw `<div dir="rtl">` blocks the
docs use. Any other HTML is shown as text. Two deliberate choices: a line that starts at the margin ends a list (no
lazy continuation), and in the parents' guide a paragraph that opens with a bold lead ("**Keep a backup:** ...")
becomes a heading, so the guide gets a table of contents.

Links: a relative link to one of the guides' Markdown files goes to its guide page; another relative link goes to
https://github.com/<repo>/blob/main/<path> when app/config.js names a repository, else stays relative (from guides/).
Only http(s), mailto, relative and #anchor links are kept; any other scheme is shown as text.
"""
from __future__ import annotations

import html
import os
import posixpath
import re
import sys
import unicodedata
from typing import Any, Callable, Dict, List, Optional, Tuple

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if HERE not in sys.path:
    sys.path.insert(0, HERE)

LANGS = ("ar", "fr", "en")
OUT_DIR = "guides"
CSP = ("default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; "
       "base-uri 'none'; form-action 'none'")

ICONS = {
    "parents": '<path d="M8.5 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16.5 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM3 19.5c0-3 2.5-5.5 5.5-5.5s5.5 2.5 5.5 5.5M13.5 15.2c.9-.8 1.9-1.2 3-1.2 2.5 0 4.5 2 4.5 4.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    "contribute": '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
    "modules": '<rect x="4" y="4" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="13" y="4" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="4" y="13" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16.5 13.5v6M13.5 16.5h6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    "films": '<rect x="3" y="5" width="18" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 9.5v5l4.5-2.5z" fill="currentColor"/>',
    "assistant": '<rect x="4" y="4.5" width="16" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M2 19.5h20M8.5 8.5l2.5 2-2.5 2M12.5 12.5h3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
}

# what each page is made of; titles and one-line purposes in the three languages
GUIDES: List[Dict[str, Any]] = [
    {"key": "parents", "src": "docs/PARENTS.md", "out": "parents.html", "split": True,
     "title": {"ar": "دليل الأولياء: كيف يمرّ أسبوع",
               "fr": "Guide des parents : une semaine type",
               "en": "For parents: how a week looks"},
     "menu": {"ar": "دليل الأولياء", "fr": "Guide des parents", "en": "Parents’ guide"},
     "purpose": {"ar": "كلّ ما تحتاجونه لأسبوع مع التطبيق: الحلقة، والأوراق المطبوعة، والمساعد، والنسخة الاحتياطية.",
                 "fr": "Tout ce qu’il faut pour une semaine avec l’application : la boucle, les fiches imprimées, "
                       "l’assistant, la copie de sauvegarde.",
                 "en": "Everything for a week with the app: the loop, printed sheets, your assistant and backups."}},
    # the quickest start: a coding assistant on a computer opens the kit's folder (three languages, like the parents')
    {"key": "assistant", "src": "docs/ASSISTANT.md", "out": "assistant.html", "split": True, "chips": True, "say": True,
     "title": {"ar": "ابدؤوا الآن مع مساعدكم على الحاسوب",
               "fr": "Commencer avec votre assistant sur ordinateur",
               "en": "Start with your AI assistant on a computer"},
     "menu": {"ar": "ابدؤوا مع مساعدكم", "fr": "Avec votre assistant", "en": "With your assistant"},
     # (Arabic: the folder name between U+2066 and U+2069, so "inbox/" keeps its slash at the end in RTL text)
     "purpose": {"ar": "مع Claude Code أو Codex أو Antigravity أو Cursor، بلا نسخ ولصق: صور الكتاب في "
                       "\u2066inbox/\u2069 وجملة واحدة، فيكتب المساعد الدرس ويتحقّق منه ويشغّل التطبيق.",
                 "fr": "Avec Claude Code, Codex, Antigravity ou Cursor, sans copier-coller : les photos du livre dans "
                       "inbox/, une phrase, et l’assistant écrit la leçon, la vérifie et lance l’application.",
                 "en": "With Claude Code, Codex, Antigravity or Cursor, no copy and paste: book photos in inbox/, one "
                       "sentence, and the assistant writes the lesson, checks it and starts the app."}},
    {"key": "contribute", "src": "CONTRIBUTING.md", "out": "contribute.html",
     "title": {"ar": "كيف تساهمون في المشروع", "fr": "Contribuer au projet", "en": "Contributing"},
     "menu": {"ar": "المساهمة", "fr": "Contribuer", "en": "Contributing"},
     "purpose": {"ar": "ثلاثة أنواع من المساعدة، من الأصغر: درس، أو ترجمة، أو نوع تمرين جديد.",
                 "fr": "Trois façons d’aider, de la plus petite : une leçon, une traduction, un nouveau type d’exercice.",
                 "en": "Three kinds of help, from the smallest: a lesson, a translation, a new kind of question."}},
    {"key": "modules", "src": "components/README.md", "out": "modules.html",
     "title": {"ar": "دليل الوحدات: نوع تمرين جديد", "fr": "Guide des modules : un nouveau type d’exercice",
               "en": "Components: how to add one"},
     "menu": {"ar": "دليل الوحدات", "fr": "Guide des modules", "en": "Modules guide"},
     "purpose": {"ar": "نوع تمرين جديد في مجلّد واحد: الملفّات، والقواعد التي تتحقّق منها الاختبارات، والأوامر.",
                 "fr": "Un nouveau type d’exercice dans un seul dossier : les fichiers, les règles que vérifient les "
                       "tests, les commandes.",
                 "en": "A new kind of exercise in one folder: the files, the rules the tests check, the commands."}},
    {"key": "films", "src": "film/README.md", "out": "films.html",
     "title": {"ar": "دليل الأفلام: المظاهر والمؤثّرات", "fr": "Guide des films : styles et effets",
               "en": "Film looks and effects: how to add one"},
     "menu": {"ar": "دليل الأفلام", "fr": "Guide des films", "en": "Films guide"},
     "purpose": {"ar": "مظهر فيلم أو مؤثّر جديد في مجلّد واحد، وكيف تتحقّق منه الاختبارات.",
                 "fr": "Un style de film ou un effet dans un seul dossier, et comment les tests le vérifient.",
                 "en": "A film look or a beat effect in one folder, and how the tests check it."}},
]
GUIDE_OF = {g["src"]: g["out"] for g in GUIDES}
# docs/ASSISTANT.md's part on a ready lesson from the gallery, per language: site/index.html's cards link to it
READY_HEAD = {"ar": "درس جاهز من المعرض", "fr": "Une leçon prête de la galerie", "en": "A ready lesson from the gallery"}


def ready_anchor(lang: str) -> str:
    """The id of that part on guides/assistant.html (the guide's ids are the language, then the heading's slug)."""
    return lang + "-" + slug(READY_HEAD[lang])
# what .github/workflows/pages.yml publishes: with no repository in app/config.js, a relative link to anything else
# would be a dead link on the site, so it is shown as text (tests/test_guides.py checks the workflow copies these)
PUBLISHED_DIRS = ("app/", "site/", "assets/", "guides/")
PUBLISHED_FILES = ("index.html", "CONTRIBUTING.md", "LICENSE", "docs/PARENTS.md", "docs/ASSISTANT.md", "film/README.md")
# the parents' guide and the assistant guide are split on these headings into their three languages
LANG_HEADS = {"ar": "بالعربية", "fr": "En français", "en": "In English"}

WORDS: Dict[str, Dict[str, str]] = {
    "ar": {"brand": "حلقة المراجعة", "brand2": "Study Loop", "guide": "دليل", "back": "العودة إلى المشروع",
           "on_page": "في هذه الصفحة", "contents": "المحتويات", "more": "أدلّة أخرى", "menu": "الأدلّة",
           "lang": "اللغة", "theme": "تبديل الوضع الفاتح والداكن", "english": "هذا الدليل بالإنجليزية فقط",
           "source": "المصدر على GitHub", "app": "التطبيق", "shared": "الدروس المشارَكة",
           "missing": "الدروس الناقصة", "gallery": "معرض الأفلام", "table": "جدول",
           "tip": "الكلمات في إطار، مثل {chip}، هي أزرار التطبيق نفسها.", "tip_chip": "لِنَبْدَأ",
           "copy": "نسخ", "copied": "نُسخ ✓",
           "foot": 'حلقة المراجعة (Study Loop Kit) — مشروع مفتوح المصدر برخصة <bdi dir="ltr">MIT</bdi>. الدروس برخصة '
                   '<bdi dir="ltr">CC BY-SA 4.0</bdi>. يبنيه أولياء ومساهمون، في العلن.'},
    "fr": {"brand": "Study Loop", "brand2": "حلقة المراجعة", "guide": "Guide", "back": "Retour au projet",
           "on_page": "Sur cette page", "contents": "Sommaire", "more": "Autres guides", "menu": "Guides",
           "lang": "Langue", "theme": "Basculer clair / sombre", "english": "Ce guide n’existe qu’en anglais",
           "source": "La source sur GitHub", "app": "L’application", "shared": "Leçons partagées",
           "missing": "Leçons manquantes", "gallery": "Galerie des films", "table": "Tableau",
           "tip": "Les mots encadrés, comme {chip}, sont les boutons de l’application.", "tip_chip": "Commencer",
           "copy": "Copier", "copied": "Copié ✓",
           "foot": "Study Loop Kit (حلقة المراجعة) — projet open source sous licence MIT. Leçons sous CC BY-SA 4.0. "
                   "Construit en public par des parents et des contributeurs."},
    "en": {"brand": "Study Loop", "brand2": "حلقة المراجعة", "guide": "Guide", "back": "Back to the project",
           "on_page": "On this page", "contents": "Contents", "more": "Other guides", "menu": "Guides",
           "lang": "Language", "theme": "Switch light / dark", "english": "",
           "source": "Source on GitHub", "app": "The app", "shared": "Shared lessons",
           "missing": "Missing lessons", "gallery": "Film gallery", "table": "Table",
           "tip": "Words in a frame, like {chip}, are the app’s own buttons.", "tip_chip": "Start",
           "copy": "Copy", "copied": "Copied ✓",
           "foot": "Study Loop Kit (حلقة المراجعة) — open source under the MIT licence. Lessons under CC BY-SA 4.0. "
                   "Built in the open by parents and contributors."},
}


def esc(text: Any) -> str:
    return html.escape(str(text), quote=True)


def minutes_label(n: int, lang: str) -> str:
    if lang == "ar":
        if n <= 1:
            return "مدّة القراءة: دقيقة واحدة"
        if n == 2:
            return "مدّة القراءة: دقيقتان"
        return "مدّة القراءة: %d %s" % (n, "دقائق" if n <= 10 else "دقيقة")
    if lang == "fr":
        return "%d min de lecture" % n
    return "%d min read" % n


def reading_minutes(plain: str) -> int:
    words = len(re.findall(r"\w+", plain))
    return max(1, int(round(words / 190.0)))


# ------------------------------------------------------------------ links

def link_rewriter(src: str, repo: str, root: str = ROOT) -> Callable[[str], Optional[str]]:
    """The href for a link written in `src` (a repo path such as "docs/PARENTS.md"), or None (shown as text)."""
    base = posixpath.dirname(src)

    def rewrite(url: str) -> Optional[str]:
        url = url.strip()
        if not url or any(ord(c) < 32 for c in url):
            return None
        if url.startswith("#"):
            return url
        low = url.lower()
        if low.startswith(("https://", "http://", "mailto:")):
            return url
        if re.match(r"^[a-z][a-z0-9+.-]*:", low) or url.startswith("//") or "\\" in url:
            return None  # javascript:, data:, a scheme-relative address...: never a link
        path, _, frag = url.partition("#")
        path = path.split("?")[0]
        joined = posixpath.normpath(posixpath.join(base, path)) if path else src
        if joined.startswith("../") or joined == ".." or joined.startswith("/"):
            return None  # outside the repository
        if joined == ".":
            joined = ""
        if joined in GUIDE_OF:
            return GUIDE_OF[joined] + ("#" + frag if frag else "")
        if repo:
            kind = "tree" if (not joined or os.path.isdir(os.path.join(root, *joined.split("/")))) else "blob"
            return "https://github.com/%s/%s/main/%s" % (repo, kind, joined) + ("#" + frag if frag else "")
        if joined and not (joined in PUBLISHED_FILES or (joined + "/").startswith(PUBLISHED_DIRS)):
            return None  # not on the published site: text, not a dead link
        rel = "../" + joined if joined else "../"
        if path.endswith("/") and not rel.endswith("/"):
            rel += "/"
        return rel + ("#" + frag if frag else "")
    return rewrite


# ------------------------------------------------------------------ inline Markdown

class Ctx:
    """What the converter needs: how to rewrite links, the parents' guide's chips, the headings found."""

    def __init__(self, link: Callable[[str], Optional[str]], chips: bool = False, chip_bold: bool = False,
                 chip_em: bool = False, lead_heads: bool = False, id_prefix: str = "",
                 ids: Optional[set] = None, table_label: str = "Table", copy: Optional[Tuple[str, str]] = None):
        self.link = link
        self.chips = chips
        self.chip_bold = chip_bold
        self.chip_em = chip_em
        self.lead_heads = lead_heads
        self.id_prefix = id_prefix
        self.ids = ids if ids is not None else set()
        self.headings: List[Tuple[int, str, str]] = []
        self.table_label = table_label
        self.copy = copy  # (label, done): a quote of one paragraph is a sentence to copy, with a Copy button
        self.copies = 0


PUNCT = set("!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~")
RE_PH = re.compile("\x00(\\d+)\x00")
RE_LINK = re.compile(r"(!?)\[((?:[^\[\]\x00]|\x00\d+\x00){1,500}?)\]\(\s*<?([^\s()<>]*(?:\([^\s()<>]*\)[^\s()<>]*)*)>?"
                     r"(?:\s+\"[^\"]*\")?\s*\)")
RE_AUTO = re.compile(r"<(https?://[^\s<>\x00]+)>")
RE_STRONG = re.compile(r"\*\*(?=[^\s*])(.+?)(?<=[^\s*])\*\*|(?<!\w)__(?=\S)(.+?)(?<=\S)__(?!\w)", re.S)
RE_EM = re.compile(r"(?<![\w*])\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?![\w*])|(?<![\w\\])_(?=[^\s_])(.+?)(?<=[^\s_])_(?!\w)",
                   re.S)
RE_CHIP = re.compile("«([^«»]{1,160})»")
RE_ARABIC = re.compile("[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff]")
RE_LATIN = re.compile("[A-Za-z/]")
CODE_NOWRAP = 30


def _key(body: str, extra: str = "") -> str:
    """The app's button name as a small key: a short one stays on one line; a long one (over 32 letters, vowel marks
    not counted) moves to the next line whole and wraps inside only when it is wider than the line."""
    long_ = len("".join(c for c in plain(body) if not unicodedata.combining(c))) > 32
    return '<span class="key%s%s">%s</span>' % (extra, " long" if long_ else "", body)
SPACES = " \t   "


def _scan_code(text: str, keep: Callable[[str], str]) -> str:
    """Backslash escapes and code spans become placeholders; everything else is left as it is."""
    out: List[str] = []
    i, n = 0, len(text)
    while i < n:
        c = text[i]
        if c == "\\" and i + 1 < n and text[i + 1] in PUNCT:
            out.append(keep(esc(text[i + 1])))
            i += 2
            continue
        if c == "`":
            j = i
            while j < n and text[j] == "`":
                j += 1
            run = j - i
            m = re.compile(r"(?<!`)`{%d}(?!`)" % run).search(text, j)
            if m:
                body = text[j:m.start()].replace("\n", " ")
                if len(body) > 2 and body[0] == " " and body[-1] == " " and body.strip():
                    body = body[1:-1]
                # Arabic words alone read right to left; a command or a path with an Arabic part (`subjects/<المادّة>/`,
                # `slk.py serve <المجلّد>`) stays left to right, or its parts would show in reverse order
                if RE_ARABIC.search(body):
                    attrs = ' dir="ltr"' if RE_LATIN.search(body) else ' dir="rtl"'
                else:
                    attrs = ""
                if len(body) <= CODE_NOWRAP:  # a file name or a short command never breaks in the middle
                    attrs += ' class="nw"'
                out.append(keep("<code%s>%s</code>" % (attrs, esc(body).replace("\x01", "|"))))
                i = m.end()
                continue
            out.append(text[i:j])
            i = j
            continue
        out.append(c)
        i += 1
    return "".join(out)


def inline(text: str, ctx: Ctx, chips: Optional[bool] = None) -> str:
    """Markdown inline text -> HTML. Everything that is not Markdown is escaped."""
    use_chips = ctx.chips if chips is None else chips
    store: List[str] = []

    def keep(fragment: str) -> str:
        store.append(fragment)
        return "\x00%d\x00" % (len(store) - 1)

    text = text.replace("\x00", "")
    s = _scan_code(text, keep)
    s = RE_AUTO.sub(lambda m: _link_html(m.group(1), esc(m.group(1)), ctx, keep), s)

    def link_sub(m: "re.Match[str]") -> str:
        label = _rest(m.group(2), ctx, use_chips)
        return _link_html(m.group(3), label, ctx, keep)
    s = RE_LINK.sub(link_sub, s)
    s = _rest(s, ctx, use_chips)
    for _ in range(8):
        if "\x00" not in s:
            break
        s = RE_PH.sub(lambda m: store[int(m.group(1))], s)
    return s.replace("\x00", "").replace("\x01", "|")


def _link_html(url: str, label_html: str, ctx: Ctx, keep: Callable[[str], str]) -> str:
    href = ctx.link(url)
    if href is None:
        return keep(label_html)
    return keep('<a href="%s">%s</a>' % (esc(href), label_html))


def _rest(s: str, ctx: Ctx, use_chips: bool) -> str:
    """Escape, then bold / italic / the app's button names (chips). Placeholders pass through untouched."""
    s = esc(s)

    def strong(m: "re.Match[str]") -> str:
        body = m.group(1) if m.group(1) is not None else m.group(2)
        if use_chips and ctx.chip_bold and not re.fullmatch(r"[a-z]+", body):
            return _key(body)
        return "<strong>%s</strong>" % body

    def em(m: "re.Match[str]") -> str:
        body = m.group(1) if m.group(1) is not None else m.group(2)
        if use_chips and ctx.chip_em:
            return _key(body, " say")
        return "<em>%s</em>" % body
    s = RE_STRONG.sub(strong, s)
    s = RE_EM.sub(em, s)
    if use_chips:
        def chip(m: "re.Match[str]") -> str:
            body = m.group(1).strip(SPACES)
            return _key(body) if body else m.group(0)
        s = RE_CHIP.sub(chip, s)
    return s


def plain(fragment: str) -> str:
    """Text of an HTML fragment (for the table of contents, ids and reading time)."""
    return html.unescape(re.sub(r"<[^>]*>", "", fragment)).strip()


def slug(text: str) -> str:
    s = re.sub(r"[^\w\s-]", "", text.lower())
    s = re.sub(r"[\s_]+", "-", s).strip("-")
    return s[:80] or "section"


# ------------------------------------------------------------------ blocks

RE_FENCE = re.compile(r"^( {0,3})(`{3,}|~{3,})[ \t]*([A-Za-z0-9_+.-]*)[^`]*$")
RE_HEAD = re.compile(r"^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$")
RE_HR = re.compile(r"^ {0,3}(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,})$")
RE_LIST = re.compile(r"^( {0,3})([-*+]|\d{1,9}[.)])(?:([ \t]+)(.*))?$")
RE_DIV_OPEN = re.compile(r'^ {0,3}<div(?:\s+dir="(rtl|ltr|auto)")?(?:\s+lang="([A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})?)")?\s*>\s*$')
RE_DIV_CLOSE = re.compile(r"^ {0,3}</div>\s*$")
RE_QUOTE = re.compile(r"^ {0,3}>[ ]?(.*)$")
RE_TSEP = re.compile(r"^ {0,3}\|?[ \t]*:?-+:?[ \t]*(\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$")
RE_ALERT = re.compile(r"^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$", re.I)


def _is_table(lines: List[str], i: int) -> bool:
    return "|" in lines[i] and i + 1 < len(lines) and bool(RE_TSEP.match(lines[i + 1])) and "-" in lines[i + 1]


def _starts_block(lines: List[str], i: int) -> bool:
    line = lines[i]
    if RE_FENCE.match(line) or RE_HEAD.match(line) or RE_HR.match(line) or RE_QUOTE.match(line):
        return True
    if RE_DIV_OPEN.match(line) or RE_DIV_CLOSE.match(line) or _is_table(lines, i):
        return True
    m = RE_LIST.match(line)
    return bool(m and (m.group(4) or "").strip())


def _list_kind(marker: str) -> str:
    return ("o" + marker[-1]) if marker[0].isdigit() else ("u" + marker)


def parse(lines: List[str], ctx: Ctx, depth: int = 0) -> List[Tuple[Any, ...]]:
    out: List[Tuple[Any, ...]] = []
    i, n = 0, len(lines)
    while i < n:
        line = lines[i]
        if not line.strip():
            i += 1
            continue
        m = RE_FENCE.match(line)
        if m:
            ind, fence, lang = len(m.group(1)), m.group(2), m.group(3)
            close = re.compile(r"^ {0,3}%s{%d,}[ \t]*$" % (re.escape(fence[0]), len(fence)))
            j, body = i + 1, []
            while j < n and not close.match(lines[j]):
                body.append(re.sub(r"^ {0,%d}" % ind, "", lines[j]))
                j += 1
            out.append(("code", lang.lower(), "\n".join(body)))
            i = j + 1
            continue
        m = RE_HEAD.match(line)
        if m:
            out.append(("h", len(m.group(1)), (m.group(2) or "").strip()))
            i += 1
            continue
        if RE_HR.match(line):
            out.append(("hr",))
            i += 1
            continue
        m = RE_DIV_OPEN.match(line)
        if m:
            level, j = 1, i + 1
            while j < n:
                if RE_DIV_OPEN.match(lines[j]):
                    level += 1
                elif RE_DIV_CLOSE.match(lines[j]):
                    level -= 1
                    if level == 0:
                        break
                j += 1
            out.append(("div", m.group(1) or "", m.group(2) or "", parse(lines[i + 1:j], ctx, depth)))
            i = j + 1
            continue
        if RE_DIV_CLOSE.match(line):
            i += 1
            continue
        if RE_QUOTE.match(line):
            body = []
            while i < n and lines[i].strip() and RE_QUOTE.match(lines[i]):
                body.append(RE_QUOTE.match(lines[i]).group(1))
                i += 1
            kind = ""
            if body and RE_ALERT.match(body[0].strip()):
                kind = RE_ALERT.match(body[0].strip()).group(1).lower()
                body = body[1:]
            out.append(("quote", kind, parse(body, ctx, depth + 1)))
            continue
        if _is_table(lines, i):
            head = _row(lines[i])
            aligns = []
            for cell in _row(lines[i + 1]):
                c = cell.strip()
                aligns.append("c" if c.startswith(":") and c.endswith(":") else "r" if c.endswith(":") else
                              "l" if c.startswith(":") else "")
            rows, j = [], i + 2
            while j < n and lines[j].strip() and "|" in lines[j]:
                row = _row(lines[j])
                rows.append((row + [""] * len(head))[:len(head)])
                j += 1
            out.append(("table", head, (aligns + [""] * len(head))[:len(head)], rows))
            i = j
            continue
        m = RE_LIST.match(line)
        if m and (m.group(4) or "").strip():
            block, i = _parse_list(lines, i, ctx, depth)
            out.append(block)
            continue
        body = [line.strip()]
        i += 1
        while i < n and lines[i].strip() and not _starts_block(lines, i):
            body.append(lines[i].strip())
            i += 1
        out.extend(_paragraph(body, ctx, depth))
    return out


def _paragraph(body: List[str], ctx: Ctx, depth: int) -> List[Tuple[Any, ...]]:
    if ctx.lead_heads and depth == 0:
        m = re.match(r"^\*\*([^*]+)\*\*[ \t]*(.*)$", body[0])
        if m:
            lead, rest = m.group(1).strip(), m.group(2)
            if not rest or lead.endswith((":", "?", "؟")):
                head = lead.rstrip(SPACES + ":")
                tail = " ".join([rest] + body[1:]).strip()
                # the lead is now a heading: the sentence after it starts with a capital (Arabic has no case)
                k = next((x for x, ch in enumerate(tail) if ch.isalpha() or ch == "`"), None)
                if k is not None and tail[k].islower():  # not inside a code span
                    tail = tail[:k] + tail[k].upper() + tail[k + 1:]
                return [("h", 2, head)] + ([("p", tail)] if tail else [])
    return [("p", "\n".join(body))]


def _row(line: str) -> List[str]:
    s = line.strip().replace("\\|", "\x01")
    if s.startswith("|"):
        s = s[1:]
    if s.endswith("|"):
        s = s[:-1]
    return [c.strip() for c in s.split("|")]


def _parse_list(lines: List[str], i: int, ctx: Ctx, depth: int) -> Tuple[Tuple[Any, ...], int]:
    n = len(lines)
    first = RE_LIST.match(lines[i])
    kind = _list_kind(first.group(2))
    start = int(first.group(2)[:-1]) if kind[0] == "o" else 1
    items: List[List[Tuple[Any, ...]]] = []
    loose = False
    while i < n:
        m = RE_LIST.match(lines[i])
        if not m or _list_kind(m.group(2)) != kind or not (m.group(4) or "").strip():
            break
        ind, marker, sp, content = len(m.group(1)), m.group(2), m.group(3) or " ", m.group(4) or ""
        if len(sp) > 4:
            cind, content = ind + len(marker) + 1, sp[1:] + content
        else:
            cind = ind + len(marker) + len(sp)
        body, j = [content], i + 1
        while j < n:
            line = lines[j]
            if not line.strip():
                body.append("")
                j += 1
                continue
            lead = len(line) - len(line.lstrip(" "))
            if lead >= cind:
                body.append(line[cind:])
                j += 1
                continue
            if body[-1] == "" or lead == 0 or RE_LIST.match(line) or _starts_block(lines, j):
                break
            body.append(line.strip())  # a continuation line indented less than the text
            j += 1
        blanks = 0
        while body and body[-1] == "":
            body.pop()
            blanks += 1
        if "" in body:
            loose = True
        items.append(parse(body, ctx, depth + 1))
        i = j
        if i < n and blanks:
            nxt = RE_LIST.match(lines[i])
            if nxt and _list_kind(nxt.group(2)) == kind:
                loose = True
            else:
                break
    return ("list", kind[0] == "o", start, loose, items), i


# ------------------------------------------------------------------ rendering

def _heading(level: int, text: str, ctx: Ctx) -> str:
    inner = inline(text, ctx, chips=False)
    label = plain(inner)
    hid = ctx.id_prefix + slug(label)
    base, k = hid, 2
    while hid in ctx.ids:
        hid = "%s-%d" % (base, k)
        k += 1
    ctx.ids.add(hid)
    if level in (2, 3):
        ctx.headings.append((level, hid, label))
    return '<h%d id="%s">%s</h%d>' % (level, esc(hid), inner, level)


SHELL = {"bash", "sh", "shell", "console", "zsh", ""}


def _code(lang: str, body: str) -> str:
    lines = []
    for raw in body.split("\n"):
        if lang in SHELL:
            m = re.match(r"^(.*?)((?:^|(?<=\s))#(?:\s.*)?)$", raw)
            if m:
                lines.append(esc(m.group(1)) + '<span class="c">' + esc(m.group(2)) + "</span>")
                continue
            lines.append(esc(raw))
        elif lang == "json":
            parts, pos = [], 0
            for t in re.finditer(r'"(?:[^"\\\n]|\\.)*"(\s*:)?', raw):
                parts.append(esc(raw[pos:t.start()]))
                cls = "k" if t.group(1) else "s"
                word = t.group(0)[:len(t.group(0)) - len(t.group(1) or "")]
                parts.append('<span class="%s">%s</span>%s' % (cls, esc(word), esc(t.group(1) or "")))
                pos = t.end()
            parts.append(esc(raw[pos:]))
            lines.append("".join(parts))
        else:
            lines.append(esc(raw))
    label = ' data-lang="%s"' % esc(lang) if lang else ""
    # one span per line: on a phone a long line wraps with a hanging indent, so each command still starts at the edge
    return '<div class="g-code"%s><pre dir="ltr"><code>%s</code></pre></div>' % (
        label, "\n".join('<span class="ln">%s</span>' % line for line in lines))


RE_STEP_LEAD = re.compile("^([^:*«»`\\[\\]\n]{2,72}?)[ \u00a0\u202f]?:\\s")
ALERTS = {"note": "Note", "tip": "Tip", "important": "Important", "warning": "Warning", "caution": "Caution"}


def render(blocks: List[Tuple[Any, ...]], ctx: Ctx, top: bool = False, tight: bool = False) -> str:
    out: List[str] = []
    open_part = False
    for b in blocks:
        kind = b[0]
        if top and kind == "h" and b[1] == 2:
            if open_part:
                out.append("</section>")
            out.append('<section class="g-part">')
            open_part = True
        if kind == "h":
            out.append(_heading(b[1], b[2], ctx))
        elif kind == "p":
            body = inline(b[1], ctx)
            out.append(body if tight else "<p>%s</p>" % body)
        elif kind == "hr":
            if top and open_part:  # a rule closes the section it ends (what follows is a closing note)
                out.append("</section>")
                open_part = False
            out.append("<hr>")
        elif kind == "code":
            out.append(_code(b[1], b[2]))
        elif kind == "div":
            attrs = (' dir="%s"' % b[1] if b[1] else "") + (' lang="%s"' % esc(b[2]) if b[2] else "")
            out.append("<div%s>%s</div>" % (attrs, render(b[3], ctx, top=False)))
        elif kind == "quote" and ctx.copy and not b[1] and len(b[2]) == 1 and b[2][0][0] == "p":
            # the first message for the assistant: a sentence to copy (home.js button[data-copy]; hidden without JS)
            ctx.copies += 1
            qid = "%ssay%s" % (ctx.id_prefix, "" if ctx.copies == 1 else "-%d" % ctx.copies)
            out.append('<div class="say g-say"><q id="%s">%s</q><button type="button" class="copy" data-copy="%s" '
                       'data-done="%s">%s</button></div>' % (qid, inline(b[2][0][1], ctx), qid, esc(ctx.copy[1]),
                                                              esc(ctx.copy[0])))
        elif kind == "quote":
            title = '<p class="g-callout-t">%s</p>' % ALERTS[b[1]] if b[1] else ""
            cls = "g-callout" + (" " + b[1] if b[1] else "")
            out.append('<blockquote class="%s">%s%s</blockquote>' % (cls, title, render(b[2], ctx)))
        elif kind == "table":
            out.append(_table(b[1], b[2], b[3], ctx))
        elif kind == "list":
            _, ordered, start, loose, items = b
            lis = []
            for k, item in enumerate(items):
                lead = RE_STEP_LEAD.match(item[0][1]) if ordered and ctx.lead_heads and item and item[0][0] == "p" \
                    else None
                if lead:  # "The lesson film: ..." -> the step's name in bold
                    body = render([("p", item[0][1][lead.end():])] + item[1:], ctx, tight=not loose)
                    strong = '<strong class="g-lead">%s</strong> ' % esc(lead.group(0).strip())
                    body = body.replace("<p>", "<p>" + strong, 1) if loose else strong + body
                else:
                    body = render(item, ctx, tight=not loose)
                num = ' data-n="%d"' % (start + k) if ordered else ""
                lis.append("<li%s>%s</li>" % (num, body))
            if ordered:
                st = ' start="%d"' % start if start != 1 else ""
                out.append('<ol class="g-steps"%s>%s</ol>' % (st, "".join(lis)))
            else:
                out.append("<ul>%s</ul>" % "".join(lis))
    if open_part:
        out.append("</section>")
    return "\n".join(out)


def _table(head: List[str], aligns: List[str], rows: List[List[str]], ctx: Ctx) -> str:
    def cls(k: int) -> str:
        return ' class="al-%s"' % aligns[k] if aligns[k] else ""
    ths = "".join("<th%s>%s</th>" % (cls(k), inline(c, ctx)) for k, c in enumerate(head))
    trs = "".join("<tr>%s</tr>" % "".join("<td%s>%s</td>" % (cls(k), inline(c, ctx)) for k, c in enumerate(r))
                  for r in rows)
    label = " · ".join(plain(inline(c, ctx)) for c in head) or ctx.table_label
    wide = ' class="wide"' if len(head) > 2 else ""
    return ('<div class="g-table" role="region" tabindex="0" aria-label="%s"><table%s><thead><tr>%s</tr></thead>'
            "<tbody>%s</tbody></table></div>" % (esc(label), wide, ths, trs))


def to_lines(text: str) -> List[str]:
    text = re.sub(r"[\x00-\x08\x0b-\x1f\x7f]", "", text.replace("\r\n", "\n").replace("\r", "\n"))
    return [line.expandtabs(4) for line in text.split("\n")]


def convert(text: str, ctx: Ctx) -> Tuple[str, str]:
    """Markdown -> (title from the first # heading, article HTML). Headings land in ctx.headings."""
    lines = to_lines(text)
    title = ""
    for k, line in enumerate(lines):
        m = RE_HEAD.match(line)
        if m and len(m.group(1)) == 1:
            title = plain(inline(m.group(2) or "", ctx, chips=False))
            lines = lines[:k] + lines[k + 1:]
            break
        if line.strip():
            break
    return title, render(parse(lines, ctx), ctx, top=True)


def _balance(lines: List[str]) -> List[str]:
    """Drop the <div> / </div> lines that the language split left without a partner."""
    keep = [True] * len(lines)
    stack: List[int] = []
    for k, line in enumerate(lines):
        if RE_DIV_OPEN.match(line):
            stack.append(k)
        elif RE_DIV_CLOSE.match(line):
            if stack:
                stack.pop()
            else:
                keep[k] = False
    for k in stack:
        keep[k] = False
    return [line for k, line in enumerate(lines) if keep[k]]


def split_langs(text: str) -> Tuple[str, Dict[str, str]]:
    """The parents' guide: (the part before the first language heading, {lang: its section})."""
    lines = to_lines(text)
    at: List[Tuple[int, str]] = []
    for k, line in enumerate(lines):
        m = RE_HEAD.match(line)
        if m and len(m.group(1)) == 2:
            for lang, head in LANG_HEADS.items():
                if (m.group(2) or "").strip() == head:
                    at.append((k, lang))
    if [lang for _, lang in at] != list(LANGS):
        raise ValueError("a guide in three languages needs the headings ## %s" % ", ## ".join(LANG_HEADS.values()))
    intro = "\n".join(_balance(lines[:at[0][0]]))
    out = {}
    for n, (k, lang) in enumerate(at):
        end = at[n + 1][0] if n + 1 < len(at) else len(lines)
        out[lang] = "\n".join(_balance(lines[k + 1:end]))
    return intro, out


# ------------------------------------------------------------------ the page

BRAND_SVG = ('<svg width="38" height="38" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="11" '
             'fill="#0b6e60"/><path d="M28.5 14.5a10 10 0 1 0 1.4 8" fill="none" stroke="#fff" stroke-width="3.2" '
             'stroke-linecap="round"/><path d="M29.6 8.8l-.6 6.4-6.3-1.1" fill="none" stroke="#fff" '
             'stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="20" cy="20.5" r="3" '
             'fill="#f4c27a"/></svg>')
THEME_SVG = ('<svg class="i-moon" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 '
             '1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" fill="currentColor"/></svg><svg class="i-sun" width="20" '
             'height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="currentColor"/>'
             '<path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6'
             'M17.1 6.9l1.6-1.6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>')
BACK_SVG = ('<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" '
            'stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>')
CLOCK_SVG = ('<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" '
             'fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3 2" fill="none" '
             'stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>')
GLOBE_SVG = ('<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" '
             'fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 12h18M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 '
             '6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3z" fill="none" stroke="currentColor" stroke-width="2"/></svg>')
DIR = {"ar": "rtl", "fr": "ltr", "en": "ltr"}
# the Markdown intro's note on how the app's buttons are written; the page's hero says it instead (framed keys)
RE_BUTTONS_NOTE = re.compile(r"[^.\n]*\bapp['’]s own buttons\b[^.\n]*\.[ \t]*\n?")


def _icon(key: str, size: int = 24) -> str:
    return '<svg width="%d" height="%d" viewBox="0 0 24 24" aria-hidden="true">%s</svg>' % (size, size, ICONS[key])


def _attrs(lang: str) -> str:
    return 'data-l="%s" lang="%s" dir="%s"%s' % (lang, lang, DIR[lang], "" if lang == "ar" else " hidden")


def _bar(g: Dict[str, Any], lang: str) -> str:
    """The site's top bar (tools/slk_registry.py site_bar: the project, lessons, missing lessons, films, guides), the
    same as on the lesson pages and the film gallery; the guides themselves are in "Other guides" and the footer."""
    import slk_registry as R
    return R.site_bar(lang, "guides").rstrip("\n")


def _hero(g: Dict[str, Any], lang: str, minutes: int, repo: str, english_only: bool) -> str:
    # id="<lang>-top": where the bar's language links (#ar-top, #fr-top, #en-top) land without JavaScript
    w = WORDS[lang]
    meta = ['<span>%s%s</span>' % (CLOCK_SVG, esc(minutes_label(minutes, lang)))]
    if english_only and lang != "en":
        meta.append('<span class="g-en">%s%s</span>' % (GLOBE_SVG, esc(w["english"])))
    if repo:
        meta.append('<a href="https://github.com/%s/blob/main/%s">%s</a>' % (esc(repo), esc(g["src"]), esc(w["source"])))
    tip = ""
    if g.get("chips"):
        tip = '<p class="g-tip">%s</p>' % esc(w["tip"]).replace(
            "{chip}", '<span class="key">%s</span>' % esc(w["tip_chip"]))
    return ('<section class="g-hero" id="%s-top">\n  <div class="wrap">\n'
            '    <a class="g-back" href="../index.html">%s%s</a>\n'
            '    <div class="g-head"><span class="g-icon">%s</span><div>\n'
            '      <p class="eyebrow"><span class="chip">%s</span></p>\n'
            '      <h1>%s</h1>\n      <p class="lead">%s</p>\n'
            '      <p class="g-meta">%s</p>%s\n    </div></div>\n  </div>\n</section>' % (
                lang, BACK_SVG, esc(w["back"]), _icon(g["key"], 32), esc(w["guide"]), esc(g["title"][lang]),
                esc(g["purpose"][lang]), "".join(meta), tip))


def _toc_items(headings: List[Tuple[int, str, str]]) -> str:
    return "".join('<li class="l%d"><a href="#%s">%s</a></li>' % (lvl, esc(hid), esc(text))
                   for lvl, hid, text in headings)


def _labels(key: str, only: Optional[str] = None) -> str:
    """A word in the three languages (spans switched by home.js), or in one language."""
    if only:
        return esc(WORDS[only][key])
    return "".join('<span %s>%s</span>' % (_attrs(lang), esc(WORDS[lang][key])) for lang in LANGS)


def _layout(article: str, headings: List[Tuple[int, str, str]], doc_lang: str, ui_lang: Optional[str],
            cards: bool) -> str:
    items = _toc_items(headings)
    toc = ""
    if headings:
        # the list is named by its visible title (in the shown language: hidden spans drop out of the name)
        tid = "toc-t" + ("-" + ui_lang if ui_lang else "")
        toc = ('<nav class="g-toc" aria-labelledby="%s"><p class="g-toc-t" id="%s">%s</p><ol>%s</ol></nav>\n'
               '<details class="g-tocm"><summary>%s <span class="g-count">%d</span></summary><ol>%s</ol></details>\n'
               % (tid, tid, _labels("on_page", ui_lang), items, _labels("contents", ui_lang), len(headings), items))
    return ('<div class="wrap g-layout%s" lang="%s" dir="%s">\n%s<article class="g-prose%s">\n%s\n</article>\n</div>' % (
        "" if headings else " no-toc", doc_lang, DIR[doc_lang], toc, " cards" if cards else "", article))


def _more(g: Dict[str, Any], lang: str) -> str:
    cards = "".join(
        '<a class="g-card" href="%s"><span class="ico">%s</span><span><b>%s</b><span class="t">%s</span></span></a>' % (
            o["out"], _icon(o["key"]), esc(o["menu"][lang]), esc(o["purpose"][lang])) for o in GUIDES if o is not g)
    return ('<section class="g-more">\n  <div class="wrap">\n    <h2>%s</h2>\n    <div class="g-cards">%s</div>\n'
            '  </div>\n</section>' % (esc(WORDS[lang]["more"]), cards))


def _footer(lang: str, repo: str = "") -> str:
    """The site's footer (tools/slk_registry.py site_footer), the same links on every page one folder down."""
    import slk_registry as R
    return R.site_footer(lang, repo).rstrip("\n")


def _ctx(g: Dict[str, Any], src: str, repo: str, root: str, lang: str, ids: set) -> Ctx:
    # the parents' guide: «buttons» as keys (in English **bold** too), bold leads as headings; the assistant guide:
    # «buttons» as keys, its own ## headings. A guide in three languages prefixes its ids with the language.
    # The assistant guide: *a sentence to say* is a dashed key in every language (its quotes would be chips), and
    # the first message (a one-paragraph quote) gets a Copy button.
    parents = g["key"] == "parents"
    say = bool(g.get("say"))
    return Ctx(link_rewriter(src, repo, root), chips=parents or bool(g.get("chips")), chip_bold=parents and lang == "en",
               chip_em=(parents and lang == "en") or say, lead_heads=parents,
               id_prefix=lang + "-" if g.get("split") else "", ids=ids, table_label=WORDS[lang]["table"],
               copy=(WORDS[lang]["copy"], WORDS[lang]["copied"]) if say else None)


def _typo(lang: str, markup: str) -> str:
    """French spacing (a narrow no-break space before : ; ? ! and inside « ») on a French block."""
    if lang != "fr":
        return markup
    import slk_registry as R
    return R.fr_typography(markup)


def page(g: Dict[str, Any], text: str, repo: str = "", root: str = ROOT) -> str:
    """One guide page from its Markdown text."""
    ids: set = set()
    titles = dict(g["title"])
    blocks: Dict[str, str] = {}
    if g.get("split"):
        intro, parts = split_langs(text)
        for lang in LANGS:
            ctx = _ctx(g, g["src"], repo, root, lang, ids)
            body = parts[lang]
            if lang == "en" and intro.strip():
                _, intro_html = convert(RE_BUTTONS_NOTE.sub("", intro), ctx)
                lead = '<div class="g-intro">%s</div>\n' % intro_html
            else:
                lead = ""
            _, art = convert(body, ctx)
            minutes = reading_minutes(plain(lead + art))
            blocks[lang] = "\n".join([
                "<div %s data-title=\"%s\" data-description=\"%s\">" % (
                    _attrs(lang), esc(titles[lang] + " — " + WORDS[lang]["brand"]), esc(g["purpose"][lang])),
                _bar(g, lang), "<main>", _hero(g, lang, minutes, repo, False),
                _layout(lead + art, ctx.headings, lang, lang, True), "</main>", _more(g, lang), _footer(lang, repo),
                "</div>"])
        body_html = "\n\n".join(_typo(lang, blocks[lang]) for lang in LANGS)
    else:
        ctx = _ctx(g, g["src"], repo, root, "en", ids)
        md_title, art = convert(text, ctx)
        if md_title:
            titles["en"] = md_title
        minutes = reading_minutes(plain(art))
        # the language blocks are display:contents (site.css), so the shown top bar sticks to the whole page; the
        # page's title (the hero's h1) is inside <main> with the article
        bars, heroes, bottoms = [], [], []
        gl = dict(g, title=titles)
        for lang in LANGS:
            bars.append(_typo(lang, "\n".join([
                "<div %s data-title=\"%s\" data-description=\"%s\">" % (
                    _attrs(lang), esc(titles[lang] + " — " + WORDS[lang]["brand"]), esc(g["purpose"][lang])),
                _bar(gl, lang), "</div>"])))
            heroes.append(_typo(lang, "\n".join(["<div %s>" % _attrs(lang), _hero(gl, lang, minutes, repo, True), "</div>"])))
            bottoms.append(_typo(lang, "\n".join(["<div %s>" % _attrs(lang), _more(g, lang), _footer(lang, repo), "</div>"])))
        body_html = "\n\n".join(bars) + "\n\n<main>\n" + "\n".join(heroes) + "\n" + \
            _layout(art, ctx.headings, "en", None, False) + "\n</main>\n\n" + "\n\n".join(bottoms)
    return """<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="%s">
<meta name="description" content="%s">
<meta name="color-scheme" content="light dark">
<script src="../assets/home/theme.js"></script>
<title>%s</title>
<!-- GENERATED by `python3 slk.py guides` from %s: edit the Markdown, then run the command again. -->
<link rel="stylesheet" href="../assets/home/site.css">
<noscript><link rel="stylesheet" href="../assets/home/noscript.css"></noscript>
</head>
<body class="g-page">

%s

<script src="../app/config.js"></script>
<script src="../assets/home/home.js"></script>
</body>
</html>
""" % (CSP, esc(g["purpose"]["ar"]), esc(titles["ar"] + " — " + WORDS["ar"]["brand"]), esc(g["src"]), body_html)


def _repo(root: str, repo: Optional[str]) -> str:
    if repo is None:
        import slk_registry as R
        repo = R.read_config(root).get("repo", "")
    return repo or ""


def _source(g: Dict[str, Any], root: str) -> str:
    with open(os.path.join(root, *g["src"].split("/")), encoding="utf-8") as fh:
        return fh.read()


def pages(root: str = ROOT, repo: Optional[str] = None) -> Dict[str, str]:
    """{file name in guides/: page text}. `repo` None = the one app/config.js names."""
    repo = _repo(root, repo)
    return {g["out"]: page(g, _source(g, root), repo, root) for g in GUIDES}


# ------------------------------------------------------------------ the front page's guides section

HOME_WORDS: Dict[str, Dict[str, str]] = {
    "ar": {"kicker": "الأدلّة", "h2": "خمسة أدلّة قصيرة، لكلّ واحد منكم",
           "intro": "دليلان للأولياء: أسبوع كامل مع التطبيق، والبدء مع مساعدكم على الحاسوب. وثلاثة أدلّة لمن يريد أن "
                    "يساهم: درسًا أو ترجمة، أو نوع تمرين جديدًا، أو مظهرًا للأفلام.",
           "parents": "للأولياء", "assistant": "للأولياء، على الحاسوب", "contribute": "للجميع", "modules": "للمطوّرين", "films": "للمطوّرين والمصمّمين", "read": "اقرؤوا الدليل", "english": "بالإنجليزية"},
    "fr": {"kicker": "Guides", "h2": "Cinq guides courts, un pour chacun",
           "intro": "Deux pour les parents : une semaine entière avec l’application, et commencer avec votre assistant "
                    "sur ordinateur. Trois pour contribuer : une leçon ou une traduction, un nouveau type d’exercice, "
                    "un style de film.",
           "parents": "Parents", "assistant": "Parents, sur ordinateur", "contribute": "Tous", "modules": "Développeurs", "films": "Développeurs et designers", "read": "Lire le guide", "english": "En anglais"},
    "en": {"kicker": "Guides", "h2": "Five short guides, one for each of you",
           "intro": "Two for parents: a whole week with the app, and starting with your assistant on a computer. "
                    "Three for anyone who wants to help: a lesson or a translation, a new kind of exercise, a film look.",
           "parents": "Parents", "assistant": "Parents, on a computer", "contribute": "Everyone", "modules": "Developers", "films": "Developers and designers", "read": "Read the guide", "english": "In English"},
}
ARROW_SVG = ('<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" '
             'stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>')
HOME_MARK = "<!-- GUIDES %s: written by `python3 slk.py guides` (tools/slk_guides.py home_section); edit there -->"
HOME_END = "<!-- /GUIDES %s -->"


def guide_minutes(g: Dict[str, Any], text: str, repo: str = "", root: str = ROOT) -> Dict[str, int]:
    """{lang: reading time} as the guide's page shows it."""
    if g.get("split"):
        intro, parts = split_langs(text)
        out = {}
        for lang in LANGS:
            ctx = _ctx(g, g["src"], repo, root, lang, set())
            lead = convert(RE_BUTTONS_NOTE.sub("", intro), ctx)[1] if lang == "en" and intro.strip() else ""
            out[lang] = reading_minutes(plain(lead + convert(parts[lang], ctx)[1]))
        return out
    n = reading_minutes(plain(convert(text, _ctx(g, g["src"], repo, root, "en", set()))[1]))
    return {lang: n for lang in LANGS}


def home_section(lang: str, minutes: Dict[str, Dict[str, int]]) -> str:
    """index.html's #<lang>-guides section: one card per guide (icon, who it is for, title, purpose, reading time)."""
    w = HOME_WORDS[lang]
    cards = []
    for g in GUIDES:
        main = g["key"] in ("parents", "assistant")
        meta = '<span class="hg-time">%s%s</span>' % (CLOCK_SVG, esc(minutes_label(minutes[g["key"]][lang], lang)))
        if not g.get("split") and lang != "en":
            meta += '<span class="hg-en">%s%s</span>' % (GLOBE_SVG, esc(w["english"]))
        cards.append(
            '        <a class="hg%s" href="guides/%s"><span class="ico">%s</span><span class="who">%s</span>'
            '<b>%s</b><span class="t">%s</span><span class="hg-meta">%s</span>'
            '<span class="hg-go">%s%s</span></a>' % (
                " main" if main else "", g["out"], _icon(g["key"]), esc(w[g["key"]]),
                esc(g["menu"][lang]), esc(g["purpose"][lang]), meta, esc(w["read"]), ARROW_SVG))
    return _typo(lang, "\n".join([
        HOME_MARK % lang,
        '  <section class="s alt hgsec" id="%s-guides">' % lang,
        '    <div class="wrap">',
        '      <p class="kicker">%s</p>' % esc(w["kicker"]),
        "      <h2>%s</h2>" % esc(w["h2"]),
        '      <p class="intro">%s</p>' % esc(w["intro"]),
        '      <div class="hguides">',
        "\n".join(cards),
        "      </div>",
        "    </div>",
        "  </section>",
        HOME_END % lang]))


def home_page(index_text: str, root: str = ROOT, repo: Optional[str] = None) -> str:
    """index.html with its three guides sections rewritten (between the GUIDES markers, one pair per language)."""
    repo = _repo(root, repo)
    minutes = {g["key"]: guide_minutes(g, _source(g, root), repo, root) for g in GUIDES}
    out = index_text
    for lang in LANGS:
        start, end = HOME_MARK % lang, HOME_END % lang
        a, b = out.find(start), out.find(end)
        if a < 0 or b < a or out.count(start) != 1 or out.count(end) != 1:
            raise ValueError("index.html needs one pair of markers %s ... %s" % (start, end))
        out = out[:a] + home_section(lang, minutes) + out[b + len(end):]
    return out
