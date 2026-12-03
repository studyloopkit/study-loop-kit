"""`python3 slk.py pdf <lesson.json> [-o FILE] [--seed S]`: the same as `python3 slk.py summary` (contract section 8.9).

The PDF of a lesson is the summary page: the summary, a practice sheet and its key, laid out as A4 pages that any
browser prints to PDF (Print, then "Save as PDF"). In the app it is Lessons -> «تَحْميلٌ بِصيغَةِ PDF». No headless
browser and nothing to install.
"""
from __future__ import annotations

import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import slk_cmd_summary as SUM  # noqa: E402

COMMAND = {"name": "pdf", "help": "the same as 'summary': the lesson's summary + practice sheet + key, a page that prints to PDF",
           "args": SUM._add_args, "run": SUM.run}
