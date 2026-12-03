"""slk.py guides - the project's guides as web pages in the front page's look (tools/slk_guides.py). Python 3.9 stdlib.

    python3 slk.py guides            write guides/parents.html, assistant.html, contribute.html,
                                     modules.html, films.html
    python3 slk.py guides --check    exit 1 when a page is stale (nothing written)
    python3 slk.py guides --out DIR  write them somewhere else (index.html is then left alone)

From docs/PARENTS.md, docs/ASSISTANT.md, CONTRIBUTING.md, components/README.md and film/README.md. The front page's guides section
(index.html, between the `<!-- GUIDES ar|fr|en -->` markers) is rewritten too, so its cards keep the guides' titles. The pages are kept in the repository
(a folder copy opened by double-click shows them too) and published by .github/workflows/pages.yml.
"""
from __future__ import annotations

import argparse
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_guides as G  # noqa: E402


def _add_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("--check", action="store_true", help="exit 1 when a page in guides/ is stale; write nothing")
    p.add_argument("--out", default=None, help="the folder to write (default guides/)")


def run(args: argparse.Namespace) -> int:
    index = os.path.join(ROOT, "index.html")
    try:
        texts = G.pages(ROOT)
        if not args.out:
            with open(index, encoding="utf-8") as fh:
                home = G.home_page(fh.read(), ROOT)
    except (OSError, ValueError) as exc:
        print("NOT OK: %s" % exc)
        return 1
    out = os.path.abspath(args.out) if args.out else os.path.join(ROOT, G.OUT_DIR)
    files = [(os.path.join(out, name), name, text) for name, text in texts.items()]
    if not args.out:
        files.append((index, "../index.html", home))
    stale = []
    for path, name, text in files:
        try:
            with open(path, encoding="utf-8") as fh:
                cur = fh.read()
        except OSError:
            cur = None
        if cur != text:
            stale.append(name)
            if not args.check:
                os.makedirs(out, exist_ok=True)
                with open(path, "w", encoding="utf-8", newline="\n") as fh:
                    fh.write(text)
    rel = os.path.relpath(out, os.getcwd())
    if args.check:
        if stale:
            print("stale in %s: %s. Run `python3 slk.py guides`." % (rel, ", ".join(stale)))
            return 1
        print("%s: the %d guide pages are up to date%s." % (rel, len(texts), "" if args.out else
                                                              ", and the front page's guides section"))
        return 0
    print("Wrote %s: %s." % (rel, ", ".join("%s (%d KB)" % (n, len(t.encode("utf-8")) // 1024) for _, n, t in files
                                            if n in stale) if stale else "nothing changed"))
    return 0


COMMAND = {"name": "guides", "help": "the guides as web pages (guides/*.html from the Markdown; --check: stale?)",
           "args": _add_args, "run": run}
